import { PrismaClient, UserRole, SubscriptionPlan, BillingCycle, DocumentType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ===================================================================
  // PLANS (with Stripe price IDs — configure in Stripe Dashboard)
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
      name: 'Starter',
      slug: 'starter',
      plan: SubscriptionPlan.STARTER,
      description: 'Ideal para consultores iniciantes',
      monthlyPrice: 97,
      yearlyPrice: 77,
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 5,
        clients: 100,
        checklists: 30,
        inspections: 50,
        companies: 3,
        storage: '5GB',
        reports: 'full',
        signature: true,
        photos: true,
        offline: false,
        recipes: 10,
        labeling: false,
        financial: false,
        crm: false,
        contracts: false,
        training: false,
        api: false,
        whiteLabel: false,
        support: 'email+chat',
      },
      maxUsers: 5,
      maxClients: 100,
      maxStorage: 5,
      maxChecklists: 30,
      maxInspections: 50,
      trialDays: 7,
      isPublic: true,
      isActive: true,
      order: 1,
      highlighted: false,
    },
    {
      name: 'Profissional',
      slug: 'professional',
      plan: SubscriptionPlan.PROFESSIONAL,
      description: 'Para consultores e empresas',
      monthlyPrice: 247,
      yearlyPrice: 197,
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: 20,
        clients: 1000,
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
        whiteLabel: false,
        support: 'priority',
      },
      maxUsers: 20,
      maxClients: 1000,
      maxStorage: 25,
      maxChecklists: null,
      maxInspections: 500,
      trialDays: 7,
      isPublic: true,
      isActive: true,
      order: 2,
      highlighted: true,
    },
    {
      name: 'Enterprise',
      slug: 'enterprise',
      plan: SubscriptionPlan.ENTERPRISE,
      description: 'Para grandes operações',
      monthlyPrice: 597,
      yearlyPrice: 477,
      stripePriceId: null,
      stripeProductId: null,
      features: {
        users: -1,
        clients: -1,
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
        support: 'dedicated',
      },
      maxUsers: null,
      maxClients: null,
      maxStorage: 100,
      maxChecklists: null,
      maxInspections: null,
      trialDays: 14,
      isPublic: true,
      isActive: true,
      order: 3,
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
  // ===================================================================

  const adminPassword = await bcrypt.hash('Admin@123', 12);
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
    update: {},
  });
  console.log(`✅ Admin user: ${admin.email} (password: Admin@123)`);

  // ===================================================================
  // DEMO COMPANY
  // ===================================================================

  const demoCompany = await prisma.company.upsert({
    where: { slug: 'demo-consultoria' },
    create: {
      name: 'Demo Consultoria Alimentar',
      slug: 'demo-consultoria',
      status: 'TRIALING',
      trialEndsAt: new Date(Date.now() + 7 * 86400000),
    },
    update: {},
  });

  // Demo user for the company
  const demoPassword = await bcrypt.hash('Demo@123', 12);
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@nutriguards.com.br' },
    create: {
      email: 'demo@nutriguards.com.br',
      name: 'Consultor Demo',
      passwordHash: demoPassword,
      role: UserRole.ADMIN,
      status: 'ACTIVE',
      emailVerified: true,
      companyId: demoCompany.id,
    },
    update: {},
  });
  console.log(`✅ Demo user: ${demoUser.email} (password: Demo@123)`);

  // Demo user is the owner of the demo company
  await prisma.company.update({
    where: { id: demoCompany.id },
    data: { ownerId: demoUser.id },
  });

  // ===================================================================
  // DEMO SUBSCRIPTION
  // ===================================================================

  const starterPlan = await prisma.plan.findUnique({ where: { slug: 'starter' } });
  if (starterPlan) {
    await prisma.subscription.upsert({
      where: { companyId: demoCompany.id },
      create: {
        companyId: demoCompany.id,
        planId: starterPlan.id,
        status: 'ACTIVE',
        billingCycle: BillingCycle.MONTHLY,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
      },
      update: {},
    });
    console.log(`✅ Demo subscription: Starter plan linked to ${demoCompany.name}`);
  }

  // ===================================================================
  // DEMO DOCUMENTS
  // ===================================================================

  // Idempotência: re-run não duplica documentos demo (versões cascateiam)
  await prisma.document.deleteMany({ where: { companyId: demoCompany.id } });

  const demoDocuments = [
    {
      type: DocumentType.POP,
      title: 'POP - Higienização de Equipamentos',
      description: 'Procedimento Operacional Padrão para higienização de equipamentos na área de manipulação.',
      category: 'Higienização',
      status: 'active',
      validUntil: new Date('2027-03-15T00:00:00'),
      tags: ['higienizacao', 'equipamentos', 'BPF'],
      fileName: 'pop-higienizacao-equipamentos-v1.pdf',
    },
    {
      type: DocumentType.POP,
      title: 'POP - Recebimento de Matérias-Primas',
      description: 'Procedimento de recebimento e conferência de matérias-primas perecíveis.',
      category: 'Recebimento',
      status: 'active',
      // Vence em ~20 dias — exercita o "Vence em breve" do card
      validUntil: new Date(Date.now() + 20 * 86400000),
      tags: ['recebimento', 'pereciveis'],
      fileName: 'pop-recebimento-materias-primas-v1.pdf',
    },
    {
      type: DocumentType.MANUAL,
      title: 'Manual de Boas Práticas - Cozinha',
      description: 'Manual de Boas Práticas para a cozinha, baseado na RDC 216/2004.',
      category: 'BPF',
      status: 'active',
      validUntil: new Date('2027-06-30T00:00:00'),
      tags: ['manual', 'BPF'],
      fileName: 'manual-boas-praticas-cozinha-v1.pdf',
    },
    {
      type: DocumentType.RECORD,
      title: 'Registro - Controle de Temperatura',
      description: 'Planilha de registro diário de temperaturas de câmaras e equipamentos.',
      category: 'Monitoramento',
      status: 'active',
      validUntil: null,
      tags: ['temperatura', 'monitoramento'],
      fileName: 'registro-controle-temperatura-v1.pdf',
    },
    {
      type: DocumentType.TECHNICAL_SHEET,
      title: 'Ficha Técnica - Pão Francês',
      description: 'Ficha técnica de produção do pão francês com rendimento e ingredientes.',
      category: 'Produtos',
      status: 'draft', // exercita o badge "Rascunho"
      validUntil: null,
      tags: ['ficha-tecnica', 'panificacao'],
      fileName: 'ficha-tecnica-pao-frances-v1.pdf',
    },
    {
      type: DocumentType.TRAINING,
      title: 'Treinamento - Boas Práticas de Manipulação',
      description: 'Material de treinamento em boas práticas de manipulação para a equipe.',
      category: 'Capacitação',
      status: 'active',
      validUntil: new Date('2026-12-31T00:00:00'),
      tags: ['treinamento', 'manipuladores'],
      fileName: 'treinamento-boas-praticas-v1.pdf',
    },
    {
      type: DocumentType.OTHER,
      title: 'Outro - Lista de Fornecedores Aprovados',
      description: 'Lista de fornecedores aprovados pela consultoria.',
      category: 'Cadastro',
      status: 'active',
      validUntil: new Date('2027-01-31T00:00:00'),
      tags: ['fornecedores'],
      fileName: 'lista-fornecedores-aprovados-v1.pdf',
    },
  ];

  for (const doc of demoDocuments) {
    await prisma.document.create({
      data: {
        companyId: demoCompany.id,
        createdById: demoUser.id,
        type: doc.type,
        title: doc.title,
        description: doc.description,
        category: doc.category,
        status: doc.status,
        validUntil: doc.validUntil,
        tags: doc.tags,
        versions: {
          create: [{
            version: 1,
            fileName: doc.fileName,
            fileUrl: `https://fake-s3.local/nutriguard/documents/${doc.fileName}`,
            fileSize: 120_000,
            changes: 'Versão inicial',
            createdById: demoUser.id,
          }],
        },
      },
    });
  }
  console.log(`✅ ${demoDocuments.length} demo documents created`);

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

  const professionalPlan = await prisma.plan.findUnique({ where: { slug: 'professional' } });
  if (professionalPlan) {
    await prisma.subscription.upsert({
      where: { companyId: adminCompany.id },
      create: {
        companyId: adminCompany.id,
        planId: professionalPlan.id,
        status: 'ACTIVE',
        billingCycle: BillingCycle.MONTHLY,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 365 * 86400000),
      },
      update: {},
    });
    console.log(`✅ Admin subscription: Professional plan linked to ${adminCompany.name}`);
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
  // DEMO CLIENTS
  // ===================================================================

  const clients = [
    { name: 'Restaurante Sabor & Arte', type: 'PJ' as const, cnpj: '12.345.678/0001-90', segment: 'RESTAURANT' as const, city: 'São Paulo', state: 'SP' },
    { name: 'Padaria Pão Dourado', type: 'PJ' as const, cnpj: '98.765.432/0001-10', segment: 'BAKERY' as const, city: 'Rio de Janeiro', state: 'RJ' },
    { name: 'Supermercado Bom Preço', type: 'PJ' as const, cnpj: '45.678.901/0001-23', segment: 'SUPERMARKET' as const, city: 'Belo Horizonte', state: 'MG' },
  ];

  for (const client of clients) {
    await prisma.client.create({
      data: { ...client, companyId: demoCompany.id },
    });
  }
  console.log(`✅ ${clients.length} demo clients created`);

  // Store client IDs for later use
  const [client1, client2, client3] = await prisma.client.findMany({
    where: { companyId: demoCompany.id },
    take: 3,
  });

  // ===================================================================
  // DEMO CHECKLISTS
  // ===================================================================

  // Checklist 1: RDC 216 - Boas Práticas
  const checklist1 = await prisma.checklist.create({
    data: {
      companyId: demoCompany.id,
      name: 'Checklist RDC 216/2004 — Boas Práticas para Serviços de Alimentação',
      description: 'Baseado na RDC 216/2004 da ANVISA — Regulamento Técnico de Boas Práticas',
      category: 'ANVISA',
      status: 'PUBLISHED',
      sections: {
        create: [
          {
            title: '1. Edificações e Instalações',
            description: 'Condições físicas do estabelecimento',
            order: 1,
            weight: 25,
            questions: {
              create: [
                { text: 'Piso em material liso, resistente, impermeável e de fácil higienização?', type: 'YES_NO', weight: 5, order: 1, reference: 'RDC 216 — 4.1.1' },
                { text: 'Paredes com revestimento liso, impermeável e lavável?', type: 'YES_NO', weight: 5, order: 2, reference: 'RDC 216 — 4.1.2' },
                { text: 'Iluminação adequada e protegida contra explosões e quedas?', type: 'YES_NO', weight: 5, order: 3, reference: 'RDC 216 — 4.1.7' },
                { text: 'Ventilação adequada com sistema de exaustão?', type: 'YES_NO', weight: 5, order: 4, reference: 'RDC 216 — 4.1.8' },
                { text: 'Sanitários separados por sexo com produtos de higiene?', type: 'YES_NO', weight: 5, order: 5, reference: 'RDC 216 — 4.1.11' },
              ],
            },
          },
          {
            title: '2. Higienização',
            description: 'Procedimentos de limpeza e desinfecção',
            order: 2,
            weight: 25,
            questions: {
              create: [
                { text: 'Existe procedimento documentado de higienização (POP)?', type: 'YES_NO', weight: 8, order: 1, reference: 'RDC 216 — 4.2' },
                { text: 'Produtos de limpeza são armazenados separadamente?', type: 'YES_NO', weight: 5, order: 2, reference: 'RDC 216 — 4.2.3' },
                { text: 'Existe controle de vetores e pragas urbanas?', type: 'YES_NO', weight: 7, order: 3, reference: 'RDC 216 — 4.2.4' },
                { text: 'Registros de higienização estão atualizados?', type: 'YES_NO', weight: 5, order: 4, reference: 'RDC 216 — 4.2.5' },
              ],
            },
          },
          {
            title: '3. Manipuladores',
            description: 'Condições dos funcionários que manipulam alimentos',
            order: 3,
            weight: 30,
            questions: {
              create: [
                { text: 'Funcionários usam uniformes limpos e adequados?', type: 'YES_NO', weight: 6, order: 1, reference: 'RDC 216 — 4.6' },
                { text: 'Uso de toucas, máscaras e luvas quando necessário?', type: 'YES_NO', weight: 6, order: 2, reference: 'RDC 216 — 4.6.5' },
                { text: 'Ausência de adornos (anéis, pulseiras, brincos) durante manipulação?', type: 'YES_NO', weight: 6, order: 3, reference: 'RDC 216 — 4.6.6' },
                { text: 'Exames médicos admissionais e periódicos em dia?', type: 'YES_NO', weight: 6, order: 4, reference: 'RDC 216 — 4.6.2' },
                { text: 'Treinamento em boas práticas de manipulação realizado?', type: 'YES_NO', weight: 6, order: 5, reference: 'RDC 216 — 4.6.7' },
              ],
            },
          },
          {
            title: '4. Matérias-Primas e Ingredientes',
            description: 'Controle de recebimento e armazenamento',
            order: 4,
            weight: 20,
            questions: {
              create: [
                { text: 'Controle de temperatura no recebimento de perecíveis?', type: 'YES_NO', weight: 5, order: 1, reference: 'RDC 216 — 4.7' },
                { text: 'Matérias-primas armazenadas sobre paletes e afastadas da parede?', type: 'YES_NO', weight: 5, order: 2, reference: 'RDC 216 — 4.7.3' },
                { text: 'Controle PEPS (Primeiro que Entra, Primeiro que Sai) implementado?', type: 'YES_NO', weight: 5, order: 3, reference: 'RDC 216 — 4.7.4' },
                { text: 'Embalagens íntegras e dentro do prazo de validade?', type: 'YES_NO', weight: 5, order: 4, reference: 'RDC 216 — 4.7.5' },
              ],
            },
          },
        ],
      },
    },
  });
  console.log(`✅ Checklist 1: ${checklist1.name}`);

  // Checklist 2: RDC 275 — POP Simplificado
  const checklist2 = await prisma.checklist.create({
    data: {
      companyId: demoCompany.id,
      name: 'Checklist RDC 275/2002 — Procedimentos Operacionais Padronizados',
      description: 'Checklist simplificado dos POPs obrigatórios conforme RDC 275/2002',
      category: 'ANVISA',
      status: 'PUBLISHED',
      sections: {
        create: [
          {
            title: '1. POP 1 — Higienização de Instalações',
            description: 'Procedimentos de limpeza e desinfecção de superfícies',
            order: 1, weight: 35,
            questions: {
              create: [
                { text: 'Frequência de higienização definida por área/equipamento?', type: 'YES_NO', weight: 10, order: 1, reference: 'RDC 275 — Anexo I' },
                { text: 'Concentração e tempo de contato dos sanitizantes especificados?', type: 'YES_NO', weight: 10, order: 2, reference: 'RDC 275 — Anexo I' },
                { text: 'POP de higienização afixado em local visível?', type: 'YES_NO', weight: 15, order: 3, reference: 'RDC 275 — 5.2' },
              ],
            },
          },
          {
            title: '2. POP 2 — Controle de Potabilidade da Água',
            description: 'Qualidade da água utilizada na produção',
            order: 2, weight: 25,
            questions: {
              create: [
                { text: 'Laudo de potabilidade da água atualizado (semestral)?', type: 'YES_NO', weight: 10, order: 1, reference: 'RDC 275 — Anexo II' },
                { text: 'Realizada limpeza semestral do reservatório de água?', type: 'YES_NO', weight: 8, order: 2, reference: 'RDC 275 — Anexo II' },
                { text: 'Controle diário de cloro residual livre?', type: 'YES_NO', weight: 7, order: 3, reference: 'RDC 275 — Anexo II' },
              ],
            },
          },
          {
            title: '3. POP 3 — Higiene e Saúde dos Manipuladores',
            description: 'Controle de saúde e higiene pessoal',
            order: 3, weight: 25,
            questions: {
              create: [
                { text: 'Registros de treinamento em higiene pessoal atualizados?', type: 'YES_NO', weight: 10, order: 1, reference: 'RDC 275 — Anexo III' },
                { text: 'Programa de controle de saúde ocupacional implementado?', type: 'YES_NO', weight: 15, order: 2, reference: 'RDC 275 — Anexo III' },
              ],
            },
          },
          {
            title: '4. POP 4 — Manejo de Resíduos',
            description: 'Descarte correto de resíduos sólidos e líquidos',
            order: 4, weight: 15,
            questions: {
              create: [
                { text: 'Lixeiras com tampa acionada por pedal em número suficiente?', type: 'YES_NO', weight: 8, order: 1, reference: 'RDC 275 — Anexo IV' },
                { text: 'Resíduos coletados por empresa licenciada?', type: 'YES_NO', weight: 7, order: 2, reference: 'RDC 275 — Anexo IV' },
              ],
            },
          },
        ],
      },
    },
  });
  console.log(`✅ Checklist 2: ${checklist2.name}`);

  // Fetch checklist questions for answers
  const cl1Sections = await prisma.checklistSection.findMany({
    where: { checklistId: checklist1.id },
    include: { questions: true },
  });
  const cl1Questions = cl1Sections.flatMap((s) => s.questions);

  // ===================================================================
  // DEMO INSPECTIONS
  // ===================================================================

  // Inspection 1: COMPLETED — Restaurante Sabor & Arte
  const inspection1 = await prisma.inspection.create({
    data: {
      companyId: demoCompany.id,
      clientId: client1.id,
      checklistId: checklist1.id,
      title: 'Inspeção RDC 216 — Restaurante Sabor & Arte',
      description: 'Inspeção de rotina baseada na RDC 216/2004',
      status: 'COMPLETED',
      scheduledAt: new Date('2026-07-15T09:00:00'),
      startedAt: new Date('2026-07-15T09:15:00'),
      completedAt: new Date('2026-07-15T11:30:00'),
      inspectorId: demoUser.id,
      score: 82,
      totalWeight: 100,
      maxScore: 100,
      generalNotes: 'Estabelecimento bem organizado. Pontos de atenção: controle de vetores e exames médicos dos manipuladores.',
    },
  });
  console.log(`✅ Inspection 1: ${inspection1.title} (COMPLETED — score ${inspection1.score}%)`);

  // Inspection 2: COMPLETED — Padaria Pão Dourado
  const inspection2 = await prisma.inspection.create({
    data: {
      companyId: demoCompany.id,
      clientId: client2.id,
      checklistId: checklist2.id,
      title: 'Inspeção RDC 275 — Padaria Pão Dourado',
      description: 'Verificação dos Procedimentos Operacionais Padronizados',
      status: 'COMPLETED',
      scheduledAt: new Date('2026-07-20T08:00:00'),
      startedAt: new Date('2026-07-20T08:10:00'),
      completedAt: new Date('2026-07-20T10:00:00'),
      inspectorId: demoUser.id,
      score: 91,
      totalWeight: 100,
      maxScore: 100,
      generalNotes: 'Padaria com excelentes práticas. POPs documentados e atualizados.',
    },
  });
  console.log(`✅ Inspection 2: ${inspection2.title} (COMPLETED — score ${inspection2.score}%)`);

  // Inspection 3: IN_PROGRESS — Supermercado Bom Preço
  const inspection3 = await prisma.inspection.create({
    data: {
      companyId: demoCompany.id,
      clientId: client3.id,
      checklistId: checklist1.id,
      title: 'Inspeção RDC 216 — Supermercado Bom Preço (Setor Padaria)',
      description: 'Inspeção no setor de panificação do supermercado',
      status: 'IN_PROGRESS',
      scheduledAt: new Date('2026-07-28T14:00:00'),
      startedAt: new Date('2026-07-28T14:05:00'),
      inspectorId: demoUser.id,
      totalWeight: 100,
      maxScore: 100,
      generalNotes: 'Inspeção em andamento. Setor de padaria avaliado, faltam áreas de armazenamento.',
    },
  });
  console.log(`✅ Inspection 3: ${inspection3.title} (IN_PROGRESS)`);

  // Inspection 4: SCHEDULED — Novo Restaurante
  const inspection4 = await prisma.inspection.create({
    data: {
      companyId: demoCompany.id,
      clientId: client1.id,
      checklistId: checklist2.id,
      title: 'Inspeção RDC 275 — Restaurante Sabor & Arte (Reinspeção)',
      description: 'Reinspeção para verificar correções das não conformidades anteriores',
      status: 'SCHEDULED',
      scheduledAt: new Date('2026-08-05T09:00:00'),
      inspectorId: demoUser.id,
      totalWeight: 100,
      maxScore: 100,
    },
  });
  console.log(`✅ Inspection 4: ${inspection4.title} (SCHEDULED)`);

  // Inspection 5: CANCELLED
  const inspection5 = await prisma.inspection.create({
    data: {
      companyId: demoCompany.id,
      clientId: client2.id,
      checklistId: checklist1.id,
      title: 'Inspeção RDC 216 — Padaria Pão Dourado (Cancelada)',
      description: 'Inspeção cancelada a pedido do cliente',
      status: 'CANCELLED',
      scheduledAt: new Date('2026-06-10T10:00:00'),
      inspectorId: demoUser.id,
      totalWeight: 100,
      maxScore: 100,
      generalNotes: 'Cancelada — cliente solicitou reagendamento devido a reforma no local.',
    },
  });
  console.log(`✅ Inspection 5: ${inspection5.title} (CANCELLED)`);

  // ===================================================================
  // INSPECTION ANSWERS
  // ===================================================================

  // Answers for Inspection 1 (COMPLETED) — all questions answered
  const answers1Data = cl1Questions.map((q, i) => {
    // Make some non-conform: questions 3, 8, 14 are "Não Conforme"
    const nonConform = [2, 7, 13].includes(i); // 0-indexed: ventilation (q3), vector control (q8), medical exams (q14)
    return {
      inspectionId: inspection1.id,
      questionId: q.id,
      sectionId: q.sectionId,
      booleanValue: !nonConform,
      value: nonConform ? 'false' : 'true',
      answeredAt: new Date('2026-07-15T10:00:00'),
      answeredBy: demoUser.id,
    };
  });
  await prisma.inspectionAnswer.createMany({ data: answers1Data });
  console.log(`✅ ${answers1Data.length} answers for Inspection 1`);

  // Answers for Inspection 2 (COMPLETED) — fetch checklist2 questions
  const cl2Sections = await prisma.checklistSection.findMany({
    where: { checklistId: checklist2.id },
    include: { questions: true },
  });
  const cl2Questions = cl2Sections.flatMap((s) => s.questions);

  const answers2Data = cl2Questions.map((q, i) => {
    // Only question index 5 (water reservoir cleaning) is non-conform
    const nonConform = i === 5;
    return {
      inspectionId: inspection2.id,
      questionId: q.id,
      sectionId: q.sectionId,
      booleanValue: !nonConform,
      value: nonConform ? 'false' : 'true',
      answeredAt: new Date('2026-07-20T09:00:00'),
      answeredBy: demoUser.id,
    };
  });
  await prisma.inspectionAnswer.createMany({ data: answers2Data });
  console.log(`✅ ${answers2Data.length} answers for Inspection 2`);

  // Answers for Inspection 3 (IN_PROGRESS) — partially answered (first 10 questions)
  const answers3Data = cl1Questions.slice(0, 10).map((q, i) => {
    const nonConform = i === 4; // sanitários (q5)
    return {
      inspectionId: inspection3.id,
      questionId: q.id,
      sectionId: q.sectionId,
      booleanValue: !nonConform,
      value: nonConform ? 'false' : 'true',
      answeredAt: new Date('2026-07-28T14:30:00'),
      answeredBy: demoUser.id,
    };
  });
  await prisma.inspectionAnswer.createMany({ data: answers3Data });
  console.log(`✅ ${answers3Data.length} answers for Inspection 3 (partial)`);

  // ===================================================================
  // NON-CONFORMITIES
  // ===================================================================

  const nc1 = await prisma.nonConformity.create({
    data: {
      inspectionId: inspection1.id,
      description: 'Sistema de exaustão da cozinha apresenta acúmulo de gordura e não cobre toda a área de preparo.',
      severity: 'HIGH',
      category: 'Edificações',
      reference: 'RDC 216 — 4.1.8',
      deadline: new Date('2026-08-15T00:00:00'),
      status: 'PENDING',
    },
  });

  const nc2 = await prisma.nonConformity.create({
    data: {
      inspectionId: inspection1.id,
      description: 'Não foi apresentado comprovante de controle de vetores e pragas dos últimos 6 meses.',
      severity: 'MEDIUM',
      category: 'Higienização',
      reference: 'RDC 216 — 4.2.4',
      deadline: new Date('2026-08-30T00:00:00'),
      status: 'PENDING',
    },
  });

  const nc3 = await prisma.nonConformity.create({
    data: {
      inspectionId: inspection1.id,
      description: '3 funcionários da cozinha não realizaram exames médicos admissionais.',
      severity: 'CRITICAL',
      category: 'Manipuladores',
      reference: 'RDC 216 — 4.6.2',
      deadline: new Date('2026-08-01T00:00:00'),
      status: 'COMPLETED',
      resolvedAt: new Date('2026-07-25T00:00:00'),
    },
  });

  const nc4 = await prisma.nonConformity.create({
    data: {
      inspectionId: inspection2.id,
      description: 'Limpeza do reservatório de água não realizada no prazo (último registro: há 8 meses).',
      severity: 'MEDIUM',
      category: 'Água',
      reference: 'RDC 275 — Anexo II',
      deadline: new Date('2026-08-20T00:00:00'),
      status: 'IN_PROGRESS',
    },
  });

  console.log(`✅ 4 non-conformities created`);

  // ===================================================================
  // ACTION PLANS
  // ===================================================================

  await prisma.actionPlan.createMany({
    data: [
      {
        inspectionId: inspection1.id,
        nonConformityId: nc1.id,
        description: 'Contratar empresa especializada para limpeza completa do sistema de exaustão.',
        responsibleName: 'Gerente do Estabelecimento',
        deadline: new Date('2026-08-10T00:00:00'),
        status: 'PENDING',
      },
      {
        inspectionId: inspection1.id,
        nonConformityId: nc1.id,
        description: 'Instalar coifa adicional sobre a área de fritura.',
        responsibleName: 'Proprietário',
        deadline: new Date('2026-08-15T00:00:00'),
        status: 'PENDING',
      },
      {
        inspectionId: inspection1.id,
        nonConformityId: nc2.id,
        description: 'Contratar empresa de controle de pragas e apresentar comprovante.',
        responsibleName: 'Gerente do Estabelecimento',
        deadline: new Date('2026-08-25T00:00:00'),
        status: 'PENDING',
      },
      {
        inspectionId: inspection2.id,
        nonConformityId: nc4.id,
        description: 'Agendar limpeza do reservatório de água com empresa especializada.',
        responsibleName: 'Proprietário',
        deadline: new Date('2026-08-10T00:00:00'),
        status: 'IN_PROGRESS',
      },
    ],
  });
  console.log(`✅ 4 action plans created`);

  // ===================================================================
  // REPORTS
  // ===================================================================

  const report1 = await prisma.report.create({
    data: {
      companyId: demoCompany.id,
      inspectionId: inspection1.id,
      type: 'INSPECTION',
      title: 'Relatório de Inspeção — Restaurante Sabor & Arte (RDC 216)',
      content: {
        summary: 'Inspeção concluída com 82% de conformidade. Identificadas 3 não conformidades.',
        recommendations: [
          'Realizar manutenção do sistema de exaustão',
          'Implementar programa de controle de pragas',
          'Regularizar exames médicos dos manipuladores',
        ],
      },
      status: 'SIGNED',
      signedBy: 'Consultor Demo',
      signedAt: new Date('2026-07-16T14:00:00'),
    },
  });
  console.log(`✅ Report 1: ${report1.title} (SIGNED)`);

  const report2 = await prisma.report.create({
    data: {
      companyId: demoCompany.id,
      inspectionId: inspection2.id,
      type: 'INSPECTION',
      title: 'Relatório de Inspeção — Padaria Pão Dourado (RDC 275)',
      content: {
        summary: 'Inspeção concluída com 91% de conformidade. 1 não conformidade identificada (reservatório de água).',
        recommendations: [
          'Realizar limpeza do reservatório de água',
        ],
      },
      status: 'GENERATED',
    },
  });
  console.log(`✅ Report 2: ${report2.title} (GENERATED)`);

  const report3 = await prisma.report.create({
    data: {
      companyId: demoCompany.id,
      type: 'MONTHLY',
      title: 'Relatório Mensal de Inspeções — Julho 2026',
      content: {
        summary: 'Resumo das atividades de inspeção do mês de julho de 2026.',
        totalInspections: 3,
        completedInspections: 2,
        averageScore: 86.5,
        totalNonConformities: 4,
      },
      status: 'DRAFT',
    },
  });
  console.log(`✅ Report 3: ${report3.title} (DRAFT)`);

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

  console.log('\n🎉 Seed complete!');
  console.log('─────────────────────────────────');
  console.log('Admin:  admin@nutriguards.com.br / Admin@123');
  console.log('Demo:   demo@nutriguards.com.br / Demo@123');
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
