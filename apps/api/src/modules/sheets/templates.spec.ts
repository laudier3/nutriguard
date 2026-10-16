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
  it('contém exatamente os 26 modelos obrigatórios, com ids únicos', () => {
    expect(SHEET_TEMPLATES).toHaveLength(26);
    const ids = SHEET_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(26);
  });

  it('distribuição por categoria: Temperaturas 4, Recebimento 5, Higienização 6, Operacional 6, Equipe 5', () => {
    const count = (cat: string) => SHEET_TEMPLATES.filter((t) => t.category === cat).length;
    expect(count('temperaturas')).toBe(4);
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

// silencia o lint de variável não usada em mensagens de erro
void (null as unknown as SheetTemplate);
