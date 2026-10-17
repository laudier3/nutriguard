import type { SheetTemplate } from '../sheets.types';

// ===================================================================
// Categoria E — Equipe e Conformidade
//
// Referências: RDC Anvisa 216/2004 (itens 4.1.2, 4.1.3, 4.6) e NR-7
// (PCMSO/ASO). Dados ocupacionais são protegidos pela LGPD: o acesso
// é restrito por permissão e o preenchimento é opcional.
// ===================================================================

const RDC216 = 'RDC Anvisa nº 216/2004';

export const equipeTemplates: SheetTemplate[] = [
  // ─────────────────────────────────────────────────────────────────
  // 22. Controle de treinamentos e capacitações
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'controle-treinamentos',
    name: 'Controle de Treinamentos e Capacitações',
    description:
      'Registro dos treinamentos realizados: tema, conteúdo, carga horária, responsável, participantes e validade da capacitação.',
    category: 'equipe',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.1.2', note: 'Responsável pelas atividades de manipulação capacitado em curso com conteúdo mínimo' },
      { norm: RDC216, article: '4.1.3', note: 'Manipuladores supervisionados e capacitados periodicamente em higiene pessoal, manipulação higiênica e DTA' },
    ],
    instructions: [
      'Registrar cada capacitação realizada, com lista de participantes na planilha complementar.',
      'Manter os certificados/atas arquivados como evidência.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'treinamentos',
        title: 'Treinamentos',
        tables: [
          {
            key: 'treinamentos_tab', title: 'Capacitações realizadas',
            addRows: true, minRows: 1, initialRows: 4, rowLabelPrefix: 'Treinamento',
            columns: [
              { key: 'data', label: 'Data', type: 'date', required: true, colWidth: 12, autofill: 'date' },
              {
                key: 'tema', label: 'Tema / conteúdo', type: 'text', required: true, colWidth: 28,
              },
              {
                key: 'carga_horaria', label: 'Carga horária (h)', type: 'number', required: true, colWidth: 12,
              },
              {
                key: 'ministrante', label: 'Ministrante / responsável', type: 'text', required: true, colWidth: 22,
              },
              {
                key: 'num_participantes', label: 'Nº de participantes', type: 'integer', colWidth: 12,
              },
              {
                key: 'modalidade', label: 'Modalidade', type: 'select', colWidth: 14,
                options: ['Presencial', 'Online', 'Híbrida'],
              },
              {
                key: 'avaliacao', label: 'Avaliação aplicada', type: 'select', colWidth: 14,
                options: ['Sim', 'Não'],
              },
              {
                key: 'eficacia', label: 'Verificação de eficácia', type: 'text', colWidth: 24,
              },
              {
                key: 'proxima_reciclagem', label: 'Próxima reciclagem prevista', type: 'date', colWidth: 14,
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
  // 23. Registro de participação em treinamentos
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'registro-participacao-treinamentos',
    name: 'Registro de Participação em Treinamentos',
    description:
      'Lista de presença dos treinamentos, com identificação dos participantes e assinatura de ciência.',
    category: 'equipe',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [{ norm: RDC216, article: '4.1.3', note: 'Capacitação periódica dos manipuladores' }],
    instructions: [
      'Preencher uma linha por participante.',
      'Assinatura: nome completo digitado pelo participante (ou registro manual na via impressa, quando aplicável).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'identificacao',
        title: 'Identificação do Treinamento',
        fields: [
          { key: 'tema', label: 'Tema do treinamento', type: 'text', required: true, width: 6 },
          { key: 'data_treinamento', label: 'Data', type: 'date', required: true, width: 3 },
          { key: 'ministrante', label: 'Ministrante', type: 'text', required: true, width: 6 },
          { key: 'carga_horaria', label: 'Carga horária (h)', type: 'number', width: 3 },
        ],
      },
      {
        key: 'participantes',
        title: 'Participantes',
        tables: [
          {
            key: 'participantes_tab', title: 'Lista de presença',
            addRows: true, minRows: 2, initialRows: 6, rowLabelPrefix: 'Participante',
            columns: [
              {
                key: 'nome', label: 'Nome completo', type: 'text', required: true, colWidth: 30,
              },
              {
                key: 'funcao', label: 'Função', type: 'text', colWidth: 20,
              },
              {
                key: 'assinatura', label: 'Assinatura (nome digitado)', type: 'signature', required: true, colWidth: 26,
              },
              {
                key: 'presente', label: 'Presente', type: 'select', required: true, colWidth: 10,
                options: ['Sim', 'Não'],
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
  // 24. Vencimentos de documentos ocupacionais (ASO e afins)
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'vencimentos-documentos-ocupacionais',
    name: 'Controle Administrativo de Vencimentos de Documentos Ocupacionais (ASO)',
    description:
      'Controle administrativo dos vencimentos de documentos ocupacionais da equipe (ex.: ASO). Uso restrito conforme NR-7 e LGPD — não registrar diagnósticos nem dados de saúde.',
    category: 'equipe',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      {
        norm: 'NR-7 (Portaria MTP nº 6.734/2022)',
        article: 'item 7.5.19',
        note: 'ASO emitido pelo médico do trabalho responsável pelo PCMSO; periodicidade conforme risco ocupacional e item 7.5.19.2. A NR-7 aplica-se conforme o enquadramento da empresa (empregados CLT).',
      },
      { norm: 'LGPD (Lei nº 13.709/2018)', article: 'art. 6º e 11', note: 'Dados de saúde são sensíveis — registrar apenas vencimento/status administrativo, nunca diagnósticos ou resultados de exames.' },
    ],
    instructions: [
      'Registrar apenas dados administrativos: colaborador, tipo de documento, data de emissão e vencimento.',
      'NÃO registrar diagnósticos, resultados de exames, CID ou qualquer dado de saúde (LGPD, art. 11).',
      'Aplicabilidade da NR-7 depende do vínculo e do enquadramento da empresa; para terceirizados, verificar responsabilidade do empregador.',
      'Documentos vencidos ou a vencer em até 30 dias geram alerta para agendamento da renovação.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'documentos',
        title: 'Documentos Ocupacionais',
        tables: [
          {
            key: 'documentos_tab', title: 'Vencimentos',
            addRows: true, minRows: 1, initialRows: 4, rowLabelPrefix: 'Colaborador',
            expiry: { column: 'vencimento', days: 30, label: 'Documento ocupacional' },
            columns: [
              {
                key: 'colaborador', label: 'Colaborador', type: 'text', required: true, colWidth: 24,
              },
              {
                key: 'funcao', label: 'Função', type: 'text', colWidth: 16,
              },
              {
                key: 'tipo_documento', label: 'Tipo de documento', type: 'select', required: true, colWidth: 20,
                options: ['ASO admissional', 'ASO periódico', 'ASO demissional', 'ASO retorno ao trabalho', 'Outro documento ocupacional'],
              },
              {
                key: 'data_emissao', label: 'Data de emissão', type: 'date', colWidth: 14,
              },
              {
                key: 'vencimento', label: 'Vencimento', type: 'date', required: true, colWidth: 14,
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 12,
                options: ['Válido', 'A vencer', 'Vencido', 'Agendado'],
              },
              {
                key: 'renovacao_prevista', label: 'Renovação prevista', type: 'date', colWidth: 14,
              },
              {
                key: 'responsavel', label: 'Responsável pelo acompanhamento', type: 'text', colWidth: 22, autofill: 'responsible',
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
  // 25. Checklist de auditoria interna e não conformidades
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'auditoria-interna',
    name: 'Checklist de Auditoria Interna e Acompanhamento de Não Conformidades',
    description:
      'Checklist de auditoria interna das boas práticas, com cálculo do percentual de conformidade e acompanhamento das não conformidades.',
    category: 'equipe',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: 'Anexo II', note: 'Roteiro de inspeção da RDC 216 pode orientar a auditoria interna' },
    ],
    instructions: [
      'Avaliar cada item como C (conforme), NC (não conforme) ou NA (não aplicável).',
      'O percentual de conformidade considera apenas os itens avaliados (C e NC); itens NA não entram no cálculo.',
      'Toda NC deve gerar plano de ação (use também a planilha de Plano de Ação).',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'auditoria',
        title: 'Itens de Auditoria',
        tables: [
          {
            key: 'auditoria_tab', title: 'Checklist de auditoria interna',
            addRows: true, minRows: 5, initialRows: 12, rowLabelPrefix: 'Item',
            columns: [
              {
                key: 'criterio', label: 'Critério avaliado', type: 'text', required: true, colWidth: 34,
                placeholder: 'Ex.: Temperatura das geladeiras registrada e conforme',
              },
              {
                key: 'avaliacao', label: 'Avaliação', type: 'select', required: true, colWidth: 12,
                options: ['C', 'NC', 'NA'],
              },
              {
                key: 'evidencia', label: 'Evidência observada', type: 'text', colWidth: 28,
              },
              {
                key: 'referencia', label: 'Referência normativa', type: 'text', colWidth: 20,
                placeholder: 'Ex.: RDC 216, 4.8.16',
              },
              {
                key: 'severidade', label: 'Severidade (quando NC)', type: 'select', colWidth: 14,
                options: ['Baixa', 'Média', 'Alta', 'Crítica'],
              },
              {
                key: 'observacao', label: 'Observação', type: 'text', colWidth: 24,
              },
            ],
          },
        ],
      },
      {
        key: 'resultados',
        title: 'Resultados',
        fields: [
          {
            key: 'conformidade_percent', label: '% de conformidade', type: 'calculated', readonly: true, width: 3,
            formula: { op: 'conformity', table: 'auditoria_tab', column: 'avaliacao', decimals: 1 },
          },
          {
            key: 'total_nc', label: 'Total de não conformidades', type: 'calculated', readonly: true, width: 3,
            formula: { op: 'count', table: 'auditoria_tab', column: 'avaliacao', match: 'NC' },
          },
          { key: 'auditores', label: 'Auditor(es)', type: 'text', width: 6 },
          { key: 'data_auditoria', label: 'Data da auditoria', type: 'date', width: 3 },
          { key: 'conclusao', label: 'Conclusão geral', type: 'text', width: 12 },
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
  // 26. Plano de ação
  // ─────────────────────────────────────────────────────────────────
  {
    id: 'plano-acao',
    name: 'Plano de Ação — Responsável, Prazo, Prioridade e Status',
    description:
      'Plano de ação para tratamento das não conformidades: descrição, responsável, prazo, prioridade e acompanhamento do status.',
    category: 'equipe',
    version: 1,
    updatedAt: '2026-10-16',
    periods: ['monthly', 'custom'],
    unitRequired: true,
    responsibleRequired: true,
    legalRefs: [
      { norm: RDC216, article: '4.2.2 e 4.11.3', note: 'Registro das correções e manutenção dos registros' },
    ],
    instructions: [
      'Cada não conformidade (auditoria, inspeção, rotina) deve gerar uma ação.',
      'Prioridade: Alta (risco sanitário imediato), Média, Baixa.',
      'Ações com prazo vencido e não concluídas geram alerta.',
    ],
    signature: { fill: true, verify: true },
    sections: [
      {
        key: 'acoes',
        title: 'Plano de Ação',
        tables: [
          {
            key: 'acoes_tab', title: 'Ações',
            addRows: true, minRows: 2, initialRows: 5, rowLabelPrefix: 'Ação',
            overdue: {
              column: 'prazo', doneColumn: 'status', doneValues: ['Concluída'],
              label: 'Plano de ação',
            },
            columns: [
              {
                key: 'descricao', label: 'Não conformidade / ação', type: 'text', required: true, colWidth: 30,
              },
              {
                key: 'origem', label: 'Origem', type: 'select', colWidth: 16,
                options: ['Auditoria interna', 'Inspeção', 'Rotina', 'Reclamação', 'Órgão fiscalizador', 'Outra'],
              },
              {
                key: 'responsavel', label: 'Responsável', type: 'text', required: true, colWidth: 20, autofill: 'responsible',
              },
              { key: 'prazo', label: 'Prazo', type: 'date', required: true, colWidth: 12 },
              {
                key: 'prioridade', label: 'Prioridade', type: 'select', required: true, colWidth: 12,
                options: ['Alta', 'Média', 'Baixa'],
              },
              {
                key: 'status', label: 'Status', type: 'select', required: true, colWidth: 14,
                options: ['Pendente', 'Em andamento', 'Concluída'],
              },
              {
                key: 'conclusao', label: 'Data de conclusão', type: 'date', colWidth: 14,
              },
              {
                key: 'verificacao', label: 'Verificação de eficácia', type: 'text', colWidth: 24,
              },
              {
                key: 'verificado_por', label: 'Verificado por', type: 'text', colWidth: 18,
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
];
