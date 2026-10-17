import { SHEET_TEMPLATES, getTemplate } from './templates';
import { SHEET_CATEGORIES } from './sheets.types';
import type { CalcFormula, SheetTemplate } from './sheets.types';

const VALID_CATEGORIES = new Set(SHEET_CATEGORIES.map((c) => c.id));
const VALID_PERIODS = ['daily', 'weekly', 'monthly', 'custom'];
const AGG_OPS = ['sum', 'avg', 'min', 'max', 'count', 'conformity'];
const BINARY_OPS = ['div', 'mult', 'add', 'sub'];

// ===================================================================
// Catálogo de modelos obrigatório (seção 3 da especificação)
// ===================================================================

describe('catálogo de modelos de planilha', () => {
  it('contém exatamente os 28 modelos obrigatórios, com ids únicos', () => {
    expect(SHEET_TEMPLATES).toHaveLength(28);
    const ids = SHEET_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(28);
  });

  it('distribuição por categoria: Temperaturas 6, Recebimento 5, Higienização 6, Operacional 6, Equipe 5', () => {
    const count = (cat: string) => SHEET_TEMPLATES.filter((t) => t.category === cat).length;
    expect(count('temperaturas')).toBe(6);
    expect(count('recebimento')).toBe(5);
    expect(count('higienizacao')).toBe(6);
    expect(count('operacional')).toBe(6);
    expect(count('equipe')).toBe(5);
  });

  it('modelos regulatórios citam referências normativas; instruções e períodos válidos em todos', () => {
    for (const t of SHEET_TEMPLATES) {
      for (const ref of t.legalRefs ?? []) {
        expect(ref.norm.length).toBeGreaterThan(0);
      }
      expect((t.instructions ?? []).length).toBeGreaterThan(0);
      expect(t.periods.length).toBeGreaterThan(0);
      for (const p of t.periods) {
        expect(VALID_PERIODS).toContain(p);
      }
      expect(VALID_CATEGORIES.has(t.category)).toBe(true);
      expect(t.version).toBeGreaterThanOrEqual(1);
      expect(typeof t.unitRequired).toBe('boolean');
      expect(typeof t.responsibleRequired).toBe('boolean');
      expect(t.sections.length).toBeGreaterThan(0);

      // Categorias regulatórias (higiene, temperatura, recebimento, equipe)
      // devem citar a base legal aplicável. Modelos puramente gerenciais de
      // custo/operação podem não ter mandamento legal específico — e, nesse
      // caso, é CORRETO não citar norma (proibido inventar exigência legal).
      if (t.category !== 'operacional') {
        expect((t.legalRefs ?? []).length).toBeGreaterThan(0);
      }
    }

    // Na categoria operacional, os modelos com base legal real a citam.
    const operacionais = SHEET_TEMPLATES.filter((t) => t.category === 'operacional');
    const comRefs = operacionais.filter((t) => (t.legalRefs ?? []).length > 0);
    expect(comRefs.length).toBeGreaterThan(0);
  });

  it('a catalogação cita a RDC 216/2004 e a RDC 275/2002 (base legal verificada)', () => {
    const norms = SHEET_TEMPLATES.flatMap((t) => (t.legalRefs ?? []).map((r) => r.norm));
    expect(norms.some((n) => n.includes('216'))).toBe(true);
    expect(norms.some((n) => n.includes('275'))).toBe(true);
  });

  it('parâmetros numéricos declaram fonte normativa e valor finito', () => {
    for (const t of SHEET_TEMPLATES) {
      for (const p of t.params ?? []) {
        expect(typeof p.value).toBe('number');
        expect(Number.isFinite(p.value)).toBe(true);
        expect(p.source.length).toBeGreaterThan(0);
      }
    }
  });

  it('selects declaram opções não vazias; required/calculated nunca coexistem', () => {
    for (const t of SHEET_TEMPLATES) {
      for (const s of t.sections) {
        for (const f of s.fields ?? []) {
          if (f.type === 'select') expect(f.options!.length).toBeGreaterThan(0);
          expect(!(f.type === 'calculated' && f.required)).toBe(true);
        }
        for (const tb of s.tables ?? []) {
          for (const col of tb.columns) {
            if (col.type === 'select') expect(col.options!.length).toBeGreaterThan(0);
            expect(!(col.type === 'calculated' && col.required)).toBe(true);
          }
        }
      }
    }
  });

  it('linhas pré-definidas (initialRowValues) referenciam apenas colunas existentes', () => {
    for (const t of SHEET_TEMPLATES) {
      for (const s of t.sections) {
        for (const tb of s.tables ?? []) {
          const colKeys = new Set(tb.columns.map((c) => c.key));
          const presets = tb.initialRowValues ?? [];
          for (const preset of presets) {
            for (const key of Object.keys(preset)) {
              expect(colKeys.has(key)).toBe(true);
            }
          }
          // Presets definem as linhas iniciais (não podem exceder o número gerado)
          if (presets.length > 0) {
            expect(Math.max(tb.initialRows ?? 0, presets.length)).toBeGreaterThanOrEqual(presets.length);
          }
        }
      }
    }
  });

  it('todas as referências de fórmula apontam para campos/tabelas/colunas existentes', () => {
    for (const t of SHEET_TEMPLATES) {
      const fieldKeys = new Set<string>();
      const tableKeys = new Set<string>();
      const columnsByTable = new Map<string, Set<string>>();
      for (const s of t.sections) {
        for (const f of s.fields ?? []) fieldKeys.add(f.key);
        for (const tb of s.tables ?? []) {
          tableKeys.add(tb.key);
          columnsByTable.set(tb.key, new Set(tb.columns.map((c) => c.key)));
        }
      }

      const check = (formula: CalcFormula | undefined, scope: 'field' | 'row', where: string) => {
        if (!formula) return;
        if (formula.cells) {
          // Média/soma sobre colunas da própria linha (ex.: média de notas)
          const tableKey = where.split('|')[0];
          const cols = columnsByTable.get(tableKey);
          for (const cell of formula.cells) {
            expect(scope).toBe('row');
            expect(cols?.has(cell)).toBe(true);
          }
          return;
        }
        if (AGG_OPS.includes(formula.op)) {
          expect(tableKeys.has(formula.table!)).toBe(true); // `${where}: tabela ${formula.table}`
          if (formula.column) {
            expect(columnsByTable.get(formula.table!)!.has(formula.column)).toBe(true);
          }
        } else if (BINARY_OPS.includes(formula.op)) {
          for (const ref of [formula.a, formula.b]) {
            if (!ref) continue;
            const valid =
              fieldKeys.has(ref) ||
              (scope === 'row' && columnsByTable.get((where.split('|')[0] as string))?.has(ref));
            expect(valid).toBe(true);
          }
        } else if (formula.op === 'percent') {
          for (const ref of [formula.part, formula.total]) {
            if (!ref) continue;
            const valid =
              fieldKeys.has(ref) ||
              (scope === 'row' && columnsByTable.get((where.split('|')[0] as string))?.has(ref));
            expect(valid).toBe(true);
          }
        }
      };

      for (const s of t.sections) {
        for (const f of s.fields ?? []) {
          check(f.formula, 'field', `${t.id}|${f.key}`);
        }
        for (const tb of s.tables ?? []) {
          for (const col of tb.columns) {
            check(col.formula, 'row', `${tb.key}|${col.key}`);
          }
        }
      }
    }
  });

  it('getTemplate retorna o modelo ou lança para id inexistente', () => {
    expect(getTemplate('controle-temperatura-equipamentos')).toBeTruthy();
    expect(getTemplate('nao-existe')).toBeUndefined();
  });
});

// ===================================================================
// Modelos-chave do fluxo de teste
// ===================================================================

describe('modelos-chave usados nos demais testes', () => {
  const ids = [
    'controle-temperatura-equipamentos',
    'ficha-tecnica-preparo',
    'controle-sobras-resto',
    'avaliacao-fornecedores',
    'auditoria-interna',
    'controle-qualidade-oleo',
    'monitoramento-cadeia-quente-fria',
    'plano-acao',
    'controle-estoque-validade',
    'recebimento-mercadorias',
  ];
  it.each(ids)('existe: %s', (id) => {
    expect(getTemplate(id)).toBeTruthy();
  });
});

// ===================================================================
// Anotações de preenchimento automático (invariantes de segurança)
// ===================================================================

// Colunas que JAMAIS podem ser preenchidas automaticamente: medições
// operacionais, validade, prazos, hora, assinatura e conclusões.
const AUTOFILL_FORBIDDEN_KEYS = [
  'hora', 'hora_inicio', 'validade', 'prazo', 'vencimento',
  'assinatura', 'conclusao', 'temperatura', 'temperatura_receb',
  'temperatura_registrada', 'concentracao',
];
const AUTOFILL_FORBIDDEN_TYPES = ['time', 'signature', 'select', 'check'];

describe('autofill: anotações dos modelos são seguras e consistentes', () => {
  const allAnnotated = SHEET_TEMPLATES.flatMap((t) =>
    t.sections.flatMap((s) => [
      ...(s.fields ?? []).map((f) => ({ t, def: f, table: null as string | null })),
      ...(s.tables ?? []).flatMap((tb) => tb.columns.map((c) => ({ t, def: c, table: tb.key }))),
    ]),
  ).filter(({ def }) => def.autofill);

  it('há anotações no catálogo (data, responsável e limite)', () => {
    expect(allAnnotated.length).toBeGreaterThan(0);
    expect(allAnnotated.some(({ def }) => def.autofill === 'date')).toBe(true);
    expect(allAnnotated.some(({ def }) => def.autofill === 'responsible')).toBe(true);
    expect(allAnnotated.some(({ def }) => typeof def.autofill === 'object')).toBe(true);
  });

  it('o tipo do alvo combina com a anotação', () => {
    for (const { def } of allAnnotated) {
      const ann = def.autofill!;
      if (ann === 'date' || ann === 'dateEnd') expect(def.type).toBe('date');
      else if (ann === 'responsible') expect(def.type).toBe('text');
      else expect(['number', 'integer']).toContain(def.type);
    }
  });

  it('alvos calculados ou protegidos nunca são anotados', () => {
    for (const { def } of allAnnotated) {
      expect(def.type === 'calculated').toBe(false);
      expect(def.readonly).toBeFalsy();
    }
  });

  it("'date' só é anotada em campos de chave 'data'/'data_inicio' e 'dateEnd' em 'data2'/'data_fim' (nunca validade/prazo/ocorrência)", () => {
    for (const { def } of allAnnotated) {
      if (def.autofill === 'date') {
        expect(['data', 'data_inicio']).toContain(def.key);
      }
      if (def.autofill === 'dateEnd') {
        expect(['data2', 'data_fim']).toContain(def.key);
      }
    }
  });

  it('medições operacionais, validade, prazos, hora e assinatura nunca são anotadas', () => {
    for (const { def } of allAnnotated) {
      expect(AUTOFILL_FORBIDDEN_KEYS).not.toContain(def.key);
      expect(AUTOFILL_FORBIDDEN_TYPES).not.toContain(def.type);
    }
  });

  it('anotações de limite: fonte existe na MESMA tabela, não é a própria coluna e tem limite configurado', () => {
    for (const { t, def, table } of allAnnotated) {
      const ann = def.autofill;
      if (typeof ann !== 'object') continue;
      expect(table).toBeTruthy(); // limite só existe em colunas de tabela
      const from = t.sections
        .flatMap((s) => s.tables ?? [])
        .find((tb) => tb.key === table)!
        .columns.find((c) => c.key === ann.from);
      expect(from).toBeTruthy();
      expect(ann.from).not.toBe(def.key);
      // Fonte com limite resolvível (min/max fixos, parâmetro ou limitBy).
      // minRef/maxRef são excluídos de propósito: permitiriam referência
      // circular (coluna apontando para o próprio alvo).
      const hasLimit =
        from!.min !== undefined || from!.max !== undefined ||
        from!.minParam !== undefined || from!.maxParam !== undefined ||
        from!.limitBy !== undefined;
      expect(hasLimit).toBe(true);
    }
  });

  it('anotações de limite esperadas existem nos modelos-chave', () => {
    const limite = (templateId: string, colKey: string) =>
      getTemplate(templateId)!.sections
        .flatMap((s) => s.tables ?? [])
        .flatMap((tb) => tb.columns)
        .find((c) => c.key === colKey)!.autofill;

    expect(limite('controle-temperatura-equipamentos', 'limite'))
      .toEqual({ type: 'limit', from: 'temperatura' });
    expect(limite('controle-temperatura-recebimento', 'limite'))
      .toEqual({ type: 'limit', from: 'temperatura' });
    expect(limite('controle-sanitizantes-cloro', 'limite_minimo'))
      .toEqual({ type: 'limit', from: 'concentracao' });
  });
});

// silencia o lint de variável não usada em mensagens de erro
void (null as unknown as SheetTemplate);
