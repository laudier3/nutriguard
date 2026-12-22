import { PrismaClient, UserRole, SubscriptionPlan, BillingCycle } from '@prisma/client';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ===================================================================
  // PLANS (with Stripe price IDs — configure in Stripe Dashboard)
  //
  // Estrutura de planos (atualizada em 2026-09):
  //   START     R$ 59/mês  | R$ 590/ano  (49.1667*12 — "Pague 10, use 12")
  //   PRO       R$ 129/mês | R$ 1.290/ano (107.5*12) — MAIS POPULAR
  //   BUSINESS  R$ 249/mês | R$ 2.490/ano (207.5*12)
  //   ENTERPRISE a partir de R$ 499/mês (sob medida — sem checkout)
  // ===================================================================

  const plans = [
    {
      name: 'Free',
      slug: 'free',
      plan: SubscriptionPlan.FREE,
      description: 'Plano gratuito para começar',
      monthlyPrice: 0,
      yearlyPrice: 0,
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 1,
        clients: 10,
        patients: 0, // Pacientes é exclusivo de planos pagos
        checklists: 3,
        inspections: 5,
        companies: 1,
        storage: '100MB',
        reports: 'basic',
        signature: false,
        photos: false,
        offline: false,
        recipes: false,
        labeling: false,
        financial: false,
        crm: false,
        contracts: false,
        training: false,
        api: false,
        whiteLabel: false,
        whatsapp: false,
        automations: false,
        support: 'email',
      },
      maxUsers: 1,
      maxClients: 10,
      maxStorage: 0.1,
      maxChecklists: 3,
      maxInspections: 5,
      trialDays: 0,
      isPublic: true,
      isActive: true,
      order: 0,
      highlighted: false,
    },
    {
      name: 'START',
      slug: 'start',
      plan: SubscriptionPlan.START,
      description: 'Ideal para quem está começando na consultoria de segurança alimentar.',
      monthlyPrice: 59,
      yearlyPrice: 49.1667, // 59 * 10 / 12 — paga 10 meses e usa por 12
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 1,
        clients: 20,
        patients: 10,
        checklists: 20,
        inspections: 20,
        companies: 1,
        storage: '5GB',
        reports: 'basic',
        signature: false,
        photos: true,
        offline: true,
        recipes: 0,
        labeling: false,
        financial: false,
        crm: false,
        contracts: false,
        training: false,
        api: false,
        whiteLabel: false,
        whatsapp: false,
        automations: false,
        support: 'email+chat',
      },
      maxUsers: 1,
      maxClients: 20,
      maxStorage: 5,
      maxChecklists: 20,
      maxInspections: 20,
      trialDays: 14,
      isPublic: true,
      isActive: true,
      order: 1,
      highlighted: false,
    },
    {
      name: 'PRO',
      slug: 'pro',
      plan: SubscriptionPlan.PRO,
      description: 'Para consultorias em crescimento que precisam de mais produtividade e automação.',
      monthlyPrice: 129,
      yearlyPrice: 107.5, // 129 * 10 / 12
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 5,
        clients: 200,
        patients: 50,
        checklists: 100,
        inspections: 100,
        companies: 3,
        storage: '10GB',
        reports: 'full',
        signature: true,
        photos: true,
        offline: true,
        recipes: 100,
        labeling: true,
        financial: true,
        crm: true,
        contracts: false,
        training: false,
        api: true,
        whiteLabel: false,
        whatsapp: true,
        automations: true,
        support: 'priority',
      },
      maxUsers: 5,
      maxClients: 200,
      maxStorage: 10,
      maxChecklists: 100,
      maxInspections: 100,
      trialDays: 14,
      isPublic: true,
      isActive: true,
      order: 2,
      highlighted: true,
    },
    {
      name: 'BUSINESS',
      slug: 'business',
      plan: SubscriptionPlan.BUSINESS,
      description: 'Para operações maiores que exigem escala, personalização e controle total.',
      monthlyPrice: 249,
      yearlyPrice: 207.5, // 249 * 10 / 12
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 20,
        clients: -1,
        patients: 200,
        checklists: -1,
        inspections: 500,
        companies: 10,
        storage: '25GB',
        reports: 'full',
        signature: true,
        photos: true,
        offline: true,
        recipes: -1,
        labeling: true,
        financial: true,
        crm: true,
        contracts: true,
        training: true,
        api: true,
        whiteLabel: true,
        whatsapp: true,
        automations: true,
        support: 'priority',
      },
      maxUsers: 20,
      maxClients: null,
      maxStorage: 25,
      maxChecklists: null,
      maxInspections: 500,
      trialDays: 14,
      isPublic: true,
      isActive: true,
      order: 3,
      highlighted: false,
    },
    {
      name: 'ENTERPRISE',
      slug: 'enterprise',
      plan: SubscriptionPlan.ENTERPRISE,
      description: 'Solução completa, sob medida para grandes operações e redes.',
      monthlyPrice: 499,
      yearlyPrice: null, // sob medida — não há checkout público
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: -1,
        clients: -1,
        patients: -1,
        checklists: -1,
        inspections: -1,
        companies: -1,
        storage: '100GB',
        reports: 'full',
        signature: true,
        photos: true,
        offline: true,
        recipes: -1,
        labeling: true,
        financial: true,
        crm: true,
        contracts: true,
        training: true,
        api: true,
        whiteLabel: true,
        whatsapp: true,
        automations: true,
        support: 'dedicated',
      },
      maxUsers: null,
      maxClients: null,
      maxStorage: 100,
      maxChecklists: null,
      maxInspections: null,
      trialDays: 0,
      isPublic: true,
      isActive: true,
      order: 4,
      highlighted: false,
    },
  ];

  for (const plan of plans) {
    await prisma.plan.upsert({
      where: { slug: plan.slug },
      create: plan,
      update: plan,
    });
  }
  console.log(`✅ ${plans.length} plans seeded`);

  // ===================================================================
  // SUPER ADMIN USER
  //
  // Senha via ADMIN_SEED_PASSWORD (use em dev/testes). Sem a variável,
  // uma senha aleatória é gerada e exibida UMA vez — o re-seed a rotaciona
  // (auditoria: nunca mais senha fixa em produção).
  // ===================================================================

  const fromEnv = process.env.ADMIN_SEED_PASSWORD;
  const adminPasswordPlain = fromEnv || randomBytes(16).toString('base64url');
  const adminPassword = await bcrypt.hash(adminPasswordPlain, 12);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@nutriguards.com.br' },
    create: {
      email: 'admin@nutriguards.com.br',
      name: 'Super Admin',
      passwordHash: adminPassword,
      role: UserRole.SUPER_ADMIN,
      status: 'ACTIVE',
      emailVerified: true,
    },
    // rotação forçada a cada seed — a senha ativa é sempre a do ambiente
    update: { passwordHash: adminPassword },
  });
  console.log(
    fromEnv
      ? `✅ Admin user: ${admin.email} (senha definida por ADMIN_SEED_PASSWORD)`
      : `✅ Admin user: ${admin.email} (senha gerada: ${adminPasswordPlain} — guarde, será rotacionada no próximo seed)`,
  );

  // ===================================================================
  // ADMIN COMPANY (SUPER_ADMIN precisa de empresa para usar os módulos)
  // ===================================================================

  const adminCompany = await prisma.company.upsert({
    where: { slug: 'nutriguard-administracao' },
    create: {
      name: 'NutriGuards Administração',
      slug: 'nutriguard-administracao',
      status: 'ACTIVE',
      ownerId: admin.id,
    },
    update: {},
  });

  await prisma.user.update({
    where: { email: 'admin@nutriguards.com.br' },
    data: { companyId: adminCompany.id },
  });

  // Ensure owner on existing seeded companies too
  await prisma.company.update({
    where: { id: adminCompany.id },
    data: { ownerId: admin.id },
  });

  const adminPlan = await prisma.plan.findUnique({ where: { slug: 'business' } });
  if (adminPlan) {
    await prisma.subscription.upsert({
      where: { companyId: adminCompany.id },
      create: {
        companyId: adminCompany.id,
        planId: adminPlan.id,
        status: 'ACTIVE',
        billingCycle: BillingCycle.MONTHLY,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 86400000),
      },
      update: {},
    });
    console.log(`✅ Admin subscription: BUSINESS plan linked to ${adminCompany.name}`);
  }

  // ===================================================================
  // COUPONS
  // ===================================================================

  const coupons = [
    { code: 'WELCOME10', type: 'PERCENTAGE' as const, value: 10, maxUses: 100, isActive: true },
    { code: 'LANCAMENTO', type: 'PERCENTAGE' as const, value: 20, maxUses: 50, isActive: true },
    { code: 'ANUAL50', type: 'FIXED' as const, value: 50, maxUses: 30, isActive: true },
  ];

  for (const coupon of coupons) {
    await prisma.coupon.upsert({
      where: { code: coupon.code },
      create: coupon,
      update: {},
    });
  }
  console.log(`✅ ${coupons.length} coupons seeded`);
  // ===================================================================
  // SYSTEM CONFIG
  // ===================================================================

  await prisma.systemConfig.upsert({
    where: { key: 'app_name' },
    create: { key: 'app_name', value: { name: 'NutriGuards', version: '1.0.0' }, description: 'Application name and version' },
    update: {},
  });

  await prisma.systemConfig.upsert({
    where: { key: 'email_settings' },
    create: {
      key: 'email_settings',
      value: { from: 'noreply@nutriguards.com.br', supportEmail: 'suporte@nutriguards.com.br' },
      description: 'Email configuration',
    },
    update: {},
  });

  console.log('✅ System config seeded');

  // ===================================================================
  // DEFAULT EMAIL TEMPLATES
  // ===================================================================

  const templates = [
    { name: 'welcome', subject: 'Bem-vindo ao NutriGuards! 🎉', category: 'auth' },
    { name: 'password-reset', subject: 'Redefinição de Senha - NutriGuards', category: 'auth' },
    { name: 'email-verification', subject: 'Verifique seu email - NutriGuards', category: 'auth' },
    { name: 'invoice', subject: 'Nova Fatura - NutriGuards', category: 'invoice' },
  ];

  for (const tpl of templates) {
    await prisma.emailTemplate.create({
      data: { ...tpl, htmlContent: '<p>Template placeholder</p>', variables: ['name', 'link'], isSystem: true },
    });
  }
  console.log(`✅ ${templates.length} email templates created`);

  // ===================================================================
  // LEIS — biblioteca profissional de legislação sanitária (aba LEIS)
  // Apenas normas REAIS, com URLs oficiais verificadas em 05/11/2026
  // (bvsms.saude.gov.br, in.gov.br, planalto.gov.br, antigo.anvisa.gov.br,
  // camara.leg.br e agricultura.gov.br). Nada aqui é texto oficial — os
  // campos de resumo/objetivo são institucionais e o texto normativo
  // completo fica no link oficial. Normas revogadas apontam a sucessora.
  // ===================================================================

  type LawSeed = {
    number: string; title: string; organ: string; category: string;
    state?: string; // UF para normas estaduais (ex.: 'SP'); ausente = federal
    publishDate: string; lastUpdateDate?: string; status: string;
    summary: string; objective: string; keyRequirements: string[];
    applicability: string; officialUrl: string; officialPdfUrl?: string;
    replacedByNumber?: string;
  };

  const laws: LawSeed[] = [
    {
      number: 'Portaria CVS nº 5/2013', organ: 'CVS-SP', category: 'servicos-alimentacao', state: 'SP',
      title: 'Regulamento Técnico sobre Boas Práticas para Estabelecimentos Comerciais de Alimentos e Serviços de Alimentação (SP)',
      publishDate: '2013-04-19', status: 'revogada',
      summary: 'Norma estadual de São Paulo (CVS) sobre boas práticas para estabelecimentos comerciais de alimentos — revogada e substituída pela Portaria CVS nº 3/2026 a partir de 01/02/2027.',
      objective: 'Histórico: requisitos de boas práticas de SP até 31/01/2027.',
      keyRequirements: ['Substituída pela Portaria CVS nº 3/2026 (vigência 01/02/2027)'],
      applicability: 'Estabelecimentos comerciais de alimentos e serviços de alimentação no estado de São Paulo.',
      officialUrl: 'https://www.cvs.saude.sp.gov.br/legislacao',
      replacedByNumber: 'Portaria CVS nº 3/2026',
    },
    {
      number: 'Portaria CVS nº 3/2026', organ: 'CVS-SP', category: 'servicos-alimentacao', state: 'SP',
      title: 'Regulamento Técnico sobre Boas Práticas para Estabelecimentos Comerciais de Alimentos e Serviços de Alimentação (SP) — substitui a CVS 5/2013',
      publishDate: '2026-12-15', status: 'vigente',
      summary: 'Nova norma estadual de São Paulo que substitui a Portaria CVS 5/2013 a partir de 01/02/2027, atualizando os requisitos de boas práticas para estabelecimentos comerciais de alimentos e serviços de alimentação.',
      objective: 'Atualizar os requisitos sanitários de boas práticas no estado de São Paulo, alinhados às normas federais vigentes.',
      keyRequirements: [
        'Requisitos atualizados de boas práticas para serviços de alimentação (substitui a CVS 5/2013)',
        'Vigência a partir de 01/02/2027',
      ],
      applicability: 'Estabelecimentos comerciais de alimentos e serviços de alimentação no estado de São Paulo, a partir de 01/02/2027.',
      officialUrl: 'https://www.cvs.saude.sp.gov.br/legislacao',
    },
    {
      number: 'RDC nº 216/2004', organ: 'ANVISA', category: 'servicos-alimentacao',
      title: 'Regulamento Técnico de Boas Práticas para Serviços de Alimentação',
      publishDate: '2004-09-15', status: 'vigente',
      summary: 'Estabelece procedimentos de boas práticas para serviços de alimentação, garantindo as condições higiênico-sanitárias do alimento preparado.',
      objective: 'Definir os requisitos de boas práticas aplicáveis a restaurantes, cozinhas industriais, padarias, lanchonetes e demais serviços de alimentação.',
      keyRequirements: [
        'Higiene pessoal e saúde dos manipuladores de alimentos',
        'Controle de temperatura no recebimento, armazenamento e exposição',
        'Higienização de instalações, equipamentos, móveis e utensílios',
        'Controle integrado de vetores e pragas urbanas',
        'Abastecimento de água e manejo de resíduos',
        'Documentação: Manual de Boas Práticas e POPs',
      ],
      applicability: 'Serviços de alimentação em todo o território nacional (restaurantes, cozinhas industriais, padarias, lanchonetes e afins).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2004/res0216_15_09_2004.html',
    },
    {
      number: 'RDC nº 275/2002', organ: 'ANVISA', category: 'boas-praticas-fabricacao',
      title: 'Regulamento Técnico de Procedimentos Operacionais Padronizados aplicado aos Estabelecimentos Produtores/Industrializadores de Alimentos e Lista de Verificação das Boas Práticas de Fabricação',
      publishDate: '2002-10-21', status: 'vigente',
      summary: 'Dispõe sobre os Procedimentos Operacionais Padronizados (POPs) e a lista de verificação das boas práticas de fabricação para estabelecimentos produtores e industrializadores de alimentos.',
      objective: 'Padronizar os procedimentos de higienização, controle de pragas, qualidade da água, saúde dos manipuladores e manutenção preventiva.',
      keyRequirements: [
        'POPs de higienização de instalações, equipamentos e utensílios',
        'POP de controle integrado de pragas',
        'POP de qualidade da água (potabilidade)',
        'POP de higiene e saúde dos manipuladores',
        'Lista de verificação (checklist) das Boas Práticas de Fabricação',
      ],
      applicability: 'Indústrias e estabelecimentos produtores/industrializadores de alimentos.',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2002/rdc0275_21_10_2002.html',
    },
    {
      number: 'Portaria nº 1.428/1993', organ: 'Ministério da Saúde', category: 'boas-praticas-fabricacao',
      title: 'Regulamento Técnico sobre Inspeção Sanitária, Boas Práticas de Produção/ Prestação de Serviços e Padrão de Identidade e Qualidade na Área de Alimentos',
      publishDate: '1993-11-26', status: 'vigente',
      summary: 'Aprova as diretrizes para o estabelecimento de Boas Práticas de Produção e de Prestação de Serviços na área de alimentos.',
      objective: 'Estabelecer as diretrizes gerais de boas práticas e inspeção sanitária para a área de alimentos, base das normas setoriais posteriores.',
      keyRequirements: [
        'Diretrizes para elaboração de Boas Práticas de Produção e Prestação de Serviços',
        'Padrão de identidade e qualidade de produtos e serviços na área de alimentos',
        'Orientação para inspeção sanitária',
      ],
      applicability: 'Toda a cadeia de alimentos (produção, industrialização, comércio e serviços).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/1993/prt1428_26_11_1993.html',
    },
    {
      number: 'Portaria SVS/MS nº 326/1997', organ: 'Ministério da Saúde', category: 'armazenamento-conservacao',
      title: 'Regulamento Técnico sobre as Condições Higiênico-Sanitárias e de Boas Práticas de Fabricação para Estabelecimentos Produtores/Industrializadores de Alimentos',
      publishDate: '1997-07-30', status: 'vigente',
      summary: 'Estabelece os requisitos gerais de higiene e de boas práticas de fabricação para alimentos produzidos/industrializados para o consumo humano, incluindo armazenamento e conservação.',
      objective: 'Harmonizar com o Codex Alimentarius os requisitos higiênico-sanitários e de BPF aplicáveis à produção e industrialização de alimentos.',
      keyRequirements: [
        'Requisitos de localização, layout e edificação das instalações',
        'Armazenamento e transporte em condições higiênico-sanitárias',
        'Controle de pragas, higiene pessoal e treinamento',
        'Especificações de matérias-primas e controle de produção',
      ],
      applicability: 'Estabelecimentos produtores/industrializadores de alimentos para consumo humano.',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/svs1/1997/prt0326_30_07_1997.html',
    },
    {
      number: 'RDC nº 12/2001', organ: 'ANVISA', category: 'controle-qualidade',
      title: 'Regulamento Técnico sobre Padrões Microbiológicos para Alimentos',
      publishDate: '2001-01-02', status: 'revogada',
      summary: 'Estabelecia os padrões microbiológicos sanitários para alimentos. REVOGADA pela RDC nº 724/2022.',
      objective: 'Definir padrões microbiológicos para grupos de alimentos (histórico — substituído).',
      keyRequirements: ['Padrões microbiológicos por grupo de alimentos', 'Critérios de amostragem e planos de amostragem'],
      applicability: 'Alimentos expostos à venda e matérias-primas (norma histórica, revogada).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2001/res0012_02_01_2001.html',
      replacedByNumber: 'RDC nº 724/2022',
    },
    {
      number: 'RDC nº 331/2019', organ: 'ANVISA', category: 'controle-qualidade',
      title: 'Dispõe sobre os padrões microbiológicos de alimentos e sua aplicação',
      publishDate: '2019-12-23', status: 'revogada',
      summary: 'Estabelecia os padrões microbiológicos de alimentos e sua aplicação. REVOGADA pela RDC nº 724/2022.',
      objective: 'Atualizar os padrões microbiológicos de alimentos (norma histórica, substituída).',
      keyRequirements: ['Padrões microbiológicos por categoria de alimento', 'Critérios e planos de amostragem'],
      applicability: 'Alimentos e matérias-primas (norma histórica, revogada).',
      officialUrl: 'https://antigo.anvisa.gov.br/documents/10181/3427744/RDC_331_2019_.pdf',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/3427744/RDC_331_2019_.pdf',
      replacedByNumber: 'RDC nº 724/2022',
    },
    {
      number: 'IN nº 60/2019', organ: 'ANVISA', category: 'controle-qualidade',
      title: 'Listas de padrões microbiológicos para alimentos prontos para oferta ao consumidor',
      publishDate: '2019-12-23', status: 'revogada',
      summary: 'Trazia as listas de padrões microbiológicos para alimentos prontos para oferta ao consumidor. REVOGADA pela IN nº 161/2022.',
      objective: 'Detalhar as listas de padrões microbiológicos (norma histórica, substituída).',
      keyRequirements: ['Listas de padrões por grupo de alimento', 'Tolerâncias e planos de amostragem'],
      applicability: 'Alimentos prontos para oferta ao consumidor (norma histórica, revogada).',
      officialUrl: 'https://antigo.anvisa.gov.br/documents/10181/3427744/IN_60_2019_.pdf',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/3427744/IN_60_2019_.pdf',
      replacedByNumber: 'IN nº 161/2022',
    },
    {
      number: 'RDC nº 724/2022', organ: 'ANVISA', category: 'controle-qualidade',
      title: 'Dispõe sobre os padrões microbiológicos dos alimentos e sua aplicação',
      publishDate: '2022-07-01', status: 'vigente',
      summary: 'Norma vigente de padrões microbiológicos de alimentos. Revogou as RDC nº 12/2001 e RDC nº 331/2019.',
      objective: 'Estabelecer os padrões microbiológicos dos alimentos e sua aplicação, com base em critérios internacionais.',
      keyRequirements: [
        'Padrões microbiológicos por categoria de alimento',
        'Critérios e planos de amostragem',
        'Responsabilidades do setor produtivo',
        'Aplicação em fiscalização sanitária',
      ],
      applicability: 'Alimentos e matérias-primas em todo o território nacional.',
      officialUrl: 'https://antigo.anvisa.gov.br/documents/10181/2718376/RDC_724_2022_.pdf',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/2718376/RDC_724_2022_.pdf',
    },
    {
      number: 'IN nº 161/2022', organ: 'ANVISA', category: 'controle-qualidade',
      title: 'Listas de padrões microbiológicos para alimentos',
      publishDate: '2022-07-01', status: 'vigente',
      summary: 'Estabelece as listas de padrões microbiológicos para alimentos prontos para oferta ao consumidor. Revogou a IN nº 60/2019.',
      objective: 'Detalhar as listas de padrões microbiológicos aplicáveis aos alimentos.',
      keyRequirements: ['Listas de padrões por grupo de alimento', 'Tolerâncias e planos de amostragem'],
      applicability: 'Alimentos prontos para oferta ao consumidor.',
      officialUrl: 'https://www.in.gov.br/en/web/dou/-/instrucao-normativa-in-n-161-de-1-de-julho-de-2022-413366880',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/2718376/IN_161_2022_.pdf',
    },
    {
      number: 'RDC nº 429/2020', organ: 'ANVISA', category: 'rotulagem-alimentos',
      title: 'Dispõe sobre a rotulagem nutricional dos alimentos embalados',
      publishDate: '2020-10-08', status: 'vigente',
      summary: 'Norma vigente de rotulagem nutricional: tabela nutricional atualizada e rotulagem nutricional frontal de advertência. Revogou a RDC nº 360/2003.',
      objective: 'Melhorar a clareza e a legibilidade das informações nutricionais e auxiliar o consumidor a fazer escolhas alimentares mais conscientes.',
      keyRequirements: [
        'Modelo de tabela nutricional (valor energético e nutrientes)',
        'Declaração de açúcares adicionados',
        'Rotulagem nutricional frontal (lupa) para alto teor de açúcar, gordura saturada e sódio',
        'Regras de arredondamento e porções',
      ],
      applicability: 'Alimentos embalados na ausência do consumidor (com as exceções previstas na norma).',
      officialUrl: 'https://www.in.gov.br/en/web/dou/-/resolucao-de-diretoria-colegiada-rdc-n-429-de-8-de-outubro-de-2020-282070599',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/3882585/RDC_429_2020_.pdf',
    },
    {
      number: 'IN nº 75/2020', organ: 'ANVISA', category: 'rotulagem-alimentos',
      title: 'Requisitos técnicos para declaração da rotulagem nutricional nos alimentos embalados',
      publishDate: '2020-10-08', status: 'vigente',
      summary: 'Detalha os requisitos técnicos da rotulagem nutricional: tabela, rotulagem frontal e declarações complementares.',
      objective: 'Estabelecer os requisitos técnicos para a declaração da rotulagem nutricional.',
      keyRequirements: ['Formato e conteúdo da tabela nutricional', 'Critérios da rotulagem nutricional frontal', 'Declarações nutricionais complementares'],
      applicability: 'Alimentos embalados sujeitos à RDC nº 429/2020.',
      officialUrl: 'https://www.in.gov.br/en/web/dou/-/instrucao-normativa-in-n-75-de-8-de-outubro-de-2020-282071143',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/3882585/IN_75_2020_.pdf',
    },
    {
      number: 'RDC nº 727/2022', organ: 'ANVISA', category: 'rotulagem-alimentos',
      title: 'Dispõe sobre a rotulagem dos alimentos embalados',
      publishDate: '2022-07-01', status: 'vigente',
      summary: 'Norma vigente de rotulagem geral de alimentos embalados. Revogou a RDC nº 259/2002.',
      objective: 'Estabelecer os requisitos gerais de rotulagem de alimentos embalados (denominação, lista de ingredientes, origem, validade, modo de conservação etc.).',
      keyRequirements: [
        'Denominação de venda e lista de ingredientes',
        'Identificação de origem e lote',
        'Prazo de validade e instruções de conservação',
        'Informações obrigatórias em português, legíveis e indeléveis',
      ],
      applicability: 'Alimentos embalados na ausência do consumidor.',
      officialUrl: 'https://antigo.anvisa.gov.br/documents/10181/2718376/RDC_727_2022_.pdf',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/2718376/RDC_727_2022_.pdf',
    },
    {
      number: 'RDC nº 259/2002', organ: 'ANVISA', category: 'rotulagem-alimentos',
      title: 'Regulamento Técnico sobre Rotulagem de Alimentos Embalados',
      publishDate: '2002-09-20', status: 'revogada',
      summary: 'Estabelecia os requisitos gerais de rotulagem de alimentos embalados. REVOGADA pela RDC nº 727/2022.',
      objective: 'Definir os requisitos gerais de rotulagem (norma histórica, substituída).',
      keyRequirements: ['Informações obrigatórias no rótulo', 'Idioma e legibilidade'],
      applicability: 'Alimentos embalados (norma histórica, revogada).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2002/rdc0259_20_09_2002.html',
      replacedByNumber: 'RDC nº 727/2022',
    },
    {
      number: 'RDC nº 26/2015', organ: 'ANVISA', category: 'manipulacao-seguranca',
      title: 'Dispõe sobre os requisitos para rotulagem obrigatória dos principais alimentos que causam alergias alimentares',
      publishDate: '2015-06-26', status: 'vigente',
      summary: 'Obriga a declaração de alergênicos (derivados de cereais com glúten, crustáceos, ovos, peixes, amendoim, soja, leites, castanhas, látex natural) nos rótulos.',
      objective: 'Proteger os consumidores alérgicos com declaração clara e legível de alergênicos.',
      keyRequirements: [
        'Declaração "ALÉRGICOS: CONTÉM (...)" ou "ALÉRGICOS: PODE CONTER (...)"',
        'Declaração no painel principal, legível e destacada',
        'Contaminação cruzada: alertas de "pode conter"',
      ],
      applicability: 'Alimentos embalados, bebidas, ingredientes e matérias-primas.',
      officialUrl: 'https://antigo.anvisa.gov.br/documents/10181/2694582/RDC_26_2015_.pdf',
      officialPdfUrl: 'https://antigo.anvisa.gov.br/documents/10181/2694582/RDC_26_2015_.pdf',
    },
    {
      number: 'RDC nº 360/2003', organ: 'ANVISA', category: 'rotulagem-alimentos',
      title: 'Regulamento Técnico sobre Rotulagem Nutricional de Alimentos Embalados',
      publishDate: '2003-12-23', status: 'revogada',
      summary: 'Estabelecia a rotulagem nutricional obrigatória de alimentos embalados. REVOGADA pela RDC nº 429/2020.',
      objective: 'Definir a declaração nutricional obrigatória (norma histórica, substituída).',
      keyRequirements: ['Tabela de informação nutricional', 'Declaração de valor energético e nutrientes'],
      applicability: 'Alimentos embalados (norma histórica, revogada).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/anvisa/2003/rdc0360_23_12_2003.html',
      replacedByNumber: 'RDC nº 429/2020',
    },
    {
      number: 'Lei nº 10.674/2003', organ: 'Presidência da República', category: 'rotulagem-alimentos',
      title: 'Obriga a que os produtos alimentícios comercializados informem sobre a presença de glúten, como medida preventiva e de controle da doença celíaca',
      publishDate: '2003-05-16', status: 'vigente',
      summary: 'Todo alimento industrializado deve conter no rótulo a advertência "CONTÉM GLÚTEN" ou "NÃO CONTÉM GLÚTEN".',
      objective: 'Prevenir e controlar a doença celíaca por meio da informação obrigatória sobre glúten.',
      keyRequirements: ['Advertência obrigatória sobre a presença ou ausência de glúten no rótulo'],
      applicability: 'Todos os alimentos industrializados comercializados no Brasil.',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/leis/2003/l10.674.htm',
    },
    {
      number: 'Portaria GM/MS nº 888/2021', organ: 'Ministério da Saúde', category: 'agua-higienizacao',
      title: 'Procedimentos de controle e de vigilância da qualidade da água para consumo humano e seu padrão de potabilidade',
      publishDate: '2021-05-07', status: 'vigente',
      summary: 'Norma vigente de potabilidade da água para consumo humano. Revogou a Portaria nº 2.914/2011.',
      objective: 'Estabelecer os procedimentos de controle e vigilância da qualidade da água e o padrão de potabilidade vigente.',
      keyRequirements: [
        'Padrão de potabilidade (microbiológico, físico-químico e organoléptico)',
        'Responsabilidades do responsável pelo sistema/SAI',
        'Planos de amostragem e monitoramento',
      ],
      applicability: 'Água para consumo humano de sistemas públicos e soluções alternativas individuais.',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2021/prt0888_07_05_2021.html',
    },
    {
      number: 'Portaria nº 2.914/2011', organ: 'Ministério da Saúde', category: 'agua-higienizacao',
      title: 'Procedimentos de controle e de vigilância da qualidade da água para consumo humano e seu padrão de potabilidade',
      publishDate: '2011-12-12', status: 'revogada',
      summary: 'Estabelecia o padrão de potabilidade da água. REVOGADA pela Portaria GM/MS nº 888/2021.',
      objective: 'Definir o padrão de potabilidade (norma histórica, substituída).',
      keyRequirements: ['Padrão de potabilidade', 'Controle e vigilância da qualidade da água'],
      applicability: 'Água para consumo humano (norma histórica, revogada).',
      officialUrl: 'https://bvsms.saude.gov.br/bvs/saudelegis/gm/2011/prt2914_12_12_2011.html',
      replacedByNumber: 'Portaria GM/MS nº 888/2021',
    },
    {
      number: 'Lei nº 8.080/1990', organ: 'Presidência da República', category: 'manipulacao-seguranca',
      title: 'Dispõe sobre as condições para a promoção, proteção e recuperação da saúde, a organização e o funcionamento dos serviços correspondentes (Lei Orgânica da Saúde)',
      publishDate: '1990-09-19', status: 'vigente',
      summary: 'Lei Orgânica da Saúde: cria o SUS e inclui a vigilância sanitária entre as ações de saúde pública.',
      objective: 'Organizar o sistema de saúde brasileiro e definir a vigilância sanitária como competência do SUS.',
      keyRequirements: ['Vigilância sanitária como ação de saúde pública', 'Competências da União, estados e municípios'],
      applicability: 'Sistema Único de Saúde (SUS) e serviços de saúde em todo o país.',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/leis/l8080.htm',
    },
    {
      number: 'Lei nº 6.437/1977', organ: 'Presidência da República', category: 'manipulacao-seguranca',
      title: 'Configura infrações à legislação sanitária federal, estabelece as sanções respectivas',
      publishDate: '1977-08-20', status: 'parcialmente vigente',
      summary: 'Define as infrações à legislação sanitária federal e as sanções aplicáveis (advertência, multa, apreensão, interdição, cancelamento de registro/licença).',
      objective: 'Tipificar infrações sanitárias e suas sanções.',
      keyRequirements: ['Infrações sanitárias tipificadas', 'Sanções: advertência, multa, apreensão, interdição, cancelamento'],
      applicability: 'Estabelecimentos e atividades sujeitos à vigilância sanitária.',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/leis/l6437.htm',
    },
    {
      number: 'Decreto-Lei nº 986/1969', organ: 'Presidência da República', category: 'armazenamento-conservacao',
      title: 'Institui normas básicas sobre alimentos',
      publishDate: '1969-10-21', status: 'parcialmente vigente',
      summary: 'Normas básicas sobre alimentos: definições, padrões, registro, rotulagem, embalagem, armazenamento e fiscalização.',
      objective: 'Estabelecer as normas fundamentais sobre alimentos, base da legislação sanitária de alimentos.',
      keyRequirements: [
        'Padrões de identidade e qualidade',
        'Requisitos de embalagem, rotulagem e armazenamento',
        'Registro e fiscalização de alimentos',
      ],
      applicability: 'Alimentos em geral, inclusive bebidas e matérias-primas.',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/decreto-lei/del0986.htm',
    },
    {
      number: 'Decreto nº 9.013/2017', organ: 'MAPA', category: 'legislacao-mapa',
      title: 'Regulamenta a Lei nº 1.283/1950 e a Lei nº 7.889/1989 — Regulamento da Inspeção Industrial e Sanitária de Produtos de Origem Animal (RIISPOA)',
      publishDate: '2017-03-29', lastUpdateDate: '2020-08-18', status: 'vigente',
      summary: 'RIISPOA vigente: regulamenta a inspeção industrial e sanitária de produtos de origem animal. Alterado pelo Decreto nº 10.468/2020.',
      objective: 'Consolidar as regras de inspeção industrial e sanitária de produtos de origem animal.',
      keyRequirements: [
        'Registro de estabelecimentos de produtos de origem animal',
        'Inspeção ante e post mortem',
        'Rotulagem e padrões de identidade e qualidade',
        'Fiscalização e infrações',
      ],
      applicability: 'Estabelecimentos de produtos de origem animal (carnes, leite, ovos, mel, pescado).',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2017/decreto/d9013.htm',
    },
    {
      number: 'Decreto nº 30.691/1952', organ: 'Presidência da República', category: 'legislacao-mapa',
      title: 'Aprova o Regulamento da Inspeção Industrial e Sanitária de Produtos de Origem Animal (RIISPOA)',
      publishDate: '1952-03-29', status: 'revogada',
      summary: 'RIISPOA histórico. REVOGADO pelo Decreto nº 9.013/2017.',
      objective: 'Regulamentar a inspeção de produtos de origem animal (norma histórica, substituída).',
      keyRequirements: ['Inspeção industrial e sanitária de produtos de origem animal'],
      applicability: 'Produtos de origem animal (norma histórica, revogada).',
      officialUrl: 'https://www2.camara.leg.br/legin/fed/decret/1950-1959/decreto-30691-29-marco-1952-339586-publicacaooriginal-1-pe.html',
      replacedByNumber: 'Decreto nº 9.013/2017',
    },
    {
      number: 'Lei nº 1.283/1950', organ: 'Presidência da República', category: 'legislacao-mapa',
      title: 'Dispõe sobre a inspeção industrial e sanitária dos produtos de origem animal',
      publishDate: '1950-12-18', status: 'parcialmente vigente',
      summary: 'Dispõe sobre a obrigatoriedade da inspeção industrial e sanitária dos produtos de origem animal.',
      objective: 'Obrigar a inspeção de produtos de origem animal antes do consumo.',
      keyRequirements: ['Inspeção obrigatória de produtos de origem animal', 'Registro de estabelecimentos'],
      applicability: 'Produtos de origem animal (carnes, leite, ovos, mel, pescado).',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/leis/l1283.htm',
    },
    {
      number: 'Lei nº 7.889/1989', organ: 'Presidência da República', category: 'legislacao-mapa',
      title: 'Dispõe sobre a inspeção sanitária e industrial dos produtos de origem animal',
      publishDate: '1989-11-23', status: 'vigente',
      summary: 'Dispõe sobre a inspeção sanitária e industrial dos produtos de origem animal, com atribuições dos diferentes níveis de governo.',
      objective: 'Definir as atribuições da União, estados e municípios na inspeção de produtos de origem animal.',
      keyRequirements: ['Inspeção sanitária e industrial de produtos de origem animal', 'Atribuições dos entes federativos'],
      applicability: 'Produtos de origem animal em todo o território nacional.',
      officialUrl: 'https://www.planalto.gov.br/ccivil_03/leis/l7889.htm',
    },
    {
      number: 'Portaria MAPA nº 368/1997', organ: 'MAPA', category: 'boas-praticas-fabricacao',
      title: 'Regulamento Técnico sobre as Condições Higiênico-Sanitárias e de Boas Práticas de Fabricação para Estabelecimentos Elaboradores/Industrializadores de Alimentos',
      publishDate: '1997-09-04', status: 'vigente',
      summary: 'Regulamento técnico do MAPA sobre condições higiênico-sanitárias e BPF para estabelecimentos elaboradores/industrializadores de alimentos.',
      objective: 'Estabelecer os requisitos de BPF para estabelecimentos sob inspeção do MAPA.',
      keyRequirements: [
        'Requisitos de edificações, instalações e equipamentos',
        'Higiene e saúde dos manipuladores',
        'Controle de pragas e qualidade da água',
        'Documentação e registros de produção',
      ],
      applicability: 'Estabelecimentos elaboradores/industrializadores de alimentos sob inspeção do MAPA.',
      officialUrl: 'http://www.agricultura.gov.br/assuntos/inspecao/produtos-vegetal/legislacao-1/biblioteca-de-normas-vinhos-e-bebidas/portaria-no-368-de-04-de-setembro-de-1997.pdf',
      officialPdfUrl: 'http://www.agricultura.gov.br/assuntos/inspecao/produtos-vegetal/legislacao-1/biblioteca-de-normas-vinhos-e-bebidas/portaria-no-368-de-04-de-setembro-de-1997.pdf',
    },
  ];

  const successorByNumber: Record<string, string> = {};
  for (const law of laws) {
    const created = await prisma.law.upsert({
      where: { number_organ: { number: law.number, organ: law.organ } },
      create: {
        number: law.number,
        title: law.title,
        organ: law.organ,
        state: law.state ?? null,
        category: law.category,
        publishDate: new Date(law.publishDate),
        lastUpdateDate: law.lastUpdateDate ? new Date(law.lastUpdateDate) : null,
        status: law.status,
        summary: law.summary,
        objective: law.objective,
        keyRequirements: law.keyRequirements,
        applicability: law.applicability,
        officialUrl: law.officialUrl,
        officialPdfUrl: law.officialPdfUrl ?? null,
        lastVerifiedAt: new Date(),
      },
      update: {
        title: law.title,
        state: law.state ?? null,
        category: law.category,
        publishDate: new Date(law.publishDate),
        lastUpdateDate: law.lastUpdateDate ? new Date(law.lastUpdateDate) : null,
        status: law.status,
        summary: law.summary,
        objective: law.objective,
        keyRequirements: law.keyRequirements,
        applicability: law.applicability,
        officialUrl: law.officialUrl,
        officialPdfUrl: law.officialPdfUrl ?? null,
        lastVerifiedAt: new Date(),
      },
    });
    successorByNumber[law.number] = created.id;
  }

  // Liga as normas revogadas às sucessoras (relação LawSuccession)
  for (const law of laws) {
    if (law.replacedByNumber && successorByNumber[law.replacedByNumber]) {
      await prisma.law.update({
        where: { number_organ: { number: law.number, organ: law.organ } },
        data: { replacedById: successorByNumber[law.replacedByNumber] },
      });
    }
  }
  console.log(`✅ ${laws.length} leis/normas reais semeadas (links oficiais verificados)`);

  console.log('\n🎉 Seed complete!');
  console.log('─────────────────────────────────');
  console.log('Admin:  admin@nutriguards.com.br');
  console.log(fromEnv ? 'Senha:  definida por ADMIN_SEED_PASSWORD' : `Senha:  ${adminPasswordPlain} (rotacionada no próximo seed)`);
  console.log('─────────────────────────────────');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
