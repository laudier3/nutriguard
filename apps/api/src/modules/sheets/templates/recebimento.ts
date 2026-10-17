import type { SheetTemplate } from '../sheets.types';

// ===================================================================
// Categoria B — Recebimento e Fornecedores
//
// Referências: RDC Anvisa 216/2004 (itens 4.7.1 a 4.7.4).
// ===================================================================

const RDC216 = 'RDC Anvisa nº 216/2004';

export const recebimentoTemplates: SheetTemplate[] = [
  // ─────────────────────────────────────────────────────────────────
  // 5. Recebimento de mercadorias e matérias-primas
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'recebimento-mercadorias',
    name: 'Recebimento de Mercadorias e Matérias-Primas',
    description:
      'Controle de recebimento com verificação de produto, fornecedor, quantidade, validade, lote, temperatura (quando aplicável) e aprovação.',
    category: 'recebimento',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_max_refrigerado', label: 'Temperatura máxima — recebimento (refrigerados)', value: 5, unit: '°C',
        source: RDC216, article: '4.7.4',
        scopeNote: 'O limite segue a especificação do produto/fornecedor; valor padrão configurável.',
      },
      {
        key: 'temp_max_congelado', label: 'Temperatura máxima — recebimento (congelados)', value: -12, unit: '°C',
        source: 'Referência técnica de transporte',
        scopeNote: 'Referência usual de transporte; confirmar exigência local.',
      },
    ],
    legalRefs: [
      { norm: RDC216, article: '4.7.2', note: 'Recepção em área protegida e limpa' },
      { norm: RDC216, article: '4.7.3', note: 'Inspeção e aprovação na recepção; embalagens primárias íntegras' },
      { norm: RDC216, article: '4.7.4', note: 'Verificação de temperatura na recepção' },
    ],
    instructions: [
      'Conferir cada entrega antes de aceitar: procedência, validade, lote, embalagem e temperatura (perecíveis).',
      'Produto reprovado: registrar o motivo e a destinação (devolução/descarte).',
      'Não aceitar mercadorias com embalagens violadas, sinais de descongelamento/recongelamento ou validade vencida.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'entregas',
        title: 'Entregas',
        tables: [
          {
            key: 'entregas_tab', title: 'Recebimentos',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Entrega',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', colWidth: 10 },
              {
                key: 'fornecedor', label: 'Fornecedor', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'produto', label: 'Produto', type: 'text', required: true, colWidth: 22,
              },
              { key: 'lote', label: 'Lote', type: 'text', colWidth: 12 },
              { key: 'validade', label: 'Validade', type: 'date', colWidth: 12 },
              { key: 'quantidade', label: 'Quantidade', type: 'number', colWidth: 10 },
              { key: 'unidade', label: 'Un.', type: 'text', colWidth: 8, placeholder: 'kg, cx, un' },
              {
                key: 'condicao', label: 'Condição', type: 'select', required: true, colWidth: 12,
                options: ['Seco', 'Refrigerado', 'Congelado'],
              },
              {
                key: 'temperatura_receb', label: 'Temp. receb. (°C)', type: 'number', colWidth: 13,
                help: 'Obrigatória para produtos com condição especial de conservação (RDC 216, 4.7.4).',
                limitBy: {
                  column: 'condicao',
                  rules: {
                    Refrigerado: { max: 'temp_max_refrigerado' },
                    Congelado: { max: 'temp_max_congelado' },
                  },
                },
              },
              {
                key: 'embalagem_integra', label: 'Embalagem íntegra', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'aprovado', label: 'Aprovação', type: 'select', required: true, colWidth: 12,
                options: ['Aprovado', 'Reprovado'],
              },
              {
                key: 'motivo_reprovacao', label: 'Motivo da reprovação / destinação', type: 'text', colWidth: 26,
              },
              { key: 'responsavel', label: 'Recebido por', type: 'text', required: true, colWidth: 18, autofill: 'responsible' },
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
  // 6. Inspeção de integridade de embalagens, validade, lote e identificação
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'inspecao-embalagens-validade',
    name: 'Inspeção de Integridade das Embalagens, Validade, Lote e Identificação',
    description:
      'Checklist de inspeção das embalagens e da rotulagem no recebimento: integridade, validade, lote e identificação dos produtos.',
    category: 'recebimento',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.7.3', note: 'Embalagens primárias íntegras; inspeção e aprovação na recepção' },
    ],
    instructions: [
      'Inspecionar visualmente cada item recebido antes do armazenamento.',
      'Avaliar: integridade (furos, amassados, ferrugem, violação), prazo de validade, presença e legibilidade do lote e identificação do produto.',
      'Qualquer "NC" exige registro da ação (devolução ao fornecedor ou descarte).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'inspecoes',
        title: 'Inspeções',
        tables: [
          {
            key: 'inspecoes_tab', title: 'Inspeção de embalagens',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Item',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'produto', label: 'Produto', type: 'text', required: true, colWidth: 22,
              },
              { key: 'fornecedor', label: 'Fornecedor', type: 'text', colWidth: 20 },
              { key: 'lote', label: 'Lote', type: 'text', colWidth: 12 },
              { key: 'validade', label: 'Validade', type: 'date', colWidth: 12 },
              {
                key: 'embalagem_integra', label: 'Embalagem íntegra', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'validade_ok', label: 'Validade adequada', type: 'select', required: true, colWidth: 14,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'identificacao_ok', label: 'Identificação/rotulagem legível', type: 'select', required: true, colWidth: 16,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'observacao', label: 'Observação / não conformidade', type: 'text', colWidth: 26,
              },
              {
                key: 'destinacao', label: 'Destinação (devolução/descarte)', type: 'text', colWidth: 20,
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
  // 7. Controle de temperaturas de recebimento
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-temperatura-recebimento',
    name: 'Controle de Temperaturas no Recebimento',
    description:
      'Registro dedicado da verificação de temperatura dos produtos perecíveis no ato do recebimento, com limite por condição do produto.',
    category: 'recebimento',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_max_refrigerado', label: 'Temperatura máxima — refrigerados', value: 5, unit: '°C',
        source: RDC216, article: '4.7.4',
        scopeNote: 'O limite segue a especificação do produto/fornecedor; valor padrão configurável.',
      },
      {
        key: 'temp_max_congelado', label: 'Temperatura máxima — congelados', value: -12, unit: '°C',
        source: 'Referência técnica de transporte',
        scopeNote: 'Referência usual de transporte; confirmar exigência local.',
      },
    ],
    legalRefs: [{ norm: RDC216, article: '4.7.4', note: 'Temperatura verificada nas etapas de recepção e armazenamento' }],
    instructions: [
      'Medir a temperatura dos produtos que necessitam de condições especiais de conservação no ato do recebimento.',
      'Medição entre embalagens ou com termômetro de inserção, sem danificar a embalagem primária.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'medicoes',
        title: 'Medições',
        tables: [
          {
            key: 'medicoes_tab', title: 'Temperaturas de recebimento',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Medição',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', required: true, colWidth: 10 },
              {
                key: 'produto', label: 'Produto', type: 'text', required: true, colWidth: 22,
              },
              { key: 'fornecedor', label: 'Fornecedor', type: 'text', required: true, colWidth: 20 },
              {
                key: 'condicao', label: 'Condição', type: 'select', required: true, colWidth: 12,
                options: ['Refrigerado', 'Congelado'],
              },
              {
                key: 'temperatura', label: 'Temperatura (°C)', type: 'number', required: true, colWidth: 14,
                limitBy: {
                  column: 'condicao',
                  rules: {
                    Refrigerado: { max: 'temp_max_refrigerado' },
                    Congelado: { max: 'temp_max_congelado' },
                  },
                },
              },
              {
                key: 'limite', label: 'Limite (°C)', type: 'number', colWidth: 12,
                help: 'Conforme condição do produto (parâmetro do modelo).',
                autofill: { type: 'limit', from: 'temperatura' },
              },
              { key: 'status', label: 'Status', type: 'select', required: true, colWidth: 10, options: ['C', 'NC', 'NA'] },
              {
                key: 'acao', label: 'Ação (quando NC)', type: 'text', colWidth: 26,
                placeholder: 'Ex.: recusa da entrega, devolução',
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
  // 8. Checklist higiênico-sanitário dos veículos de transporte
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'checklist-veiculos-transporte',
    name: 'Checklist Higiênico-Sanitário dos Veículos de Transporte',
    description:
      'Verificação das condições higiênico-sanitárias dos veículos de transporte no recebimento: limpeza, temperatura, organização e compatibilidade das cargas.',
    category: 'recebimento',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.7.2', note: 'Medidas para evitar que os insumos contaminem o alimento preparado' },
    ],
    instructions: [
      'Aplicar a cada recebimento (ou por amostragem definida no POP da unidade).',
      'Verificar caçamba/baú: limpeza, ausência de pragas, odores, vazamentos e incompatibilidade de cargas (ex.: produtos químicos junto a alimentos).',
      'Veículos refrigerados: verificar também o funcionamento e a temperatura do baú.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'checklist',
        title: 'Itens de Verificação',
        tables: [
          {
            key: 'veiculos_tab', title: 'Checklist de veículos',
            addRows: true, minRows: 1, initialRows: 3, rowLabelPrefix: 'Veículo',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'fornecedor', label: 'Fornecedor / transportadora', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'veiculo_placa', label: 'Veículo / placa', type: 'text', colWidth: 16,
              },
              {
                key: 'area_carga_limpa', label: 'Área de carga limpa', type: 'select', required: true, colWidth: 15,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'ausencia_pragas', label: 'Ausência de pragas/odores', type: 'select', required: true, colWidth: 15,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'carga_compativel', label: 'Cargas compatíveis/separadas', type: 'select', required: true, colWidth: 16,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'temperatura_adequada', label: 'Temperatura do baú adequada', type: 'select', required: true, colWidth: 16,
                options: ['C', 'NC', 'NA'],
                help: 'Quando aplicável (carga refrigerada/congelada).',
              },
              {
                key: 'temperatura_registrada', label: 'Temp. registrada (°C)', type: 'number', colWidth: 13,
              },
              {
                key: 'observacao', label: 'Observação / ação', type: 'text', colWidth: 26,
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
  // 9. Avaliação e acompanhamento de fornecedores
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'avaliacao-fornecedores',
    name: 'Avaliação e Acompanhamento de Fornecedores',
    description:
      'Avaliação periódica dos fornecedores por critérios objetivos (qualidade, entrega, documentação, temperatura), com pontuação e plano de ação.',
    category: 'recebimento',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.7.1', note: 'Critérios para avaliação e seleção dos fornecedores' },
    ],
    instructions: [
      'Atribuir nota de 1 a 5 para cada critério. Campos em branco não entram na média.',
      'Critérios: qualidade do produto, cumprimento de prazo, condições do veículo, temperatura no recebimento, documentação (nota, validade, lote) e atendimento a não conformidades.',
      'Fornecedor com média < 3: registrar plano de ação ou reavaliar a homologação.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'avaliacoes',
        title: 'Avaliações',
        tables: [
          {
            key: 'avaliacoes_tab', title: 'Avaliação de fornecedores',
            addRows: true, minRows: 1, initialRows: 4, rowLabelPrefix: 'Fornecedor',
            columns: [
              { key: 'fornecedor', label: 'Fornecedor', type: 'text', required: true, colWidth: 22 },
              { key: 'periodo', label: 'Período avaliado', type: 'text', colWidth: 14, placeholder: 'Ex.: 10/2026' },
              { key: 'nota_qualidade', label: 'Qualidade (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              { key: 'nota_entrega', label: 'Entrega/prazo (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              { key: 'nota_veiculo', label: 'Veículo (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              { key: 'nota_temperatura', label: 'Temperatura (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              { key: 'nota_documentacao', label: 'Documentação (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              { key: 'nota_nc', label: 'Resposta a NC (1-5)', type: 'number', min: 1, max: 5, colWidth: 12 },
              {
                key: 'media', label: 'Média', type: 'calculated', readonly: true, colWidth: 10,
                formula: {
                  op: 'avg',
                  cells: ['nota_qualidade', 'nota_entrega', 'nota_veiculo', 'nota_temperatura', 'nota_documentacao', 'nota_nc'],
                  decimals: 1,
                },
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 14,
                options: ['Homologado', 'Em observação', 'Descredenciado'],
              },
              {
                key: 'plano_acao', label: 'Plano de ação / observação', type: 'text', colWidth: 26,
              },
              { key: 'avaliado_por', label: 'Avaliado por', type: 'text', required: true, colWidth: 18 },
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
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
