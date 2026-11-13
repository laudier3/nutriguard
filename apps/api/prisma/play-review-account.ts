import { PrismaClient } from '@prisma/client';
import { randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

/**
 * Conta exclusiva de revisão do Google Play Console.
 *
 * Cria (ou revalida, idempotente) a conta usada pela equipe de revisão do
 * Google Play para testar o app publicado:
 *
 *   - Acesso completo a todos os módulos e recursos premium SEM assinatura
 *     e SEM pagamento (REVIEW_PLAN — concedido apenas pela flag
 *     `User.isPlayReviewer` no login/guard; nunca vira assinatura).
 *   - Sem confirmação de email, sem 2FA e isenta do limite de sessões —
 *     exceções exclusivas desta conta (usuários comuns não mudam).
 *   - Sem acesso administrativo: role ADMIN apenas DENTRO da própria
 *     empresa demo (o dono comum de conta), nunca SUPER_ADMIN.
 *   - Senha com bcrypt (12 rounds, mesmo mecanismo do resto do app);
 *     nunca armazenada em texto puro e nunca exposta em logs/API.
 *
 * Senha:
 *   - Se PLAY_REVIEW_PASSWORD estiver definida, ela é usada (e rotacionada).
 *   - Sem a variável: conta nova recebe senha aleatória forte exibida UMA
 *     vez; conta existente mantém a senha atual (nada é rotacionado).
 *
 * Uso (dentro do container da API, mesmo fluxo do seed):
 *   npx ts-node prisma/play-review-account.ts
 *
 * Dados de demonstração (fictícios) são criados apenas na primeira execução.
 */
async function main() {
  console.log('🎮 Criando/validando conta de revisão do Google Play...');

  const EMAIL = 'review@nutriguards.com.br';
  const NAME = 'Google Play Review Account';
  const COMPANY_SLUG = 'play-review-demo';
  const COMPANY_NAME = 'Google Play Review Demo';

  const fromEnv = process.env.PLAY_REVIEW_PASSWORD;

  // ── 1. Usuário ─────────────────────────────────────────────────────
  const existingUser = await prisma.user.findUnique({ where: { email: EMAIL } });

  let plainPassword: string | null = null;
  if (fromEnv) {
    plainPassword = fromEnv;
  } else if (!existingUser) {
    plainPassword = randomBytes(18).toString('base64url'); // 24 chars
  }

  const userData: any = {
    name: NAME,
    role: 'ADMIN', // dono da própria empresa demo — nunca SUPER_ADMIN
    status: 'ACTIVE',
    emailVerified: true,
    emailVerifyToken: null,
    emailVerifyExpires: null,
    isPlayReviewer: true,
    twoFactorEnabled: false,
    twoFactorSecret: null,
  };
  if (plainPassword) {
    userData.passwordHash = await bcrypt.hash(plainPassword, 12);
  }

  const user = await prisma.user.upsert({
    where: { email: EMAIL },
    create: { email: EMAIL, ...userData, passwordHash: userData.passwordHash ?? null },
    update: userData,
  });

  // ── 2. Empresa demo (dados fictícios) ──────────────────────────────
  let company = await prisma.company.findUnique({ where: { slug: COMPANY_SLUG } });
  const isNewCompany = !company;

  company = await prisma.company.upsert({
    where: { slug: COMPANY_SLUG },
    create: {
      name: COMPANY_NAME,
      slug: COMPANY_SLUG,
      status: 'ACTIVE', // estável — sem trial de 7 dias expirando
      ownerId: user.id,
      city: 'São Paulo',
      state: 'SP',
      settings: { isDemo: true, googlePlayReview: true },
    },
    update: { ownerId: user.id },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { companyId: company.id },
  });

  // ── 3. Dados de demonstração (apenas na 1ª execução) ───────────────
  if (isNewCompany) {
    console.log('  ✨ Empresa nova — criando dados de demonstração fictícios...');

    const clientA = await prisma.client.create({
      data: {
        companyId: company.id,
        type: 'PJ',
        cnpj: '00.000.000/0001-91', // CNPJ fictício de demonstração
        name: 'Restaurante Sabor da Serra Ltda (demo)',
        fantasyName: 'Sabor da Serra',
        responsibleName: 'Maria Oliveira (demo)',
        phone: '(11) 90000-0001',
        email: 'demo-sabor@example.com',
        city: 'São Paulo',
        state: 'SP',
        segment: 'RESTAURANT',
        tags: ['demo'],
        notes: 'Cliente fictício para demonstração do app.',
      },
    });

    await prisma.client.create({
      data: {
        companyId: company.id,
        type: 'PJ',
        cnpj: '00.000.000/0002-72', // CNPJ fictício de demonstração
        name: 'Padaria Estrela da Manhã ME (demo)',
        fantasyName: 'Estrela da Manhã',
        responsibleName: 'João Pereira (demo)',
        phone: '(11) 90000-0002',
        email: 'demo-padaria@example.com',
        city: 'Campinas',
        state: 'SP',
        segment: 'BAKERY',
        tags: ['demo'],
        notes: 'Cliente fictício para demonstração do app.',
      },
    });

    await prisma.patient.create({
      data: {
        companyId: company.id,
        name: 'Ana Beatriz Souza (demo)',
        email: 'demo-paciente-ana@example.com',
        phone: '(11) 90000-0003',
        gender: 'FEMALE',
        birthDate: new Date('1990-05-14T12:00:00Z'),
        heightCm: 165,
        goalWeightKg: 60,
        notes: 'Paciente fictícia para demonstração do app.',
      },
    });

    await prisma.patient.create({
      data: {
        companyId: company.id,
        name: 'Carlos Eduardo Lima (demo)',
        email: 'demo-paciente-carlos@example.com',
        phone: '(11) 90000-0004',
        gender: 'MALE',
        birthDate: new Date('1985-09-02T12:00:00Z'),
        heightCm: 178,
        goalWeightKg: 78,
        notes: 'Paciente fictício para demonstração do app.',
      },
    });

    const checklistA = await prisma.checklist.create({
      data: {
        companyId: company.id,
        name: 'Boas Práticas — Cozinha Industrial (demo)',
        description: 'Checklist fictício de demonstração das boas práticas em cozinha industrial.',
        category: 'boas-praticas',
        status: 'PUBLISHED',
        createdById: user.id,
        sections: {
          create: [
            {
              title: 'Higiene e Manipuladores',
              order: 0,
              weight: 1,
              questions: {
                create: [
                  { text: 'Manipuladores usam uniformes limpos e toucas?', type: 'YES_NO', weight: 1, required: true, order: 0 },
                  { text: 'Lavagem das mãos realizada conforme o POP?', type: 'YES_NO', weight: 1, required: true, order: 1 },
                  { text: 'Número de dispensers de álcool em gel adequado?', type: 'NUMERIC', weight: 1, required: false, minValue: 0, maxValue: 50, order: 2 },
                ],
              },
            },
            {
              title: 'Armazenamento',
              order: 1,
              weight: 1,
              questions: {
                create: [
                  { text: 'Temperatura dos refrigeradores abaixo de 5°C?', type: 'YES_NO', weight: 2, required: true, order: 0 },
                  { text: 'Alimentos armazenados fora do contato com o piso?', type: 'YES_NO', weight: 1, required: true, order: 1 },
                ],
              },
            },
          ],
        },
      },
    });

    await prisma.checklist.create({
      data: {
        companyId: company.id,
        name: 'Recebimento de Mercadorias (demo)',
        description: 'Checklist fictício de demonstração para recebimento de mercadorias.',
        category: 'recebimento',
        status: 'DRAFT',
        createdById: user.id,
        sections: {
          create: [
            {
              title: 'Conferência',
              order: 0,
              weight: 1,
              questions: {
                create: [
                  { text: 'Temperatura do produto refrigerado no recebimento (°C)?', type: 'NUMERIC', weight: 1, required: true, minValue: -30, maxValue: 30, order: 0 },
                  { text: 'Embalagens íntegras e sem avarias?', type: 'YES_NO', weight: 1, required: true, order: 1 },
                ],
              },
            },
          ],
        },
      },
    });

    await prisma.inspection.create({
      data: {
        companyId: company.id,
        clientId: clientA.id,
        checklistId: checklistA.id,
        title: 'Inspeção mensal — Sabor da Serra (demo)',
        description: 'Inspeção fictícia de demonstração (concluída).',
        status: 'COMPLETED',
        scheduledAt: new Date(Date.now() - 10 * 86400000),
        completedAt: new Date(Date.now() - 9 * 86400000),
        score: 85,
        totalWeight: 7,
        inspectorId: user.id,
      },
    });

    await prisma.recipe.create({
      data: {
        companyId: company.id,
        name: 'Bolo Integral de Banana (demo)',
        description: 'Receita fictícia de demonstração.',
        category: 'sobremesas',
        portions: 12,
        portionWeight: 80,
        prepTime: 45,
        preparationMethod: 'Receita fictícia: misturar, assar e servir. Apenas para demonstração.',
        notes: 'Dados fictícios para demonstração do app.',
      },
    });

    console.log('  ✅ Dados de demonstração fictícios criados');
  } else {
    console.log('  ℹ️ Empresa demo já existia — dados de demonstração mantidos');
  }

  // ── 4. Resultado ───────────────────────────────────────────────────
  console.log('');
  console.log('════════════════════════════════════════════════════════════');
  console.log('  Conta de revisão do Google Play Console');
  console.log('');
  console.log(`  Nome:  ${NAME}`);
  console.log(`  Email: ${EMAIL}`);
  if (plainPassword) {
    console.log(`  Senha: ${plainPassword}`);
    if (existingUser) {
      console.log('  (senha rotacionada — PLAY_REVIEW_PASSWORD foi fornecida)');
    } else {
      console.log('  (senha gerada agora — guarde, não será exibida novamente)');
    }
  } else {
    console.log('  Senha: (inalterada — conta já existia e PLAY_REVIEW_PASSWORD não foi fornecida)');
  }
  console.log(`  Empresa: ${COMPANY_NAME}`);
  console.log('  Acesso: todos os módulos e recursos premium, sem assinatura');
  console.log('════════════════════════════════════════════════════════════');
}

main()
  .catch((err) => {
    console.error('❌ Falha ao criar a conta de revisão:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
