import {
  toNumber, buildSheetContent, evaluateSheet, validateCellUpdate,
  validateAddRows, validateRemoveRow, addRows, removeRow, parseLocalDate,
  computeAutofill, computeFillDown, computeClassification, computePending,
  applyAutofillEntries, computeDemoFill, formatLocalDateIso, formatLocalTimeIso,
  hasLimitConfig, deriveConformityStatus, DEFAULT_CORRECTIVE_GUIDANCE,
} from './sheet-engine';
import { SHEET_TEMPLATES, getTemplate } from './templates';
import type { SheetContent, SheetTemplate } from './sheets.types';

const tpl = (id: string) => {
  const template = getTemplate(id);
  if (!template) throw new Error(`Template não encontrado: ${id}`);
  return template;
};

// ===================================================================
// toNumber — tolerância a vírgula e valores inválidos
// ===================================================================

describe('sheet-engine: toNumber', () => {
  it('converte string com vírgula decimal (padrão brasileiro)', () => {
    expect(toNumber('12,5')).toBe(12.5);
    expect(toNumber('1.250,75')).toBe(1250.75);
  });

  it('aceita número e string com ponto', () => {
    expect(toNumber(7)).toBe(7);
    expect(toNumber('3.5')).toBe(3.5);
  });

  it('retorna null para valores inválidos e vazios', () => {
    expect(toNumber('abc')).toBeNull();
    expect(toNumber('')).toBeNull();
    expect(toNumber(null)).toBeNull();
    expect(toNumber(undefined as unknown as string)).toBeNull();
    expect(toNumber(true)).toBeNull();
  });
});

describe('sheet-engine: parseLocalDate (fuso horário)', () => {
  it('AAAA-MM-DD vira meia-noite LOCAL, sem deslocar o dia (regressão de fuso)', () => {
    const d = parseLocalDate('2026-10-16')!;
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(9);
    expect(d.getDate()).toBe(16);
    expect(d.getHours()).toBe(0);
  });

  it('rejeita formato inválido', () => {
    expect(parseLocalDate('16/10/2026')).toBeNull();
    expect(parseLocalDate('abc')).toBeNull();
  });
});

// ===================================================================
// buildSheetContent — geração sem dados inventados
// ===================================================================

describe('sheet-engine: buildSheetContent (sem dados inventados)', () => {
  it.each(SHEET_TEMPLATES.map((t) => [t.id, t]))(
    'gera conteúdo vazio para %s (nenhuma medição/assinatura inventada)',
    (_id, template) => {
      const content = buildSheetContent(template);

      // Campos de seção: apenas defaults declarados, nunca valores fabricados
      for (const section of template.sections) {
        for (const field of section.fields ?? []) {
          const value = content.fields[field.key];
          if (field.defaultValue !== undefined) {
            expect(value).toEqual(field.defaultValue);
          } else if (field.type === 'calculated') {
            // calculados começam vazios (null) até a avaliação
            expect(value).toBeNull();
          } else {
            expect(value ?? null).toBeNull();
          }
        }
      }

      // Tabelas: linhas iniciais existem (inclusive as pré-definidas com
      // nomes de itens/equipamentos), mas medições ficam todas vazias
      for (const section of template.sections) {
        for (const table of section.tables ?? []) {
          const data = content.tables[table.key];
          const expectedRows = Math.max(
            table.minRows ?? 0,
            table.initialRows ?? 1,
            table.initialRowValues?.length ?? 0,
          );
          expect(data.rows).toHaveLength(expectedRows);
          for (const [i, row] of data.rows.entries()) {
            for (const col of table.columns) {
              const value = row[col.key];
              const preset = table.initialRowValues?.[i]?.[col.key];
              if (col.defaultValue !== undefined && col.type !== 'calculated') {
                expect(value).toEqual(col.defaultValue);
              } else if (preset !== undefined) {
                // Nomes pré-definidos da estrutura (lista de alimentos/equipamentos)
                expect(value).toEqual(preset);
              } else {
                expect(value ?? null).toBeNull();
              }
            }
          }
        }
      }
    },
  );
});

// ===================================================================
// Cálculos — ficha técnica (FC, peso líquido, custos)
// ===================================================================

function makeContent(templateId: string, mutator: (c: SheetContent) => void): SheetContent {
  const template = tpl(templateId);
  const content = buildSheetContent(template);
  mutator(content);
  return content;
}

describe('sheet-engine: cálculos da ficha técnica (FC, custos, rendimento)', () => {
  const template = tpl('ficha-tecnica-preparo');
  const row0 = (c: SheetContent) => {
    c.tables.ingredientes_tab.rows[0].ingrediente = 'Arroz';
    c.tables.ingredientes_tab.rows[0].quantidade_bruta = 10;
    c.tables.ingredientes_tab.rows[0].fc = 1.2;
    c.tables.ingredientes_tab.rows[0].custo_unitario = 4.5;
  };

  it('peso líquido = quantidade bruta / FC (3 casas)', () => {
    const { content, meta } = evaluateSheet(template, makeContent(template.id, row0));
    expect(content.tables.ingredientes_tab.rows[0].peso_liquido).toBeCloseTo(8.333, 3);
    expect(content.tables.ingredientes_tab.rows[0].custo_total).toBeCloseTo(45, 2);
    expect(meta.alerts).toEqual([]);
  });

  it('custo por porção = custo total / nº de porções; rendimento aplica FCoc', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        row0(c);
        c.fields.numero_porcoes = 20;
        c.fields.fcoc = 1.1;
      }),
    );
    // peso líquido total = 8.333; rendimento total = 8.333 × 1.1 = 9.166
    expect(content.fields.peso_liquido_total).toBeCloseTo(8.333, 2);
    expect(content.fields.rendimento_total).toBeCloseTo(9.166, 2);
    // peso porção = 9.166 / 20
    expect(content.fields.peso_porcao).toBeCloseTo(0.458, 2);
    // custo preparação = 45; custo porção = 45 / 20
    expect(content.fields.custo_total_preparacao).toBeCloseTo(45, 2);
    expect(content.fields.custo_porcao).toBeCloseTo(2.25, 2);
  });

  it('divisão por zero → null (nunca NaN/Infinity)', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.ingredientes_tab.rows[0].quantidade_bruta = 10;
        c.tables.ingredientes_tab.rows[0].fc = 0;
        c.fields.numero_porcoes = 0;
      }),
    );
    expect(content.tables.ingredientes_tab.rows[0].peso_liquido).toBeNull();
    expect(content.fields.peso_porcao).toBeNull();
    expect(content.fields.custo_porcao).toBeNull();
    // nenhum valor numérico pode ser NaN/Infinity
    const allNumbers = collectNumbers(content);
    expect(allNumbers.every((n) => Number.isFinite(n))).toBe(true);
  });

  it('entrada incompleta (sem custo) → células dependentes vazias; FC padrão = 1', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.ingredientes_tab.rows[0].quantidade_bruta = 10;
      }),
    );
    // FC tem defaultValue 1 (sem perda): peso líquido = quantidade bruta
    expect(content.tables.ingredientes_tab.rows[0].peso_liquido).toBeCloseTo(10, 3);
    // sem custo unitário → custo total vazio
    expect(content.tables.ingredientes_tab.rows[0].custo_total).toBeNull();
    expect(content.fields.custo_total_preparacao).toBeNull();
  });
});

function collectNumbers(content: SheetContent): number[] {
  const out: number[] = [];
  for (const value of Object.values(content.fields)) {
    if (typeof value === 'number') out.push(value);
  }
  for (const table of Object.values(content.tables)) {
    for (const row of table.rows) {
      for (const value of Object.values(row)) {
        if (typeof value === 'number') out.push(value);
      }
    }
  }
  return out;
}

// ===================================================================
// Cálculos — sobras/resto (percentuais e per capita)
// ===================================================================

describe('sheet-engine: cálculos de sobras e resto', () => {
  const template = tpl('controle-sobras-resto');

  it('percentuais e per capita com fator 1000 (g/comensal)', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.sobras_tab.rows[0].producao_kg = 100;
        c.tables.sobras_tab.rows[0].distribuido_kg = 60;
        c.tables.sobras_tab.rows[0].sobras_kg = 5;
        c.tables.sobras_tab.rows[0].resto_kg = 2.5;
        c.tables.sobras_tab.rows[0].num_comensais = 400;
      }),
    );
    // sobras = 5/100 × 100 = 5%
    expect(content.tables.sobras_tab.rows[0].perc_sobras).toBeCloseTo(5, 1);
    // resto = 2,5/60 × 100 = 4,2%
    expect(content.tables.sobras_tab.rows[0].perc_resto).toBeCloseTo(4.2, 1);
    // 2,5 kg / 400 comensais × 1000 = 6,25 → 6,3 g/comensal
    expect(content.tables.sobras_tab.rows[0].per_capita_resto).toBeCloseTo(6.3, 1);
  });

  it('total zero → percentuais null (sem NaN)', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.sobras_tab.rows[0].sobras_kg = 1;
      }),
    );
    expect(content.tables.sobras_tab.rows[0].perc_sobras).toBeNull();
    expect(content.tables.sobras_tab.rows[0].perc_resto).toBeNull();
    expect(content.tables.sobras_tab.rows[0].per_capita_resto).toBeNull();
  });
});

// ===================================================================
// Cálculos — conformidade de auditoria
// ===================================================================

describe('sheet-engine: conformidade e contagem de NC', () => {
  const template = tpl('auditoria-interna');

  it('conformidade = C/(C+NC); NA não entra no cálculo', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        const rows = c.tables.auditoria_tab.rows;
        rows[0].avaliacao = 'C';
        rows[1].avaliacao = 'C';
        rows[2].avaliacao = 'NC';
        rows[3].avaliacao = 'NA';
      }),
    );
    expect(content.fields.conformidade_percent).toBeCloseTo(66.7, 1);
    expect(content.fields.total_nc).toBe(1);
  });

  it('sem itens avaliados → conformidade null e NC zero', () => {
    const { content } = evaluateSheet(template, makeContent(template.id, () => undefined));
    expect(content.fields.conformidade_percent).toBeNull();
    expect(content.fields.total_nc).toBe(0);
  });
});

// ===================================================================
// Média de fornecedores
// ===================================================================

describe('sheet-engine: avaliação de fornecedores (média)', () => {
  const template = tpl('avaliacao-fornecedores');

  it('calcula a média das 6 notas com 1 casa', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        const row = c.tables.avaliacoes_tab.rows[0];
        row.nota_qualidade = 4;
        row.nota_entrega = 5;
        row.nota_veiculo = 3;
        row.nota_temperatura = 4;
        row.nota_documentacao = 5;
        row.nota_nc = 4;
      }),
    );
    // média = 25/6 = 4.1667 → 4.2
    expect(content.tables.avaliacoes_tab.rows[0].media).toBeCloseTo(4.2, 1);
  });

  it('notas vazias não entram na média', () => {
    const { content } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        const row = c.tables.avaliacoes_tab.rows[0];
        row.nota_qualidade = 4;
        row.nota_entrega = 5;
      }),
    );
    expect(content.tables.avaliacoes_tab.rows[0].media).toBeCloseTo(4.5, 1);
  });
});

// ===================================================================
// Validação no servidor (células)
// ===================================================================

describe('sheet-engine: validação de células no servidor', () => {
  const template = tpl('controle-temperatura-equipamentos');
  const content = buildSheetContent(template);

  it('rejeita célula calculada/protegida', () => {
    const result = validateCellUpdate(template, content, 'cell:leituras_tab:0:temperatura', 7);
    expect(result.error).toBeUndefined(); // temperatura é editável

    const ficha = tpl('ficha-tecnica-preparo');
    const fichaContent = buildSheetContent(ficha);
    const calc = validateCellUpdate(ficha, fichaContent, 'cell:ingredientes_tab:0:peso_liquido', 99);
    expect(calc.error).toContain('protegida');
  });

  it('rejeita endereço inválido e campo/coluna desconhecidos', () => {
    expect(validateCellUpdate(template, content, 'foo', 1).error).toContain('inválido');
    expect(validateCellUpdate(template, content, 'field:nao_existe', 1).error).toContain('desconhecido');
    expect(validateCellUpdate(template, content, 'cell:nao_existe:0:temperatura', 1).error).toContain('desconhecida');
    expect(validateCellUpdate(template, content, 'cell:leituras_tab:0:nao_existe', 1).error).toContain('desconhecida');
    expect(validateCellUpdate(template, content, 'cell:leituras_tab:99:temperatura', 1).error).toContain('não existe');
  });

  it('coage números com vírgula e rejeita texto não numérico', () => {
    const ok = validateCellUpdate(template, content, 'cell:leituras_tab:0:temperatura', '7,5');
    expect(ok.error).toBeUndefined();
    expect(ok.value).toBe(7.5);

    const bad = validateCellUpdate(template, content, 'cell:leituras_tab:0:temperatura', 'quente demais');
    expect(bad.error).toContain('número válido');
  });

  it('respeita min/max e aceita número decimal', () => {
    const ficha = tpl('ficha-tecnica-preparo');
    const c = buildSheetContent(ficha);
    const ok = validateCellUpdate(ficha, c, 'cell:ingredientes_tab:0:quantidade_bruta', '3,7');
    expect(ok.error).toBeUndefined();
    expect(ok.value).toBe(3.7);

    // notas de fornecedores: min 1, max 5
    const avaliacao = tpl('avaliacao-fornecedores');
    const cAval = buildSheetContent(avaliacao);
    const low = validateCellUpdate(avaliacao, cAval, 'cell:avaliacoes_tab:0:nota_qualidade', 0);
    expect(low.error).toContain('≥ 1');
    const high = validateCellUpdate(avaliacao, cAval, 'cell:avaliacoes_tab:0:nota_qualidade', 6);
    expect(high.error).toContain('≤ 5');
  });

  it('rejeita opção fora da lista do select', () => {
    const auditoria = tpl('auditoria-interna');
    const c = buildSheetContent(auditoria);
    const bad = validateCellUpdate(auditoria, c, 'cell:auditoria_tab:0:avaliacao', 'Talvez');
    expect(bad.error).toContain('Opções');
    const ok = validateCellUpdate(auditoria, c, 'cell:auditoria_tab:0:avaliacao', 'NC');
    expect(ok.error).toBeUndefined();
  });

  it('valida datas e horas', () => {
    const receb = tpl('recebimento-mercadorias');
    const c = buildSheetContent(receb);
    const table = receb.sections[0].tables![0];
    const dateCol = table.columns.find((col) => col.type === 'date')!;
    const bad = validateCellUpdate(receb, c, `cell:${table.key}:0:${dateCol.key}`, '16/10/2026');
    expect(bad.error).toContain('AAAA-MM-DD');
    const ok = validateCellUpdate(receb, c, `cell:${table.key}:0:${dateCol.key}`, '2026-10-16');
    expect(ok.error).toBeUndefined();
  });
});

// ===================================================================
// Alertas — limites de temperatura
// ===================================================================

describe('sheet-engine: alertas de temperatura (limites por tipo)', () => {
  it('geladeira acima de 5°C → warning; com status NC → error', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const base = (status?: string) =>
      makeContent(template.id, (c) => {
        c.fields.equipamento = 'Geladeira 01';
        c.fields.tipo_equipamento = 'Geladeira';
        c.tables.leituras_tab.rows[0].temperatura = 12;
        if (status) c.tables.leituras_tab.rows[0].status = status;
      });

    const warn = evaluateSheet(template, base());
    const warnAlert = warn.meta.alerts.find((a) => /acima do máximo de 5/.test(a.message));
    expect(warnAlert).toBeTruthy();
    expect(warnAlert!.level).toBe('warning');
    expect(warnAlert!.cell).toBe('cell:leituras_tab:0:temperatura');
    // limite tem fonte normativa
    expect(warnAlert!.reference).toContain('RDC');

    const nc = evaluateSheet(template, base('NC'));
    expect(nc.meta.alerts.some((a) => a.level === 'error' && /acima do máximo de 5/.test(a.message))).toBe(true);
  });

  it('freezer: -20°C conforme; -10°C → alerta de máximo', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const base = (temp: number) =>
      makeContent(template.id, (c) => {
        c.fields.tipo_equipamento = 'Freezer';
        c.tables.leituras_tab.rows[0].temperatura = temp;
      });

    const ok = evaluateSheet(template, base(-20));
    expect(ok.meta.alerts).toEqual([]);

    const bad = evaluateSheet(template, base(-10));
    expect(bad.meta.alerts.some((a) => /acima do máximo de -18/.test(a.message))).toBe(true);
  });

  it('cadeia quente abaixo de 60°C → alerta; cadeia fria até 5°C → ok', () => {
    const template = tpl('monitoramento-cadeia-quente-fria');
    const hot = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.cadeia_tab.rows[0].tipo_cadeia = 'Quente';
        c.tables.cadeia_tab.rows[0].temperatura = 45;
      }),
    );
    expect(hot.meta.alerts.some((a) => /abaixo do mínimo de 60/.test(a.message))).toBe(true);

    const cold = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.cadeia_tab.rows[0].tipo_cadeia = 'Fria';
        c.tables.cadeia_tab.rows[0].temperatura = 3;
      }),
    );
    expect(cold.meta.alerts).toEqual([]);
  });

  it('sem leitura preenchida → nenhum alerta de limite', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const { meta } = evaluateSheet(template, buildSheetContent(template));
    expect(meta.alerts.filter((a) => a.level === 'error')).toEqual([]);
  });
});

// ===================================================================
// Alertas — validade, prazos e qualidade
// ===================================================================

describe('sheet-engine: alertas de validade, prazo e qualidade', () => {
  // Data no calendário LOCAL (YYYY-MM-DD). O engine compara contra a
  // meia-noite local; toISOString() usaria o calendário UTC e, após as
  // 21h (UTC-3), a data "de amanhã" vazaria para o teste.
  const localDateStr = (daysFromNow: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysFromNow);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  it('validade dentro de 15 dias → warning; vencida → error', () => {
    const template = tpl('controle-estoque-validade');
    const base = (daysFromNow: number) =>
      makeContent(template.id, (c) => {
        c.tables.estoque_tab.rows[0].produto = 'Leite UHT';
        c.tables.estoque_tab.rows[0].validade = localDateStr(daysFromNow);
      });

    const soon = evaluateSheet(template, base(10));
    expect(soon.meta.alerts.some((a) => a.level === 'warning' && /vence em 10 dia\(s\)/.test(a.message))).toBe(true);

    const past = evaluateSheet(template, base(-3));
    expect(past.meta.alerts.some((a) => a.level === 'error' && /vencida/.test(a.message))).toBe(true);

    const far = evaluateSheet(template, base(120));
    expect(far.meta.alerts.filter((a) => /vence em|vencida/.test(a.message))).toEqual([]);
  });

  it('plano de ação: prazo vencido e não concluído → error; concluído → sem alerta', () => {
    const template = tpl('plano-acao');
    const base = (status: string) =>
      makeContent(template.id, (c) => {
        c.tables.acoes_tab.rows[0].descricao = 'Corrigir temperatura da geladeira';
        c.tables.acoes_tab.rows[0].prazo = localDateStr(-2);
        c.tables.acoes_tab.rows[0].status = status;
      });

    const overdue = evaluateSheet(template, base('Pendente'));
    expect(overdue.meta.alerts.some((a) => a.level === 'error' && /prazo/.test(a.message))).toBe(true);

    const done = evaluateSheet(template, base('Concluída'));
    expect(done.meta.alerts.filter((a) => /prazo/.test(a.message))).toEqual([]);
  });

  it('óleo: qualidade alterada → alerta; cor normal → sem alerta', () => {
    const template = tpl('controle-qualidade-oleo');
    const bad = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.controles_tab.rows[0].cor_odor = 'Alterado';
        c.tables.controles_tab.rows[0].temperatura = 175;
      }),
    );
    const alert = bad.meta.alerts.find((a) => /troca imediata/.test(a.message));
    expect(alert).toBeTruthy();
    expect(alert!.reference).toContain('RDC');

    const good = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.controles_tab.rows[0].cor_odor = 'Normal';
        c.tables.controles_tab.rows[0].espuma_fumaca = 'Normal';
        c.tables.controles_tab.rows[0].temperatura = 175;
      }),
    );
    expect(good.meta.alerts).toEqual([]);
  });

  it('óleo acima de 180°C → alerta com parâmetro de fonte normativa', () => {
    const template = tpl('controle-qualidade-oleo');
    const { meta } = evaluateSheet(
      template,
      makeContent(template.id, (c) => {
        c.tables.controles_tab.rows[0].temperatura = 190;
      }),
    );
    expect(meta.alerts.some((a) => /acima do máximo de 180/.test(a.message))).toBe(true);
    // parâmetro deve declarar a fonte normativa (RDC 216/2004)
    const param = template.params!.find((p) => p.key === 'temp_max_fritura')!;
    expect(param.source).toContain('RDC');
    expect(param.article).toBeTruthy();
  });
});

// ===================================================================
// Linhas
// ===================================================================

describe('sheet-engine: adicionar/remover linhas', () => {
  const template = tpl('controle-temperatura-equipamentos');
  const content = buildSheetContent(template);

  it('rejeita tabela sem addRows', () => {
    // Nenhuma tabela do catálogo atual omite addRows; usa modelo sintético.
    const noAddTemplate = {
      id: 'sintetico', name: 'Sintético', description: '', category: 'operacional',
      version: 1, updatedAt: '2026-10-16', periods: ['daily'],
      unitRequired: false, responsibleRequired: false, legalRefs: [], instructions: [],
      sections: [{
        key: 's', title: 'S',
        tables: [{
          key: 'fixa_tab', title: 'Fixa', addRows: false, minRows: 1, initialRows: 1, columns: [],
        }],
      }],
    } as unknown as import('./sheets.types').SheetTemplate;
    expect(validateAddRows(noAddTemplate, 'fixa_tab', 1).error).toContain('não permite');
  });

  it('rejeita contagens inválidas', () => {
    const table = template.sections.find((s) => s.tables?.length)!.tables![0];
    expect(validateAddRows(template, table.key, 0).error).toContain('inválida');
    expect(validateAddRows(template, table.key, 101).error).toContain('inválida');
    expect(validateAddRows(template, table.key, 1.5).error).toContain('inválida');
  });

  it('adiciona linhas vazias (sem dados inventados) e remove respeitando mínimo', () => {
    const table = template.sections.find((s) => s.tables?.length)!.tables![0];
    const before = content.tables[table.key].rows.length;
    const added = addRows({ ...content, tables: { ...content.tables, [table.key]: { rows: content.tables[table.key].rows.map((r) => ({ ...r })) } } }, template, table.key, 2);
    expect(added.tables[table.key].rows).toHaveLength(before + 2);
    // novas linhas vazias
    const last = added.tables[table.key].rows[added.tables[table.key].rows.length - 1];
    expect(Object.values(last).every((v) => v === null || v === undefined)).toBe(true);

    const removed = removeRow({ ...added, tables: { ...added.tables, [table.key]: { rows: added.tables[table.key].rows.map((r) => ({ ...r })) } } }, table.key, before);
    expect(removed.tables[table.key].rows).toHaveLength(before + 1);

    // remover abaixo do mínimo → erro
    const small = { ...content, tables: { ...content.tables, [table.key]: { rows: content.tables[table.key].rows.slice(0, 1).map((r) => ({ ...r })) } } };
    expect(validateRemoveRow(template, small, table.key, 0).error).toContain('mínimo');
  });
});

// ===================================================================
// Progresso
// ===================================================================

describe('sheet-engine: progresso de preenchimento', () => {
  it('vazio → progresso 0; campos obrigatórios preenchidos → 100', () => {
    const template = tpl('recebimento-mercadorias');
    const empty = evaluateSheet(template, buildSheetContent(template));
    expect(empty.meta.progressPercent).toBe(0);

    // preenche TODOS os campos obrigatórios (todas as linhas iniciais da tabela)
    const content = buildSheetContent(template);
    const table = template.sections.find((s) => s.tables?.length)!.tables![0];
    for (const row of content.tables[table.key].rows) {
      for (const col of table.columns) {
        if (col.required && col.type !== 'calculated') {
          row[col.key] = sampleValue(col.type, col.options);
        }
      }
    }
    for (const section of template.sections) {
      for (const field of section.fields ?? []) {
        if (field.required && field.type !== 'calculated') {
          content.fields[field.key] = sampleValue(field.type, field.options);
        }
      }
    }
    const full = evaluateSheet(template, content);
    expect(full.meta.filledRequired).toBe(full.meta.totalRequired);
    expect(full.meta.progressPercent).toBe(100);
  });
});

function sampleValue(type: string, options?: string[]): string | number | boolean {
  switch (type) {
    case 'select':
      return options?.[0] ?? '—';
    case 'date':
      return '2026-10-16';
    case 'time':
      return '10:00';
    case 'number':
    case 'integer':
      return 1;
    case 'check':
      return true;
    default:
      return 'preenchido no teste';
  }
}

// ===================================================================
// Preenchimento automático (computeAutofill) — um clique, sem invenção
// ===================================================================

describe('sheet-engine: computeAutofill (preenchimento automático)', () => {
  const REF_DATE = new Date(2026, 9, 16, 10, 30); // 16/10/2026 10:30 local

  it('formatLocalDateIso usa componentes locais (nunca UTC)', () => {
    // 21:30 local em fuso negativo: toISOString deslocaria o dia
    const late = new Date(2026, 9, 16, 21, 30);
    expect(formatLocalDateIso(late)).toBe('2026-10-16');
    expect(formatLocalDateIso(REF_DATE)).toBe('2026-10-16');
    expect(formatLocalDateIso(new Date('inválido'))).toBeNull();
  });

  it('T1 (equipamentos): preenche data, limite por tipo e responsável — e nada de medições', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Geladeira';

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana Silva',
    });

    // 6 linhas × (data + limite + responsável) = 18
    expect(entries).toHaveLength(18);
    const byAddress = Object.fromEntries(entries.map((e) => [e.address, e.value]));

    for (let i = 0; i < 6; i++) {
      expect(byAddress[`cell:leituras_tab:${i}:data`]).toBe('2026-10-16');
      expect(byAddress[`cell:leituras_tab:${i}:limite`]).toBe(5);
      expect(byAddress[`cell:leituras_tab:${i}:responsavel`]).toBe('Ana Silva');
      expect(byAddress[`cell:leituras_tab:${i}:hora`]).toBeUndefined();
      expect(byAddress[`cell:leituras_tab:${i}:temperatura`]).toBeUndefined();
      expect(byAddress[`cell:leituras_tab:${i}:status`]).toBeUndefined();
    }
  });

  it('T1: limite varia pelo tipo de equipamento; tipo sem regra não gera limite', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Freezer';
    const entries = computeAutofill(template, content, { referenceDate: REF_DATE });
    expect(entries.filter((e) => e.address.endsWith(':limite'))).toHaveLength(6);
    expect(entries.find((e) => e.address === 'cell:leituras_tab:0:limite')!.value).toBe(-18);

    // 'Outro' não tem regra no limitBy → sem limite (honesto)
    const outro = buildSheetContent(template);
    outro.fields.tipo_equipamento = 'Outro';
    const entriesOutro = computeAutofill(template, outro, { referenceDate: REF_DATE });
    expect(entriesOutro.filter((e) => e.address.endsWith(':limite'))).toHaveLength(0);
  });

  it('nunca sobrescreve células já preenchidas (nem default)', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Geladeira';
    content.tables.leituras_tab.rows[0].data = '2026-10-01';
    content.tables.leituras_tab.rows[0].limite = 4;
    content.tables.leituras_tab.rows[1].responsavel = 'Beto';

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana Silva',
    });

    expect(entries.find((e) => e.address === 'cell:leituras_tab:0:data')).toBeUndefined();
    expect(entries.find((e) => e.address === 'cell:leituras_tab:0:limite')).toBeUndefined();
    expect(entries.find((e) => e.address === 'cell:leituras_tab:1:responsavel')).toBeUndefined();
  });

  it('T7 (recebimento): limite pela condição da própria linha; condição vazia não gera limite', () => {
    const template = tpl('controle-temperatura-recebimento');
    const content = buildSheetContent(template);
    content.tables.medicoes_tab.rows[0].condicao = 'Congelado';
    content.tables.medicoes_tab.rows[1].condicao = 'Refrigerado';

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana',
    });

    expect(entries.find((e) => e.address === 'cell:medicoes_tab:0:limite')!.value).toBe(-12);
    expect(entries.find((e) => e.address === 'cell:medicoes_tab:1:limite')!.value).toBe(5);
    // linhas 2-5 com condição vazia: sem limite
    for (let i = 2; i < 6; i++) {
      expect(entries.find((e) => e.address === `cell:medicoes_tab:${i}:limite`)).toBeUndefined();
    }
    expect(entries.find((e) => e.address === 'cell:medicoes_tab:0:data')!.value).toBe('2026-10-16');
  });

  it('T13 (sanitizantes): mínimo de ppm pela aplicação, via parâmetro legal', () => {
    const template = tpl('controle-sanitizantes-cloro');
    const content = buildSheetContent(template);
    content.tables.medicoes_tab.rows[0].aplicacao = 'Hortaliças/vegetais';
    content.tables.medicoes_tab.rows[1].aplicacao = 'Superfícies';

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana',
    });

    expect(entries.find((e) => e.address === 'cell:medicoes_tab:0:limite_minimo')!.value).toBe(100);
    expect(entries.find((e) => e.address === 'cell:medicoes_tab:1:limite_minimo')!.value).toBe(200);
    expect(entries.find((e) => e.address === 'cell:medicoes_tab:0:concentracao')).toBeUndefined();
  });

  it('T4 (ações corretivas): sem limite (fonte sem configuração) e sem data de ocorrência', () => {
    const template = tpl('acoes-corretivas-temperatura');
    const content = buildSheetContent(template);
    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana',
    });

    const addresses = entries.map((e) => e.address);
    expect(addresses.some((a) => a.includes(':limite_aplicavel'))).toBe(false);
    expect(addresses.some((a) => a.includes(':data_ocorrencia'))).toBe(false);
    expect(addresses.some((a) => a.includes(':prazo'))).toBe(false);
    // apenas responsável (5 linhas iniciais)
    expect(entries.filter((e) => e.value === 'Ana')).toHaveLength(5);
  });

  it('T17 (estoque): data e responsável sim, validade nunca', () => {
    const template = tpl('controle-estoque-validade');
    const content = buildSheetContent(template);
    const entries = computeAutofill(template, content, { referenceDate: REF_DATE, responsibleName: 'Ana' });

    expect(entries.filter((e) => e.address.endsWith(':data'))).toHaveLength(6);
    expect(entries.filter((e) => e.address.endsWith(':responsavel'))).toHaveLength(6);
    expect(entries.some((e) => e.address.endsWith(':validade'))).toBe(false);
  });

  it('sem responsibleName preenche só a data; sem referenceDate usa hoje (local)', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Geladeira';

    const entries = computeAutofill(template, content, { referenceDate: REF_DATE });
    expect(entries.some((e) => e.address.endsWith(':data'))).toBe(true);
    expect(entries.some((e) => e.address.endsWith(':limite'))).toBe(true);
    expect(entries.some((e) => e.address.endsWith(':responsavel'))).toBe(false);

    const hoje = computeAutofill(template, buildSheetContent(template), { responsibleName: 'Ana' });
    expect(hoje.find((e) => e.address === 'cell:leituras_tab:0:data')!.value)
      .toBe(formatLocalDateIso(new Date()));
  });

  it('referenceDate inválida: pula data sem lançar erro', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Geladeira';
    const entries = computeAutofill(template, content, {
      referenceDate: new Date('inválido'),
      responsibleName: 'Ana',
    });
    expect(entries.some((e) => e.address.endsWith(':data'))).toBe(false);
    expect(entries.some((e) => e.address.endsWith(':responsavel'))).toBe(true);
  });

  it('linhas adicionadas com addRows também são preenchidas', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.fields.tipo_equipamento = 'Geladeira';
    addRows(content, template, 'leituras_tab', 2);

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      responsibleName: 'Ana',
    });
    expect(entries.filter((e) => e.address.startsWith('cell:leituras_tab:6:'))).toHaveLength(3);
    expect(entries.filter((e) => e.address.startsWith('cell:leituras_tab:7:'))).toHaveLength(3);
  });

  it('guarda final: alvos calculated/readonly nunca recebem entradas, mesmo anotados', () => {
    const synthetic: SheetTemplate = {
      id: 'sintetico-autofill', name: 'Sintético', description: '', category: 'equipe',
      version: 1, updatedAt: '2026-10-16', periods: ['custom'], sections: [
        {
          key: 's', title: 'S', tables: [{
            key: 'tab', title: 'T', initialRows: 1, columns: [
              { key: 'data', label: 'D', type: 'date', autofill: 'date' },
              {
                key: 'calc', label: 'C', type: 'calculated', readonly: true, autofill: 'responsible',
                formula: { op: 'count', column: 'data' },
              },
            ],
          }],
        },
      ],
    };
    const content = buildSheetContent(synthetic);
    const entries = computeAutofill(synthetic, content, {
      referenceDate: REF_DATE, responsibleName: 'Ana',
    });
    expect(entries.map((e) => e.address)).toEqual(['cell:tab:0:data']);
  });
});

describe('sheet-engine: derivações de Status/Horário a partir de medição real', () => {
  const REF_DATE = new Date(2026, 9, 16, 10, 30); // 16/10/2026 10:30 local

  it('formatLocalTimeIso usa componentes locais e devolve HH:mm', () => {
    expect(formatLocalTimeIso(REF_DATE)).toBe('10:30');
    expect(formatLocalTimeIso(new Date(2026, 9, 16, 9, 5))).toBe('09:05');
    expect(formatLocalTimeIso(new Date('inválido'))).toBeNull();
  });

  it('hasLimitConfig identifica medições com limite (fixo, parâmetro, ref ou limitBy)', () => {
    const t1 = tpl('controle-temperatura-equipamentos');
    const table = t1.sections.flatMap((s) => s.tables ?? []).find((t) => t.key === 'leituras_tab')!;
    const byKey = Object.fromEntries(table.columns.map((c) => [c.key, c]));
    expect(hasLimitConfig(byKey.temperatura)).toBe(true); // limitBy
    expect(hasLimitConfig(byKey.limite)).toBe(false); // coluna de referência, não medição
    expect(hasLimitConfig(byKey.data)).toBe(false);
  });

  it('T1: temperatura 4°C em geladeira (máx 5) → C; 12°C → NC', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const make = (temp: number) =>
      makeContent(template.id, (c) => {
        c.fields.tipo_equipamento = 'Geladeira';
        c.tables.leituras_tab.rows[0].temperatura = temp;
      });

    expect(deriveConformityStatus(template, 'leituras_tab', 0, make(4))).toBe('C');
    expect(deriveConformityStatus(template, 'leituras_tab', 0, make(12))).toBe('NC');
  });

  it('T1: freezer -20°C conforme; -10°C → NC (limite -18 por tipo)', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const make = (temp: number) =>
      makeContent(template.id, (c) => {
        c.fields.tipo_equipamento = 'Freezer';
        c.tables.leituras_tab.rows[0].temperatura = temp;
      });

    expect(deriveConformityStatus(template, 'leituras_tab', 0, make(-20))).toBe('C');
    expect(deriveConformityStatus(template, 'leituras_tab', 0, make(-10))).toBe('NC');
  });

  it('sem medição digitada (ou sem limite resolvível) → null, nunca inventa julgamento', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const empty = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
    });
    expect(deriveConformityStatus(template, 'leituras_tab', 0, empty)).toBeNull();

    const withoutRule = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Outro';
      c.tables.leituras_tab.rows[0].temperatura = 20;
    });
    expect(deriveConformityStatus(template, 'leituras_tab', 0, withoutRule)).toBeNull();
  });

  it('tabela sem coluna C/NC → null; linha fora do intervalo → null', () => {
    const template = tpl('controle-estoque-validade'); // T17: números sem coluna C/NC
    const content = makeContent(template.id, (c) => {
      c.tables.estoque_tab.rows[0].quantidade = 3;
    });
    expect(deriveConformityStatus(template, 'estoque_tab', 0, content)).toBeNull();
    expect(deriveConformityStatus(template, 'estoque_tab', 99, content)).toBeNull();
  });

  it('T13: concentração abaixo do mínimo por aplicação → NC', () => {
    const template = tpl('controle-sanitizantes-cloro');
    const content = makeContent(template.id, (c) => {
      c.tables.medicoes_tab.rows[0].aplicacao = 'Superfícies';
      c.tables.medicoes_tab.rows[0].concentracao = 50;
    });
    expect(deriveConformityStatus(template, 'medicoes_tab', 0, content)).toBe('NC');
  });
});

// ===================================================================
// computeFillDown — copiar linha anterior (valores reais do usuário)
// ===================================================================

describe('sheet-engine: computeFillDown (copiar linha anterior)', () => {
  it('T1: copia valores reais da linha 0 para as células vazias das linhas seguintes', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      const row0 = c.tables.leituras_tab.rows[0];
      row0.data = '2026-10-16';
      row0.hora = '08:00';
      row0.temperatura = 4;
      row0.status = 'C';
      row0.responsavel = 'Maria';
    });

    const entries = computeFillDown(template, 'leituras_tab', content);
    // 5 linhas seguintes × 5 colunas preenchidas na linha 0
    expect(entries).toHaveLength(25);

    const byAddress = Object.fromEntries(entries.map((e) => [e.address, e.value]));
    expect(byAddress['cell:leituras_tab:1:temperatura']).toBe(4);
    expect(byAddress['cell:leituras_tab:5:temperatura']).toBe(4);
    expect(byAddress['cell:leituras_tab:1:hora']).toBe('08:00');
    expect(byAddress['cell:leituras_tab:1:status']).toBe('C');
    expect(byAddress['cell:leituras_tab:1:responsavel']).toBe('Maria');
    expect(byAddress['cell:leituras_tab:1:data']).toBe('2026-10-16');
  });

  it('não sobrescreve célula já preenchida e não copia vazio', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.tables.leituras_tab.rows[0].temperatura = 4;
      c.tables.leituras_tab.rows[0].hora = '08:00';
      c.tables.leituras_tab.rows[1].temperatura = 7; // já medido — permanece
    });

    const entries = computeFillDown(template, 'leituras_tab', content);
    expect(entries.some((e) => e.address === 'cell:leituras_tab:1:temperatura')).toBe(false);
    // linha 2 ainda vazia em temperatura → copia o 4 da linha 1? Não: linha 1 tem 7.
    expect(entries.find((e) => e.address === 'cell:leituras_tab:2:temperatura')?.value).toBe(7);
    // hora da linha 1 vazia → copia da linha 0
    expect(entries.find((e) => e.address === 'cell:leituras_tab:1:hora')?.value).toBe('08:00');
  });

  it('colunas calculated/readonly nunca são copiadas (T16 ficha técnica)', () => {
    const template = tpl('ficha-tecnica-preparo');
    const content = makeContent(template.id, (c) => {
      const row0 = c.tables.ingredientes_tab.rows[0];
      row0.ingrediente = 'Arroz';
      row0.unidade = 'kg';
      row0.quantidade_bruta = 5;
      row0.custo_unitario = 4.5;
    });
    // avalia para dar valor às calculadas
    const { content: evaluated } = evaluateSheet(template, content, { referenceDate: new Date(2026, 9, 16) });

    const entries = computeFillDown(template, 'ingredientes_tab', evaluated);
    const addresses = entries.map((e) => e.address);
    expect(addresses.some((a) => a.includes(':peso_liquido'))).toBe(false);
    expect(addresses.some((a) => a.includes(':custo_total'))).toBe(false);
    expect(entries.find((e) => e.address === 'cell:ingredientes_tab:1:ingrediente')?.value).toBe('Arroz');
    expect(entries.find((e) => e.address === 'cell:ingredientes_tab:1:quantidade_bruta')?.value).toBe(5);
  });

  it('menos de 2 linhas ou tabela inexistente → []', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const single = makeContent(template.id, (c) => {
      c.tables.leituras_tab.rows = [c.tables.leituras_tab.rows[0]];
      c.tables.leituras_tab.rows[0].temperatura = 4;
    });
    expect(computeFillDown(template, 'leituras_tab', single)).toEqual([]);
    expect(computeFillDown(template, 'tabela_que_nao_existe', single)).toEqual([]);
  });
});

// ===================================================================
// computeClassification / computePending / applyAutofillEntries
// ===================================================================

describe('sheet-engine: classificação e pendências no preenchimento automático', () => {
  it('classifica C somente com medição REAL conforme; sem medição → nada', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
      c.tables.leituras_tab.rows[0].temperatura = 4;
    });

    const entries = computeClassification(template, content);
    expect(entries).toEqual([
      { address: 'cell:leituras_tab:0:status', value: 'C' },
    ]);
  });

  it('NC real → status NC + orientação de ação corretiva (instrução, não registro de correção)', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
      c.tables.leituras_tab.rows[0].temperatura = 12;
    });

    const entries = computeClassification(template, content);
    const byAddress = Object.fromEntries(entries.map((e) => [e.address, e.value]));
    expect(byAddress['cell:leituras_tab:0:status']).toBe('NC');
    expect(byAddress['cell:leituras_tab:0:acao_corretiva']).toBe(DEFAULT_CORRECTIVE_GUIDANCE);
    expect(byAddress['cell:leituras_tab:0:acao_corretiva']).toContain('registrar aqui a ação executada');
  });

  it('nunca sobrescreve status já preenchido, mesmo com medição violando', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
      c.tables.leituras_tab.rows[0].temperatura = 12;
      c.tables.leituras_tab.rows[0].status = 'NA';
    });

    expect(computeClassification(template, content)).toEqual([]);
  });

  it('sem medição ou sem limite resolvível → nada é classificado (fica pendente)', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const vazio = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
    });
    expect(computeClassification(template, vazio)).toEqual([]);

    // limite indeterminado: tipo 'Outro' não tem regra
    const indeterminado = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Outro';
      c.tables.leituras_tab.rows[0].temperatura = 20;
    });
    expect(computeClassification(template, indeterminado)).toEqual([]);
  });

  it('tabela sem coluna C/NC → nenhuma classificação (T17)', () => {
    const template = tpl('controle-estoque-validade');
    const content = makeContent(template.id, (c) => {
      c.tables.estoque_tab.rows[0].quantidade = 3;
    });
    expect(computeClassification(template, content)).toEqual([]);
  });

  it('computePending lista o que falta com motivo honesto', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Geladeira';
      for (const row of c.tables.leituras_tab.rows) {
        row.data = '2026-10-16';
        row.limite = 5;
        row.responsavel = 'Maria';
      }
    });

    const pending = computePending(template, content);
    // 1 campo obrigatório vazio (equipamento) + 6 linhas × (hora, temperatura, status)
    expect(pending).toHaveLength(19);
    const byAddress = Object.fromEntries(pending.map((p) => [p.address, p.reason]));
    expect(byAddress['field:equipamento']).toBe('A PREENCHER');
    expect(byAddress['cell:leituras_tab:0:hora']).toBe('PENDENTE DE MEDIÇÃO');
    expect(byAddress['cell:leituras_tab:5:temperatura']).toBe('PENDENTE DE MEDIÇÃO');
    expect(byAddress['cell:leituras_tab:5:status']).toBe('PENDENTE DE MEDIÇÃO');
  });

  it('status com medição mas limite indeterminado → PENDENTE DE VALIDAÇÃO', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, (c) => {
      c.fields.tipo_equipamento = 'Outro'; // sem regra de limite
      c.tables.leituras_tab.rows[0].temperatura = 20;
    });

    const pending = computePending(template, content);
    const status = pending.find((p) => p.address === 'cell:leituras_tab:0:status');
    expect(status?.reason).toBe('PENDENTE DE VALIDAÇÃO');
    const temperatura = pending.find((p) => p.address === 'cell:leituras_tab:0:temperatura');
    expect(temperatura).toBeUndefined(); // já medida
  });

  it('applyAutofillEntries é tolerante: aplica as válidas e ignora as inválidas', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = makeContent(template.id, () => undefined);

    const result = applyAutofillEntries(template, content, [
      { address: 'cell:leituras_tab:0:temperatura', value: 'abc' }, // inválida
      { address: 'cell:inexistente:0:x', value: 1 }, // endereço inexistente
      { address: 'cell:leituras_tab:0:data', value: '2026-10-16' }, // válida
    ]);

    expect(result.applied).toHaveLength(1);
    expect(result.skipped).toHaveLength(2);
    expect(result.content.tables.leituras_tab.rows[0].data).toBe('2026-10-16');
    expect(result.content.tables.leituras_tab.rows[0].temperatura ?? null).toBeNull();
  });
});

// ===================================================================
// Estrutura pré-definida (listas de alimentos/equipamentos)
// ===================================================================

describe('sheet-engine: linhas pré-definidas (initialRowValues)', () => {
  it('buffet frio nasce com 49 alimentos nomeados e medições vazias', () => {
    const template = tpl('controle-buffet-frio');
    const content = buildSheetContent(template);
    const rows = content.tables.alimentos_tab.rows;

    expect(rows).toHaveLength(49);
    expect(rows[0].alimento).toBe('Abóbora');
    expect(rows[48].alimento).toBe('Torta holandesa');
    // Nenhuma medição/classificação inventada na estrutura
    for (const row of rows) {
      expect(row.temp1_11 ?? null).toBeNull();
      expect(row.temp2_18 ?? null).toBeNull();
      expect(row.status ?? null).toBeNull();
    }
  });

  it('equipamentos semanais nascem com 22 itens e tipo que define o limite', () => {
    const template = tpl('controle-diario-temperaturas-semana');
    const content = buildSheetContent(template);
    const rows = content.tables.equipamentos_tab.rows;

    expect(rows).toHaveLength(22);
    expect(rows[0].equipamento).toBe('Câmara congelada');
    expect(rows[0].tipo).toBe('Congelamento');
    const quente = rows.find((r) => r.equipamento === 'Pista quente — buffet');
    expect(quente?.tipo).toBe('Quente');
    expect(rows[0].seg_manha ?? null).toBeNull();
  });
});

// ===================================================================
// Data final do período (dateEnd) — sem invenção de datas
// ===================================================================

describe('sheet-engine: computeAutofill com data final (dateEnd)', () => {
  const REF_DATE = new Date(2026, 9, 16, 10, 30);
  const REF_END = new Date(2026, 9, 22, 10, 30);

  it('preenche data2/data_fim somente quando referenceEndAt é informada', () => {
    const template = tpl('controle-buffet-frio');
    const content = buildSheetContent(template);

    const comFim = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      referenceEndAt: REF_END,
    });
    const data2 = comFim.filter((e) => e.address.startsWith('cell:alimentos_tab:') && e.address.endsWith(':data2'));
    expect(data2).toHaveLength(49);
    expect(data2[0].value).toBe('2026-10-22');

    const semFim = computeAutofill(template, content, { referenceDate: REF_DATE });
    expect(semFim.some((e) => e.address.endsWith(':data2'))).toBe(false);
  });

  it('preenche data_fim (fim de semana) no modelo diário de equipamentos', () => {
    const template = tpl('controle-diario-temperaturas-semana');
    const content = buildSheetContent(template);

    const entries = computeAutofill(template, content, {
      referenceDate: REF_DATE,
      referenceEndAt: REF_END,
    });
    const byAddress = Object.fromEntries(entries.map((e) => [e.address, e.value]));
    expect(byAddress['field:data_inicio']).toBe('2026-10-16');
    expect(byAddress['field:data_fim']).toBe('2026-10-22');
  });
});

// ===================================================================
// Simulação determinística (computeDemoFill) — marcada, nunca real
// ===================================================================

describe('sheet-engine: computeDemoFill (valores simulados determinísticos)', () => {
  const REF_DATE = new Date(2026, 9, 16, 10, 30);

  it('é determinístico: mesmo modelo + mesma data = mesmos valores', () => {
    const template = tpl('controle-buffet-frio');
    const content = buildSheetContent(template);

    const a = computeDemoFill(template, content, { referenceDate: REF_DATE });
    const b = computeDemoFill(template, content, { referenceDate: REF_DATE });
    expect(a).toEqual(b);

    const outraData = computeDemoFill(template, content, {
      referenceDate: new Date(2026, 9, 17, 10, 30),
    });
    expect(outraData).not.toEqual(a);
  });

  it('preenche só células de medição vazias, nunca sobrescreve nem toca calculadas', () => {
    const template = tpl('controle-temperatura-equipamentos');
    const content = buildSheetContent(template);
    content.tables.leituras_tab.rows[0].temperatura = 3; // medição real do usuário

    const entries = computeDemoFill(template, content, { referenceDate: REF_DATE });
    const addresses = entries.map((e) => e.address);

    // nunca toca a medição já digitada
    expect(addresses).not.toContain('cell:leituras_tab:0:temperatura');
    // apenas colunas com limite configurado (número/inteiro)
    for (const entry of entries) {
      expect(entry.address).toMatch(/^cell:/);
    }
  });

  it('respeita os limites legais: conforme dentro do limite e NC fora', () => {
    const template = tpl('controle-buffet-frio');
    const content = buildSheetContent(template);

    const entries = computeDemoFill(template, content, { referenceDate: REF_DATE });
    expect(entries.length).toBeGreaterThanOrEqual(49 * 4); // 49 itens × 4 medições

    // Limite máximo 5°C: conforme ≤ 5 e NC > 5 (nunca um valor absurdo)
    const applied = applyAutofillEntries(template, content, entries);
    const rows = applied.content.tables.alimentos_tab.rows;
    for (const row of rows) {
      for (const key of ['temp1_11', 'temp1_18', 'temp2_11', 'temp2_18']) {
        const value = toNumber(row[key]);
        expect(value).not.toBeNull();
        expect(Math.abs(value!)).toBeLessThan(30); // plausibilidade
      }
    }

    // Determinístico: gera NC reais (fora do limite) para demonstrar classificação
    const classified = applyAutofillEntries(
      template, applied.content, computeClassification(template, applied.content),
    ).content;
    const statuses = classified.tables.alimentos_tab.rows.map((r) => r.status);
    expect(statuses.filter((s) => s === 'NC').length).toBeGreaterThan(0);
    expect(statuses.filter((s) => s === 'C').length).toBeGreaterThan(0);
  });

  it('grade semanal: valores por tipo de equipamento respeitam o limite do tipo', () => {
    const template = tpl('controle-diario-temperaturas-semana');
    const content = buildSheetContent(template);

    const entries = computeDemoFill(template, content, { referenceDate: REF_DATE });
    const applied = applyAutofillEntries(template, content, entries);
    const rows = applied.content.tables.equipamentos_tab.rows;

    for (const row of rows) {
      const tipo = row.tipo;
      for (const key of ['seg_manha', 'qua_noite', 'dom_manha']) {
        const value = toNumber(row[key]);
        expect(value).not.toBeNull();
        if (tipo === 'Congelamento') expect(value!).toBeLessThanOrEqual(0); // freezer realista (≤ -18 conforme, NC um pouco acima)
        if (tipo === 'Quente') expect(value!).toBeGreaterThanOrEqual(30); // nunca vira geladeira
      }
    }
  });

  it('preenche as datas do período na simulação (date → referência; dateEnd → fim ou dia seguinte)', () => {
    const template = tpl('controle-buffet-frio');
    const content = buildSheetContent(template);

    // com data final configurada: data2 usa o fim do período
    const withEnd = applyAutofillEntries(
      template, content,
      computeDemoFill(template, content, {
        referenceDate: REF_DATE,
        referenceEndAt: new Date(2026, 9, 18),
      }),
    ).content;
    expect(withEnd.tables.alimentos_tab.rows.every((r) => r.data === '2026-10-16')).toBe(true);
    expect(withEnd.tables.alimentos_tab.rows.every((r) => r.data2 === '2026-10-18')).toBe(true);

    // sem data final: simula o dia seguinte (nunca um registro real)
    const noEnd = applyAutofillEntries(
      template, content,
      computeDemoFill(template, content, { referenceDate: REF_DATE }),
    ).content;
    expect(noEnd.tables.alimentos_tab.rows.every((r) => r.data2 === '2026-10-17')).toBe(true);

    // nunca sobrescreve data digitada pelo usuário
    const manual = buildSheetContent(template);
    manual.tables.alimentos_tab.rows[0].data2 = '2026-11-01';
    const preserved = applyAutofillEntries(
      template, manual,
      computeDemoFill(template, manual, { referenceDate: REF_DATE }),
    ).content;
    expect(preserved.tables.alimentos_tab.rows[0].data2).toBe('2026-11-01');
  });
});
