// ===================================================================
// Tipos do módulo de Planilhas Inteligentes (Sheets)
// ===================================================================

export type SheetCellType =
  | 'text'
  | 'number'
  | 'integer'
  | 'date'
  | 'time'
  | 'select'
  | 'check'
  | 'calculated'
  | 'signature';

export type SheetPeriod = 'daily' | 'weekly' | 'monthly' | 'custom';

export type CellValue = string | number | boolean | null;

// ---------------------------------------------------------------------------
// Fórmulas calculadas
// ---------------------------------------------------------------------------

export interface CalcFormula {
  op:
    | 'sum' // soma de coluna (tabela) ou de células
    | 'avg'
    | 'min'
    | 'max'
    | 'percent' // (part / total) * 100
    | 'div' // a / b
    | 'mult' // a * b
    | 'add'
    | 'sub'
    | 'conformity' // % de células "C" em coluna C/NC/NA
    | 'count'; // contagem de células iguais a `match` em coluna
  /** Coluna da tabela para agregação (sum/avg/min/max/conformity). */
  column?: string;
  /** Lista de colunas da mesma linha (avg/sum/min/max). */
  cells?: string[];
  /** Tabela de origem da agregação (default: tabela que contém a célula). */
  table?: string;
  /** Chave da célula (campo da seção ou coluna da mesma linha). */
  part?: string;
  total?: string;
  a?: string;
  b?: string;
  /** Multiplicador aplicado a `a` antes da operação (ex.: kg→g = 1000). */
  factorA?: number;
  /** Valor procurado pelo op 'count'. */
  match?: string;
  decimals?: number;
  /** Se true e algum input estiver vazio/inválido, o resultado é null (sem NaN). */
  strict?: boolean;
}

// ---------------------------------------------------------------------------
// Definições de campos/colunas
// ---------------------------------------------------------------------------

interface SheetFieldBase {
  key: string;
  label: string;
  type: SheetCellType;
  required?: boolean;
  /** Campo protegido: não editável pelo usuário (identidade/cálculo). */
  readonly?: boolean;
  unit?: string;
  min?: number;
  max?: number;
  /** Chaves de parâmetro do modelo usadas como limite (min/max). */
  minParam?: string;
  maxParam?: string;
  /** Coluna da mesma linha cujo valor define o limite aplicável. */
  minRef?: string;
  maxRef?: string;
  /**
   * Limites por condição: o valor da coluna `column` seleciona a regra,
   * cujos min/max são chaves de parâmetro do modelo.
   */
  limitBy?: {
    column: string;
    rules: Record<string, { min?: string; max?: string }>;
  };
  options?: string[];
  placeholder?: string;
  help?: string;
  /** Referência normativa exibida como ajuda. */
  reference?: string;
  defaultValue?: CellValue;
  /**
   * Preenchimento automático (botão "Preencher automaticamente"):
   *  - 'date' — data do período da planilha (somente colunas/campos de data).
   *  - 'dateEnd' — data final do período (referenceEndAt), quando informada.
   *  - 'responsible' — nome do responsável (somente texto livre).
   *  - { type: 'limit'; from } — valor de limite fixado em norma, resolvido
   *    a partir da coluna `from` da MESMA tabela (mesma semântica do resolveLimit).
   * Nunca anotar medições operacionais, validade, prazos, hora ou assinatura.
   */
  autofill?: 'date' | 'dateEnd' | 'responsible' | { type: 'limit'; from: string };
  formula?: CalcFormula;
  /** Largura de exibição (1-12). */
  width?: number;
}

export interface SheetField extends SheetFieldBase {}

export interface SheetColumn extends SheetFieldBase {
  /** Largura em caracteres para exportação (Excel). */
  colWidth?: number;
}

export interface SheetTable {
  key: string;
  title: string;
  instruction?: string;
  columns: SheetColumn[];
  initialRows?: number;
  /**
   * Valores pré-definidos das linhas iniciais (ex.: lista de alimentos do
   * buffet, lista de equipamentos). O número de linhas geradas é o máximo
   * entre initialRows e o comprimento desta lista. Chaves desconhecidas
   * são ignoradas de forma tolerante.
   */
  initialRowValues?: Record<string, CellValue>[];
  /** Permite adicionar/remover linhas. */
  addRows?: boolean;
  minRows?: number;
  rowLabelPrefix?: string;
  /** Alerta de vencimento: data em `column` dentro de `days` dias. */
  expiry?: { column: string; days: number; label?: string };
  /** Alerta de prazo vencido: data em `column` no passado com ação não concluída. */
  overdue?: {
    column: string;
    doneColumn?: string;
    doneValues?: string[];
    label?: string;
  };
  /** Alerta de qualidade: valores em `columns` iguais a `badValues`. */
  qualityCheck?: {
    columns: string[];
    badValues: string[];
    message: string;
    reference?: string;
  };
}

export interface SheetSection {
  key: string;
  title: string;
  instruction?: string;
  fields?: SheetField[];
  tables?: SheetTable[];
}

export interface SheetParam {
  key: string;
  label: string;
  value: number | string;
  unit?: string;
  /** Fonte normativa/técnica do parâmetro. */
  source: string;
  article?: string;
  /** Data de vigência / última atualização do parâmetro. */
  effectiveFrom?: string;
  lastUpdated?: string;
  /** Nota de aplicabilidade (ex.: norma de outro segmento). */
  scopeNote?: string;
}

export interface SheetLegalRef {
  norm: string;
  article?: string;
  note?: string;
}

export interface SheetTemplate {
  id: string;
  name: string;
  description: string;
  category: SheetCategoryId;
  version: number;
  /** Última atualização do modelo (ISO). */
  updatedAt: string;
  periods: SheetPeriod[];
  /** Exige seleção de unidade (cliente) na geração. */
  unitRequired?: boolean;
  /** Exige indicação de responsável pelo preenchimento. */
  responsibleRequired?: boolean;
  params?: SheetParam[];
  instructions?: string[];
  legalRefs?: SheetLegalRef[];
  signature?: { fill: boolean; verify?: boolean };
  /** Orientação da página na exportação em PDF (default: paisagem). */
  pageOrientation?: 'portrait' | 'landscape';
  sections: SheetSection[];
}

// ---------------------------------------------------------------------------
// Categorias
// ---------------------------------------------------------------------------

export const SHEET_CATEGORIES = [
  { id: 'temperaturas', label: 'Temperaturas e Segurança dos Alimentos', icon: 'thermometer' },
  { id: 'recebimento', label: 'Recebimento e Fornecedores', icon: 'truck' },
  { id: 'higienizacao', label: 'Higienização e Boas Práticas', icon: 'sparkles' },
  { id: 'operacional', label: 'Gestão Operacional e Custos de UAN', icon: 'calculator' },
  { id: 'equipe', label: 'Equipe e Conformidade', icon: 'users' },
] as const;

export type SheetCategoryId = (typeof SHEET_CATEGORIES)[number]['id'];

// ---------------------------------------------------------------------------
// Conteúdo do documento (árvore persistida)
// ---------------------------------------------------------------------------

export interface TableData {
  rows: Record<string, CellValue>[];
}

export interface SheetContent {
  fields: Record<string, CellValue>;
  tables: Record<string, TableData>;
}

// ---------------------------------------------------------------------------
// Alertas / meta calculados
// ---------------------------------------------------------------------------

export type SheetAlertLevel = 'info' | 'warning' | 'error';

export interface SheetAlert {
  level: SheetAlertLevel;
  message: string;
  /** Endereço da célula relacionada (ex.: cell:temp_frios:0:temperatura). */
  cell?: string;
  reference?: string;
}

export interface SheetMeta {
  progressPercent: number;
  filledRequired: number;
  totalRequired: number;
  conformityPercent: number | null;
  conformityChecked: number;
  nonConformityCount: number;
  alerts: SheetAlert[];
  evaluatedAt: string;
}

// ---------------------------------------------------------------------------
// Endereçamento de células
// ---------------------------------------------------------------------------

/** Endereço de campo de seção: `field:<key>` */
export function fieldAddress(key: string): string {
  return `field:${key}`;
}

/** Endereço de célula de tabela: `cell:<table>:<row>:<col>` */
export function cellAddress(table: string, row: number, col: string): string {
  return `cell:${table}:${row}:${col}`;
}

export function parseCellAddress(
  address: string,
): { kind: 'field'; key: string } | { kind: 'cell'; table: string; row: number; col: string } | null {
  const parts = address.split(':');
  if (parts.length === 2 && parts[0] === 'field') {
    return { kind: 'field', key: parts[1] };
  }
  if (parts.length === 4 && parts[0] === 'cell') {
    const row = Number(parts[2]);
    if (!Number.isInteger(row) || row < 0) return null;
    return { kind: 'cell', table: parts[1], row, col: parts[3] };
  }
  return null;
}
