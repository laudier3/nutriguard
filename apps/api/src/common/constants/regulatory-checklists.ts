// ===================================================================
// ANVISA Regulatory Checklist Templates
// Based on RDC nº 275/2002 and RDC nº 216/2004
// ===================================================================
//
// RDC nº 275/2002 (ANVISA): Regulamento Técnico de Procedimentos
// Operacionais Padronizados (POPs) aplicados aos Estabelecimentos
// Produtores/Industrializadores de Alimentos (Anexo I) e Lista de
// Verificação das Boas Práticas de Fabricação (Anexo II).
//
// O Anexo II da RDC 275/2002 contém 109 itens de verificação distribuídos
// em 11 blocos. A classificação do estabelecimento é calculada pelo
// percentual de itens conformes (Anexo I - Planilha de Avaliação):
//   - Grupo 1 - BOM: 76% a 100% de itens conformes
//   - Grupo 2 - REGULAR: 51% a 75% de itens conformes
//   - Grupo 3 - DEFICIENTE: 0% a 50% de itens conformes
//
// Convenções deste arquivo:
//   - Cada pergunta pontuada tem weight = 1 (todas contam igualmente no
//     percentual de conformidade) e o weight da seção é a soma dos pesos
//     das perguntas pontuadas.
//   - Cada seção termina com uma pergunta opcional do tipo 'TEXT'
//     ("Observações sobre ...") com weight = 0 e required = false, para
//     registro livre do inspetor sem efeito na pontuação.
//   - Os campos helpText trazem parâmetros técnicos e referências
//     complementares (RDC nº 216/2004, Portaria GM/MS nº 888/2021, NR 7,
//     NR 24 etc.).

export interface RegulatoryQuestion {
  text: string;
  type: 'YES_NO' | 'TEXT';
  weight: number;
  required: boolean;
  reference: string;
  helpText?: string;
}

export interface RegulatorySection {
  title: string;
  description: string;
  weight: number;
  questions: RegulatoryQuestion[];
}

export interface RegulatoryChecklist {
  name: string;
  description: string;
  category: string;
  sections: RegulatorySection[];
}

// Classification function per RDC 275/2002 (Anexo I - Planilha de Avaliação)
export function getComplianceClassification(percentage: number): {
  group: number;
  label: string;
  color: string;
} {
  if (percentage >= 76) return { group: 1, label: 'Bom', color: 'green' };
  if (percentage >= 51) return { group: 2, label: 'Regular', color: 'yellow' };
  return { group: 3, label: 'Deficiente', color: 'red' };
}

// ===================================================================
// RDC 275/2002 — 11 Blocks, 109 items
// ===================================================================
export const ANVISA_RDC_275_CHECKLIST: RegulatoryChecklist = {
  name: 'Checklist ANVISA RDC nº 275/2002 - Boas Práticas de Fabricação',
  description:
    'Lista de verificação das Boas Práticas de Fabricação para estabelecimentos de alimentos, conforme RDC nº 275/2002 da ANVISA',
  category: 'ANVISA',
  sections: [
    // ── 1. Edificações e Instalações (38 itens) ──
    {
      title: '1. Edificações e Instalações',
      description:
        'Área externa, área interna, pisos, paredes, tetos, portas, janelas, escadas, instalações sanitárias e vestiários, lavatórios, iluminação, instalações elétricas, ventilação, higienização das instalações e leiaute',
      weight: 38,
      questions: [
        {
          text: 'Área externa livre de focos de insalubridade (lixo, objetos em desuso, animais, insetos e roedores), ausência de acúmulo de lixo e de água parada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.1',
          helpText:
            'Verificar pátio e vizinhança: focos de poeira, entulho, água estagnada e vetores. Vias de acesso internas devem ter superfície dura ou pavimentada, com drenagem adequada.',
        },
        {
          text: 'Acesso direto e independente, não comum a outros usos (habitação)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.2',
          helpText:
            'O estabelecimento não pode compartilhar entrada com residência ou outros usos incompatíveis com a produção de alimentos.',
        },
        {
          text: 'Área interna livre de objetos em desuso ou estranhos ao ambiente',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.3',
          helpText:
            'Manter apenas equipamentos, móveis e utensílios em uso na área de produção; retirar entulho, sucatas e objetos alheios à atividade.',
        },
        {
          text: 'Piso: material que permita fácil e adequada limpeza (liso, resistente, impermeável, com declive para drenagem), em bom estado de conservação e sem acúmulo de sujidades',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.4',
          helpText:
            'Verificar rachaduras, trincas, buracos e pontos de acúmulo de água ou resíduos. Pisos danificados dificultam a higienização e favorecem a proliferação de pragas.',
        },
        {
          text: 'Piso: sistema de drenagem dimensionado adequadamente, sem acúmulo de resíduos; ralos, sifões e grelhas em locais apropriados, com dispositivo de fechamento contra entrada de baratas e roedores',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.5',
          helpText:
            'Ralos devem ser sifonados e com grelha de fechamento; áreas de manipulação molhadas devem possuir declive e drenagem suficientes.',
        },
        {
          text: 'Tetos: acabamento liso, em cor clara, impermeável e de fácil limpeza',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.6',
          helpText:
            'Tetos de madeira aparente, concreto sem acabamento ou superfícies rugosas não são aceitáveis sobre áreas de manipulação.',
        },
        {
          text: 'Tetos: em adequado estado de conservação, livres de trincas, fissuras, umidade, mofo e descascamentos; no caso de forro, sem vazamentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.7',
          helpText:
            'Mofo e infiltrações podem contaminar alimentos abaixo; vazamentos em forro devem ser corrigidos imediatamente.',
        },
        {
          text: 'Paredes e divisórias: acabamento liso, impermeável, de cor clara e de fácil limpeza até altura adequada para todas as operações',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.8',
          helpText:
            'Azulejos ou revestimento equivalente até altura suficiente nas áreas de lavagem e manipulação; evitar superfícies porosas.',
        },
        {
          text: 'Paredes e divisórias: em adequado estado de conservação, livres de falhas, rachaduras, umidade e descascamentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.9',
          helpText:
            'Rachaduras e descascamentos acumulam sujidade e servem de abrigo para pragas.',
        },
        {
          text: 'Paredes e divisórias: existência de ângulos arredondados entre as paredes e o piso e entre as paredes e o teto',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.10',
          helpText:
            'Ângulos arredondados (meia-cana ou similar) facilitam a limpeza e evitam acúmulo de resíduos em quinas.',
        },
        {
          text: 'Portas: superfície lisa, de fácil limpeza, ajustadas aos batentes, sem falhas de revestimento e em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.11',
          helpText:
            'Portas de madeira sem revestimento ou com frestas comprometem a higiene e permitem passagem de vetores.',
        },
        {
          text: 'Portas externas: com fechamento automático (mola, sistema eletrônico ou outro) e barreiras adequadas para impedir a entrada de vetores e outros animais (telas milimétricas ou outro sistema)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.12',
          helpText:
            'Portas de acesso ao ambiente externo devem permanecer fechadas ou protegidas; conferir vedação inferior da porta.',
        },
        {
          text: 'Janelas e outras aberturas: superfície lisa, de fácil limpeza, ajustadas aos batentes, sem falhas de revestimento e em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.13',
        },
        {
          text: 'Janelas e outras aberturas: existência de proteção contra insetos e roedores, como telas milimétricas ou outro sistema',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.14',
          helpText:
            'Telas devem estar íntegras, removíveis para limpeza e sem rasgos; conferir também aberturas de exaustão e insuflação.',
        },
        {
          text: 'Escadas, elevadores de serviço, monta-cargas e estruturas auxiliares: construídos, localizados e utilizados de forma que não sejam fontes de contaminação, de material adequado, durável, liso e impermeável, em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.15',
        },
        {
          text: 'Instalações sanitárias e vestiários para manipuladores: independentes para cada sexo, identificados, de uso exclusivo dos manipuladores e, quando localizados isolados da área de produção, com acesso por passagens cobertas e calçadas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.16',
          helpText:
            'Não é permitido uso compartilhado com o público em geral; conferir sinalização e exclusividade de uso.',
        },
        {
          text: 'Instalações sanitárias: vasos sanitários, mictórios e lavatórios íntegros, em proporção adequada ao número de empregados, servidos de água corrente (de preferência com torneiras de acionamento automático) e ligados à rede de esgoto ou fossa séptica',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.17',
          helpText:
            'Conferir proporção mínima conforme NR 24 (higiene e conforto nos locais de trabalho): 1 vaso + 1 lavatório para cada grupo de 20 empregados, por sexo.',
        },
        {
          text: 'Instalações sanitárias: ausência de comunicação direta (inclusive por sistema de exaustão) com o local de trabalho e de refeições; portas com fechamento automático',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.18',
          helpText:
            'Item crítico: a ventilação do sanitário não pode lançar ar para a área de manipulação; porta deve ter mola ou sistema eletrônico de fechamento.',
        },
        {
          text: 'Instalações sanitárias: pisos e paredes adequados e em satisfatório estado de conservação; iluminação e ventilação adequadas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.19',
        },
        {
          text: 'Instalações sanitárias: dotadas de produtos para higiene pessoal - papel higiênico, sabonete líquido antisséptico inodoro (ou sabonete líquido neutro + antisséptico), toalhas de papel não reciclado para as mãos ou outro sistema higiênico e seguro de secagem',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.20',
          helpText:
            'Item crítico: conferir se dispensadores estão abastecidos; não são aceitos sabonetes em barra, toalhas de tecido de uso coletivo ou secadores manuais.',
        },
        {
          text: 'Instalações sanitárias: presença de lixeiras com tampa e acionamento não manual e coleta frequente de lixo',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.21',
          helpText:
            'Lixeiras com pedal ou acionamento automático; lixo retirado com frequência para não acumular resíduos.',
        },
        {
          text: 'Instalações sanitárias: presença de avisos com os procedimentos para lavagem das mãos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.22',
          helpText:
            'Cartaz legível com o passo a passo da higienização das mãos afixado próximo aos lavatórios.',
        },
        {
          text: 'Vestiários: com espaço adequado e armários individuais para todos os manipuladores',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.23',
          helpText:
            'Armários individuais permitem separar roupas de rua dos uniformes, evitando contaminação.',
        },
        {
          text: 'Vestiários: chuveiros em número suficiente, com água fria ou quente e fria, organizados e em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.24',
        },
        {
          text: 'Instalações sanitárias para visitantes e outros: instaladas de forma totalmente independente da área de produção e higienizadas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.25',
          helpText:
            'Quando o estabelecimento atende público, os sanitários de visitantes não podem se comunicar com a área de produção.',
        },
        {
          text: 'Lavatórios na área de manipulação: exclusivos para higiene das mãos, com água corrente (de preferência com torneiras de acionamento automático), em posições adequadas ao fluxo de produção e em quantidade suficiente para toda a área',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.26',
          helpText:
            'Item crítico: os lavatórios devem estar dispostos de modo que o manipulador lave as mãos sem retroceder no fluxo de produção; um lavatório por área de manipulação é a prática recomendada.',
        },
        {
          text: 'Lavatórios na área de manipulação: em condições higiênicas, dotados de sabonete líquido antisséptico inodoro, toalhas de papel não reciclado ou outro sistema higiênico e seguro de secagem e coletor de papel acionado sem contato manual',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.27',
          helpText:
            'Conferir abastecimento dos dispensadores; toalha de papel é de uso individual e descartável.',
        },
        {
          text: 'Iluminação: natural ou artificial adequada à atividade desenvolvida, sem ofuscamento, reflexos fortes, sombras e contrastes excessivos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.28',
        },
        {
          text: 'Iluminação: luminárias com proteção adequada contra quebra e explosão, em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.29',
          helpText:
            'Sobre áreas de manipulação, luminárias devem ter proteção (difusor/lampião) para evitar contaminação física por cacos de vidro.',
        },
        {
          text: 'Instalações elétricas: embutidas ou, quando externas, revestidas por tubulação isolante e presas a paredes e tetos, sem fios expostos; tomadas e interruptores em bom estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.30',
          helpText:
            'Fios expostos ou "gambiarras" na área de produção são não conformidades de segurança e higiene.',
        },
        {
          text: 'Ventilação: capaz de garantir conforto térmico e ambiente livre de fungos, gases, fumaça, poeira, partículas em suspensão e condensação de vapores, sem causar danos à produção; a captação e a direção do fluxo de ar não podem seguir da área contaminada para a área limpa',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.31',
          helpText:
            'Verificar exaustão de vapores e gordura (coifas); o fluxo de ar deve ir da área mais limpa para a mais suja.',
        },
        {
          text: 'Ventilação artificial: equipamentos higienizados e com manutenção adequada ao tipo de equipamento; ambientes climatizados artificialmente com filtros adequados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.32',
        },
        {
          text: 'Climatização: existência de registros periódicos dos procedimentos de limpeza e manutenção dos componentes do sistema de climatização (ou PMOC, quando aplicável), afixados em local visível',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.33',
          helpText:
            'Sistemas de climatização acima de 5 TR exigem PMOC (Plano de Manutenção, Operação e Controle), conforme Portaria GM/MS nº 3.523/1998; abaixo disso, exigem registros de limpeza e manutenção.',
        },
        {
          text: 'Higienização das instalações: existência de responsável pela operação de limpeza comprovadamente treinado e frequência adequada de limpeza das instalações',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.34',
          helpText:
            'A frequência deve ser compatível com o volume de produção: pisos e áreas molhadas diariamente; paredes, portas e janelas semanalmente; luminárias e telas mensalmente (ajustar conforme necessidade).',
        },
        {
          text: 'Higienização das instalações: existência de registro de higienização das instalações',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.35',
          helpText:
            'Conferir planilhas preenchidas com data, ambiente e responsável pela limpeza.',
        },
        {
          text: 'Higienização das instalações: produtos de limpeza regularizados pelo Ministério da Saúde/ANVISA, disponíveis na quantidade necessária, com diluição, tempo de contato e modo de uso conforme instruções do fabricante, identificados e armazenados em local adequado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.36',
          helpText:
            'Produtos saneantes devem ter registro/notificação na ANVISA; armazenar separados dos alimentos, em armário fechado e identificado.',
        },
        {
          text: 'Higienização das instalações: disponibilidade e adequação dos utensílios de limpeza (escovas, esponjas, panos etc.) necessários à operação, em bom estado de conservação e higiene',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.37',
          helpText:
            'Panos convencionais não são permitidos para secar superfícies de contato com alimentos; usar material descartável. Utensílios de limpeza guardados em local próprio, separados dos utensílios de produção.',
        },
        {
          text: 'Leiaute: o leiaute do processo produtivo é adequado quanto ao número, distribuição e capacidade das dependências, volume de produção e expedição',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 1.38',
          helpText:
            'As dependências devem comportar o volume de produção sem congestionamento e sem cruzamento entre áreas limpas e sujas.',
        },
        {
          text: 'Observações sobre edificações e instalações',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 2. Equipamentos, Móveis e Utensílios (10 itens) ──
    {
      title: '2. Equipamentos, Móveis e Utensílios',
      description:
        'Equipamentos da linha de produção, superfícies de contato com alimentos, medidores de temperatura, móveis, utensílios e higienização',
      weight: 10,
      questions: [
        {
          text: 'Equipamentos da linha de produção: desenho e número adequados ao ramo e dispostos de forma a permitir fácil acesso e higienização adequada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.1',
          helpText:
            'Equipamentos encostados na parede ou sem espaço para limpeza dificultam a higienização e favorecem pragas.',
        },
        {
          text: 'Superfícies dos equipamentos em contato com alimentos: lisas, íntegras, impermeáveis, resistentes à corrosão, de fácil higienização e elaboradas de material não contaminante',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.2',
          helpText:
            'Conferir inox, polietileno e demais materiais aprovados; madeira, ferro enferrujado ou tintas inadequadas em contato com alimentos não são aceitos.',
        },
        {
          text: 'Equipamentos: em adequado estado de conservação e funcionamento',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.3',
        },
        {
          text: 'Equipamentos de conservação (refrigeradores, congeladores, câmaras frigoríficas) e de processamento térmico (estufas, fornos): em perfeito funcionamento e dotados de medidor de temperatura em local apropriado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.4',
          helpText:
            'Item crítico: termômetro de bulbo visível em cada equipamento; conferir temperaturas de funcionamento (refrigeração 0°C a 10°C, preferencialmente inferior a 5°C; congelamento ≤ -18°C).',
        },
        {
          text: 'Existência de planilhas de registro da temperatura dos equipamentos de conservação e de processamento térmico, conservadas por período adequado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.5',
          helpText:
            'Registros diários (mínimo 2 vezes ao dia, manhã e tarde), arquivados por período definido no Manual de Boas Práticas.',
        },
        {
          text: 'Existência de registros que comprovem a manutenção preventiva e a calibração dos equipamentos e maquinários',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.6',
          helpText:
            'Conferir cronograma de manutenção preventiva e certificados de calibração de termômetros (periodicidade conforme procedimento do estabelecimento).',
        },
        {
          text: 'Móveis (mesas, bancadas, vitrines, estantes): em número suficiente, de material apropriado, resistente, liso e impermeável, com superfícies íntegras, sem rugosidades e frestas, em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.7',
        },
        {
          text: 'Utensílios: de material não contaminante, resistentes à corrosão, de tamanho e forma que permitam fácil higienização, em adequado estado de conservação e em número suficiente e adequado às atividades',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.8',
          helpText:
            'Inclui tábuas de corte (de preferência com cores diferenciadas por grupo de alimentos), panelas, facas e demais utensílios da produção.',
        },
        {
          text: 'Existência de responsável pela operação de higienização dos equipamentos, móveis e utensílios, devidamente capacitado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.9',
        },
        {
          text: 'Higienização de equipamentos, móveis e utensílios: frequência adequada e registros de higienização, com produtos regularizados e utensílios de limpeza guardados em local próprio e separado dos utensílios de produção',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 2.10',
          helpText:
            'A higienização deve seguir a sequência limpeza (remoção de sujidades) e desinfecção (álcool 70%, solução clorada ou outro método), conforme POP de higienização.',
        },
        {
          text: 'Observações sobre equipamentos, móveis e utensílios',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 3. Controle Integrado de Vetores e Pragas (3 itens) ──
    {
      title: '3. Controle Integrado de Vetores e Pragas Urbanas',
      description:
        'Ausência de pragas urbanas, medidas preventivas e corretivas e controle químico por empresa especializada',
      weight: 3,
      questions: [
        {
          text: 'Ausência de vetores e pragas urbanas ou qualquer evidência de sua presença, como fezes, ninhos, tocas, insetos vivos ou mortos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 3.1',
          helpText:
            'Item crítico: inspecionar áreas de estoque, produção e descarte; conferir ralos, frestas e pontos de possível abrigo.',
        },
        {
          text: 'Adoção de medidas preventivas e corretivas com o objetivo de impedir a atração, o abrigo, o acesso e/ou a proliferação de vetores e pragas urbanas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 3.2',
          helpText:
            'Item crítico: barreiras físicas (telas, vedação de frestas, fechamento de portas e ralos), higiene ambiental, manejo correto de resíduos e registro de ocorrências de pragas.',
        },
        {
          text: 'Em caso de adoção de controle químico, existência de comprovante de execução do serviço emitido por empresa especializada (certificado de desinsetização e desratização), com alvará sanitário dentro do prazo de validade',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 3.3',
          helpText:
            'O certificado deve indicar produtos utilizados, áreas tratadas e data; a empresa deve ser regularizada junto à vigilância sanitária e emitir nota técnica dos produtos aplicados.',
        },
        {
          text: 'Observações sobre controle integrado de vetores e pragas',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 4. Abastecimento de Água (6 itens) ──
    {
      title: '4. Abastecimento de Água',
      description:
        'Sistema de abastecimento, captação própria, reservatório, higienização e potabilidade da água',
      weight: 6,
      questions: [
        {
          text: 'Sistema de abastecimento de água ligado à rede pública',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.1',
        },
        {
          text: 'Sistema de captação própria (poço ou similar): protegido, coberto e afastado de fontes de contaminação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.2',
          helpText:
            'Aplicável quando não houver rede pública; o poço deve ser vedado, com laje de proteção e distância mínima de fontes de poluição.',
        },
        {
          text: 'Reservatório de água: acessível, com instalação hidráulica de volume, pressão e temperaturas adequadas, dotado de tampa, em satisfatório estado de conservação, livre de vazamentos, infiltrações e descascamentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.3',
          helpText:
            'Tampa bem vedada impede entrada de insetos, roedores e sujidades; reservatório sem tampa ou com rachaduras é não conformidade grave.',
        },
        {
          text: 'Existência de responsável comprovadamente capacitado para a higienização do reservatório de água',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.4',
        },
        {
          text: 'Frequência adequada de limpeza do reservatório de água (no mínimo semestral)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.5',
          helpText:
            'Limpeza mínima semestral conforme RDC 216/2004; procedimento descrito no POP de controle da potabilidade da água.',
        },
        {
          text: 'Existência de registro da limpeza do reservatório de água ou comprovante de execução do serviço, em caso de terceirização, e laudos laboratoriais de potabilidade com periodicidade adequada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 4.6',
          helpText:
            'Conferir data da última limpeza, responsável e resultado do laudo de potabilidade (padrões da Portaria GM/MS nº 888/2021; periodicidade maior quando houver captação própria). O gelo utilizado em contato com alimentos deve ser produzido com água potável.',
        },
        {
          text: 'Observações sobre abastecimento de água',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 5. Manejo de Resíduos (4 itens) ──
    {
      title: '5. Manejo de Resíduos',
      description:
        'Recipientes de coleta, retirada frequente dos resíduos e área de estocagem',
      weight: 4,
      questions: [
        {
          text: 'Recipientes para coleta de resíduos no interior do estabelecimento: de fácil higienização e transporte, devidamente identificados e higienizados constantemente; uso de sacos de lixo apropriados e, quando necessário, recipientes tampados com acionamento não manual',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 5.1',
          helpText:
            'Conferir se a lixeira da área de manipulação tem tampa e acionamento por pedal; resíduos devem permanecer ensacados.',
        },
        {
          text: 'Retirada frequente dos resíduos da área de processamento, evitando focos de contaminação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 5.2',
          helpText:
            'Resíduos devem ser removidos diariamente ou sempre que necessário, evitando acúmulo e atração de pragas.',
        },
        {
          text: 'Existência de área adequada para estocagem dos resíduos, isolada da área de armazenamento de alimentos e da produção, evitando contaminação do ambiente',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 5.3',
          helpText:
            'Local exclusivo para resíduos, de fácil limpeza, com recipientes fechados e afastado das áreas de alimentos.',
        },
        {
          text: 'Resíduos acondicionados em sacos de lixo resistentes e destinados adequadamente (coleta pública ou empresa especializada), conforme legislação vigente',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 5.4',
          helpText:
            'O estabelecimento deve seguir a Política Nacional de Resíduos Sólidos (Lei nº 12.305/2010) para segregação e destinação; resíduos orgânicos, recicláveis e de saúde devem ser manejados separadamente.',
        },
        {
          text: 'Observações sobre manejo de resíduos',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 6. Manipuladores (9 itens) ──
    {
      title: '6. Manipuladores',
      description:
        'Vestuário, hábitos de higiene, estado de saúde, treinamento e acesso de visitantes',
      weight: 9,
      questions: [
        {
          text: 'Utilização de uniforme de trabalho de cor clara, adequado e exclusivo para a área de produção, limpos e em adequado estado de conservação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.1',
          helpText:
            'Uniformes de cor clara facilitam a visualização de sujidades; devem ser trocados diariamente e sempre que necessário; não é permitido circular com uniforme fora da área de produção.',
        },
        {
          text: 'Foram apresentados registros de treinamentos de todo o pessoal para executar as tarefas a eles atribuídas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.2',
          helpText:
            'Item crítico: treinamento em boas práticas na admissão e periodicamente (recomendado mínimo anual, conforme RDC 216/2004), com lista de presença, conteúdo e carga horária registrados.',
        },
        {
          text: 'Existência de cartazes, em locais apropriados, orientando os manipuladores sobre hábitos de higiene e a correta lavagem das mãos, principalmente após qualquer interrupção no processo produtivo e após o uso das instalações sanitárias',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.3',
        },
        {
          text: 'Estado de saúde dos manipuladores: controle de saúde ocupacional atualizado (ASO/PCMSO, conforme NR 7) e afastamento de manipuladores com lesões, cortes ou sintomas de doenças que possam contaminar os alimentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.4',
          helpText:
            'Manipuladores com ferimentos nas mãos, diarreia, vômitos, icterícia ou infecções de pele devem ser afastados da manipulação até liberação médica.',
        },
        {
          text: 'Garantia de fornecimento e orientação para uso de equipamento de proteção individual (EPI), conforme as atividades desenvolvidas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.5',
          helpText:
            'EPIs (luvas, botas, aventais, toucas) devem ser usados em perfeitas condições de conservação e higiene; luvas descartáveis trocadas com frequência e entre atividades.',
        },
        {
          text: 'Manipuladores com cabelos protegidos (rede ou touca), unhas curtas e sem esmalte, sem adornos pessoais (anéis, pulseiras, relógios, brincos) e sem maquiagem',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.6',
          helpText:
            'Item crítico: proteção completa dos cabelos; não são aceitos apenas bonés ou redes sem cobertura total.',
        },
        {
          text: 'Higiene pessoal: banho diário e higienização das mãos nos momentos adequados (chegada ao trabalho, após uso do sanitário, após manipular alimentos crus ou lixo, após tossir, espirrar ou tocar o corpo, e antes de manipular alimentos prontos)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.7',
          helpText:
            'Técnica de lavagem das mãos: molhar, ensaboar (palma, dorso, entre os dedos, polegares, punhos), enxaguar e secar com papel toalha descartável.',
        },
        {
          text: 'Comportamentos evitados durante a manipulação: fumar, falar, cantar, tossir ou espirrar sobre os alimentos, experimentar alimentos com as mãos ou utensílios sujos, mascar gomas ou palitos e enxugar o suor com as mãos, panos ou peças do uniforme',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.8',
          helpText:
            'Proibido fumar em toda a área de produção e nas suas imediações, conforme legislação de controle do tabagismo.',
        },
        {
          text: 'Acesso e circulação de pessoas alheias às atividades nas áreas de produção são restritos; visitantes utilizam proteção para cabelos e seguem as orientações de boas práticas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 6.9',
          helpText:
            'Pessoas não envolvidas na produção (fornecedores, visitantes, manutenção) devem ter acesso controlado, com registro e orientação quanto à higiene.',
        },
        {
          text: 'Observações sobre manipuladores',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 7. Matérias-Primas, Ingredientes e Embalagens (7 itens) ──
    {
      title: '7. Matérias-Primas, Ingredientes e Embalagens',
      description:
        'Recepção, inspeção, rotulagem, armazenamento e seleção de matérias-primas, ingredientes e embalagens',
      weight: 7,
      questions: [
        {
          text: 'Operações de recepção de matérias-primas, ingredientes e embalagens: realizadas em local protegido e isolado da área de processamento',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.1',
          helpText:
            'A recepção em área própria evita contaminação cruzada com a produção; conferir proteção contra intempéries e pragas.',
        },
        {
          text: 'Matérias-primas, ingredientes e embalagens: inspecionados na recepção quanto às condições higiênico-sanitárias, integridade das embalagens e prazo de validade, com identificação de origem',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.2',
          helpText:
            'Conferir procedimento de seleção de fornecedores e critérios de aceitação/rejeição descritos no POP de seleção das matérias-primas.',
        },
        {
          text: 'Produtos impróprios para consumo (avariados, vencidos etc.): devidamente identificados e armazenados em local separado e de forma organizada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.3',
          helpText:
            'Produtos reprovados devem ser identificados e segregados até descarte ou devolução, evitando uso indevido.',
        },
        {
          text: 'Rotulagem adequada das matérias-primas e ingredientes, conforme legislação de rotulagem de alimentos embalados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.4',
          helpText:
            'Conferir presença de dados obrigatórios (denominação, data de validade, lote, registro, instruções de conservação), conforme RDC nº 259/2002 e demais normas vigentes.',
        },
        {
          text: 'Utilização das matérias-primas conforme a ordem de entrada, observando-se a prioridade dos prazos de validade (PEPS/PVPS)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.5',
          helpText:
            'Conferir organização do estoque: primeiro que entra / primeiro que vence é o primeiro que sai.',
        },
        {
          text: 'Acondicionamento adequado das embalagens a serem utilizadas, em local limpo, seco e protegido de contaminação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.6',
          helpText:
            'Embalagens devem ser armazenadas longe do piso e de fontes de poeira; embalagens externas de papelão não devem adentrar as áreas de produção.',
        },
        {
          text: 'Armazenamento das matérias-primas: alimentos separados por tipo ou grupo, sobre estrados ou paletes, afastados do piso, das paredes e do teto, de forma a permitir fácil limpeza e circulação de ar',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 7.7',
          helpText:
            'Estrado a no mínimo 10 cm do piso e afastamento das paredes; conferir organização, ventilação e ausência de umidade no estoque seco.',
        },
        {
          text: 'Observações sobre matérias-primas, ingredientes e embalagens',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 8. Preparação do Alimento (16 itens) ──
    {
      title: '8. Preparação do Alimento',
      description:
        'Fluxo de produção, pré-preparo, descongelamento, tratamento térmico, conservação, higienização de vegetais e manipulação higiênica',
      weight: 16,
      questions: [
        {
          text: 'Fluxo de manipulação/produção: realizado de forma linear, ordenado e sem cruzamento, evitando contaminação cruzada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.1',
          helpText:
            'Item crítico: o fluxo deve seguir recepção, armazenamento, pré-preparo, preparo, distribuição, sem retorno de material contaminado a áreas limpas.',
        },
        {
          text: 'Existência de locais para pré-preparo (área suja) isolados da área de preparo por barreira física ou técnica',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.2',
          helpText:
            'Lavagem de hortifrúti, limpeza de carnes e outras operações "sujas" devem ocorrer em área separada da de preparo dos alimentos prontos.',
        },
        {
          text: 'Produtos destinados ao reprocessamento: conservados adequadamente e identificados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.3',
          helpText:
            'Quando o estabelecimento reprocessa produtos, deve manter controle documentado e condições sanitárias adequadas, conforme legislação específica.',
        },
        {
          text: 'Manipulação de alimentos perecíveis em temperatura ambiente: por no máximo 30 minutos; em área climatizada entre 12°C e 18°C, por no máximo 2 horas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.4',
          helpText:
            'Conforme RDC 216/2004 (item 4.8.14): perecíveis devem ser manipulados em pequenas porções, retirando da refrigeração apenas o necessário.',
        },
        {
          text: 'Descongelamento de alimentos: realizado em condições que evitem contaminação cruzada e multiplicação microbiana (sob refrigeração a temperatura inferior a 5°C, em forno de micro-ondas ou convecção quando o alimento for submetido imediatamente à cocção, ou conforme recomendação do fabricante)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.5',
          helpText:
            'Conforme RDC 216/2004 (item 4.8.13): não é permitido descongelar em temperatura ambiente ou em água parada sem controle de temperatura; alimentos descongelados não devem ser recongelados; o líquido do descongelamento deve ser descartado.',
        },
        {
          text: 'Tratamento térmico/cocção: alimentos atingem temperatura mínima de 70°C em todas as suas partes (ou combinações tempo/temperatura equivalentes), medida no centro geométrico, com monitoramento registrado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.6',
          helpText:
            'Conforme RDC 216/2004 (item 4.8.16): registrar temperatura e horário da cocção; combinações equivalentes incluem, por exemplo, 65°C por 15 minutos.',
        },
        {
          text: 'Reaquecimento de alimentos: deve atingir rapidamente a temperatura de 70°C em todas as partes, sempre que a temperatura cair abaixo de 60°C',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.7',
          helpText:
            'Conforme RDC 216/2004 (seção 4.8): reaquecer apenas a porção a ser consumida, uma única vez; não é permitido usar banho-maria ou balcão térmico para reaquecer alimentos.',
        },
        {
          text: 'Conservação a quente: alimentos preparados mantidos a temperatura superior a 60°C, com verificação e registro periódicos (no mínimo a cada 2 horas)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.8',
          helpText:
            'Conforme RDC 216/2004 (seção 4.8): alimentos quentes podem permanecer expostos por no máximo 6 horas; após esse período devem ser descartados.',
        },
        {
          text: 'Conservação sob refrigeração e congelamento: alimentos resfriados a temperatura inferior a 5°C e congelados a -18°C (ou conforme recomendação do fabricante), com monitoramento registrado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.9',
          helpText:
            'Resfriamento do alimento preparado: de 60°C a 10°C em até 2 horas, conforme RDC 216/2004 (item 4.8.18).',
        },
        {
          text: 'Preparações com ovos: utilizados ovos íntegros, limpos e sem rachaduras; proibido o uso de ovos crus em preparações que não serão submetidas a tratamento térmico',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.10',
          helpText:
            'Conforme RDC 216/2004 (seção 4.8): ovos devem ser lavados e desinfetados antes do uso; preparações com ovos crus (ex.: maionese, mousses) devem ser evitadas ou utilizar ovos pasteurizados.',
        },
        {
          text: 'Higienização de frutas, verduras e legumes consumidos crus: lavados em água corrente, desinfetados em solução clorada por 15 minutos e enxaguados em água potável, com procedimento registrado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.11',
          helpText:
            'Procedimento conforme RDC 216/2004 (seção 4.8): folha a folha e um a um em água corrente, imersão em solução clorada (concentração conforme fabricante) por 15 minutos e enxágue final.',
        },
        {
          text: 'Higiene do manipulador durante o preparo: mãos higienizadas antes de iniciar e sempre que interromper a atividade; proibido fumar, falar, cantar, tossir ou espirrar sobre os alimentos e experimentar alimentos com as mãos ou utensílios sujos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.12',
        },
        {
          text: 'Prevenção de contaminação cruzada: utensílios e equipamentos exclusivos ou devidamente higienizados entre usos, com separação entre alimentos crus e cozidos (tábuas e facas de cores diferentes ou higienização adequada entre usos)',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.13',
          helpText:
            'Item crítico: verificar prática de higienização de tábuas e facas entre cortes de carnes cruas e outros alimentos; evitar contato entre crus e prontos.',
        },
        {
          text: 'Alimentos enlatados: não são utilizadas latas amassadas, estufadas ou enferrujadas; latas lavadas antes da abertura; porção não utilizada transferida para vasilha adequada, identificada e mantida sob refrigeração',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.14',
          helpText:
            'Latas estufadas indicam possível multiplicação de Clostridium botulinum; descartar imediatamente.',
        },
        {
          text: 'Sobras e alimentos não servidos: acondicionados, identificados e armazenados conforme procedimento do Manual de Boas Práticas; alimentos servidos não são reaproveitados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.15',
          helpText:
            'Conforme RDC 216/2004 (seção 4.8): alimentos servidos não podem ser reaproveitados; programas específicos (ex.: alimentação escolar) podem proibir integralmente o reaproveitamento de sobras.',
        },
        {
          text: 'Preparações prontas: mantidas protegidas contra contaminação durante todo o preparo, identificadas e porcionadas em tempo mínimo, evitando permanência em temperatura ambiente',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 8.16',
          helpText:
            'O porcionamento deve ser feito em tempo reduzido, com utensílios higienizados, e a preparação imediatamente encaminhada à conservação ou distribuição.',
        },
        {
          text: 'Observações sobre preparação do alimento',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 9. Armazenamento e Transporte do Alimento Preparado (3 itens) ──
    {
      title: '9. Armazenamento e Transporte do Alimento Preparado',
      description:
        'Condições de armazenamento, identificação e transporte de alimentos preparados',
      weight: 3,
      questions: [
        {
          text: 'Alimentos preparados armazenados: em condições adequadas de temperatura (refrigeração inferior a 5°C, congelamento a -18°C ou conservação a quente acima de 60°C), em recipientes adequados, identificados com data e hora de preparo e protegidos contra contaminação',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 9.1',
          helpText:
            'Identificar sempre a data e o horário de preparo das preparações armazenadas; conferir rotatividade pelo prazo de validade definido no Manual de Boas Práticas.',
        },
        {
          text: 'Transporte de alimentos preparados: realizado em veículos e recipientes adequados, higienizados e com temperatura controlada e registrada, protegendo o alimento de contaminação e proliferação microbiana',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 9.2',
          helpText:
            'Conferir higiene do veículo/embalagem de transporte, ausência de produtos químicos ou materiais estranhos no compartimento e controle de temperatura durante o percurso.',
        },
        {
          text: 'Alimentos crus, semipreparados e preparados: armazenados e transportados de forma separada, evitando contaminação cruzada, respeitando os prazos de validade e as temperaturas recomendadas pelo fabricante',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 9.3',
        },
        {
          text: 'Observações sobre armazenamento e transporte',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 10. Exposição ao Consumo do Alimento Preparado (5 itens) ──
    {
      title: '10. Exposição ao Consumo do Alimento Preparado',
      description:
        'Proteção, conservação e utensílios na exposição de alimentos preparados para consumo',
      weight: 5,
      questions: [
        {
          text: 'Alimentos expostos ao consumo: protegidos contra contaminação (vitrines, tampas protetoras, barreiras físicas) e identificados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 10.1',
          helpText:
            'Conferir proteção efetiva em bufês, vitrines e balcões térmicos, inclusive contra tosse/espirro dos consumidores.',
        },
        {
          text: 'Conservação na exposição: alimentos quentes mantidos acima de 60°C e alimentos frios abaixo de 5°C, com verificação e registro de temperatura; alimentos quentes expostos por no máximo 6 horas',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 10.2',
          helpText:
            'Verificar e registrar a temperatura no início da exposição e no mínimo a cada 2 horas; após 6 horas de exposição, alimentos quentes devem ser descartados.',
        },
        {
          text: 'Utensílios para servir: exclusivos para cada preparação, higienizados e em número suficiente, com uso de pinças e pegadores, evitando o contato direto das mãos com os alimentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 10.3',
        },
        {
          text: 'Auto-serviço: reposição de alimentos em recipientes limpos, sem misturar sobras com alimentos novos; pratos e talheres adequados e orientação aos consumidores quanto à higienização das mãos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 10.4',
        },
        {
          text: 'Alimentos expostos e não consumidos: descartados ao final do período de exposição, conforme procedimento do Manual de Boas Práticas; proibido o reaproveitamento de alimentos servidos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 10.5',
          helpText:
            'Conforme RDC 216/2004 (seção 4.8): alimentos que entraram em contato com os consumidores ou permaneceram expostos além do tempo permitido devem ser descartados.',
        },
        {
          text: 'Observações sobre exposição ao consumo',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
    // ── 11. Documentação e Registro (8 itens) ──
    {
      title: '11. Documentação e Registro',
      description:
        'Manual de Boas Práticas, Procedimentos Operacionais Padronizados (POPs) e registros de controle',
      weight: 8,
      questions: [
        {
          text: 'Existência e implementação do Manual de Boas Práticas, acessível aos funcionários e disponível para a autoridade sanitária',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.1',
          helpText:
            'O manual deve descrever as operações do estabelecimento, estar atualizado e em linguagem acessível; conferir sua disponibilidade na inspeção.',
        },
        {
          text: 'Procedimentos Operacionais Padronizados (POPs) implantados e descritos nos oito temas obrigatórios, com instruções sequenciais, responsáveis, frequência e monitoramento',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.2',
          helpText:
            'Os oito POPs obrigatórios (RDC 275/2002, Anexo I): 1) higienização de instalações, equipamentos, móveis e utensílios; 2) controle da potabilidade da água; 3) higiene e saúde dos manipuladores; 4) manejo dos resíduos; 5) manutenção preventiva e calibração de equipamentos; 6) controle integrado de vetores e pragas urbanas; 7) seleção das matérias-primas, ingredientes e embalagens; 8) programa de recolhimento de alimentos.',
        },
        {
          text: 'Planilhas de registro de temperatura dos equipamentos de conservação e das preparações, preenchidas e conservadas por período adequado',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.3',
          helpText:
            'Registros diários de temperatura de refrigeradores, congeladores, balcões térmicos e cocções, arquivados conforme procedimento do estabelecimento.',
        },
        {
          text: 'Registros da higienização de instalações, equipamentos, móveis e utensílios, com data, responsável e produtos utilizados',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.4',
        },
        {
          text: 'Registros de manutenção preventiva e corretiva e de calibração dos equipamentos, conforme periodicidade estabelecida',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.5',
        },
        {
          text: 'Registros de treinamento de boas práticas dos manipuladores, com data, conteúdo programático e lista de presença',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.6',
        },
        {
          text: 'Laudo laboratorial do controle de qualidade do produto final, assinado por técnico responsável pela análise ou expedido por laboratório terceirizado, com periodicidade adequada',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.7',
          helpText:
            'Aplicável a estabelecimentos industrializadores, conforme plano de amostragem do controle de qualidade.',
        },
        {
          text: 'Registros de rastreabilidade dos produtos em todas as etapas da cadeia produtiva, garantindo a efetividade do programa de recolhimento de alimentos',
          type: 'YES_NO',
          weight: 1,
          required: true,
          reference: 'RDC 275/2002 - Item 11.8',
          helpText:
            'Registrar o mecanismo de rastreabilidade adotado (lotes, notas fiscais, registros de produção e expedição); o programa de recolhimento deve ser testado periodicamente, conforme legislação de segurança de alimentos vigente.',
        },
        {
          text: 'Observações sobre documentação e registro',
          type: 'TEXT',
          weight: 0,
          required: false,
          reference: 'RDC 275/2002 - Observações',
          helpText: 'Registre observações relevantes sobre este bloco.',
        },
      ],
    },
  ],
};

/**
 * Resumo estatístico de um checklist: total de perguntas pontuadas, peso
 * total e contagem por seção. Útil para validação do seed e cálculo de
 * percentual de conformidade em inspeções.
 */
export function getChecklistStats(checklist: RegulatoryChecklist): {
  totalQuestions: number;
  totalWeight: number;
  sections: { title: string; questionCount: number; weight: number }[];
} {
  let totalQuestions = 0;
  let totalWeight = 0;
  const sections = checklist.sections.map((section) => {
    const questionCount = section.questions.filter((q) => q.weight > 0).length;
    const weight = section.questions.reduce((sum, q) => sum + q.weight, 0);
    totalQuestions += questionCount;
    totalWeight += weight;
    return { title: section.title, questionCount, weight };
  });
  return { totalQuestions, totalWeight, sections };
}

// ===================================================================
// Additional checklists
// ===================================================================

export const RDC_216_CHECKLIST: RegulatoryChecklist = {
  name: 'Checklist RDC nº 216/2004 - Boas Práticas para Serviços de Alimentação',
  description:
    'Lista de verificação baseada na RDC nº 216/2004 da ANVISA, aplicável a ' +
    'restaurantes, lanchonetes, padarias, cozinhas industriais e similares.',
  category: 'ANVISA',
  sections: [
    {
      title: '1. Edificação, Instalações, Equipamentos, Móveis e Utensílios',
      description: 'Estrutura física, layout, equipamentos e utensílios.',
      weight: 30,
      questions: [
        { text: 'Edificação e instalações projetadas de forma a facilitar a higienização e evitar contaminação cruzada', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1' },
        { text: 'Pisos, paredes e tetos em material liso, impermeável, lavável e em bom estado', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.1' },
        { text: 'Portas com fechamento automático e proteção contra pragas', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.2' },
        { text: 'Janelas com telas milimétricas removíveis e limpas', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.3' },
        { text: 'Iluminação adequada com luminárias protegidas', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.5' },
        { text: 'Ventilação que garanta renovação do ar sem desconforto térmico', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.6' },
        { text: 'Instalações sanitárias separadas por sexo com produtos de higiene pessoal', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.7' },
        { text: 'Lavatórios exclusivos para higiene das mãos na área de manipulação', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.8' },
        { text: 'Equipamentos e utensílios de material não contaminante e de fácil higienização', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.1.9' },
      ],
    },
    {
      title: '2. Higienização de Instalações, Equipamentos, Móveis e Utensílios',
      description: 'Procedimentos de limpeza e desinfecção.',
      weight: 15,
      questions: [
        { text: 'Procedimentos de higienização documentados (POP) e disponíveis', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.2' },
        { text: 'Produtos de higienização regularizados na ANVISA e utilizados conforme instruções', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.2.1' },
        { text: 'Produtos de limpeza armazenados em local específico, separados de alimentos', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.2.2' },
        { text: 'Registros de higienização atualizados', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.2.3' },
      ],
    },
    {
      title: '3. Controle Integrado de Vetores e Pragas Urbanas',
      description: 'Medidas preventivas e corretivas.',
      weight: 10,
      questions: [
        { text: 'Ausência de pragas e vetores', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.3' },
        { text: 'Controle químico executado por empresa especializada com produtos registrados', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.3.1' },
        { text: 'Comprovantes de execução do serviço de controle de pragas disponíveis', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.3.2' },
      ],
    },
    {
      title: '4. Abastecimento de Água',
      description: 'Origem, potabilidade, gelo.',
      weight: 10,
      questions: [
        { text: 'Água potável, corrente, com pressão adequada', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.4' },
        { text: 'Reservatório de água limpo e higienizado a cada 6 meses com registro', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.4.1' },
        { text: 'Gelo para consumo fabricado com água potável', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.4.3' },
      ],
    },
    {
      title: '5. Manejo de Resíduos',
      description: 'Coleta, armazenamento e destino.',
      weight: 5,
      questions: [
        { text: 'Lixeiras com tampa, pedal e sacos em número suficiente', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.5' },
        { text: 'Resíduos coletados e armazenados em local fechado, longe da produção', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.5.1' },
      ],
    },
    {
      title: '6. Manipuladores',
      description: 'Higiene, saúde, capacitação.',
      weight: 15,
      questions: [
        { text: 'Boas práticas de higiene pessoal: banho diário, unhas curtas, sem esmalte, sem adornos', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.6' },
        { text: 'Uniforme limpo, touca, calçados fechados de uso exclusivo na área de produção', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.6.1' },
        { text: 'Lavagem de mãos frequente e correta, com cartaz instrutivo', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.6.3' },
        { text: 'Controle de saúde: exames admissionais e periódicos', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.6.4' },
        { text: 'Capacitação continuada em Boas Práticas, higiene pessoal e manipulação segura', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.6.6' },
      ],
    },
    {
      title: '7. Matérias-Primas, Ingredientes e Embalagens',
      description: 'Seleção, recebimento e armazenamento.',
      weight: 5,
      questions: [
        { text: 'Fornecedores qualificados com controle documentado', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.7' },
        { text: 'Inspeção no recebimento: temperatura, embalagem, validade, características sensoriais', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.7.1' },
        { text: 'Armazenamento adequado sobre paletes, longe da parede, com identificação', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.7.2' },
      ],
    },
    {
      title: '8. Preparação do Alimento',
      description: 'Controle de tempo e temperatura, contaminação cruzada.',
      weight: 5,
      questions: [
        { text: 'Descongelamento seguro (sob refrigeração < 5°C ou como parte da cocção)', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.8.1' },
        { text: 'Cocção adequada: 70°C no centro geométrico ou combinações tempo-temperatura equivalentes', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.8.3' },
        { text: 'Alimentos prontos mantidos: quentes > 60°C por até 6h, frios < 5°C por até 24h', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.8.6' },
        { text: 'Resfriamento de 60°C a 10°C em até 2 horas', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.8.7' },
        { text: 'Prevenção de contaminação cruzada: separação de áreas e utensílios para crus e cozidos', type: 'YES_NO', weight: 1, required: true, reference: 'RDC 216/2004 — 4.8.8' },
      ],
    },
  ],
};

/**
 * All available regulatory checklists.
 */
export const REGULATORY_CHECKLISTS = [
  ANVISA_RDC_275_CHECKLIST,
  RDC_216_CHECKLIST,
];
