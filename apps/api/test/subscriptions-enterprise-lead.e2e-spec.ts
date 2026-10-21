// ===================================================================
// E2E do formulário de lead ENTERPRISE (contratação sob medida)
// Banco isolado: nutriguard_test (nunca toca dados reais)
//
// Cobre o contrato HTTP de POST /subscriptions/enterprise-lead:
// validações do DTO (400), persistência do lead e resiliência —
// o endpoint é público (o interessado pode nem ter conta).
// ===================================================================

// IMPORTANTE: define o ambiente ANTES de importar o AppModule,
// para que PrismaClient/ConfigService enxerguem o banco de teste.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST || 'postgresql://admin:123hk@localhost:5433/nutriguard_test';
process.env.JWT_SECRET = 'e2e-jwt-secret-enterprise-lead';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';

const prisma = new PrismaClient();
const RUN = `e2e-ent-${Date.now()}`;
const EMAIL = `${RUN}@lead.com.br`;

describe('Lead ENTERPRISE — E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await prisma.enterpriseLead.deleteMany({ where: { email: EMAIL } });
    await app.close();
  });

  const validBody = {
    name: 'Maria Silva',
    email: EMAIL,
    companyName: 'Rede Sabor & Saúde',
    whatsapp: '(11) 99999-0000',
    message: 'Temos 12 unidades e precisamos de SSO e SLA.',
    source: 'plans',
  };

  describe('POST /api/v1/subscriptions/enterprise-lead', () => {
    it('201 com payload válido e lead persistido normalizado', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send(validBody);

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ ok: true });

      const lead = await prisma.enterpriseLead.findFirst({ where: { email: EMAIL } });
      expect(lead).not.toBeNull();
      expect(lead?.name).toBe('Maria Silva');
      expect(lead?.companyName).toBe('Rede Sabor & Saúde');
      expect(lead?.source).toBe('plans');
      expect(lead?.status).toBe('NEW');
    });

    it('201 com campos opcionais ausentes e source desconhecido → "plans"', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send({ name: 'João Souza', email: `${RUN}-b@lead.com.br`, source: 'url-forjada' });

      expect(res.status).toBe(201);
      const lead = await prisma.enterpriseLead.findFirst({
        where: { email: `${RUN}-b@lead.com.br` },
      });
      expect(lead?.source).toBe('plans');
      expect(lead?.companyName).toBeNull();
      expect(lead?.message).toBeNull();

      await prisma.enterpriseLead.deleteMany({ where: { email: `${RUN}-b@lead.com.br` } });
    });

    it('400 com email inválido', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send({ ...validBody, email: 'nao-e-email' });

      expect(res.status).toBe(400);
    });

    it('400 com nome curto demais', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send({ ...validBody, name: 'M' });

      expect(res.status).toBe(400);
    });

    it('400 sem nome/email (campos obrigatórios)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send({ message: 'só mensagem' });

      expect(res.status).toBe(400);
    });

    it('400 com mensagem acima do limite (2000 caracteres)', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/subscriptions/enterprise-lead')
        .send({ ...validBody, message: 'x'.repeat(2001) });

      expect(res.status).toBe(400);
    });
  });
});
