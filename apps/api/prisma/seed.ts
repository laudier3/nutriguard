import { PrismaClient, UserRole, SubscriptionPlan, BillingCycle } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // ===================================================================
  // PLANS
  // ===================================================================

  const plans = [
    {
      name: 'Free',
      slug: 'free',
      plan: SubscriptionPlan.FREE,
      description: 'Plano gratuito para começar',
      monthlyPrice: 0,
      yearlyPrice: 0,
      features: {
        users: 1,
        clients: 10,
        checklists: 3,
        inspections: 5,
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
      features: {
        users: 5,
        clients: 100,
        checklists: 30,
        inspections: 50,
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
      features: {
        users: 20,
        clients: 1000,
        checklists: -1,
        inspections: 500,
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
      features: {
        users: -1,
        clients: -1,
        checklists: -1,
        inspections: -1,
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
    where: { email: 'admin@nutriguard.com.br' },
    create: {
      email: 'admin@nutriguard.com.br',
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
    where: { email: 'demo@nutriguard.com.br' },
    create: {
      email: 'demo@nutriguard.com.br',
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

  // ===================================================================
  // SYSTEM CONFIG
  // ===================================================================

  await prisma.systemConfig.upsert({
    where: { key: 'app_name' },
    create: { key: 'app_name', value: { name: 'NutriGuard', version: '1.0.0' }, description: 'Application name and version' },
    update: {},
  });

  await prisma.systemConfig.upsert({
    where: { key: 'email_settings' },
    create: {
      key: 'email_settings',
      value: { from: 'noreply@nutriguard.com.br', supportEmail: 'suporte@nutriguard.com.br' },
      description: 'Email configuration',
    },
    update: {},
  });

  console.log('✅ System config seeded');

  // ===================================================================
  // DEFAULT EMAIL TEMPLATES
  // ===================================================================

  const templates = [
    { name: 'welcome', subject: 'Bem-vindo ao NutriGuard! 🎉', category: 'auth' },
    { name: 'password-reset', subject: 'Redefinição de Senha - NutriGuard', category: 'auth' },
    { name: 'email-verification', subject: 'Verifique seu email - NutriGuard', category: 'auth' },
    { name: 'invoice', subject: 'Nova Fatura - NutriGuard', category: 'invoice' },
  ];

  for (const tpl of templates) {
    await prisma.emailTemplate.create({
      data: { ...tpl, htmlContent: '<p>Template placeholder</p>', variables: ['name', 'link'], isSystem: true },
    });
  }
  console.log(`✅ ${templates.length} email templates created`);

  console.log('\n🎉 Seed complete!');
  console.log('─────────────────────────────────');
  console.log('Admin:  admin@nutriguard.com.br / Admin@123');
  console.log('Demo:   demo@nutriguard.com.br / Demo@123');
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
