import {
  SheetTemplate, SheetContent, CellValue, CalcFormula, SheetMeta, SheetAlert,
  SheetTable, SheetColumn, SheetField, cellAddress, fieldAddress, parseCellAddress,
} from './sheets.types';

// ===================================================================
// Motor de cálculo e validação das planilhas.
//
// Regras importantes:
//  - Células calculadas/readonly nunca são aceitas em atualizações.
//  - Cálculos com insumos incompletos resultam em null (nunca NaN/Infinity).
//  - Nada é inventado: a geração parte de campos vazios + valores padrão
//    declarados no modelo.
// ===================================================================

const MAX_TEXT_LENGTH = 1000;
const MS_PER_DAY = 86400000;

// ---------------------------------------------------------------------------
// Utilidades numéricas
// ---------------------------------------------------------------------------

export function toNumber(value: CellValue): number | null {
  if (value === null || value === undefined || value === '' || typeof value === 'boolean') {
    return null;
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const trimmed = String(value).trim();
  // Padrão brasileiro: ponto como separador de milhar, vírgula decimal (1.250,75)
  if (trimmed.includes(',')) {
    const normalized = trimmed.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

function round(value: number, decimals?: number): number {
  if (!Number.isFinite(value)) return value;
  if (decimals === undefined || decimals === null) return value;
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function safeDiv(a: number, b: number): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b === 0) return null;
  return a / b;
}

// ---------------------------------------------------------------------------
// Construção do conteúdo inicial (vazio — sem dados inventados)
// ---------------------------------------------------------------------------

export function buildSheetContent(template: SheetTemplate): SheetContent {
  const fields: Record<string, CellValue> = {};
  const tables: SheetContent['tables'] = {};

  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      fields[field.key] =
        field.defaultValue !== undefined && field.type !== 'calculated'
          ? field.defaultValue
          : null;
    }
    for (const table of section.tables ?? []) {
      const presetRows = table.initialRowValues ?? [];
      const initialRows = Math.max(table.minRows ?? 0, table.initialRows ?? 1, presetRows.length);
      const rows: Record<string, CellValue>[] = [];
      for (let i = 0; i < initialRows; i++) {
        const row: Record<string, CellValue> = {};
        for (const col of table.columns) {
          row[col.key] =
            col.defaultValue !== undefined && col.type !== 'calculated'
              ? col.defaultValue
              : null;
        }
        // Valores pré-definidos da linha (ex.: nome do alimento/equipamento).
        // Tolerante: só aplica chaves que existem nas colunas da tabela.
        const preset = presetRows[i];
        if (preset) {
          for (const [key, value] of Object.entries(preset)) {
            if (key in row) row[key] = value;
          }
        }
        rows.push(row);
      }
      tables[table.key] = { rows };
    }
  }

  return { fields, tables };
}

// ---------------------------------------------------------------------------
// Resolução de fórmulas
// ---------------------------------------------------------------------------

function resolveFormulaValue(
  formula: CalcFormula,
  scope: { fields: Record<string, CellValue>; row?: Record<string, CellValue>; tables: SheetContent['tables'] },
): number | null {
  const { op } = formula;

  // Valores agregados de tabela (sum/avg/min/max/conformity/count)
  if (op === 'sum' || op === 'avg' || op === 'min' || op === 'max' || op === 'conformity' || op === 'count') {
    if (formula.column && formula.table) {
      const table = scope.tables[formula.table];
      if (!table) return null;
      return aggregateColumn(table.rows, formula.column, op, formula.match);
    }
    if (op === 'sum' || op === 'avg' || op === 'min' || op === 'max') {
      if (formula.cells && scope.row) {
        const values = formula.cells
          .map((c) => toNumber(scope.row![c]))
          .filter((v): v is number => v !== null);
        if (values.length === 0) return null;
        switch (op) {
          case 'sum': return values.reduce((a, b) => a + b, 0);
          case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
          case 'min': return Math.min(...values);
          case 'max': return Math.max(...values);
        }
      }
    }
    return null;
  }

  // Operações entre dois valores
  const aRaw = formula.a !== undefined ? lookup(scope, formula.a) : null;
  const bRaw = formula.b !== undefined ? lookup(scope, formula.b) : null;
  const partRaw = formula.part !== undefined ? lookup(scope, formula.part) : null;
  const totalRaw = formula.total !== undefined ? lookup(scope, formula.total) : null;

  switch (op) {
    case 'percent': {
      const part = toNumber(partRaw);
      const total = toNumber(totalRaw);
      if (part === null || total === null || total === 0) return null;
      return (part / total) * 100;
    }
    case 'div': {
      const a = toNumber(aRaw);
      const b = toNumber(bRaw);
      if (a === null || b === null) return null;
      const value = safeDiv(a * (formula.factorA ?? 1), b);
      return value;
    }
    case 'mult': {
      const a = toNumber(aRaw);
      const b = toNumber(bRaw);
      if (a === null || b === null) return null;
      return a * (formula.factorA ?? 1) * b;
    }
    case 'add': {
      const a = toNumber(aRaw);
      const b = toNumber(bRaw);
      if (a === null || b === null) return null;
      return a + b;
    }
    case 'sub': {
      const a = toNumber(aRaw);
      const b = toNumber(bRaw);
      if (a === null || b === null) return null;
      return a - b;
    }
    default:
      return null;
  }
}

function lookup(scope: { fields: Record<string, CellValue>; row?: Record<string, CellValue> }, key: string): CellValue {
  if (scope.row && key in scope.row) return scope.row[key];
  return scope.fields[key] ?? null;
}

function aggregateColumn(
  rows: Record<string, CellValue>[],
  column: string,
  op: 'sum' | 'avg' | 'min' | 'max' | 'conformity' | 'count',
  match?: string,
): number | null {
  if (op === 'conformity') {
    let c = 0;
    let nc = 0;
    for (const row of rows) {
      const v = row[column];
      if (v === 'C') c++;
      else if (v === 'NC') nc++;
    }
    if (c + nc === 0) return null;
    return (c / (c + nc)) * 100;
  }
  if (op === 'count') {
    let count = 0;
    for (const row of rows) {
      if (String(row[column] ?? '') === String(match ?? '')) count++;
    }
    return count;
  }
  const values = rows.map((r) => toNumber(r[column])).filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  switch (op) {
    case 'sum': return values.reduce((a, b) => a + b, 0);
    case 'avg': return values.reduce((a, b) => a + b, 0) / values.length;
    case 'min': return Math.min(...values);
    case 'max': return Math.max(...values);
  }
}

// ---------------------------------------------------------------------------
// Avaliação completa: células calculadas + meta (progresso, alertas)
// ---------------------------------------------------------------------------

export interface EvaluationResult {
  content: SheetContent;
  meta: SheetMeta;
}

export function evaluateSheet(
  template: SheetTemplate,
  content: SheetContent,
  opts: { referenceDate?: Date } = {},
): EvaluationResult {
  const evaluated = cloneContent(content);
  const alerts: SheetAlert[] = [];

  // ── Colunas calculadas (tabelas, por linha) ─────────────────────
  // Avaliadas ANTES dos campos: campos agregam colunas (sum/avg/média).
  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = evaluated.tables[table.key];
      if (!data) continue;
      const calcCols = table.columns.filter((c) => c.type === 'calculated' && c.formula);
      for (let i = 0; i < data.rows.length; i++) {
        for (const col of calcCols) {
          const value = resolveFormulaValue(col.formula!, {
            fields: evaluated.fields,
            row: data.rows[i],
            tables: evaluated.tables,
          });
          data.rows[i][col.key] = value === null ? null : round(value, col.formula!.decimals);
        }
      }
    }
  }

  // ── Campos calculados (seções) ──────────────────────────────────
  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      if (field.type === 'calculated' && field.formula) {
        const value = resolveFormulaValue(field.formula, { fields: evaluated.fields, tables: evaluated.tables });
        evaluated.fields[field.key] =
          value === null ? null : round(value, field.formula.decimals);
      }
    }
  }

  // ── Alertas ─────────────────────────────────────────────────────
  collectAlerts(template, evaluated, alerts, opts.referenceDate ?? new Date());

  // ── Progresso ───────────────────────────────────────────────────
  const completeness = computeCompleteness(template, evaluated);
  const conformity = computeConformity(template, evaluated);
  const nonConformities = countNonConformities(template, evaluated);

  const meta: SheetMeta = {
    progressPercent: completeness.total === 0 ? 0 : Math.round((completeness.filled / completeness.total) * 1000) / 10,
    filledRequired: completeness.filled,
    totalRequired: completeness.total,
    conformityPercent: conformity.total === 0 ? null : Math.round((conformity.conform / conformity.total) * 1000) / 10,
    conformityChecked: conformity.total,
    nonConformityCount: nonConformities,
    alerts,
    evaluatedAt: new Date().toISOString(),
  };

  return { content: evaluated, meta };
}

// ---------------------------------------------------------------------------
// Alertas (limites de temperatura, prazos, vencimentos)
// ---------------------------------------------------------------------------

function paramValue(template: SheetTemplate, key: string): number | null {
  const param = template.params?.find((p) => p.key === key);
  if (!param) return null;
  const n = toNumber(param.value);
  return n;
}

interface LimitRule {
  min?: number | null;
  max?: number | null;
  source?: string;
}

function resolveLimit(
  template: SheetTemplate,
  column: SheetColumn,
  row: Record<string, CellValue>,
  fields: Record<string, CellValue>,
): LimitRule | null {
  // Limites fixos declarados na coluna
  if (column.min !== undefined || column.max !== undefined) {
    return {
      min: column.min ?? null,
      max: column.max ?? null,
      source: column.reference,
    };
  }
  // Limites por parâmetro do modelo
  if (column.minParam || column.maxParam) {
    const min = column.minParam ? paramValue(template, column.minParam) : null;
    const max = column.maxParam ? paramValue(template, column.maxParam) : null;
    const param = template.params?.find((p) => p.key === (column.minParam ?? column.maxParam));
    return {
      min,
      max,
      source: param ? `${param.source}${param.article ? ` (${param.article})` : ''}` : undefined,
    };
  }
  // Limites referenciando outra coluna da mesma linha
  if (column.minRef || column.maxRef) {
    const min = column.minRef ? toNumber(row[column.minRef]) : null;
    const max = column.maxRef ? toNumber(row[column.maxRef]) : null;
    return { min, max };
  }
  // Limites por condição (limitBy): a condição pode ser uma coluna da
  // linha ou um campo de identificação da planilha (ex.: tipo de equipamento).
  if (column.limitBy) {
    const condition = String(
      row[column.limitBy.column] ?? fields[column.limitBy.column] ?? '',
    );
    const rule = column.limitBy.rules[condition];
    if (rule) {
      const min = rule.min ? paramValue(template, rule.min) : null;
      const max = rule.max ? paramValue(template, rule.max) : null;
      const param = template.params?.find((p) => p.key === (rule.min ?? rule.max));
      return { min, max, source: param ? `${param.source}${param.article ? ` (${param.article})` : ''}` : undefined };
    }
  }
  return null;
}

function collectAlerts(
  template: SheetTemplate,
  content: SheetContent,
  alerts: SheetAlert[],
  referenceDate: Date,
): void {  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;

      const statusColumns = table.columns.filter((c) => c.options && isConformityOptions(c.options));
      const numericColumns = table.columns.filter((c) => c.type === 'number' || c.type === 'integer');

      for (let i = 0; i < data.rows.length; i++) {
        const row = data.rows[i];

        // 1) Limites numéricos (temperatura, ppm etc.)
        for (const col of numericColumns) {
          const value = toNumber(row[col.key]);
          if (value === null) continue;
          const limit = resolveLimit(template, col, row, content.fields);
          if (!limit) continue;

          const status = statusColumns.length > 0 ? String(row[statusColumns[0].key] ?? '') : '';
          const isNC = status === 'NC';

          if (limit.min !== null && limit.min !== undefined && value < limit.min) {
            alerts.push({
              level: isNC ? 'error' : 'warning',
              message: `${col.label}: ${value}${col.unit ? ` ${col.unit}` : ''} abaixo do mínimo de ${limit.min}${col.unit ? ` ${col.unit}` : ''}.`,
              cell: cellAddress(table.key, i, col.key),
              reference: limit.source,
            });
          } else if (limit.max !== null && limit.max !== undefined && value > limit.max) {
            alerts.push({
              level: isNC ? 'error' : 'warning',
              message: `${col.label}: ${value}${col.unit ? ` ${col.unit}` : ''} acima do máximo de ${limit.max}${col.unit ? ` ${col.unit}` : ''}.`,
              cell: cellAddress(table.key, i, col.key),
              reference: limit.source,
            });
          }
        }

        // 2) Alertas de troca de óleo (características alteradas)
        if (table.qualityCheck) {
          for (const colKey of table.qualityCheck.columns) {
            const col = table.columns.find((c) => c.key === colKey);
            if (!col) continue;
            const value = String(row[colKey] ?? '');
            const bad = table.qualityCheck.badValues ?? [];
            if (bad.includes(value)) {
              alerts.push({
                level: 'warning',
                message: table.qualityCheck.message.replace('{label}', col.label),
                cell: cellAddress(table.key, i, colKey),
                reference: table.qualityCheck.reference,
              });
            }
          }
        }

        // 3) Vencimentos próximos
        if (table.expiry) {
          const dateStr = String(row[table.expiry.column] ?? '');
          const parsed = parseDate(dateStr);
          if (parsed) {
            const days = Math.ceil((parsed.getTime() - today.getTime()) / MS_PER_DAY);
            const label = table.expiry.label ? `${table.expiry.label}: ` : '';
            if (days >= 0 && days <= table.expiry.days) {
              alerts.push({
                level: 'warning',
                message: `${label}${table.expiry.column} vence em ${days} dia(s) (${dateStr}).`,
                cell: cellAddress(table.key, i, table.expiry.column),
              });
            } else if (days < 0) {
              alerts.push({
                level: 'error',
                message: `${label}data vencida (${dateStr}).`,
                cell: cellAddress(table.key, i, table.expiry.column),
              });
            }
          }
        }

        // 4) Prazos vencidos (ações corretivas)
        if (table.overdue) {
          const dateStr = String(row[table.overdue.column] ?? '');
          const parsed = parseDate(dateStr);
          if (parsed) {
            const doneValues = table.overdue.doneValues ?? ['Concluída', 'Concluido'];
            const done = doneValues.includes(String(row[table.overdue.doneColumn ?? ''] ?? ''));
            if (!done && parsed.getTime() < today.getTime()) {
              alerts.push({
                level: 'error',
                message: table.overdue.label
                  ? `${table.overdue.label}: prazo ${dateStr} vencido e ação não concluída.`
                  : `Prazo (${dateStr}) vencido e ação não concluída.`,
                cell: cellAddress(table.key, i, table.overdue.column),
              });
            }
          }
        }
      }
    }
  }
}

function isConformityOptions(options: string[]): boolean {
  return options.includes('C') && options.includes('NC');
}

/**
 * Converte 'AAAA-MM-DD' em Date local (meia-noite do fuso do servidor).
 * `new Date('AAAA-MM-DD')` parseia como UTC e desloca o dia em fusos
 * negativos (ex.: Brasil), corrompendo prazos e rótulos.
 */
export function parseLocalDate(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value).trim());
  if (!m) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formata uma data como 'AAAA-MM-DD' usando componentes LOCAIS (nunca
 * toISOString — em fusos negativos o UTC desloca o dia após as 21h).
 * Retorna null para datas inválidas.
 */
export function formatLocalDateIso(date: Date): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Soma dias em calendário local (sem deslocamento de fuso) e devolve 'AAAA-MM-DD'. */
export function addDaysSafe(date: Date, days: number): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  const next = new Date(date.getTime());
  next.setDate(next.getDate() + days);
  return formatLocalDateIso(next);
}

/**
 * Formata a hora LOCAL como 'HH:mm' (nunca toISOString — fuso).
 * Retorna null para datas inválidas.
 */
export function formatLocalTimeIso(date: Date): string | null {
  if (!date || Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A coluna é uma medição com limite legal configurável (fixo, parâmetro, referência ou condição)? */
export function hasLimitConfig(column: SheetColumn): boolean {
  return (
    column.min !== undefined ||
    column.max !== undefined ||
    !!column.minParam ||
    !!column.maxParam ||
    !!column.minRef ||
    !!column.maxRef ||
    !!column.limitBy
  );
}

/**
 * Conformidade derivada de medições REAIS: compara os valores digitados
 * nas colunas numéricas com limite configurado contra a regra legal e
 * devolve 'C'/'NC'. Sem medição digitada (ou sem limite resolvível)
 * retorna null — nunca inventa julgamento.
 */
export function deriveConformityStatus(
  template: SheetTemplate,
  tableKey: string,
  rowIndex: number,
  content: SheetContent,
): 'C' | 'NC' | null {
  const table = findTable(template, tableKey);
  const data = table ? content.tables[tableKey] : undefined;
  if (!table || !data || rowIndex < 0 || rowIndex >= data.rows.length) return null;
  if (!table.columns.some((c) => c.options && isConformityOptions(c.options))) return null;

  const row = data.rows[rowIndex];
  let anyFilled = false;
  for (const col of table.columns) {
    if (col.type !== 'number' && col.type !== 'integer') continue;
    const value = toNumber(row[col.key]);
    if (value === null) continue;
    const limit = resolveLimit(template, col, row, content.fields);
    if (!limit) continue;
    anyFilled = true;
    const belowMin = limit.min !== null && limit.min !== undefined && value < limit.min;
    const aboveMax = limit.max !== null && limit.max !== undefined && value > limit.max;
    if (belowMin || aboveMax) return 'NC';
  }
  return anyFilled ? 'C' : null;
}

function parseDate(value: string): Date | null {
  if (!value) return null;
  const d = parseLocalDate(value) ?? new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// ---------------------------------------------------------------------------
// Progresso e conformidade
// ---------------------------------------------------------------------------

function computeCompleteness(template: SheetTemplate, content: SheetContent) {
  let filled = 0;
  let total = 0;

  const isFilled = (v: CellValue) => v !== null && v !== undefined && v !== '';

  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      if (!field.required || field.readonly || field.type === 'calculated') continue;
      total++;
      if (isFilled(content.fields[field.key])) filled++;
    }
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;
      for (const row of data.rows) {
        for (const col of table.columns) {
          if (!col.required || col.readonly || col.type === 'calculated') continue;
          total++;
          if (isFilled(row[col.key])) filled++;
        }
      }
    }
  }

  return { filled, total };
}

function computeConformity(template: SheetTemplate, content: SheetContent) {
  let conform = 0;
  let total = 0;

  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;
      const col = table.columns.find((c) => c.options && isConformityOptions(c.options));
      if (!col) continue;
      for (const row of data.rows) {
        const v = row[col.key];
        if (v === 'C') { conform++; total++; }
        else if (v === 'NC') { total++; }
      }
    }
  }

  return { conform, total };
}

function countNonConformities(template: SheetTemplate, content: SheetContent): number {
  let count = 0;
  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;
      for (const row of data.rows) {
        for (const col of table.columns) {
          if (col.options && isConformityOptions(col.options) && row[col.key] === 'NC') {
            count++;
          }
        }
      }
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Validação de atualizações de células (regra de servidor)
// ---------------------------------------------------------------------------

export interface CellUpdateError {
  address: string;
  message: string;
}

export function validateCellUpdate(
  template: SheetTemplate,
  content: SheetContent,
  address: string,
  value: CellValue,
): { value: CellValue; error?: string } {
  const parsed = parseCellAddress(address);
  if (!parsed) {
    return { value: null, error: 'Endereço de célula inválido.' };
  }

  if (parsed.kind === 'field') {
    const field = findField(template, parsed.key);
    if (!field) {
      return { value: null, error: `Campo desconhecido: ${parsed.key}.` };
    }
    if (field.readonly || field.type === 'calculated') {
      return { value: null, error: `O campo "${field.label}" é protegido e não pode ser editado.` };
    }
    const result = coerceValue(field, value);
    return { value: result.value, error: result.error };
  }

  // Célula de tabela
  const table = findTable(template, parsed.table);
  if (!table) {
    return { value: null, error: `Tabela desconhecida: ${parsed.table}.` };
  }
  const data = content.tables[parsed.table];
  if (!data || parsed.row < 0 || parsed.row >= data.rows.length) {
    return { value: null, error: `Linha ${parsed.row} não existe na tabela "${parsed.table}".` };
  }
  const column = table.columns.find((c) => c.key === parsed.col);
  if (!column) {
    return { value: null, error: `Coluna desconhecida: ${parsed.col}.` };
  }
  if (column.readonly || column.type === 'calculated') {
    return { value: null, error: `A coluna "${column.label}" é protegida e não pode ser editada.` };
  }
  return coerceValue(column, value);
}

function coerceValue(
  def: { type: string; label: string; options?: string[]; min?: number; max?: number },
  value: CellValue,
): { value: CellValue; error?: string } {
  // null/''/undefined → limpa a célula
  if (value === null || value === undefined || value === '') {
    return { value: null };
  }

  switch (def.type) {
    case 'text':
    case 'signature': {
      const text = String(value).trim();
      if (text.length > MAX_TEXT_LENGTH) {
        return { value: null, error: `Texto de "${def.label}" excede ${MAX_TEXT_LENGTH} caracteres.` };
      }
      return { value: text };
    }
    case 'number':
    case 'integer': {
      const n = typeof value === 'number' ? value : Number(String(value).trim().replace(',', '.'));
      if (!Number.isFinite(n)) {
        return { value: null, error: `"${def.label}" deve ser um número válido.` };
      }
      const final = def.type === 'integer' ? Math.round(n) : n;
      if (def.min !== undefined && final < def.min) {
        return { value: null, error: `"${def.label}" deve ser ≥ ${def.min}.` };
      }
      if (def.max !== undefined && final > def.max) {
        return { value: null, error: `"${def.label}" deve ser ≤ ${def.max}.` };
      }
      return { value: final };
    }
    case 'date': {
      const str = String(value).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        return { value: null, error: `"${def.label}" deve estar no formato AAAA-MM-DD.` };
      }
      const d = new Date(`${str}T00:00:00Z`);
      if (Number.isNaN(d.getTime())) {
        return { value: null, error: `"${def.label}" contém uma data inválida.` };
      }
      return { value: str };
    }
    case 'time': {
      const str = String(value).trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(str)) {
        return { value: null, error: `"${def.label}" deve estar no formato HH:mm.` };
      }
      return { value: str };
    }
    case 'select': {
      const str = String(value).trim();
      if (!def.options || def.options.length === 0) {
        return { value: str };
      }
      if (!def.options.includes(str)) {
        return {
          value: null,
          error: `"${def.label}": valor inválido. Opções: ${def.options.join(', ')}.`,
        };
      }
      return { value: str };
    }
    case 'check': {
      if (typeof value === 'boolean') return { value };
      if (value === 'true' || value === 'false') return { value: value === 'true' };
      if (value === 'C' || value === 'NC') return { value }; // status usam select, não check
      return { value: null, error: `"${def.label}" deve ser verdadeiro ou falso.` };
    }
    default:
      return { value: String(value) };
  }
}

// ---------------------------------------------------------------------------
// Preenchimento automático (um clique — só células vazias, nada inventado)
// ---------------------------------------------------------------------------

export interface AutofillEntry {
  address: string;
  value: CellValue;
}

export interface AutofillOptions {
  /** Data do período da planilha (usa a data atual se ausente). */
  referenceDate?: Date;
  /** Data final do período (usada por anotações 'dateEnd'). */
  referenceEndAt?: Date;
  /** Nome do responsável pelo preenchimento (identificação). */
  responsibleName?: string;
}

function isAutofillEmpty(value: CellValue | undefined): boolean {
  return value === null || value === undefined || value === '';
}

/**
 * Calcula o que o botão "Preencher automaticamente" pode preencher:
 *  - 'date' → data do período (local, AAAA-MM-DD);
 *  - 'dateEnd' → data final do período (referenceEndAt), quando informada;
 *  - 'responsible' → nome do responsável;
 *  - { type:'limit', from } → limite fixado em norma da coluna `from`
 *    (value = max ?? min; sem resolução → entrada honestamente omitida).
 * Regras invioláveis: apenas células vazias, nunca readonly/calculated,
 * nunca medições operacionais, validade, prazos, hora ou assinatura
 * (esses campos simplesmente não têm anotação nos modelos).
 */
export function computeAutofill(
  template: SheetTemplate,
  content: SheetContent,
  opts: AutofillOptions = {},
): AutofillEntry[] {
  const entries: AutofillEntry[] = [];
  const refDate = formatLocalDateIso(opts.referenceDate ?? new Date());
  const refEndDate = opts.referenceEndAt ? formatLocalDateIso(opts.referenceEndAt) : null;
  const responsible = opts.responsibleName?.trim();

  // ── Campos de seção ──────────────────────────────────────────────
  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      if (!field.autofill || field.readonly || field.type === 'calculated') continue;
      if (!isAutofillEmpty(content.fields[field.key])) continue;

      if (field.autofill === 'date') {
        if (field.type !== 'date' || !refDate) continue;
        entries.push({ address: fieldAddress(field.key), value: refDate });
      } else if (field.autofill === 'dateEnd') {
        if (field.type !== 'date' || !refEndDate) continue;
        entries.push({ address: fieldAddress(field.key), value: refEndDate });
      } else if (field.autofill === 'responsible') {
        if (field.type !== 'text' || !responsible) continue;
        entries.push({ address: fieldAddress(field.key), value: responsible });
      }
      // 'limit' só faz sentido em colunas de tabela (depende da linha)
    }

    // ── Tabelas (todas as linhas existentes, incluindo addRows) ────
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;

      const autofillColumns = table.columns.filter((c) => c.autofill);
      if (autofillColumns.length === 0) continue;

      for (let i = 0; i < data.rows.length; i++) {
        const row = data.rows[i];
        for (const col of autofillColumns) {
          if (col.readonly || col.type === 'calculated') continue;
          if (!isAutofillEmpty(row[col.key])) continue;

          const ann = col.autofill!;
          if (ann === 'date') {
            if (col.type !== 'date' || !refDate) continue;
            entries.push({ address: cellAddress(table.key, i, col.key), value: refDate });
          } else if (ann === 'dateEnd') {
            if (col.type !== 'date' || !refEndDate) continue;
            entries.push({ address: cellAddress(table.key, i, col.key), value: refEndDate });
          } else if (ann === 'responsible') {
            if (col.type !== 'text' || !responsible) continue;
            entries.push({ address: cellAddress(table.key, i, col.key), value: responsible });
          } else {
            // { type: 'limit', from }
            if (col.type !== 'number' && col.type !== 'integer') continue;
            if (ann.from === col.key) continue;
            const source = table.columns.find((c) => c.key === ann.from);
            if (!source) continue;
            const limit = resolveLimit(template, source, row, content.fields);
            if (!limit) continue;
            const value = limit.max ?? limit.min ?? null;
            if (value === null || value === undefined) continue;
            entries.push({ address: cellAddress(table.key, i, col.key), value });
          }
        }
      }
    }
  }

  return entries;
}

/**
 * Preenchimento a partir da linha anterior (fill-down): copia valores
 * reais já digitados para as células VAZIAS das linhas seguintes da mesma
 * tabela. Em cascata: a linha anterior é usada como fonte DEPOIS de
 * receber as cópias, então os valores da linha 0 se propagam até a
 * última linha. O usuário é o autor de cada valor copiado — o sistema
 * não inventa nada. Colunas readonly/calculated/signature nunca são copiadas.
 */
export function computeFillDown(
  template: SheetTemplate,
  tableKey: string,
  content: SheetContent,
): AutofillEntry[] {
  const table = findTable(template, tableKey);
  const data = table ? content.tables[tableKey] : undefined;
  if (!table || !data || data.rows.length < 2) return [];

  const entries: AutofillEntry[] = [];
  // Cópia de trabalho: só a fonte (linha anterior) é mutada localmente;
  // o conteúdo original nunca é tocado — a aplicação é do chamador.
  const working = data.rows.map((row) => ({ ...row }));
  for (let rowIndex = 1; rowIndex < working.length; rowIndex++) {
    const current = working[rowIndex];
    const previous = working[rowIndex - 1];
    for (const column of table.columns) {
      if (column.readonly || column.type === 'calculated' || column.type === 'signature') continue;
      if (!isAutofillEmpty(current[column.key])) continue;
      const value = previous[column.key];
      if (isAutofillEmpty(value)) continue;
      entries.push({ address: cellAddress(tableKey, rowIndex, column.key), value });
      current[column.key] = value;
    }
  }
  return entries;
}

// ---------------------------------------------------------------------------
// Preenchimento demonstrativo (SIMULAÇÃO — nunca usar como registro real)
// ---------------------------------------------------------------------------

/**
 * PRNG determinístico (mulberry32) — os valores simulados são reprodutíveis
 * para os mesmos insumos (empresa/modelo/período), sem depender de Math.random.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Arredonda para 1 casa decimal (formato típico de leitura de termômetro). */
function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Gera valores SIMULADOS para as células de medição ainda vazias do modelo,
 * respeitando os limites legais configurados: ~85% dos valores ficam
 * dentro do limite e ~15% fora (NC), para demonstrar a classificação.
 * Também preenche as colunas de data do período (autofill date/dateEnd):
 * a data final usa o período configurado ou, na falta dele, o dia seguinte
 * à data de referência (simulação, nunca um registro real).
 * O resultado é determinístico (mesma planilha + mesmo período = mesmos
 * valores). NUNCA sobrescreve células preenchidas e nunca toca células
 * readonly/calculated. Este preenchimento só deve ser usado quando o
 * usuário pedir explicitamente um exemplo demonstrativo — o documento
 * recebe a marca visível de SIMULAÇÃO (campo `demo` da planilha e
 * avisos nas exportações).
 */
export function computeDemoFill(
  template: SheetTemplate,
  content: SheetContent,
  opts: { referenceDate?: Date; referenceEndAt?: Date } = {},
): AutofillEntry[] {
  const entries: AutofillEntry[] = [];
  const dateKey = formatLocalDateIso(opts.referenceDate ?? new Date()) ?? 'demo';
  const endDate = opts.referenceEndAt
    ? formatLocalDateIso(opts.referenceEndAt)
    : addDaysSafe(opts.referenceDate ?? new Date(), 1);

  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;

      const measurementColumns = table.columns.filter(
        (c) =>
          (c.type === 'number' || c.type === 'integer') &&
          !c.readonly &&
          hasLimitConfig(c),
      );
      const dateColumns = table.columns.filter(
        (c) =>
          c.type === 'date' &&
          !c.readonly &&
          (c.autofill === 'date' || c.autofill === 'dateEnd'),
      );
      if (measurementColumns.length === 0 && dateColumns.length === 0) continue;

      for (let i = 0; i < data.rows.length; i++) {
        const row = data.rows[i];

        // Datas do período (1º e 2º controle etc.) — simulação
        for (const col of dateColumns) {
          if (!isAutofillEmpty(row[col.key])) continue; // nunca sobrescreve
          if (col.autofill === 'dateEnd' && !endDate) continue; // sem data final derivável
          entries.push({
            address: cellAddress(table.key, i, col.key),
            value: col.autofill === 'date' ? dateKey : endDate,
          });
        }

        for (const col of measurementColumns) {
          if (!isAutofillEmpty(row[col.key])) continue; // nunca sobrescreve
          const limit = resolveLimit(template, col, row, content.fields);
          if (!limit) continue;

          const rnd = mulberry32(hashSeed(`${template.id}|${table.key}|${i}|${col.key}|${dateKey}`));
          const conforming = rnd() < 0.85;
          const spread = rnd();

          let value: number;
          if (limit.min !== null && limit.min !== undefined) {
            // Limite inferior (ex.: conservação a quente ≥ 60°C)
            value = conforming ? limit.min + 0.2 + spread * 2.8 : limit.min - 0.5 - spread * 3;
          } else if (limit.max !== null && limit.max !== undefined) {
            // Limite superior (ex.: refrigeração ≤ 5°C, congelados ≤ -18°C)
            value = conforming ? limit.max - 0.2 - spread * 2.8 : limit.max + 0.5 + spread * 3;
          } else {
            continue;
          }

          entries.push({ address: cellAddress(table.key, i, col.key), value: round1(value) });
        }
      }
    }
  }

  return entries;
}

// ---------------------------------------------------------------------------
// Classificação, pendências e aplicação tolerante
// ---------------------------------------------------------------------------

/**
 * Orientação padrão registrada na coluna "ação corretiva" quando uma
 * medição real viola o limite (NC). É uma INSTRUÇÃO para o responsável —
 * nunca afirma que a correção foi executada (isso é registrado por quem
 * executou, com a temperatura após a correção).
 */
export const DEFAULT_CORRECTIVE_GUIDANCE =
  'Segregar o produto, avaliar sua segurança, comunicar o responsável e ' +
  'registrar aqui a ação executada e a temperatura após a correção.';

function correctiveGuidanceFor(table: SheetTable): { col: SheetColumn; text: string } | null {
  const col = table.columns.find(
    (c) => c.key === 'acao_corretiva' && c.type === 'text' && !c.readonly,
  );
  return col ? { col, text: DEFAULT_CORRECTIVE_GUIDANCE } : null;
}

/**
 * Classificação automática SEM bloquear nada: para linhas com medição
 * REAL já digitada, preenche o Status vazio com C/NC derivado contra o
 * limite legal. Quando deriva NC, também preenche a "ação corretiva"
 * vazia com a orientação padrão (instrução, não registro de correção).
 * Sem medição real ou sem limite resolvível → nada é preenchido (fica
 * pendente, relatado por computePending). Nunca sobrescreve.
 */
export function computeClassification(
  template: SheetTemplate,
  content: SheetContent,
): AutofillEntry[] {
  const entries: AutofillEntry[] = [];
  for (const section of template.sections) {
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;
      const statusCol = table.columns.find(
        (c) => c.options && isConformityOptions(c.options) && !c.readonly && c.type !== 'calculated',
      );
      if (!statusCol) continue;
      const guidance = correctiveGuidanceFor(table);
      for (let i = 0; i < data.rows.length; i++) {
        const row = data.rows[i];
        if (!isAutofillEmpty(row[statusCol.key])) continue; // nunca sobrescreve
        const status = deriveConformityStatus(template, table.key, i, content);
        if (!status) continue; // sem medição real ou limite indeterminado → pendente
        entries.push({ address: cellAddress(table.key, i, statusCol.key), value: status });
        if (status === 'NC' && guidance && isAutofillEmpty(row[guidance.col.key])) {
          entries.push({
            address: cellAddress(table.key, i, guidance.col.key),
            value: guidance.text,
          });
        }
      }
    }
  }
  return entries;
}

/** Célula obrigatória ainda vazia, com o motivo da pendência. */
export interface PendingEntry {
  address: string;
  reason: string;
}

function isMeasurementType(type: string): boolean {
  return type === 'number' || type === 'integer' || type === 'time';
}

/**
 * Lista as células obrigatórias que continuam vazias após o preenchimento
 * automático, com o motivo: "PENDENTE DE MEDIÇÃO" (medição real que só o
 * usuário pode digitar), "PENDENTE DE VALIDAÇÃO" (status sem limite
 * determinável) ou "A PREENCHER". É o inventário honesto do que falta —
 * nunca transforma pendência em conformidade fictícia.
 */
export function computePending(
  template: SheetTemplate,
  content: SheetContent,
): PendingEntry[] {
  const pending: PendingEntry[] = [];
  const isFilled = (v: CellValue | undefined) => !isAutofillEmpty(v);

  for (const section of template.sections) {
    for (const field of section.fields ?? []) {
      if (!field.required || field.readonly || field.type === 'calculated') continue;
      if (isFilled(content.fields[field.key])) continue;
      const reason = isMeasurementType(field.type)
        ? 'PENDENTE DE MEDIÇÃO'
        : 'A PREENCHER';
      pending.push({ address: fieldAddress(field.key), reason });
    }
    for (const table of section.tables ?? []) {
      const data = content.tables[table.key];
      if (!data) continue;
      const statusCol = table.columns.find((c) => c.options && isConformityOptions(c.options));
      for (let i = 0; i < data.rows.length; i++) {
        const row = data.rows[i];
        const hasMeasurement = table.columns.some(
          (c) =>
            (c.type === 'number' || c.type === 'integer') &&
            hasLimitConfig(c) &&
            isFilled(row[c.key]),
        );
        for (const col of table.columns) {
          if (!col.required || col.readonly || col.type === 'calculated' || col.type === 'signature') continue;
          if (isFilled(row[col.key])) continue;
          const reason =
            statusCol && col.key === statusCol.key
              ? hasMeasurement
                ? 'PENDENTE DE VALIDAÇÃO'
                : 'PENDENTE DE MEDIÇÃO'
              : isMeasurementType(col.type)
                ? 'PENDENTE DE MEDIÇÃO'
                : 'A PREENCHER';
          pending.push({ address: cellAddress(table.key, i, col.key), reason });
        }
      }
    }
  }
  return pending;
}

/** Entradas de autofill aplicadas com sucesso e as ignoradas (com motivo). */
export interface AppliedAutofillResult {
  content: SheetContent;
  applied: { address: string; value: unknown }[];
  skipped: { address: string; reason: string }[];
}

/**
 * Aplica entradas de autofill de forma TOLERANTE: valida cada entrada
 * individualmente, aplica as válidas e IGNORA as inválidas (registrando o
 * motivo). Um erro em uma linha nunca impede o processamento das demais.
 */
export function applyAutofillEntries(
  template: SheetTemplate,
  content: SheetContent,
  entries: AutofillEntry[],
): AppliedAutofillResult {
  const applied: { address: string; value: unknown }[] = [];
  const skipped: { address: string; reason: string }[] = [];
  for (const entry of entries) {
    const result = validateCellUpdate(template, content, entry.address, entry.value);
    if (result.error) {
      skipped.push({ address: entry.address, reason: result.error });
      continue;
    }
    applied.push({ address: entry.address, value: result.value });
  }

  const next = cloneContent(content);
  for (const update of applied) {
    const parsed = parseCellAddress(update.address);
    if (!parsed) continue; // impossível: validado acima
    if (parsed.kind === 'field') {
      next.fields[parsed.key] = update.value as any;
    } else {
      next.tables[parsed.table].rows[parsed.row][parsed.col] = update.value as any;
    }
  }
  return { content: next, applied, skipped };
}

// ---------------------------------------------------------------------------
// Linhas de tabela
// ---------------------------------------------------------------------------

export function validateAddRows(
  template: SheetTemplate,
  tableKey: string,
  count: number,
): { error?: string } {
  const table = findTable(template, tableKey);
  if (!table) return { error: `Tabela desconhecida: ${tableKey}.` };
  if (!table.addRows) return { error: `A tabela "${table.title}" não permite adicionar linhas.` };
  if (!Number.isInteger(count) || count < 1 || count > 100) {
    return { error: 'Quantidade de linhas inválida (1 a 100).' };
  }
  return {};
}

export function addRows(content: SheetContent, template: SheetTemplate, tableKey: string, count: number): SheetContent {
  const table = findTable(template, tableKey)!;
  const data = content.tables[tableKey];
  for (let n = 0; n < count; n++) {
    const row: Record<string, CellValue> = {};
    for (const col of table.columns) {
      row[col.key] = col.defaultValue !== undefined && col.type !== 'calculated' ? col.defaultValue : null;
    }
    data.rows.push(row);
  }
  return content;
}

export function validateRemoveRow(
  template: SheetTemplate,
  content: SheetContent,
  tableKey: string,
  rowIndex: number,
): { error?: string } {
  const table = findTable(template, tableKey);
  if (!table) return { error: `Tabela desconhecida: ${tableKey}.` };
  if (!table.addRows) return { error: `A tabela "${table.title}" não permite remover linhas.` };
  const data = content.tables[tableKey];
  if (!data || rowIndex < 0 || rowIndex >= data.rows.length) {
    return { error: `Linha ${rowIndex} não existe na tabela "${tableKey}".` };
  }
  const min = table.minRows ?? 0;
  if (data.rows.length <= min) {
    return { error: `A tabela "${table.title}" exige no mínimo ${min} linha(s).` };
  }
  return {};
}

export function removeRow(content: SheetContent, tableKey: string, rowIndex: number): SheetContent {
  content.tables[tableKey].rows.splice(rowIndex, 1);
  return content;
}

// ---------------------------------------------------------------------------
// Helpers de estrutura
// ---------------------------------------------------------------------------

export function findField(template: SheetTemplate, key: string): SheetField | null {
  for (const section of template.sections) {
    const field = (section.fields ?? []).find((f) => f.key === key);
    if (field) return field;
  }
  return null;
}

export function findTable(template: SheetTemplate, key: string): SheetTable | null {
  for (const section of template.sections) {
    const table = (section.tables ?? []).find((t) => t.key === key);
    if (table) return table;
  }
  return null;
}

export function findTableColumn(template: SheetTemplate, tableKey: string, colKey: string): SheetColumn | null {
  const table = findTable(template, tableKey);
  return table?.columns.find((c) => c.key === colKey) ?? null;
}

export function cloneContent(content: SheetContent): SheetContent {
  return {
    fields: { ...content.fields },
    tables: Object.fromEntries(
      Object.entries(content.tables).map(([key, table]) => [
        key,
        { rows: table.rows.map((row) => ({ ...row })) },
      ]),
    ),
  };
}

export { fieldAddress, cellAddress };
