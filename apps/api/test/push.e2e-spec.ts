// ===================================================================
// E2E do módulo Push (Web Push / VAPID) — fase 4
// Banco isolado: nutriguard_test (nunca toca dados reais)
//
// Cobertura:
//   - Chave pública VAPID acessível a qualquer usuário autenticado
//   - Inscrição/atualização/remoção de dispositivo
//   - IDOR: endpoint de OUTRO usuário → 409 na inscrição e 404 na remoção
//   - Validação: endpoint http (não-local) rejeitado com 400
// ===================================================================

process.env.DATABASE_URL = process.env.DATABASE_URL_TEST || 'postgresql://admin:123hk@localhost:5433/nutriguard_test';
process.env.JWT_SECRET = 'e2e-jwt-secret-push';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { hashToken } from '../src/common/utils/token-hash.util';

const prisma = new PrismaClient();
const RUN = `e2e-push-${Date.now()}`;

async function createUser(role: string, companyId: string | null, emailLocal: string) {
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
    data: { userId: user.id, token: hashToken(token), expiresAt: new Date(Date.now() + 3600 * 1000) },
  });
  return { token, userId: user.id };
}

describe('Push — E2E (banco nutriguard_test)', () => {
  let app: INestApplication;
  let userA: { token: string; userId: string };
  let userB: { token: string; userId: string };

  const ENDPOINT_A = 'https://push.example.com/ep/a';
  const ENDPOINT_B = 'https://push.example.com/ep/b';

  beforeAll(async () => {
    await prisma.pushSubscription.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });

    const company = await prisma.company.create({
      data: { name: `Empresa Push E2E`, slug: RUN },
    });
    userA = await createUser('ADMIN', company.id, 'admin-a');
    userB = await createUser('ADMIN', company.id, 'admin-b');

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
    await prisma.pushSubscription.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });
    await prisma.$disconnect();
  });

  const server = () => app.getHttpServer();
  const auth = (u: { token: string }) => ({ Authorization: `Bearer ${u.token}` });

  it('sem token → 401', async () => {
    await request(server()).get('/api/v1/push/vapid-public-key').expect(401);
  });

  it('chave pública VAPID disponível', async () => {
    const res = await request(server()).get('/api/v1/push/vapid-public-key').set(auth(userA)).expect(200);
    expect(res.body.publicKey).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('inscreve dispositivo e lista', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userA))
      .send({ endpoint: ENDPOINT_A, keys: { p256dh: 'cHVi', auth: 'YXV0aA' } })
      .expect(201);

    const list = await request(server()).get('/api/v1/push/subscriptions').set(auth(userA)).expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].endpoint).toBe(ENDPOINT_A);
  });

  it('re-inscrever o mesmo endpoint do MESMO usuário atualiza (não duplica)', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userA))
      .send({ endpoint: ENDPOINT_A, keys: { p256dh: 'bm92bw', auth: 'YXV0aA' } })
      .expect(201);

    const list = await request(server()).get('/api/v1/push/subscriptions').set(auth(userA)).expect(200);
    expect(list.body).toHaveLength(1);
  });

  it('endpoint de OUTRO usuário → 409 (não transfere a inscrição)', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userB))
      .send({ endpoint: ENDPOINT_A, keys: { p256dh: 'aGFjaw', auth: 'YXV0aA' } })
      .expect(409);
  });

  it('endpoint http não-local → 400', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userB))
      .send({ endpoint: 'http://push.example.com/ep/x', keys: { p256dh: 'cHVi', auth: 'YXV0aA' } })
      .expect(400);
  });

  it('chaves VAPID inválidas (não-base64url) → 400', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userB))
      .send({ endpoint: ENDPOINT_B, keys: { p256dh: 'a==b', auth: 'YXV0aA' } })
      .expect(400);
  });

  it('sem keys → 400 (não 500 — @IsDefined antes do @ValidateNested)', async () => {
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userB))
      .send({ endpoint: 'https://push.example.com/ep/sem-keys' })
      .expect(400);
  });

  it('remove o próprio dispositivo', async () => {
    await request(server())
      .delete(`/api/v1/push/subscriptions?endpoint=${encodeURIComponent(ENDPOINT_A)}`)
      .set(auth(userA))
      .expect(200);

    const list = await request(server()).get('/api/v1/push/subscriptions').set(auth(userA)).expect(200);
    expect(list.body).toHaveLength(0);
  });

  it('IDOR: remover endpoint de outro usuário → 404', async () => {
    // userB inscreve o endpoint, userA tenta remover
    await request(server())
      .post('/api/v1/push/subscriptions')
      .set(auth(userB))
      .send({ endpoint: ENDPOINT_B, keys: { p256dh: 'cHVi', auth: 'YXV0aA' } })
      .expect(201);

    await request(server())
      .delete(`/api/v1/push/subscriptions?endpoint=${encodeURIComponent(ENDPOINT_B)}`)
      .set(auth(userA))
      .expect(404);

    // a inscrição de userB segue intacta
    const list = await request(server()).get('/api/v1/push/subscriptions').set(auth(userB)).expect(200);
    expect(list.body).toHaveLength(1);
  });
});
