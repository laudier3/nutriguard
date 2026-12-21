/**
 * Checklists prontos baseados nas RDCs — semeados automaticamente para toda
 * empresa nova (item 5 da auditoria): conta nova já nasce com a RDC 216,
 * RDC 275 e RDC 429 prontas para aplicar, agrupadas por seção e com a base
 * legal em cada item.
 */

export interface TemplateQuestion {
  text: string;
  reference: string;
  type?: string;
  weight?: number;
  required?: boolean;
  helpText?: string;
}

export interface TemplateSection {
  title: string;
  description?: string;
  questions: TemplateQuestion[];
}

export interface ChecklistTemplate {
  name: string;
  description: string;
  category: string;
  sections: TemplateSection[];
}

const Q = (text: string, reference: string, extra?: Partial<TemplateQuestion>): TemplateQuestion => ({
  text,
  reference,
  type: 'YES_NO',
  weight: 1,
  required: true,
  ...extra,
});

// =====================================================================
// RDC 216/2004 — Boas Práticas para Serviços de Alimentação (itens reais)
// =====================================================================
export const RDC216_TEMPLATE: ChecklistTemplate = {
  name: 'Checklist RDC 216/2004 — Boas Práticas (completo)',
  description:
    'Checklist completo baseado na RDC 216/2004 (ANVISA) — Regulamento Técnico de Boas Práticas para Serviços de Alimentação, agrupado por seção com a base legal de cada item.',
  category: 'Boas Práticas',
  sections: [
    {
      title: '1. Edificação e Instalações',
      questions: [
        Q('A edificação e as instalações são projetadas de forma a possibilitar um fluxo ordenado e sem cruzamentos em todas as etapas da preparação de alimentos?', 'RDC 216/2004 — 4.1.1'),
        Q('O acesso às instalações é controlado e independente, não comum a outros usos?', 'RDC 216/2004 — 4.1.2'),
        Q('O dimensionamento da edificação e das instalações é compatível com todas as operações?', 'RDC 216/2004 — 4.1.3'),
        Q('Existe separação entre as diferentes atividades (por meios físicos ou outros meios eficazes) para evitar contaminação cruzada?', 'RDC 216/2004 — 4.1.4'),
        Q('Piso, paredes e teto possuem revestimento liso, impermeável e lavável, em adequado estado de conservação?', 'RDC 216/2004 — 4.1.5'),
        Q('As portas e janelas são ajustadas aos batentes e as janelas possuem telas milimétricas removíveis e limpas?', 'RDC 216/2004 — 4.1.6'),
        Q('As instalações são abastecidas de água corrente e dispõem de conexões com rede de esgoto ou fossa séptica?', 'RDC 216/2004 — 4.1.7'),
        Q('As caixas de gordura e de esgoto possuem dimensão compatível com o volume de resíduos e estão localizadas fora da área de preparação e armazenamento?', 'RDC 216/2004 — 4.1.8'),
        Q('As áreas internas e externas do estabelecimento estão livres de objetos em desuso ou estranhos ao ambiente?', 'RDC 216/2004 — 4.1.9'),
        Q('A iluminação da área de preparação proporciona visualização adequada, sem sombras ou reflexos excessivos?', 'RDC 216/2004 — 4.1.10'),
        Q('As luminárias estão protegidas contra explosão e quedas acidentais?', 'RDC 216/2004 — 4.1.11'),
        Q('As instalações elétricas estão embutidas ou protegidas em tubulações externas e íntegras?', 'RDC 216/2004 — 4.1.12'),
        Q('A ventilação garante a renovação do ar e mantém o ambiente livre de fungos, gases, fumaça e condensação de vapores?', 'RDC 216/2004 — 4.1.13'),
        Q('Os equipamentos de climatização/ventilação mecânica possuem filtros adequados e passam por higienização periódica?', 'RDC 216/2004 — 4.1.14'),
        Q('As instalações sanitárias possuem lavatórios e estão supridas de produtos de higiene pessoal (papel higiênico, sabonete líquido antisséptico, toalhas descartáveis)?', 'RDC 216/2004 — 4.1.15'),
        Q('Existem lavatórios exclusivos para a higiene das mãos na área de manipulação, em posições estratégicas?', 'RDC 216/2004 — 4.1.16'),
        Q('Equipamentos, móveis e utensílios estão em número suficiente, em adequado estado de conservação e resistem a repetidas operações de limpeza e desinfecção?', 'RDC 216/2004 — 4.1.17'),
        Q('As superfícies dos equipamentos, móveis e utensílios são lisas, impermeáveis, laváveis e isentas de rugosidades e frestas?', 'RDC 216/2004 — 4.1.18'),
      ],
    },
    {
      title: '2. Higienização de Instalações, Equipamentos, Móveis e Utensílios',
      questions: [
        Q('As instalações, equipamentos, móveis e utensílios são mantidos em condições higiênico-sanitárias apropriadas?', 'RDC 216/2004 — 4.2.1'),
        Q('As caixas de gordura são periodicamente limpas e há registro das operações?', 'RDC 216/2004 — 4.2.2'),
        Q('As operações de limpeza e desinfecção são realizadas por funcionários comprovadamente capacitados e com frequência que garanta a manutenção das condições higiênicas?', 'RDC 216/2004 — 4.2.3'),
        Q('Os produtos saneantes utilizados são regularizados pelo Ministério da Saúde e aplicados conforme as instruções do rótulo?', 'RDC 216/2004 — 4.2.4'),
        Q('Os utensílios e equipamentos utilizados na higienização são próprios para a atividade e conservados limpos em local apropriado?', 'RDC 216/2004 — 4.2.5'),
        Q('Há POP de higienização das instalações, equipamentos, móveis e utensílios implementado (RDC 275/2002)?', 'RDC 216/2004 — 4.2 c/c RDC 275/2002'),
      ],
    },
    {
      title: '3. Controle Integrado de Vetores e Pragas Urbanas',
      questions: [
        Q('A edificação e as áreas adjacentes são submetidas a controle integrado de vetores e pragas urbanas, com registro das medidas adotadas?', 'RDC 216/2004 — 4.3.1'),
        Q('Quando aplicado o controle químico, a empresa especializada é regularizada e os produtos são aprovados para uso em áreas de alimentos?', 'RDC 216/2004 — 4.3.2'),
        Q('Antes da aplicação do controle químico, os alimentos, utensílios e equipamentos estão devidamente protegidos?', 'RDC 216/2004 — 4.3.3'),
      ],
    },
    {
      title: '4. Abastecimento de Água',
      questions: [
        Q('É utilizada somente água potável para manipulação de alimentos?', 'RDC 216/2004 — 4.4.1'),
        Q('Quando utilizada solução alternativa de abastecimento, a potabilidade é atestada semestralmente por laudos laboratoriais?', 'RDC 216/2004 — 4.4.2'),
        Q('O gelo para utilização em alimentos é fabricado a partir de água potável e manipulado em condições higiênicas?', 'RDC 216/2004 — 4.4.3'),
        Q('O vapor, quando utilizado em contato com alimentos, é produzido a partir de água potável?', 'RDC 216/2004 — 4.4.4'),
        Q('O reservatório de água é edificado e/ou revestido de materiais que não comprometam a qualidade da água, e é higienizado a cada 6 meses com registro?', 'RDC 216/2004 — 4.4.5 c/c RDC 275/2002'),
      ],
    },
    {
      title: '5. Manejo dos Resíduos',
      questions: [
        Q('O estabelecimento dispõe de recipientes identificados, íntegros, de fácil higienização e com tampas acionadas sem contato manual?', 'RDC 216/2004 — 4.5.1'),
        Q('Os resíduos são frequentemente coletados e estocados em local fechado e isolado da área de preparação e armazenamento?', 'RDC 216/2004 — 4.5.2'),
      ],
    },
    {
      title: '6. Manipuladores',
      questions: [
        Q('O controle da saúde dos manipuladores é registrado e realizado de acordo com a legislação específica (atestados de saúde ocupacional)?', 'RDC 216/2004 — 4.6.1'),
        Q('Manipuladores com lesões, sintomas de enfermidades ou suspeita de problemas de saúde são afastados da atividade de preparação de alimentos?', 'RDC 216/2004 — 4.6.2'),
        Q('Os manipuladores apresentam asseio pessoal, uniformes compatíveis com a atividade, conservados e limpos?', 'RDC 216/2004 — 4.6.3'),
        Q('Os uniformes são trocados, no mínimo, diariamente e usados exclusivamente nas dependências internas do estabelecimento?', 'RDC 216/2004 — 4.6.4'),
        Q('Os manipuladores lavam cuidadosamente as mãos ao chegar ao trabalho, antes e após manipular alimentos, após tocar em materiais contaminados, após usar os sanitários e sempre que se fizer necessário?', 'RDC 216/2004 — 4.6.5'),
        Q('Os manipuladores não fumam, não falam desnecessariamente, não cantam, assobiam, espirram, cospem ou praticam outros atos que possam contaminar o alimento durante a manipulação?', 'RDC 216/2004 — 4.6.6'),
        Q('Os manipuladores usam cabelos presos e protegidos por redes, toucas ou outros acessórios apropriados, e não usam barba?', 'RDC 216/2004 — 4.6.7'),
        Q('Os visitantes cumprem os requisitos de higiene e saúde estabelecidos para os manipuladores?', 'RDC 216/2004 — 4.6.8'),
      ],
    },
    {
      title: '7. Matérias-Primas, Ingredientes e Embalagens',
      questions: [
        Q('Os serviços de alimentação especificam os critérios para avaliação e seleção dos fornecedores de matérias-primas, ingredientes e embalagens?', 'RDC 216/2004 — 4.7.1'),
        Q('A recepção das matérias-primas, ingredientes e embalagens é realizada em área protegida e limpa?', 'RDC 216/2004 — 4.7.2'),
        Q('As matérias-primas e ingredientes são submetidos à inspeção e aprovados na recepção (validade, temperatura, integridade das embalagens)?', 'RDC 216/2004 — 4.7.3'),
        Q('As embalagens primárias das matérias-primas e ingredientes estão íntegras?', 'RDC 216/2004 — 4.7.4'),
        Q('A temperatura das matérias-primas e ingredientes é verificada nas etapas de recepção e armazenamento?', 'RDC 216/2004 — 4.7.5'),
        Q('Os lotes reprovados ou com prazos de validade vencidos são imediatamente devolvidos ao fornecedor ou descartados de forma adequada?', 'RDC 216/2004 — 4.7.6'),
        Q('As matérias-primas e ingredientes são armazenados sobre paletes, estrados e/ou prateleiras, respeitando o espaçamento mínimo para garantir ventilação, limpeza e conservação?', 'RDC 216/2004 — 4.7.7'),
        Q('Quando não utilizadas em sua totalidade, as matérias-primas são adequadamente acondicionadas e identificadas com, no mínimo: designação do produto, data de fracionamento e prazo de validade?', 'RDC 216/2004 — 4.7.8'),
        Q('Os funcionários responsáveis pela recepção das mercadorias são capacitados para a atividade?', 'RDC 216/2004 — 4.7.9'),
      ],
    },
    {
      title: '8. Preparação do Alimento',
      questions: [
        Q('Os alimentos são manipulados com o mínimo de contato manual e os utensílios de apoio são higienizados?', 'RDC 216/2004 — 4.8.1'),
        Q('O tratamento térmico garante que todas as partes do alimento atinjam temperatura de, no mínimo, 70°C (ou combinações de tempo e temperatura cientificamente validadas)?', 'RDC 216/2004 — 4.8.2'),
        Q('Os óleos e gorduras utilizados nas frituras são aquecidos a temperaturas não superiores a 180°C?', 'RDC 216/2004 — 4.8.3'),
        Q('Os óleos e gorduras são substituídos imediatamente quando há sinais de alteração (escurecimento, espuma, fumaça, odor)?', 'RDC 216/2004 — 4.8.4'),
        Q('O descongelamento é realizado em condições de refrigeração (temperatura inferior a 5°C), em forno de micro-ondas (se o alimento for imediatamente submetido à cocção) ou como parte do processo de cocção?', 'RDC 216/2004 — 4.8.5'),
        Q('Os alimentos submetidos ao descongelamento não são recongelados?', 'RDC 216/2004 — 4.8.6'),
        Q('Após a cocção, os alimentos preparados são mantidos em condições de tempo e temperatura que não favoreçam a multiplicação microbiana?', 'RDC 216/2004 — 4.8.7'),
        Q('Na conservação a quente, os alimentos são mantidos a temperatura superior a 60°C por, no máximo, 6 horas?', 'RDC 216/2004 — 4.8.8'),
        Q('Na conservação sob refrigeração ou congelamento, os alimentos são mantidos a temperaturas inferiores a 5°C (refrigerados) ou conforme recomendações do fabricante (congelados)?', 'RDC 216/2004 — 4.8.9'),
        Q('O resfriamento de alimentos preparados reduz a temperatura de 60°C a 10°C em até 2 horas?', 'RDC 216/2004 — 4.8.10'),
        Q('O prazo máximo de consumo de alimento preparado e conservado sob refrigeração (4°C ou inferior) é de 5 dias?', 'RDC 216/2004 — 4.8.11'),
        Q('Quando utilizados, os ovos são higienizados antes do uso e utilizados imediatamente?', 'RDC 216/2004 — 4.8.12'),
        Q('Os alimentos são bem cozidos, atingindo 74°C no centro geométrico (ovos: gema e clara duras)?', 'RDC 216/2004 — 4.8.13'),
        Q('Os funcionários que manipulam alimentos crus realizam a lavagem e a antissepsia das mãos antes de manusear alimentos preparados?', 'RDC 216/2004 — 4.8.14'),
      ],
    },
    {
      title: '9. Armazenamento e Transporte do Alimento Preparado',
      questions: [
        Q('Os alimentos preparados mantidos na área de armazenamento ou aguardando transporte estão identificados e protegidos contra contaminantes?', 'RDC 216/2004 — 4.9.1'),
        Q('A temperatura do alimento preparado é monitorada durante a distribuição/transporte?', 'RDC 216/2004 — 4.9.2'),
        Q('Os meios de transporte do alimento preparado são higienizados e possuem cobertura para proteção da carga, e não transportam outras cargas que comprometam a segurança do alimento?', 'RDC 216/2004 — 4.9.3'),
      ],
    },
    {
      title: '10. Exposição ao Consumo do Alimento Preparado',
      questions: [
        Q('As áreas de exposição e os equipamentos de exposição/distribuição são mantidos em adequadas condições de higiene?', 'RDC 216/2004 — 4.10.1'),
        Q('Os equipamentos de exposição/distribuição possuem barreiras de proteção contra contaminação e dispositivos que garantam a manutenção da temperatura?', 'RDC 216/2004 — 4.10.2'),
        Q('Os utensílios utilizados na distribuição são descartáveis ou devidamente higienizados?', 'RDC 216/2004 — 4.10.3'),
        Q('Ornamentos e plantas na área de consumação não constituem fonte de contaminação para os alimentos?', 'RDC 216/2004 — 4.10.4'),
        Q('A área de manipulação e consumo não é utilizada para atividades não relacionadas à atividade-fim?', 'RDC 216/2004 — 4.10.5'),
      ],
    },
    {
      title: '11. Documentação e Registro',
      questions: [
        Q('O serviço de alimentação dispõe de Manual de Boas Práticas e de Procedimentos Operacionais Padronizados (POPs), acessíveis aos funcionários e disponíveis à autoridade sanitária?', 'RDC 216/2004 — 4.11.1'),
        Q('Os POPs contêm instruções sequenciais das operações e a especificação da frequência de execução, dos responsáveis e dos registros?', 'RDC 216/2004 — 4.11.2'),
        Q('Os registros são mantidos por período mínimo de 30 dias contados a partir da data de preparação dos alimentos?', 'RDC 216/2004 — 4.11.3'),
        Q('Os manipuladores passaram por capacitação em higiene pessoal, manipulação higiênica e doenças transmitidas por alimentos, comprovada mediante documentação?', 'RDC 216/2004 — 4.11.4'),
      ],
    },
    {
      title: '12. Responsabilidades',
      questions: [
        Q('O responsável pelas atividades de manipulação dos alimentos é comprovadamente submetido a curso de capacitação (contaminantes alimentares, doenças transmitidas por alimentos, manipulação higiênica, Boas Práticas)?', 'RDC 216/2004 — 4.12.1'),
      ],
    },
  ],
};

// =====================================================================
// RDC 275/2002 — POPs e Registros (itens reais)
// =====================================================================
export const RDC275_TEMPLATE: ChecklistTemplate = {
  name: 'Checklist RDC 275/2002 — POPs e Registros',
  description:
    'Checklist baseado na RDC 275/2002 (ANVISA) — Procedimentos Operacionais Padronizados aplicados aos Estabelecimentos Produtores/Industrializadores de Alimentos e Lista de Verificação das Boas Práticas de Fabricação.',
  category: 'Documentação',
  sections: [
    {
      title: '1. POPs — Estrutura e Gestão',
      questions: [
        Q('Os POPs exigidos (higienização das instalações, controle de pragas, higienização do reservatório e higiene/saúde dos manipuladores) foram desenvolvidos, implementados e são mantidos?', 'RDC 275/2002 — 4.1.1'),
        Q('Os registros gerados pelos POPs são mantidos pelo período mínimo definido, arquivados e disponíveis à autoridade sanitária?', 'RDC 275/2002 — 4.1.2'),
        Q('Os POPs contemplam as etapas de monitorização, ações corretivas, verificação e registro, quando aplicável?', 'RDC 275/2002 — 4.1.3'),
        Q('Os POPs são aprovados, datados e assinados pelo responsável técnico, pelo responsável pela operação e pelo responsável legal?', 'RDC 275/2002 — 4.1.4'),
        Q('Os POPs estão acessíveis aos funcionários envolvidos nas operações?', 'RDC 275/2002 — 4.1.5'),
      ],
    },
    {
      title: '2. POP 1 — Higienização das Instalações, Equipamentos, Móveis e Utensílios',
      questions: [
        Q('O POP de higienização descreve: natureza da superfície a ser higienizada, método de higienização, princípio ativo e concentração dos saneantes, tempo de contato, temperatura e demais informações necessárias?', 'RDC 275/2002 — 4.3.1'),
        Q('Os responsáveis pela execução da higienização são identificados e capacitados?', 'RDC 275/2002 — 4.3.2'),
        Q('A frequência da higienização está definida e é respeitada?', 'RDC 275/2002 — 4.3.3'),
      ],
    },
    {
      title: '3. POP 2 — Controle Integrado de Vetores e Pragas Urbanas',
      questions: [
        Q('O POP de controle de pragas contempla as medidas preventivas e corretivas destinadas a impedir a atração, o abrigo, o acesso e/ou a proliferação de vetores e pragas urbanas?', 'RDC 275/2002 — 4.4.1'),
        Q('No controle químico, há comprovante de execução do serviço fornecido pela empresa especializada (produtos, concentrações, métodos e medidas de segurança)?', 'RDC 275/2002 — 4.4.2'),
      ],
    },
    {
      title: '4. POP 3 — Higienização do Reservatório de Água',
      questions: [
        Q('O POP de higienização do reservatório é executado a cada 6 meses e especifica os procedimentos, produtos e responsáveis?', 'RDC 275/2002 — 4.5.1'),
        Q('Há registro da higienização do reservatório e, quando aplicável, laudo de potabilidade da água?', 'RDC 275/2002 — 4.5.2'),
      ],
    },
    {
      title: '5. POP 4 — Higiene e Saúde dos Manipuladores',
      questions: [
        Q('O POP de higiene e saúde dos manipuladores contempla: etapas, frequência e princípios ativos usados na lavagem e antissepsia das mãos, medidas adotadas nos casos em que os manipuladores apresentem lesões, e programa de capacitação em higiene?', 'RDC 275/2002 — 4.6.1'),
        Q('Os exames médicos admissionais e periódicos dos manipuladores estão documentados?', 'RDC 275/2002 — 4.6.2'),
      ],
    },
    {
      title: '6. Registros Obrigatórios',
      questions: [
        Q('Os registros de monitoração da higienização das instalações, equipamentos e utensílios estão preenchidos e datados?', 'RDC 275/2002 — 4.2.1 (a)'),
        Q('Os registros do controle integrado de vetores e pragas urbanas estão arquivados?', 'RDC 275/2002 — 4.2.1 (b)'),
        Q('Os registros da higienização do reservatório de água estão arquivados?', 'RDC 275/2002 — 4.2.1 (c)'),
        Q('Os registros da higiene e saúde dos manipuladores estão arquivados?', 'RDC 275/2002 — 4.2.1 (d)'),
      ],
    },
  ],
};

// =====================================================================
// RDC 429/2020 + IN 75/2020 — Rotulagem Nutricional (itens reais)
// =====================================================================
export const RDC429_TEMPLATE: ChecklistTemplate = {
  name: 'Checklist RDC 429/2020 — Rotulagem Nutricional',
  description:
    'Checklist baseado na RDC 429/2020 e IN 75/2020 (ANVISA) — rotulagem nutricional de alimentos embalados: rotulagem nutricional frontal, tabela de informação nutricional e alegações nutricionais.',
  category: 'Rotulagem',
  sections: [
    {
      title: '1. Informações Obrigatórias',
      questions: [
        Q('O rótulo apresenta a tabela de informação nutricional conforme o modelo da IN 75/2020 (formato obrigatório desde 09/10/2022)?', 'RDC 429/2020 — art. 5º c/c IN 75/2020'),
        Q('A tabela declara, por 100 g ou 100 ml e por porção: valor energético, carboidratos, açúcares totais, açúcares adicionados, proteínas, gorduras totais, saturadas, trans, fibra alimentar e sódio?', 'RDC 429/2020 — art. 6º e Anexo V'),
        Q('A medida caseira da porção está declarada conforme a tabela de porções da IN 75/2020?', 'RDC 429/2020 — art. 7º c/c IN 75/2020'),
        Q('O percentual de valores diários (%VD) está calculado com base nos valores de referência do Anexo V?', 'RDC 429/2020 — Anexo V'),
        Q('O tamanho mínimo da fonte e os requisitos de legibilidade da tabela estão respeitados?', 'IN 75/2020 — Anexo VIII'),
      ],
    },
    {
      title: '2. Rotulagem Nutricional Frontal (Lupa)',
      questions: [
        Q('O produto declara a rotulagem nutricional frontal (lupa) quando alto em açúcar adicionado, gordura saturada e/ou sódio, conforme os limites do Anexo XV?', 'RDC 429/2020 — Anexo XV'),
        Q('A lupa está posicionada na parte frontal superior do rótulo, em local de fácil visualização?', 'RDC 429/2020 — Anexo XVI'),
        Q('A lupa respeita o tamanho mínimo e o modelo gráfico (cor preta sobre fundo branco) da IN 75/2020?', 'IN 75/2020 — Anexo IX'),
        Q('A declaração "ALTO EM" apresenta a tradução das expressões (ex.: "HIGH IN") de forma obrigatória quando o idioma do rótulo não for português?', 'RDC 429/2020 — art. 19'),
      ],
    },
    {
      title: '3. Alegações Nutricionais',
      questions: [
        Q('As alegações nutricionais utilizadas estão de acordo com os requisitos da RDC 429/2020 e demais normas específicas?', 'RDC 429/2020 — arts. 20-21'),
        Q('Não há alegações que possam induzir o consumidor a erro quanto à composição do produto?', 'RDC 429/2020 — art. 21'),
      ],
    },
    {
      title: '4. Exceções e Disposições Gerais',
      questions: [
        Q('O produto se enquadra corretamente nas exceções de rotulagem (alimentos in natura, especiarias, água, vinagres, sal, café, chás e outros do Anexo VII)?', 'RDC 429/2020 — Anexo VII'),
        Q('O rótulo do produto com alegação de "zero/light" segue os requisitos específicos aplicáveis?', 'RDC 429/2020 c/c normas específicas'),
      ],
    },
  ],
};

export const RDC_TEMPLATES: ChecklistTemplate[] = [RDC216_TEMPLATE, RDC275_TEMPLATE, RDC429_TEMPLATE];

// =====================================================================
// POPs modelo (Documentos) — criados junto com os checklists
// =====================================================================
export interface PopTemplate {
  type: 'POP';
  title: string;
  category: string;
  description: string;
  tags: string[];
}

export const POP_TEMPLATES: PopTemplate[] = [
  {
    type: 'POP',
    title: 'POP 01 — Higienização das Instalações, Equipamentos, Móveis e Utensílios',
    category: 'Procedimentos Operacionais Padronizados',
    description:
      'Modelo de POP conforme RDC 275/2002 (item 4.3) e RDC 216/2004 (item 4.2). Objetivo: manter as instalações e equipamentos em condições higiênico-sanitárias apropriadas. Campo de aplicação: todas as áreas de manipulação e armazenamento de alimentos. Responsável: nutricionista/RT. Frequência: diária (instalações e utensílios) e conforme uso (equipamentos). Procedimento: 1) remover resíduos grosseiros; 2) lavar com água e detergente neutro aprovado; 3) enxaguar; 4) desinfetar com solução clorada ou saneante aprovado, respeitando tempo de contato; 5) secar naturalmente. Registros: planilha de controle de higienização (planilhas do NutriGuards). Ações corretivas: repetir a operação em caso de desvio.',
    tags: ['POP', 'RDC 275', 'higienização'],
  },
  {
    type: 'POP',
    title: 'POP 02 — Controle Integrado de Vetores e Pragas Urbanas',
    category: 'Procedimentos Operacionais Padronizados',
    description:
      'Modelo de POP conforme RDC 275/2002 (item 4.4) e RDC 216/2004 (item 4.3). Objetivo: impedir a atração, o abrigo, o acesso e/ou a proliferação de vetores e pragas urbanas. Medidas preventivas: telas milimétricas nas janelas, ralos sifonados/tampados, vedação de frestas, manejo correto de resíduos e higienização das áreas. Medidas corretivas: aplicação de controle químico somente por empresa especializada e regularizada, com produtos aprovados, protegendo previamente alimentos, utensílios e equipamentos. Registros: comprovante de execução do serviço (empresa especializada) e registros de monitoramento.',
    tags: ['POP', 'RDC 275', 'pragas'],
  },
  {
    type: 'POP',
    title: 'POP 03 — Higiene e Saúde dos Manipuladores',
    category: 'Procedimentos Operacionais Padronizados',
    description:
      'Modelo de POP conforme RDC 275/2002 (item 4.6) e RDC 216/2004 (item 4.6). Objetivo: garantir a higiene pessoal e o controle de saúde dos manipuladores. Etapas da lavagem e antissepsia das mãos: molhar, aplicar sabonete antisséptico, friccionar por 40-60 segundos (palmas, dorso, entre dedos, polegar, unhas), enxaguar, secar com papel toalha descartável e aplicar álcool 70%. Medidas em caso de lesões/enfermidades: afastamento temporário da manipulação até avaliação médica. Uniformes: limpos, trocados diariamente, uso exclusivo no estabelecimento; cabelos protegidos por touca/rede; sem adornos. Capacitação: treinamento periódico documentado em higiene pessoal e manipulação higiênica.',
    tags: ['POP', 'RDC 275', 'manipuladores'],
  },
];

// =====================================================================
// Cliente e inspeção de exemplo
// =====================================================================
export const EXAMPLE_CLIENT = {
  name: 'Restaurante Exemplo — apague quando quiser',
  type: 'PJ' as const,
  cnpj: '12.345.678/0001-90',
  segment: 'RESTAURANT',
  street: 'Av. das Nações, 100',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01310-000',
  phone: '(11) 3000-0000',
  status: 'ACTIVE',
  notes: 'Cliente fictício criado automaticamente para demonstração. Apague quando quiser.',
};

export const EXAMPLE_INSPECTION = {
  title: 'Inspeção de demonstração — Restaurante Exemplo',
  description: 'Inspeção de exemplo criada automaticamente para você ver o resultado final (score, não conformidades e relatório em PDF).',
  // Questões respondidas como NÃO CONFORME (índices na ordem das seções do RDC 216)
  nonConforming: [
    { section: '1. Edificação e Instalações', question: 'As portas e janelas são ajustadas aos batentes e as janelas possuem telas milimétricas removíveis e limpas?' },
    { section: '1. Edificação e Instalações', question: 'As instalações elétricas estão embutidas ou protegidas em tubulações externas e íntegras?' },
    { section: '8. Preparação do Alimento', question: 'Os óleos e gorduras utilizados nas frituras são aquecidos a temperaturas não superiores a 180°C?' },
    { section: '11. Documentação e Registro', question: 'Os registros são mantidos por período mínimo de 30 dias contados a partir da data de preparação dos alimentos?' },
  ],
  nonConformities: [
    {
      description: 'Janelas da cozinha sem telas milimétricas de proteção',
      severity: 'MEDIUM' as const,
      category: 'Instalações',
      reference: 'RDC 216/2004 — 4.1.6',
      responsibleName: 'Responsável da cozinha',
      deadlineDays: 15,
    },
    {
      description: 'Óleo de fritura apresentando escurecimento (acima de 180°C)',
      severity: 'HIGH' as const,
      category: 'Preparação',
      reference: 'RDC 216/2004 — 4.8.3 e 4.8.4',
      responsibleName: 'Responsável da cozinha',
      deadlineDays: 7,
    },
    {
      description: 'Registros de temperatura não preenchidos nos últimos 30 dias',
      severity: 'MEDIUM' as const,
      category: 'Documentação',
      reference: 'RDC 216/2004 — 4.11.3',
      responsibleName: 'Nutricionista RT',
      deadlineDays: 10,
    },
  ],
  actionPlans: [
    {
      description: 'Instalar telas milimétricas removíveis em todas as janelas da cozinha',
      responsibleName: 'Responsável da cozinha',
      deadlineDays: 15,
    },
    {
      description: 'Trocar o óleo das fritadeiras e treinar a equipe no controle de temperatura (máx. 180°C)',
      responsibleName: 'Responsável da cozinha',
      deadlineDays: 7,
    },
  ],
};

export const EXAMPLE_REPORT = {
  title: 'Relatório de Inspeção — Restaurante Exemplo (demonstração)',
  type: 'INSPECTION' as const,
};
