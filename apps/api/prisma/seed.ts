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
      trialDays: 7,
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
      trialDays: 7,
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
      trialDays: 7,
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
