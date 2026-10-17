import type { SheetTemplate } from '../sheets.types';

// ===================================================================
// Categoria C — Higienização e Boas Práticas
//
// Referências: RDC Anvisa 216/2004 (itens 4.2.1, 4.2.2, 4.4.4, 4.6,
// 4.8.11, 4.11.1–4.11.3). RDC 275/2002 aplica-se a estabelecimentos
// elaboradores/industrializadores de alimentos (ver nota de escopo).
// ===================================================================

const RDC216 = 'RDC Anvisa nº 216/2004';

export const higienizacaoTemplates: SheetTemplate[] = [
  // ─────────────────────────────────────────────────────────────────
  // 10. Cronograma de higienização
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'cronograma-higienizacao',
    name: 'Cronograma de Higienização de Ambientes, Equipamentos e Utensílios',
    description:
      'Cronograma das operações de limpeza e desinfecção com item, frequência, produto, diluição, método e responsável.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.2.1', note: 'Operações de higienização com frequência que garanta as condições higiênico-sanitárias' },
      { norm: RDC216, article: '4.2.2', note: 'Registro das operações de limpeza e desinfecção não rotineiras' },
      { norm: RDC216, article: '4.11.2', note: 'POP com instruções sequenciais e frequência de execução' },
      {
        norm: 'RDC Anvisa nº 275/2002', article: '4.2',
        note: 'POP de higienização das instalações, equipamentos e móveis — aplicável a elaboradores/industrializadores de alimentos (BPF).',
      },
    ],
    instructions: [
      'Listar todos os ambientes, equipamentos e utensílios sujeitos a higienização programada.',
      'Especificar produto e concentração/diluição conforme rótulo aprovado e POP da unidade.',
      'Manter alinhado ao POP de higienização vigente (RDC 216, 4.11.2).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'cronograma',
        title: 'Cronograma',
        tables: [
          {
            key: 'cronograma_tab', title: 'Itens de higienização',
            addRows: true, minRows: 3, initialRows: 8, rowLabelPrefix: 'Item',
            columns: [
              {
                key: 'item', label: 'Ambiente / equipamento / utensílio', type: 'text', required: true, colWidth: 26,
              },
              {
                key: 'frequencia', label: 'Frequência', type: 'select', required: true, colWidth: 16,
                options: ['Diária', 'Semanal', 'Quinzenal', 'Mensal', 'Semestral', 'Conforme uso'],
              },
              {
                key: 'produto', label: 'Produto de higienização', type: 'text', colWidth: 20,
              },
              {
                key: 'diluicao', label: 'Diluição / concentração', type: 'text', colWidth: 16,
                placeholder: 'Ex.: 200 ppm de cloro',
              },
              {
                key: 'metodo', label: 'Método', type: 'text', colWidth: 20,
                placeholder: 'Ex.: limpeza + desinfecção por aspersão',
              },
              {
                key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18, autofill: 'responsible',
              },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'elaborado_por', label: 'Elaborado por (nome)', type: 'text', width: 6 },
          { key: 'data_elaboracao', label: 'Data de elaboração', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 11. Registro de execução e verificação da higienização
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'registro-execucao-higienizacao',
    name: 'Registro de Execução e Verificação da Higienização',
    description:
      'Registro diário da execução das higienizações programadas, com verificação e assinatura do responsável.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.2.2', note: 'Registro das operações de limpeza e desinfecção' },
      { norm: RDC216, article: '4.11.3', note: 'Registros mantidos por no mínimo 30 dias' },
    ],
    instructions: [
      'Registrar a execução conforme o cronograma da unidade.',
      'Executado = data/hora; verificação = conferência visual (e química, quando aplicável) pelo responsável.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'execucoes',
        title: 'Execuções',
        tables: [
          {
            key: 'execucoes_tab', title: 'Registros de execução',
            addRows: true, minRows: 3, initialRows: 8, rowLabelPrefix: 'Execução',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', colWidth: 10 },
              {
                key: 'item', label: 'Ambiente / equipamento / utensílio', type: 'text', required: true, colWidth: 26,
              },
              {
                key: 'produto', label: 'Produto utilizado', type: 'text', colWidth: 18,
              },
              {
                key: 'executado_por', label: 'Executado por', type: 'text', required: true, colWidth: 18,
              },
              {
                key: 'verificado_por', label: 'Verificado por', type: 'text', colWidth: 18,
              },
              {
                key: 'conforme', label: 'Conformidade', type: 'select', required: true, colWidth: 12,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'observacao', label: 'Observação / ação corretiva', type: 'text', colWidth: 26,
              },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificação geral por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 12. Checklist de higiene pessoal dos manipuladores
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'checklist-higiene-pessoal',
    name: 'Checklist de Higiene Pessoal dos Manipuladores',
    description:
      'Verificação periódica dos requisitos de higiene pessoal dos manipuladores de alimentos: uniformes, mãos, adornos, saúde e conduta.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.6', note: 'Higiene e saúde dos manipuladores (uniformes, mãos, adornos, afastamento de doentes)' },
    ],
    instructions: [
      'Aplicar no início do turno (ou conforme frequência do POP da unidade).',
      'Manipulador com corte/lesão, sintomas de doença ou sem uniforme adequado: registrar "NC" e afastar/adequar antes da manipulação.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'checklists',
        title: 'Verificações',
        tables: [
          {
            key: 'checklist_tab', title: 'Checklist de higiene pessoal',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Manipulador',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'manipulador', label: 'Manipulador', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'uniforme_limpo', label: 'Uniforme limpo e completo', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'maos_higienizadas', label: 'Mãos higienizadas', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'sem_adornos', label: 'Sem adornos/esmalte', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'cabelos_protegidos', label: 'Cabelos protegidos', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'saude_ok', label: 'Sem lesões/sintomas impeditivos', type: 'select', required: true, colWidth: 16,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'acao', label: 'Ação (quando NC)', type: 'text', colWidth: 24,
              },
              { key: 'verificado_por', label: 'Verificado por', type: 'text', required: true, colWidth: 18 },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificação geral por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 13. Controle da concentração de sanitizantes e cloro
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-sanitizantes-cloro',
    name: 'Controle da Concentração de Sanitizantes e Cloro',
    description:
      'Verificação da concentração (ppm) das soluções sanitizantes utilizadas na desinfecção, com limites por aplicação e registro de correções.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'ppm_min_hortalicas', label: 'Cloro mínimo — hortaliças (desinfecção)', value: 100, unit: 'ppm',
        source: 'Referência técnica (água sanitária aprovada/hipoclorito)',
        scopeNote: 'Concentração de referência usual; seguir sempre a instrução de uso do produto aprovado e a legislação local.',
      },
      {
        key: 'ppm_min_superficies', label: 'Cloro mínimo — superfícies/utensílios', value: 200, unit: 'ppm',
        source: 'Referência técnica (água sanitária aprovada/hipoclorito)',
        scopeNote: 'Concentração de referência usual; seguir a instrução de uso do produto aprovado e a legislação local.',
      },
    ],
    legalRefs: [
      { norm: RDC216, article: '4.2.1 e 4.2.2', note: 'Higienização adequada de instalações, equipamentos e utensílios' },
    ],
    instructions: [
      'Medir a concentração da solução sanitizante preparada (fita de medição ou método do POP da unidade) antes do uso.',
      'Concentração abaixo do mínimo: corrigir a diluição e repetir a medição.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'medicoes',
        title: 'Medições de Concentração',
        tables: [
          {
            key: 'medicoes_tab', title: 'Sanitizantes',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Medição',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', colWidth: 10 },
              {
                key: 'aplicacao', label: 'Aplicação', type: 'select', required: true, colWidth: 20,
                options: ['Hortaliças/vegetais', 'Superfícies', 'Utensílios', 'Equipamentos', 'Outra'],
              },
              {
                key: 'produto', label: 'Produto', type: 'text', colWidth: 18,
                placeholder: 'Ex.: hipoclorito de sódio 2,5%',
              },
              {
                key: 'concentracao', label: 'Concentração medida (ppm)', type: 'number', required: true, colWidth: 16,
                limitBy: {
                  column: 'aplicacao',
                  rules: {
                    'Hortaliças/vegetais': { min: 'ppm_min_hortalicas' },
                    Superfícies: { min: 'ppm_min_superficies' },
                    Utensílios: { min: 'ppm_min_superficies' },
                    Equipamentos: { min: 'ppm_min_superficies' },
                  },
                },
                help: 'Alerta quando abaixo do mínimo da aplicação (parâmetro do modelo).',
              },
              {
                key: 'limite_minimo', label: 'Mínimo (ppm)', type: 'number', colWidth: 12,
                autofill: { type: 'limit', from: 'concentracao' },
              },
              { key: 'status', label: 'Status', type: 'select', required: true, colWidth: 10, options: ['C', 'NC', 'NA'] },
              {
                key: 'acao', label: 'Ação corretiva (quando NC)', type: 'text', colWidth: 24,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18 },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificado por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 14. Controle da qualidade do óleo de fritura
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-qualidade-oleo',
    name: 'Controle da Qualidade do Óleo de Fritura',
    description:
      'Acompanhamento da temperatura de fritura e das características sensoriais do óleo, com registro de troca conforme critérios da RDC 216/2004.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_max_fritura', label: 'Temperatura máxima de aquecimento do óleo', value: 180, unit: '°C',
        source: RDC216, article: '4.8.11',
      },
    ],
    legalRefs: [
      {
        norm: RDC216, article: '4.8.11',
        note: 'Óleos e gorduras aquecidos a temperaturas não superiores a 180°C; substituição imediata quando houver alteração evidente das características físico-químicas ou sensoriais (aroma, sabor, espuma e fumaça intensas).',
      },
    ],
    instructions: [
      'Registrar a temperatura de fritura e as características do óleo (cor, odor, espuma, fumaça) conforme frequência do POP.',
      'Alteração evidente (espuma/fumaça intensas, odor/sabor alterados) → troca imediata (RDC 216, 4.8.11).',
      'Óleo de descarte: destinar conforme legislação ambiental local.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'controles',
        title: 'Controles',
        tables: [
          {
            key: 'controles_tab', title: 'Qualidade do óleo',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Controle',
            qualityCheck: {
              columns: ['cor_odor', 'espuma_fumaca'],
              badValues: ['Alterado', 'Intensa'],
              message: 'Óleo com {label} alterada — avaliar troca imediata.',
              reference: 'RDC Anvisa nº 216/2004 (4.8.11)',
            },
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', colWidth: 10 },
              {
                key: 'equipamento', label: 'Fritadeira / tacho', type: 'text', colWidth: 18,
              },
              {
                key: 'temperatura', label: 'Temperatura (°C)', type: 'number', required: true, colWidth: 14,
                help: 'Máx. 180°C (RDC 216, 4.8.11).',
                maxParam: 'temp_max_fritura',
              },
              {
                key: 'cor_odor', label: 'Cor / odor', type: 'select', required: true, colWidth: 14,
                options: ['Normal', 'Alterado'],
              },
              {
                key: 'espuma_fumaca', label: 'Espuma / fumaça', type: 'select', required: true, colWidth: 14,
                options: ['Normal', 'Intensa'],
              },
              {
                key: 'troca_realizada', label: 'Troca realizada', type: 'select', required: true, colWidth: 12,
                options: ['Sim', 'Não', 'NA'],
              },
              {
                key: 'observacao', label: 'Observação', type: 'text', colWidth: 24,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18 },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificado por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 15. Registros relacionados aos POPs
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'registros-pops',
    name: 'Registros Relacionados aos Procedimentos Operacionais Padronizados (POPs)',
    description:
      'Controle dos POPs da unidade: identificação, revisão vigente, responsável e registros de execução associados.',
    category: 'higienizacao',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.11.1', note: 'Manual de Boas Práticas e POPs acessíveis e disponíveis à autoridade sanitária' },
      { norm: RDC216, article: '4.11.2', note: 'POPs com instruções sequenciais, frequência e responsáveis; aprovados, datados e assinados' },
      { norm: RDC216, article: '4.11.3', note: 'Registros mantidos por no mínimo 30 dias' },
      {
        norm: 'RDC Anvisa nº 275/2002', article: '4.2',
        note: 'POPs exigidos para elaboradores/industrializadores de alimentos (BPF): higienização das instalações/equipamentos, controle de pragas, higienização do reservatório e higiene/saúde dos manipuladores. Não se aplica a serviços de alimentação (que seguem a RDC 216).',
      },
    ],
    instructions: [
      'Relacionar os POPs da unidade (mínimo conforme a RDC 216: higienização de instalações/equipamentos/móveis/utensílios, controle de vetores e pragas, higienização do reservatório de água, higiene e saúde dos manipuladores).',
      'Registrar revisões e as datas de execução dos registros vinculados.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'pops',
        title: 'POPs da Unidade',
        tables: [
          {
            key: 'pops_tab', title: 'POPs',
            addRows: true, minRows: 4, initialRows: 6, rowLabelPrefix: 'POP',
            columns: [
              {
                key: 'pop', label: 'POP', type: 'text', required: true, colWidth: 26,
                placeholder: 'Ex.: POP 01 — Higienização das instalações',
              },
              {
                key: 'revisao', label: 'Revisão vigente', type: 'text', required: true, colWidth: 12,
                placeholder: 'Ex.: 02',
              },
              { key: 'data_revisao', label: 'Data da revisão', type: 'date', required: true, colWidth: 14 },
              {
                key: 'aprovado_por', label: 'Aprovado por', type: 'text', required: true, colWidth: 18,
              },
              {
                key: 'registro_vinculado', label: 'Registro de execução vinculado', type: 'text', colWidth: 24,
                placeholder: 'Ex.: Planilha de higienização',
              },
              {
                key: 'ultima_execucao', label: 'Última execução registrada', type: 'date', colWidth: 14,
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 12,
                options: ['Em dia', 'Atrasado', 'Em revisão'],
              },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificado por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },
];
