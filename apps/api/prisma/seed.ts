import { PrismaClient, UserRole, SubscriptionPlan, BillingCycle } from '@prisma/client';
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
