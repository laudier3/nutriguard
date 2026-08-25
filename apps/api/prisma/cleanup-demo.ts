import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Remove os dados de demonstração do banco:
 *  - Empresa 'demo-consultoria' (cascade remove usuário demo, assinatura,
 *    documentos, clientes, checklists, inspeções, respostas, NCs, planos de
 *    ação e relatórios).
 *  - Rede de segurança: se sobrar o usuário demo@nutriguards.com.br
 *    (ex.: sem empresa), remove vínculos de afiliado/enrollment e o próprio
 *    usuário.
 */
async function main() {
  console.log('🧹 Cleaning up demo data...');

  const demoCompany = await prisma.company.findUnique({
    where: { slug: 'demo-consultoria' },
  });

  if (demoCompany) {
    // AffiliateConversion.subscription e Affiliate.user são Restrict no banco —
    // remove os vínculos antes do cascade da empresa.
    const subscriptions = await prisma.subscription.findMany({
      where: { companyId: demoCompany.id },
      select: { id: true },
    });
    await prisma.affiliateConversion.deleteMany({
      where: { subscriptionId: { in: subscriptions.map((s) => s.id) } },
    });

    const demoUsers = await prisma.user.findMany({
      where: { companyId: demoCompany.id },
    });
    for (const user of demoUsers) {
      await prisma.affiliatePayout.deleteMany({ where: { affiliate: { userId: user.id } } });
      await prisma.affiliateConversion.deleteMany({ where: { affiliate: { userId: user.id } } });
      await prisma.affiliateClick.deleteMany({ where: { affiliate: { userId: user.id } } });
      await prisma.affiliate.deleteMany({ where: { userId: user.id } });
      await prisma.enrollment.deleteMany({ where: { userId: user.id } });
    }

    await prisma.company.delete({ where: { id: demoCompany.id } });
    console.log(`✅ Empresa demo '${demoCompany.name}' excluída (com todos os dados vinculados)`);
  } else {
    console.log('ℹ️ Empresa demo não encontrada — nada a fazer');
  }

  // Rede de segurança: usuário demo órfão (sem empresa)
  const demoUser = await prisma.user.findUnique({
    where: { email: 'demo@nutriguards.com.br' },
  });
  if (demoUser) {
    await prisma.affiliatePayout.deleteMany({ where: { affiliate: { userId: demoUser.id } } });
    await prisma.affiliateConversion.deleteMany({ where: { affiliate: { userId: demoUser.id } } });
    await prisma.affiliateClick.deleteMany({ where: { affiliate: { userId: demoUser.id } } });
    await prisma.affiliate.deleteMany({ where: { userId: demoUser.id } });
    await prisma.enrollment.deleteMany({ where: { userId: demoUser.id } });
    await prisma.user.delete({ where: { id: demoUser.id } });
    console.log('✅ Usuário demo excluído (rede de segurança)');
  } else {
    console.log('ℹ️ Usuário demo não encontrado');
  }

  console.log('🎉 Demo cleanup complete!');
}

main()
  .catch((e) => {
    console.error('Cleanup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
