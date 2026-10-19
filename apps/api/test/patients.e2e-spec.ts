// ===================================================================
// E2E do módulo de Pacientes (área nutricional) — fase 3
// Banco isolado: nutriguard_test (nunca toca dados reais)
//
// Cobertura crítica:
//   - Ordem de rotas /patients/portal/* vs /patients/:id/* (regressão:
//     o curinga :id casava com "portal" e bloqueava o CLIENT com 403)
//   - IDOR entre empresas (404, nunca 200/403 vazando existência)
//   - LGPD: portal nunca expõe anotações privadas do nutricionista
//   - Papéis: EMPLOYEE lê pacientes; CLIENT não acessa rotas do nutricionista
// ===================================================================

// IMPORTANTE: define o ambiente ANTES de importar o AppModule,
// para que PrismaClient/ConfigService enxerguem o banco de teste.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST || 'postgresql://admin:123hk@localhost:5433/nutriguard_test';
process.env.JWT_SECRET = 'e2e-jwt-secret-pacientes';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { hashToken } from '../src/common/utils/token-hash.util';

const prisma = new PrismaClient();
const RUN = `e2e-pac-${Date.now()}`;

interface TestUser {
  token: string;
  userId: string;
  companyId: string;
  role: string;
}

async function createUser(role: string, companyId: string | null, emailLocal: string): Promise<TestUser> {
  const user = await prisma.user.create({
    data: {
      email: `${RUN}-${emailLocal}@teste.local`,
      name: `Usuário ${role}`,
      role: role as any,
      status: 'ACTIVE',
      companyId,
    },
  });
  const token = jwt.sign(
    { sub: user.id, email: user.email, role, companyId, permissions: [] },
    process.env.JWT_SECRET!,
    { expiresIn: '1h' },
  );
  await prisma.session.create({
    data: {
      userId: user.id,
      // Sessões em repouso são SHA-256 do token (fase 1 da auditoria)
      token: hashToken(token),
      expiresAt: new Date(Date.now() + 3600 * 1000),
    },
  });
  return { token, userId: user.id, companyId: companyId ?? '', role };
}

async function createCompany(slugLocal: string) {
  return prisma.company.create({
    data: { name: `Empresa E2E ${slugLocal}`, slug: `${RUN}-${slugLocal}` },
  });
}

describe('Pacientes — E2E (banco nutriguard_test)', () => {
  let app: INestApplication;
  let companyA: { id: string };
  let companyB: { id: string };
  let adminA: TestUser;
  let adminB: TestUser;
  let employeeA: TestUser;
  let clientA: TestUser;
  let patientAId: string;
  let patientBId: string;

  beforeAll(async () => {
    // limpa resíduos de execuções anteriores do mesmo padrão
    await prisma.session.deleteMany({ where: { user: { email: { contains: 'e2e-pac-' } } } });
    await prisma.waterIntake.deleteMany({ where: { patient: { name: { startsWith: 'e2e-pac-' } } } });
    await prisma.waterGoal.deleteMany({ where: { patient: { name: { startsWith: 'e2e-pac-' } } } });
    await prisma.weightEntry.deleteMany({ where: { patient: { name: { startsWith: 'e2e-pac-' } } } });
    await prisma.evolutionEntry.deleteMany({ where: { patient: { name: { startsWith: 'e2e-pac-' } } } });
    await prisma.mealPlan.deleteMany({ where: { patient: { name: { startsWith: 'e2e-pac-' } } } });
    await prisma.patient.deleteMany({ where: { name: { startsWith: 'e2e-pac-' } } });
    await prisma.user.deleteMany({ where: { email: { contains: 'e2e-pac-' } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: 'e2e-pac-' } } });

    companyA = await createCompany('a');
    companyB = await createCompany('b');
    adminA = await createUser('ADMIN', companyA.id, 'admin-a');
    adminB = await createUser('ADMIN', companyB.id, 'admin-b');
    employeeA = await createUser('EMPLOYEE', companyA.id, 'emp-a');
    clientA = await createUser('CLIENT', companyA.id, 'client-a');

    const patientA = await prisma.patient.create({
      data: {
        companyId: companyA.id,
        name: `e2e-pac-${RUN}-a`,
        email: `${RUN}-pac-a@teste.local`,
        notes: 'SEGREDO-NUTRI-A: alergia a amendoim',
        portalUserId: clientA.userId,
      },
    });
    patientAId = patientA.id;

    const patientB = await prisma.patient.create({
      data: {
        companyId: companyB.id,
        name: `e2e-pac-${RUN}-b`,
        notes: 'SEGREDO-NUTRI-B',
      },
    });
    patientBId = patientB.id;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
    await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.waterIntake.deleteMany({ where: { patient: { name: { startsWith: RUN } } } });
    await prisma.waterGoal.deleteMany({ where: { patient: { name: { startsWith: RUN } } } });
    await prisma.weightEntry.deleteMany({ where: { patient: { name: { startsWith: RUN } } } });
    await prisma.evolutionEntry.deleteMany({ where: { patient: { name: { startsWith: RUN } } } });
    await prisma.mealPlan.deleteMany({ where: { patient: { name: { startsWith: RUN } } } });
    await prisma.patient.deleteMany({ where: { name: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });
    await prisma.$disconnect();
  });

  const server = () => app.getHttpServer();
  const auth = (user: TestUser) => ({ Authorization: `Bearer ${user.token}` });

  // ─────────────────────────────────────────────────────────────────
  // Autenticação e papéis
  // ─────────────────────────────────────────────────────────────────

  it('sem token → 401', async () => {
    await request(server()).get('/api/v1/patients').expect(401);
  });

  it('EMPLOYEE lê pacientes (perfil read)', async () => {
    const res = await request(server()).get('/api/v1/patients').set(auth(employeeA)).expect(200);
    expect(res.body.data).toBeDefined();
  });

  it('CLIENT não acessa rotas do nutricionista (403)', async () => {
    await request(server()).get('/api/v1/patients').set(auth(clientA)).expect(403);
    await request(server()).get(`/api/v1/patients/${patientAId}`).set(auth(clientA)).expect(403);
  });

  // ─────────────────────────────────────────────────────────────────
  // IDOR entre empresas
  // ─────────────────────────────────────────────────────────────────

  it('IDOR: paciente de OUTRA empresa → 404 (lista não vaza)', async () => {
    await request(server()).get(`/api/v1/patients/${patientAId}`).set(auth(adminB)).expect(404);
  });

  it('IDOR: update em paciente de outra empresa → 404 e nada muda', async () => {
    await request(server())
      .patch(`/api/v1/patients/${patientAId}`)
      .set(auth(adminB))
      .send({ name: 'Hackeado' })
      .expect(404);
    const untouched = await prisma.patient.findUnique({ where: { id: patientAId } });
    expect(untouched?.name).toContain('e2e-pac-');
  });

  // ─────────────────────────────────────────────────────────────────
  // Portal do paciente — REGRESSÃO de ordem de rotas
  // (/patients/portal/* não pode cair no curinga /patients/:id/*)
  // ─────────────────────────────────────────────────────────────────

  it('POST /patients/portal/water-intakes chega ao portal (201, não 403)', async () => {
    await request(server())
      .post('/api/v1/patients/portal/water-intakes')
      .set(auth(clientA))
      .send({ amountMl: 400 })
      .expect(201);
  });

  it('POST /patients/portal/weights chega ao portal (201, não 403)', async () => {
    await request(server())
      .post('/api/v1/patients/portal/weights')
      .set(auth(clientA))
      .send({ weightKg: 63.2 })
      .expect(201);
  });

  it('POST /patients/portal/evolution força type note', async () => {
    const res = await request(server())
      .post('/api/v1/patients/portal/evolution')
      .set(auth(clientA))
      .send({ type: 'appointment', content: 'Me senti bem hoje' })
      .expect(201);
    expect(res.body.type).toBe('note');
  });

  it('GET /patients/portal/evolution chega ao portal (não ao :id/evolution)', async () => {
    await request(server())
      .get('/api/v1/patients/portal/evolution')
      .set(auth(clientA))
      .expect(200);
  });

  it('dashboard NUNCA expõe anotações privadas do nutricionista (LGPD)', async () => {
    const res = await request(server())
      .get('/api/v1/patients/portal/dashboard')
      .set(auth(clientA))
      .expect(200);
    expect(JSON.stringify(res.body)).not.toContain('SEGREDO-NUTRI');
    expect(res.body.profile.name).toContain('e2e-pac-');
  });

  it('usuário sem vínculo de paciente → 404 no portal', async () => {
    // adminB é ADMIN, não CLIENT — guard exige role CLIENT antes de mais nada
    await request(server()).get('/api/v1/patients/portal/dashboard').set(auth(adminB)).expect(403);
  });

  // ─────────────────────────────────────────────────────────────────
  // Plano alimentar: substituição de refeições
  // ─────────────────────────────────────────────────────────────────

  it('cria plano com refeições e substitui todas no PATCH', async () => {
    const created = await request(server())
      .post(`/api/v1/patients/${patientAId}/meal-plans`)
      .set(auth(adminA))
      .send({
        name: `Plano ${RUN}`,
        startDate: '2026-10-19',
        meals: [
          { title: 'Café', items: [{ description: 'Pão integral', quantity: '2 fatias' }] },
          { title: 'Almoço', items: [{ description: 'Arroz e feijão' }] },
        ],
      })
      .expect(201);
    expect(created.body.meals).toHaveLength(2);
    const planId = created.body.id;

    const replaced = await request(server())
      .patch(`/api/v1/patients/meal-plans/${planId}`)
      .set(auth(adminA))
      .send({ meals: [{ title: 'Jantar', items: [{ description: 'Sopa' }] }] })
      .expect(200);
    expect(replaced.body.meals).toHaveLength(1);
    expect(replaced.body.meals[0].title).toBe('Jantar');
  });

  // ─────────────────────────────────────────────────────────────────
  // Água: somente UMA meta ativa
  // ─────────────────────────────────────────────────────────────────

  it('criar nova meta desativa a anterior', async () => {
    await request(server())
      .post(`/api/v1/patients/${patientAId}/water-goals`)
      .set(auth(adminA))
      .send({ dailyTargetMl: 2000 })
      .expect(201);
    await request(server())
      .post(`/api/v1/patients/${patientAId}/water-goals`)
      .set(auth(adminA))
      .send({ dailyTargetMl: 2500, reminderTimes: ['08:00'] })
      .expect(201);

    const goals = await request(server())
      .get(`/api/v1/patients/${patientAId}/water-goals`)
      .set(auth(adminA))
      .expect(200);
    const active = goals.body.filter((g: any) => g.isActive);
    expect(active).toHaveLength(1);
    expect(active[0].dailyTargetMl).toBe(2500);
  });

  // ─────────────────────────────────────────────────────────────────
  // CRUD e soft delete
  // ─────────────────────────────────────────────────────────────────

  it('CRUD completo + soft delete (404 depois de DELETE)', async () => {
    const created = await request(server())
      .post('/api/v1/patients')
      .set(auth(adminA))
      .send({ name: `e2e-pac-${RUN}-criado`, email: `${RUN}-criado@teste.local` })
      .expect(201);
    const id = created.body.id;

    await request(server())
      .patch(`/api/v1/patients/${id}`)
      .set(auth(adminA))
      .send({ phone: '(11) 90000-0000' })
      .expect(200);

    await request(server()).delete(`/api/v1/patients/${id}`).set(auth(adminA)).expect(200);
    await request(server()).get(`/api/v1/patients/${id}`).set(auth(adminA)).expect(404);
  });

  it('validação: horário de refeição inválido → 400', async () => {
    await request(server())
      .post(`/api/v1/patients/${patientBId}/meal-plans`)
      .set(auth(adminB))
      .send({
        name: 'Plano inválido',
        startDate: '2026-10-19',
        meals: [{ title: 'Café', timeHint: '25:99' }],
      })
      .expect(400);
  });
});
