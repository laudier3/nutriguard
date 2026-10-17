import type { SheetTemplate } from '../sheets.types';

// ===================================================================
// Categoria D — Gestão Operacional e Custos de UAN
// ===================================================================

export const operacionalTemplates: SheetTemplate[] = [
  // ─────────────────────────────────────────────────────────────────
  // 16. Ficha técnica de preparo com cálculos automatizados
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'ficha-tecnica-preparo',
    name: 'Ficha Técnica de Preparo com Cálculos Automatizados',
    description:
      'Ficha técnica de preparo com cálculo automático de peso líquido (FC), custo por ingrediente, rendimento e custo por porção.',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    instructions: [
      'Preencher ingredientes com quantidade bruta, unidade, custo unitário e fator de correção (FC).',
      'Peso líquido = peso bruto ÷ FC. Quando o ingrediente não tiver perda, informar FC = 1.',
      'Campos calculados (peso líquido e custo) não podem ser editados — revise os valores de entrada se precisar corrigi-los.',
      'Rendimento: peso líquido total × fator de cocção (FCoc) — FCoc = peso cozido ÷ peso líquido. Deixe FCoc = 1 quando não aplicar.',
      'Nenhum valor é inventado pelo sistema: campos sem dados permanecem vazios e os cálculos só aparecem quando todos os insumos estiverem preenchidos.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'identificacao',
        title: 'Identificação da Preparação',
        fields: [
          { key: 'preparacao', label: 'Nome da preparação', type: 'text', required: true, width: 6 },
          { key: 'categoria', label: 'Categoria', type: 'text', width: 6, placeholder: 'Ex.: Prato principal, guarnição' },
          { key: 'numero_ficha', label: 'Nº da ficha', type: 'text', width: 6 },
          { key: 'elaborado_por', label: 'Elaborada por', type: 'text', width: 6 },
          { key: 'data_ficha', label: 'Data', type: 'date', width: 6 },
        ],
      },
      {
        key: 'ingredientes',
        title: 'Ingredientes e Custos',
        instruction: 'Quantidade bruta na unidade de compra (kg, l, un). Custo unitário por unidade de compra.',
        tables: [
          {
            key: 'ingredientes_tab', title: 'Ingredientes',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Ingrediente',
            columns: [
              { key: 'ingrediente', label: 'Ingrediente', type: 'text', required: true, colWidth: 24 },
              { key: 'unidade', label: 'Un.', type: 'text', required: true, colWidth: 8, placeholder: 'kg, l, un' },
              {
                key: 'quantidade_bruta', label: 'Qtd. bruta', type: 'number', required: true, colWidth: 12,
              },
              {
                key: 'fc', label: 'FC', type: 'number', required: true, colWidth: 8,
                help: 'Fator de correção (perda na limpeza/descascamento). Sem perda → 1.',
                defaultValue: 1,
              },
              {
                key: 'peso_liquido', label: 'Peso líquido', type: 'calculated', readonly: true, colWidth: 12, unit: 'un. compra',
                formula: { op: 'div', a: 'quantidade_bruta', b: 'fc', decimals: 3 },
              },
              {
                key: 'custo_unitario', label: 'Custo unit. (R$)', type: 'number', colWidth: 12,
                help: 'Custo por unidade de compra.',
              },
              {
                key: 'custo_total', label: 'Custo do ingrediente (R$)', type: 'calculated', readonly: true, colWidth: 16,
                formula: { op: 'mult', a: 'quantidade_bruta', b: 'custo_unitario', decimals: 2 },
              },
            ],
          },
        ],
      },
      {
        key: 'resultados',
        title: 'Rendimento e Custos Totais',
        fields: [
          {
            key: 'peso_liquido_total', label: 'Peso líquido total', type: 'calculated', readonly: true, width: 3, unit: 'un. compra',
            formula: { op: 'sum', table: 'ingredientes_tab', column: 'peso_liquido', decimals: 3 },
          },
          {
            key: 'fcoc', label: 'Fator de cocção (FCoc)', type: 'number', width: 3, defaultValue: 1,
            help: 'FCoc = peso do alimento cozido ÷ peso líquido. Sem cocção → 1.',
          },
          {
            key: 'rendimento_total', label: 'Rendimento total', type: 'calculated', readonly: true, width: 3, unit: 'un. compra',
            formula: { op: 'mult', a: 'peso_liquido_total', b: 'fcoc', decimals: 3 },
          },
          {
            key: 'numero_porcoes', label: 'Nº de porções', type: 'number', width: 3,
            help: 'Informe o número de porções para calcular o custo por porção.',
          },
          {
            key: 'peso_porcao', label: 'Peso da porção', type: 'calculated', readonly: true, width: 3, unit: 'un. compra',
            formula: { op: 'div', a: 'rendimento_total', b: 'numero_porcoes', decimals: 3 },
          },
          {
            key: 'custo_total_preparacao', label: 'Custo total da preparação (R$)', type: 'calculated', readonly: true, width: 3,
            formula: { op: 'sum', table: 'ingredientes_tab', column: 'custo_total', decimals: 2 },
          },
          {
            key: 'custo_porcao', label: 'Custo por porção (R$)', type: 'calculated', readonly: true, width: 3,
            formula: { op: 'div', a: 'custo_total_preparacao', b: 'numero_porcoes', decimals: 2 },
          },
          {
            key: 'modo_preparo', label: 'Modo de preparo', type: 'text', width: 12,
            placeholder: 'Descrição das etapas do preparo',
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
  // 17. Controle de estoque, validade e perdas
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-estoque-validade',
    name: 'Controle de Estoque, Validade e Perdas de Matérias-Primas',
    description:
      'Acompanhamento de estoque com saldo, validade e registro de perdas, com alerta para produtos próximos do vencimento.',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['weekly', 'monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: 'RDC Anvisa nº 216/2004', article: '4.9.1', note: 'Alimentos identificados e protegidos contra contaminantes no armazenamento' },
    ],
    instructions: [
      'Conferir periodicamente saldos, validades e condições de armazenamento.',
      'Produto vencido ou impróprio: registrar perda com motivo e destinação (descarte).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'estoque',
        title: 'Estoque',
        tables: [
          {
            key: 'estoque_tab', title: 'Itens de estoque',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Item',
            expiry: { column: 'validade', days: 15, label: 'Produto em estoque' },
            columns: [
              { key: 'data', label: 'Data do inventário', type: 'date', required: true, colWidth: 14, autofill: 'date' },
              {
                key: 'produto', label: 'Produto', type: 'text', required: true, colWidth: 22,
              },
              { key: 'lote', label: 'Lote', type: 'text', colWidth: 12 },
              { key: 'validade', label: 'Validade', type: 'date', required: true, colWidth: 12 },
              { key: 'quantidade', label: 'Quantidade', type: 'number', required: true, colWidth: 11 },
              { key: 'unidade', label: 'Un.', type: 'text', colWidth: 8, placeholder: 'kg, un' },
              {
                key: 'condicao', label: 'Condição do produto/embalagem', type: 'select', required: true, colWidth: 16,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'perda_quantidade', label: 'Perda (qtd.)', type: 'number', colWidth: 11,
              },
              {
                key: 'motivo_perda', label: 'Motivo da perda', type: 'text', colWidth: 22,
                placeholder: 'Ex.: vencimento, avaria, contaminação',
              },
              {
                key: 'destinacao', label: 'Destinação', type: 'text', colWidth: 18,
                placeholder: 'Ex.: descarte, devolução',
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18, autofill: 'responsible' },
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
  // 18. Controle de sobras limpas e resto-ingestão
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-sobras-resto',
    name: 'Controle de Sobras Limpas e Resto-Ingestão',
    description:
      'Registro diário das sobras limpas (alimentos não distribuídos) e do resto-ingestão (alimento distribuído e não consumido), com cálculo dos percentuais.',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    instructions: [
      'Sobra limpa: alimento pronto que não foi distribuído (pode ser reutilizado com segurança, conforme POP).',
      'Resto-ingestão: alimento distribuído e não consumido (deve ser descartado).',
      '% sobras = (peso das sobras ÷ peso produzido) × 100. % resto = (peso do resto ÷ peso distribuído) × 100.',
      'Campos calculados ficam vazios enquanto os insumos não estiverem preenchidos.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'controles',
        title: 'Controles Diários',
        tables: [
          {
            key: 'sobras_tab', title: 'Sobras e resto-ingestão',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Dia',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'refeicao', label: 'Refeição', type: 'select', required: true, colWidth: 14,
                options: ['Desjejum', 'Almoço', 'Jantar', 'Lanche', 'Outra'],
              },
              {
                key: 'preparacao', label: 'Preparação', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'producao_kg', label: 'Produzido (kg)', type: 'number', required: true, colWidth: 13,
              },
              {
                key: 'distribuido_kg', label: 'Distribuído (kg)', type: 'number', colWidth: 13,
                help: 'Produzido − sobra limpa.',
              },
              {
                key: 'sobras_kg', label: 'Sobra limpa (kg)', type: 'number', colWidth: 13,
              },
              {
                key: 'resto_kg', label: 'Resto-ingestão (kg)', type: 'number', colWidth: 13,
              },
              {
                key: 'num_comensais', label: 'Nº de comensais', type: 'integer', colWidth: 12,
              },
              {
                key: 'perc_sobras', label: '% Sobras', type: 'calculated', readonly: true, colWidth: 10,
                formula: { op: 'percent', part: 'sobras_kg', total: 'producao_kg', decimals: 1 },
              },
              {
                key: 'perc_resto', label: '% Resto', type: 'calculated', readonly: true, colWidth: 10,
                formula: { op: 'percent', part: 'resto_kg', total: 'distribuido_kg', decimals: 1 },
              },
              {
                key: 'per_capita_resto', label: 'Resto per capita (g)', type: 'calculated', readonly: true, colWidth: 12,
                formula: {
                  op: 'div', a: 'resto_kg', b: 'num_comensais', factorA: 1000, decimals: 1,
                },
                help: 'Resto (kg) × 1000 ÷ nº de comensais. Preencha os dois campos para visualizar.',
              },
              {
                key: 'observacao', label: 'Observação', type: 'text', colWidth: 22,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18, autofill: 'responsible' },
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
  // 19. Controle de desperdício alimentar
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-desperdicio',
    name: 'Controle de Desperdício Alimentar',
    description:
      'Registro das perdas ao longo do processo (pré-preparo, preparo, distribuição, armazenamento), com cálculo do percentual de desperdício.',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    instructions: [
      'Registrar toda perda de alimento em qualquer etapa, com motivo e destinação.',
      '% desperdício = (quantidade perdida ÷ quantidade total do item na etapa) × 100.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'desperdicios',
        title: 'Registros de Desperdício',
        tables: [
          {
            key: 'desperdicios_tab', title: 'Desperdícios',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Registro',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'etapa', label: 'Etapa', type: 'select', required: true, colWidth: 16,
                options: ['Pré-preparo', 'Preparo', 'Distribuição', 'Armazenamento', 'Recepção'],
              },
              {
                key: 'alimento', label: 'Alimento / preparação', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'quantidade_perdida', label: 'Qtd. perdida', type: 'number', required: true, colWidth: 12,
              },
              { key: 'unidade', label: 'Un.', type: 'text', required: true, colWidth: 8, placeholder: 'kg, l' },
              {
                key: 'quantidade_total', label: 'Qtd. total na etapa', type: 'number', colWidth: 14,
              },
              {
                key: 'perc_desperdicio', label: '% Desperdício', type: 'calculated', readonly: true, colWidth: 12,
                formula: { op: 'percent', part: 'quantidade_perdida', total: 'quantidade_total', decimals: 1 },
              },
              {
                key: 'motivo', label: 'Motivo', type: 'select', required: true, colWidth: 18,
                options: ['Aparas de pré-preparo', 'Sobra de panela', 'Vencimento', 'Avaria', 'Erro de preparo', 'Outro'],
              },
              {
                key: 'destinacao', label: 'Destinação', type: 'text', colWidth: 18,
                placeholder: 'Ex.: compostagem, doação, descarte',
              },
              {
                key: 'acao_preventiva', label: 'Ação para evitar recorrência', type: 'text', colWidth: 24,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18, autofill: 'responsible' },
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
  // 20. Cronograma de manutenção preventiva e corretiva
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'cronograma-manutencao',
    name: 'Cronograma de Manutenção Preventiva e Corretiva',
    description:
      'Controle da manutenção preventiva e corretiva de equipamentos, com responsável, periodicidade, execução e pendências.',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: 'RDC Anvisa nº 216/2004', article: '4.2.1', note: 'Equipamentos mantidos em condição higiênico-sanitária apropriada' },
    ],
    instructions: [
      'Relacionar os equipamentos críticos (geladeiras, freezers, fritadeiras, fogões, exaustores, balanças, termômetros).',
      'Preventiva: conforme periodicidade do fabricante. Corretiva: registrar falha, ação e conclusão.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'manutencoes',
        title: 'Equipamentos e Manutenções',
        tables: [
          {
            key: 'manutencoes_tab', title: 'Manutenções',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Equipamento',
            columns: [
              {
                key: 'equipamento', label: 'Equipamento', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'tipo', label: 'Tipo', type: 'select', required: true, colWidth: 12,
                options: ['Preventiva', 'Corretiva'],
              },
              {
                key: 'periodicidade', label: 'Periodicidade', type: 'text', colWidth: 14,
                placeholder: 'Ex.: mensal, semestral',
              },
              { key: 'ultima_execucao', label: 'Última execução', type: 'date', colWidth: 14 },
              { key: 'proxima_prevista', label: 'Próxima prevista', type: 'date', colWidth: 14 },
              {
                key: 'descricao', label: 'Descrição do serviço', type: 'text', colWidth: 26,
              },
              {
                key: 'executado_por', label: 'Executado por (empresa/técnico)', type: 'text', colWidth: 18,
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 12,
                options: ['Em dia', 'Programada', 'Atrasada', 'Concluída'],
              },
              {
                key: 'observacao', label: 'Observação / pendência', type: 'text', colWidth: 22,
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

  // ─────────────────────────────────────────────────────────────────
  // 21. Controle de calibração de termômetros e equipamentos de medição
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-calibracao',
    name: 'Controle de Calibração de Termômetros e Equipamentos de Medição',
    description:
      'Controle da calibração dos termômetros e equipamentos de medição (balanças, termômetros de inserção e de equipamento).',
    category: 'operacional',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    instructions: [
      'Registrar identificação do equipamento, método de verificação/calibração e resultado.',
      'Termômetros fora do desvio aceitável: ajustar/substituir e registrar a ação.',
      'Verificação prática comum para termômetros: banho de gelo (0°C) e água fervente (ajustar à altitude).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'calibracoes',
        title: 'Calibrações',
        tables: [
          {
            key: 'calibracoes_tab', title: 'Equipamentos de medição',
            addRows: true, minRows: 1, initialRows: 4, rowLabelPrefix: 'Equipamento',
            columns: [
              {
                key: 'equipamento', label: 'Equipamento (identificação)', type: 'text', required: true, colWidth: 24,
                placeholder: 'Ex.: Termômetro T-01 — câmara fria',
              },
              {
                key: 'tipo', label: 'Tipo', type: 'select', required: true, colWidth: 16,
                options: ['Termômetro de inserção', 'Termômetro de equipamento', 'Termômetro infravermelho', 'Balança', 'Outro'],
              },
              { key: 'data_verificacao', label: 'Data da verificação', type: 'date', required: true, colWidth: 14 },
              {
                key: 'metodo', label: 'Método', type: 'text', colWidth: 20,
                placeholder: 'Ex.: banho de gelo, laboratório acreditado',
              },
              {
                key: 'desvio', label: 'Desvio encontrado', type: 'number', colWidth: 12,
              },
              { key: 'unidade', label: 'Un.', type: 'text', colWidth: 8, placeholder: '°C, g' },
              {
                key: 'resultado', label: 'Resultado', type: 'select', required: true, colWidth: 12,
                options: ['Aprovado', 'Reprovado'],
              },
              {
                key: 'acao', label: 'Ação (quando reprovado)', type: 'text', colWidth: 22,
                placeholder: 'Ex.: ajuste, substituição, envio à assistência',
              },
              { key: 'proxima_verificacao', label: 'Próxima verificação', type: 'date', colWidth: 14 },
              {
                key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18,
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
