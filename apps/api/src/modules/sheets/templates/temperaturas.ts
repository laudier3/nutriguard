import type { SheetTemplate } from '../sheets.types';

// ===================================================================
// Categoria A — Temperaturas e Segurança dos Alimentos
//
// Referências: RDC Anvisa 216/2004 (itens 4.7.4, 4.8.11, 4.8.13–4.8.16),
// vigente. Limites estaduais/municipais podem divergir — os parâmetros
// são configuráveis por administrador autorizado.
// ===================================================================

const RDC216 = 'RDC Anvisa nº 216/2004';

// Lista inicial de alimentos do buffet frio (editável na planilha —
// o usuário pode adicionar, remover ou renomear itens).
const BUFFET_FRIO_ALIMENTOS = [
  'Abóbora', 'Abobrinha', 'Alface americana', 'Alface crespa', 'Arroz negro',
  'Aspargo', 'Azeitona preta', 'Azeitona verde', 'Batata-doce',
  'Batata em conserva', 'Berinjela', 'Beterraba', 'Brócolis',
  'Cebola em conserva', 'Cenoura cozida ou crua', 'Champignon', 'Chuchu',
  'Couve-flor', 'Cuscuz', 'Farofa ou torta', 'Feijão branco',
  'Grão-de-bico', 'Kani', 'Legumes em conserva', 'Mandioquinha',
  'Ovo de codorna', 'Palmito', 'Pepino em conserva', 'Picles', 'Queijo',
  'Quiabo', 'Repolho roxo ou branco', 'Rúcula', 'Salada de maionese 1',
  'Salada de maionese 2', 'Salada de trigo em grãos', 'Salpicão',
  'Shimeji', 'Tabule', 'Tomate', 'Vinagrete', 'Fruta 1', 'Fruta 2',
  'Fruta 3', 'Gelatina', 'Mousse de chocolate',
  'Mousse de maracujá ou limão', 'Pudim', 'Torta holandesa',
];

// Lista inicial de equipamentos da grade semanal (editável — o usuário
// pode adicionar, remover ou renomear; o tipo define o limite aplicável).
const EQUIPAMENTOS_SEMANAIS: { nome: string; tipo: 'Congelamento' | 'Refrigeração' | 'Quente' }[] = [
  { nome: 'Câmara congelada', tipo: 'Congelamento' },
  { nome: 'Câmara resfriada', tipo: 'Refrigeração' },
  { nome: 'Balcão 1 — carne', tipo: 'Refrigeração' },
  { nome: 'Balcão 1 — cozinha', tipo: 'Refrigeração' },
  { nome: 'Freezer 1 — cozinha', tipo: 'Congelamento' },
  { nome: 'Freezer 2 — cozinha', tipo: 'Congelamento' },
  { nome: 'Balcão 2 — cozinha', tipo: 'Refrigeração' },
  { nome: 'Balcão 3 — cozinha', tipo: 'Refrigeração' },
  { nome: 'Balcão 4 — cozinha', tipo: 'Refrigeração' },
  { nome: 'Geladeira de doces — cozinha', tipo: 'Refrigeração' },
  { nome: 'Estufa quente — cozinha', tipo: 'Quente' },
  { nome: 'Balcão — pizza', tipo: 'Quente' },
  { nome: 'Pista fria — pizza', tipo: 'Refrigeração' },
  { nome: 'Pista fria — salada', tipo: 'Refrigeração' },
  { nome: 'Balcão — churrasco', tipo: 'Quente' },
  { nome: 'Balcão — copa', tipo: 'Refrigeração' },
  { nome: 'Freezer — copa', tipo: 'Congelamento' },
  { nome: 'Geladeira 1 — copa', tipo: 'Refrigeração' },
  { nome: 'Geladeira 2 — copa', tipo: 'Refrigeração' },
  { nome: 'Pista fria — sobremesa', tipo: 'Refrigeração' },
  { nome: 'Pista fria — refrigerante', tipo: 'Refrigeração' },
  { nome: 'Pista quente — buffet', tipo: 'Quente' },
];

export const temperaturaTemplates: SheetTemplate[] = [
  // ─────────────────────────────────────────────────────────────────
  // 1. Controle de temperatura de geladeiras, freezers e câmaras frias
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-temperatura-equipamentos',
    name: 'Controle de Temperatura de Geladeiras, Freezers e Câmaras Frias',
    description:
      'Registro periódico da temperatura dos equipamentos de refrigeração e congelamento, com limites por tipo de equipamento e registro de ações corretivas.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_max_refrigeracao', label: 'Temperatura máxima — refrigeração', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
        scopeNote: 'Conservação de alimentos preparados sob refrigeração. Estados/municípios podem exigir limites menores (ex.: ≤4°C).',
      },
      {
        key: 'temp_max_camara_fria', label: 'Temperatura máxima — câmara fria', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
        scopeNote: 'Mesmo critério da refrigeração; ajustar conforme legislação local.',
      },
      {
        key: 'temp_max_freezer', label: 'Temperatura máxima — freezer/congelamento', value: -18, unit: '°C',
        source: RDC216, article: '4.8.16',
      },
    ],
    legalRefs: [{ norm: RDC216, article: '4.8.15 e 4.8.16', note: 'Conservação a frio de alimentos preparados' }],
    instructions: [
      'Registrar a temperatura dos equipamentos conforme a frequência definida no POP da unidade.',
      'Para leitura, aguardar a estabilização do termômetro de equipamento (ou termômetro calibrado posicionado no ponto central).',
      'Temperatura fora do limite: registrar "NC" e descrever a ação corretiva (ex.: ajuste de termostato, realocação de alimentos, acionamento de manutenção).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'identificacao',
        title: 'Identificação do Equipamento',
        fields: [
          {
            key: 'equipamento', label: 'Equipamento', type: 'text', required: true, width: 6,
            placeholder: 'Ex.: Geladeira 01 — Câmara de frios',
          },
          {
            key: 'tipo_equipamento', label: 'Tipo', type: 'select', required: true, width: 6,
            options: ['Geladeira', 'Freezer', 'Câmara fria', 'Balcão refrigerado', 'Outro'],
          },
          {
            key: 'localizacao', label: 'Localização', type: 'text', width: 6,
            placeholder: 'Ex.: Cozinha — preparo',
          },
          {
            key: 'termometro_id', label: 'Termômetro utilizado (identificação)', type: 'text', width: 6,
            help: 'Termômetro calibrado — ver planilha de calibração de equipamentos.',
          },
        ],
      },
      {
        key: 'leituras',
        title: 'Leituras de Temperatura',
        instruction: 'Preencher uma linha por verificação. Horário no formato HH:mm.',
        tables: [
          {
            key: 'leituras_tab', title: 'Leituras',
            addRows: true, minRows: 3, initialRows: 6, rowLabelPrefix: 'Verificação',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', required: true, colWidth: 10 },
              {
                key: 'temperatura', label: 'Temperatura (°C)', type: 'number', required: true, colWidth: 14,
                help: 'Valor registrado no termômetro do equipamento.',
                limitBy: {
                  column: 'tipo_equipamento',
                  rules: {
                    Geladeira: { max: 'temp_max_refrigeracao' },
                    Freezer: { max: 'temp_max_freezer' },
                    'Câmara fria': { max: 'temp_max_camara_fria' },
                    'Balcão refrigerado': { max: 'temp_max_refrigeracao' },
                  },
                },
              },
              {
                key: 'limite', label: 'Limite (°C)', type: 'number', colWidth: 12,
                help: 'Limite aplicável ao tipo de equipamento (parâmetro do modelo).',
                autofill: { type: 'limit', from: 'temperatura' },
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 10,
                options: ['C', 'NC', 'NA'], help: 'C = conforme; NC = não conforme; NA = não aplicável.',
              },
              {
                key: 'acao_corretiva', label: 'Ação corretiva', type: 'text', colWidth: 30,
                placeholder: 'Descrever quando NC',
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', colWidth: 20, autofill: 'responsible' },
            ],
          },
        ],
      },
      {
        key: 'verificacao',
        title: 'Verificação e Encerramento',
        fields: [
          { key: 'observacoes', label: 'Observações gerais', type: 'text', width: 12 },
          { key: 'verificado_por', label: 'Verificado por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 2. Temperatura nas etapas: recebimento, armazenamento, preparo e distribuição
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-temperatura-etapas',
    name: 'Controle de Temperatura nas Etapas de Recebimento, Armazenamento, Preparo e Distribuição',
    description:
      'Acompanhamento da temperatura dos alimentos ao longo das etapas do processo, com limites por etapa e registro de ações corretivas.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_min_quente', label: 'Temperatura mínima — conservação a quente', value: 60, unit: '°C',
        source: RDC216, article: '4.8.15',
        scopeNote: 'Conservação a quente: temperatura superior a 60°C por, no máximo, 6 horas.',
      },
      {
        key: 'temp_max_frio', label: 'Temperatura máxima — conservação a frio', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
      },
      {
        key: 'temp_max_frio_receb', label: 'Temperatura máxima — recebimento (refrigerados)', value: 5, unit: '°C',
        source: RDC216, article: '4.7.4',
        scopeNote: 'A RDC 216 exige a verificação (item 4.7.4); o limite em si segue a especificação do produto/fornecedor. Valor padrão configurável.',
      },
      {
        key: 'temp_max_congelado_receb', label: 'Temperatura máxima — recebimento (congelados)', value: -12, unit: '°C',
        source: 'Referência técnica de transporte',
        scopeNote: 'Referência usual para transporte de congelados; confirmar exigência local. No armazenamento, aplicar ≤ -18°C (RDC 216, 4.8.16).',
      },
    ],
    legalRefs: [
      { norm: RDC216, article: '4.7.4', note: 'Verificação de temperatura na recepção e no armazenamento' },
      { norm: RDC216, article: '4.8.15', note: 'Conservação a quente > 60°C por no máx. 6h' },
      { norm: RDC216, article: '4.8.16', note: 'Resfriamento 60°C→10°C em até 2h; refrigeração < 5°C; congelamento ≤ -18°C' },
    ],
    instructions: [
      'Selecionar a etapa e o alimento/preparação verificados.',
      'Medir a temperatura no centro do alimento (ou ponto de controle definido no POP), com termômetro calibrado e higienizado.',
      'Registro fora do limite → "NC" com ação corretiva e, quando aplicável, reavaliação após a correção.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'leituras',
        title: 'Verificações por Etapa',
        tables: [
          {
            key: 'etapas_tab', title: 'Registros de temperatura por etapa',
            addRows: true, minRows: 3, initialRows: 8, rowLabelPrefix: 'Registro',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', required: true, colWidth: 10 },
              {
                key: 'etapa', label: 'Etapa', type: 'select', required: true, colWidth: 16,
                options: ['Recebimento', 'Armazenamento', 'Preparo', 'Distribuição', 'Exposição'],
              },
              {
                key: 'alimento', label: 'Alimento / preparação', type: 'text', required: true, colWidth: 24,
              },
              {
                key: 'condicao', label: 'Condição', type: 'select', required: true, colWidth: 14,
                options: ['Quente', 'Refrigerado', 'Congelado'],
                help: 'Define o limite aplicável (quente ≥ 60°C; frio ≤ 5°C; congelado ≤ -18°C).',
              },
              { key: 'temperatura', label: 'Temperatura (°C)', type: 'number', required: true, colWidth: 14,
                limitBy: {
                  column: 'condicao',
                  rules: {
                    Quente: { min: 'temp_min_quente' },
                    Refrigerado: { max: 'temp_max_frio' },
                    Congelado: { max: 'temp_max_congelado_receb' },
                  },
                } },
              { key: 'status', label: 'Status', type: 'select', required: true, colWidth: 10, options: ['C', 'NC', 'NA'] },
              {
                key: 'acao_corretiva', label: 'Ação corretiva (quando NC)', type: 'text', colWidth: 30,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', colWidth: 18, autofill: 'responsible' },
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
  // 3. Monitoramento da cadeia quente e fria
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'monitoramento-cadeia-quente-fria',
    name: 'Monitoramento da Cadeia Quente e Fria',
    description:
      'Monitoramento da manutenção das temperaturas na cadeia quente (≥ 60°C) e fria (≤ 5°C), incluindo o controle de tempo de exposição.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['daily', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    params: [
      {
        key: 'temp_min_quente', label: 'Temperatura mínima — cadeia quente', value: 60, unit: '°C',
        source: RDC216, article: '4.8.15',
      },
      {
        key: 'tempo_max_quente', label: 'Tempo máximo de conservação a quente', value: 6, unit: 'h',
        source: RDC216, article: '4.8.15',
      },
      {
        key: 'temp_max_frio', label: 'Temperatura máxima — cadeia fria', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
      },
    ],
    legalRefs: [{ norm: RDC216, article: '4.8.15 e 4.8.16' }],
    instructions: [
      'Monitorar a temperatura dos alimentos no início e ao longo do período de distribuição.',
      'Cadeia quente: temperatura superior a 60°C por, no máximo, 6 horas. Após o limite, o alimento deve ser descartado ou resfriado conforme item 4.8.16 da RDC 216.',
      'Cadeia fria: manter abaixo de 5°C (preparados). Registros fora do limite exigem ação corretiva imediata.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'monitoramento',
        title: 'Monitoramento',
        tables: [
          {
            key: 'cadeia_tab', title: 'Registros de cadeia quente/fria',
            addRows: true, minRows: 3, initialRows: 8, rowLabelPrefix: 'Registro',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              { key: 'hora', label: 'Horário', type: 'time', required: true, colWidth: 10 },
              {
                key: 'tipo_cadeia', label: 'Cadeia', type: 'select', required: true, colWidth: 12,
                options: ['Quente', 'Fria'],
              },
              {
                key: 'alimento', label: 'Alimento / preparação', type: 'text', required: true, colWidth: 24,
              },
              {
                key: 'hora_inicio', label: 'Início da exposição', type: 'time', required: true, colWidth: 14,
              },
              { key: 'temperatura', label: 'Temperatura (°C)', type: 'number', required: true, colWidth: 14,
                limitBy: {
                  column: 'tipo_cadeia',
                  rules: {
                    Quente: { min: 'temp_min_quente' },
                    Fria: { max: 'temp_max_frio' },
                  },
                } },
              {
                key: 'tempo_total', label: 'Tempo total (h)', type: 'number', colWidth: 12,
                help: 'Para cadeia quente: tempo decorrido desde o início da exposição (máx. 6h).',
              },
              { key: 'status', label: 'Status', type: 'select', required: true, colWidth: 10, options: ['C', 'NC', 'NA'] },
              {
                key: 'acao_corretiva', label: 'Ação corretiva (quando NC)', type: 'text', colWidth: 30,
                placeholder: 'Ex.: reaquecimento, descarte, resfriamento controlado',
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', colWidth: 18, autofill: 'responsible' },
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
  // 4. Ações corretivas — temperaturas fora dos limites
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'acoes-corretivas-temperatura',
    name: 'Registro de Ações Corretivas — Temperaturas Fora dos Limites',
    description:
      'Registro estruturado das não conformidades de temperatura, com análise de causa, ação corretiva, responsável, prazo e verificação de eficácia.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.7.4 e 4.8.15/4.8.16', note: 'Obrigação de controle de temperatura' },
      { norm: RDC216, article: '4.11.3', note: 'Registros mantidos por no mínimo 30 dias a partir da data de preparação' },
    ],
    instructions: [
      'Registrar cada ocorrência de temperatura fora do limite, mesmo quando resolvida no ato.',
      'Definir responsável e prazo para cada ação; acompanhar até a verificação de eficácia.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'ocorrencias',
        title: 'Ocorrências e Ações Corretivas',
        tables: [
          {
            key: 'acoes_tab', title: 'Registros',
            addRows: true, minRows: 2, initialRows: 5, rowLabelPrefix: 'Ocorrência',
            overdue: {
              column: 'prazo', doneColumn: 'status', doneValues: ['Concluída'],
              label: 'Ação corretiva de temperatura',
            },
            columns: [
              { key: 'data_ocorrencia', label: 'Data da ocorrência', type: 'date', required: true, colWidth: 14 },
              {
                key: 'equipamento_ou_etapa', label: 'Equipamento / etapa', type: 'text', required: true, colWidth: 20,
              },
              {
                key: 'temperatura_registrada', label: 'Temperatura registrada (°C)', type: 'number', required: true, colWidth: 16,
              },
              {
                key: 'limite_aplicavel', label: 'Limite aplicável (°C)', type: 'number', colWidth: 14,
              },
              {
                key: 'descricao', label: 'Descrição da não conformidade', type: 'text', required: true, colWidth: 28,
              },
              {
                key: 'causa_provavel', label: 'Causa provável', type: 'text', colWidth: 20,
              },
              {
                key: 'acao_corretiva', label: 'Ação corretiva', type: 'text', required: true, colWidth: 28,
              },
              { key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 18, autofill: 'responsible' },
              { key: 'prazo', label: 'Prazo', type: 'date', required: true, colWidth: 12 },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 12,
                options: ['Pendente', 'Em andamento', 'Concluída'],
              },
              { key: 'verificacao_eficacia', label: 'Verificação de eficácia', type: 'text', colWidth: 24 },
              { key: 'verificado_em', label: 'Verificado em', type: 'date', colWidth: 12 },
            ],
          },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 5. Controle de temperatura do buffet frio
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-buffet-frio',
    name: 'Controle de Temperatura do Buffet Frio',
    description:
      'Formulário de controle de temperatura dos alimentos do buffet frio (saladas, frios e sobremesas), com duas verificações diárias (11:00 e 18:00) em duas datas configuráveis.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-17',
    periods: ['daily', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    pageOrientation: 'landscape',
    params: [
      {
        key: 'temp_max_buffet_frio', label: 'Temperatura máxima — buffet frio (exposição)', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
        scopeNote: 'Conservação de alimentos preparados sob refrigeração (inferior a 5°C). Estados/municípios podem exigir limites menores — ajustar.',
      },
      {
        key: 'tempo_max_exposicao', label: 'Tempo máximo de exposição', value: 4, unit: 'h',
        source: 'Parâmetro operacional (POP da unidade)',
        scopeNote: 'Parâmetro operacional interno a definir no POP da unidade — não é limite da RDC 216.',
      },
    ],
    legalRefs: [
      { norm: RDC216, article: '4.8.16', note: 'Conservação a frio de alimentos preparados (inferior a 5°C)' },
    ],
    instructions: [
      'Medir a temperatura no centro do alimento com termômetro calibrado e higienizado, nos horários de verificação definidos (padrão do formulário: 11:00 e 18:00 — ajustar ao POP da unidade).',
      'Registrar as duas datas de controle; quando o período tiver uma única data, preencher somente o primeiro controle.',
      'Temperatura acima do limite: registrar "NC" e descrever a ação corretiva (resfriamento, descarte conforme avaliação, ajuste do equipamento).',
      'Respeitar o tempo máximo de exposição definido no POP; os horários de verificação e a referência de temperatura são configuráveis.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'alimentos',
        title: 'Controle de Temperatura — Alimentos do Buffet Frio',
        instruction: 'Uma linha por alimento/preparação. Temperaturas em °C nos horários de verificação.',
        tables: [
          {
            key: 'alimentos_tab', title: 'Buffet Frio — Controle de Temperatura',
            addRows: true, minRows: 1, initialRows: BUFFET_FRIO_ALIMENTOS.length,
            initialRowValues: BUFFET_FRIO_ALIMENTOS.map((alimento) => ({ alimento })),
            rowLabelPrefix: 'Item',
            columns: [
              { key: 'alimento', label: 'Alimento / preparação', type: 'text', required: true, colWidth: 26 },
              { key: 'data', label: 'Data do 1º controle', type: 'date', required: true, colWidth: 13, autofill: 'date' },
              {
                key: 'temp1_11', label: 'Temp. 11:00 (°C)', type: 'number', required: true, colWidth: 12,
                maxParam: 'temp_max_buffet_frio',
                help: 'Primeira verificação do 1º controle (horário padrão 11:00 — ajustar ao POP).',
              },
              {
                key: 'temp1_18', label: 'Temp. 18:00 (°C)', type: 'number', required: true, colWidth: 12,
                maxParam: 'temp_max_buffet_frio',
                help: 'Segunda verificação do 1º controle (horário padrão 18:00 — ajustar ao POP).',
              },
              { key: 'data2', label: 'Data do 2º controle', type: 'date', required: true, colWidth: 13, autofill: 'dateEnd' },
              {
                key: 'temp2_11', label: 'Temp. 11:00 (°C)', type: 'number', required: true, colWidth: 12,
                maxParam: 'temp_max_buffet_frio',
                help: 'Primeira verificação do 2º controle (horário padrão 11:00 — ajustar ao POP).',
              },
              {
                key: 'temp2_18', label: 'Temp. 18:00 (°C)', type: 'number', required: true, colWidth: 12,
                maxParam: 'temp_max_buffet_frio',
                help: 'Segunda verificação do 2º controle (horário padrão 18:00 — ajustar ao POP).',
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 8,
                options: ['C', 'NC', 'NA'], help: 'C = conforme; NC = não conforme; NA = não aplicável.',
              },
              {
                key: 'acao_corretiva', label: 'Observações / ação corretiva', type: 'text', colWidth: 24,
                placeholder: 'Descrever quando NC',
              },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Responsáveis e Encerramento',
        fields: [
          {
            key: 'responsavel_preenchimento', label: 'Responsável pelo preenchimento', type: 'text',
            required: true, width: 6, autofill: 'responsible',
          },
          { key: 'observacoes_gerais', label: 'Observações gerais', type: 'text', width: 6 },
          { key: 'verificado_por', label: 'Verificado por (nome)', type: 'text', width: 6 },
          { key: 'verificado_em', label: 'Data da verificação', type: 'date', width: 6 },
        ],
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────────
  // 6. Controle diário de temperaturas de equipamentos (grade semanal)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-diario-temperaturas-semana',
    name: 'Controle Diário de Temperaturas de Equipamentos',
    description:
      'Grade semanal de leituras de temperatura dos equipamentos de frio e quente (câmaras, freezers, balcões, estufas), com duas leituras por dia (manhã e noite) e limite aplicável por tipo de equipamento.',
    category: 'temperaturas',
    version: 1,
    updatedAt: '2026-10-17',
    periods: ['weekly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    pageOrientation: 'landscape',
    params: [
      {
        key: 'temp_max_refrigeracao', label: 'Temperatura máxima — refrigeração', value: 5, unit: '°C',
        source: RDC216, article: '4.8.16',
        scopeNote: 'Conservação de alimentos preparados sob refrigeração. Estados/municípios podem exigir limites menores (ex.: ≤4°C).',
      },
      {
        key: 'temp_max_freezer', label: 'Temperatura máxima — freezer/congelamento', value: -18, unit: '°C',
        source: RDC216, article: '4.8.16',
      },
      {
        key: 'temp_min_quente', label: 'Temperatura mínima — conservação a quente', value: 60, unit: '°C',
        source: RDC216, article: '4.8.15',
        scopeNote: 'Conservação a quente: temperatura superior a 60°C por, no máximo, 6 horas.',
      },
    ],
    legalRefs: [
      { norm: RDC216, article: '4.8.15 e 4.8.16', note: 'Conservação a quente (> 60°C) e a frio (refrigeração < 5°C; congelamento ≤ -18°C)' },
    ],
    instructions: [
      'Registrar a leitura de manhã e de noite de cada equipamento, em °C, usando termômetro de equipamento ou termômetro calibrado.',
      'O limite aplicável depende do tipo do equipamento (Congelamento ≤ -18°C; Refrigeração ≤ 5°C; Quente ≥ 60°C). Confira o tipo de cada linha — a lista inicial é editável.',
      'Leitura fora do limite: registrar "NC" e descrever a ação corretiva (ajuste de termostato, realocação de alimentos, acionamento de manutenção).',
      'O status da semana (C/NC/NA) é classificado a partir das leituras digitadas; preencha-o manualmente quando usar a planilha em branco.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'periodo',
        title: 'Período e Identificação',
        fields: [
          { key: 'data_inicio', label: 'Data de início da semana', type: 'date', required: true, width: 6, autofill: 'date' },
          { key: 'data_fim', label: 'Data de fim da semana', type: 'date', required: true, width: 6, autofill: 'dateEnd' },
        ],
      },
      {
        key: 'equipamentos',
        title: 'Equipamentos — Leituras da Semana',
        instruction: 'Uma linha por equipamento. Duas leituras por dia (manhã e noite), em °C.',
        tables: [
          {
            key: 'equipamentos_tab', title: 'Controle Diário de Temperaturas',
            addRows: true, minRows: 1, initialRows: EQUIPAMENTOS_SEMANAIS.length,
            initialRowValues: EQUIPAMENTOS_SEMANAIS.map((eq) => ({ equipamento: eq.nome, tipo: eq.tipo })),
            rowLabelPrefix: 'Equipamento',
            columns: [
              { key: 'equipamento', label: 'Equipamento', type: 'text', required: true, colWidth: 24 },
              {
                key: 'tipo', label: 'Tipo', type: 'select', required: true, colWidth: 12,
                options: ['Congelamento', 'Refrigeração', 'Quente'],
                help: 'Define o limite aplicável às leituras da linha.',
              },
              { key: 'seg_manha', label: 'Seg. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'seg_noite', label: 'Seg. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'ter_manha', label: 'Ter. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'ter_noite', label: 'Ter. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'qua_manha', label: 'Qua. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'qua_noite', label: 'Qua. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'qui_manha', label: 'Qui. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'qui_noite', label: 'Qui. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'sex_manha', label: 'Sex. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'sex_noite', label: 'Sex. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'sab_manha', label: 'Sáb. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'sab_noite', label: 'Sáb. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'dom_manha', label: 'Dom. manhã (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              { key: 'dom_noite', label: 'Dom. noite (°C)', type: 'number', required: true, colWidth: 9, limitBy: { column: 'tipo', rules: { Congelamento: { max: 'temp_max_freezer' }, Refrigeração: { max: 'temp_max_refrigeracao' }, Quente: { min: 'temp_min_quente' } } } },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 8,
                options: ['C', 'NC', 'NA'], help: 'Classificação da semana: C = conforme; NC = não conforme; NA = não aplicável.',
              },
              {
                key: 'acao_corretiva', label: 'Observação / ação corretiva', type: 'text', colWidth: 22,
                placeholder: 'Descrever quando NC',
              },
            ],
          },
        ],
      },
      {
        key: 'encerramento',
        title: 'Responsáveis e Conferência',
        fields: [
          {
            key: 'responsavel_preenchimento', label: 'Responsável pelo preenchimento', type: 'text',
            required: true, width: 6, autofill: 'responsible',
          },
          { key: 'responsavel_turno', label: 'Responsável pelo turno (manhã/noite)', type: 'text', width: 6 },
          {
            key: 'conferencia_gerente', label: 'Conferência do gerente/responsável (nome e assinatura)', type: 'text', width: 6,
            help: 'Registrar nome e assinatura do responsável pela conferência das leituras.',
          },
          { key: 'observacoes_gerais', label: 'Observações gerais', type: 'text', width: 6 },
        ],
      },
    ],
  },
];
