// ===================================================================
// E2E do login com Google — fluxo OAuth de redirect
// Cobre o contrato HTTP de GET /auth/google e GET /auth/google/callback:
// cookie de state anti-CSRF, redirecionamentos de erro e consumo do state.
// O happy path da troca de code exige os servidores do Google; essa lógica
// é coberta com mocks nos testes unitários do AuthService. As rotas aqui
// testadas nunca chegam ao Prisma (não cria dados no banco de teste).
// ===================================================================

// IMPORTANTE: define o ambiente ANTES de importar o AppModule,
// para que o ConfigService enxergue as variáveis do fluxo Google.
process.env.GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'e2e-google-client-id.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'e2e-google-client-secret';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Login Google (OAuth redirect) — E2E', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /api/v1/auth/google (início do fluxo)', () => {
    it('redireciona (302) para o consentimento do Google com state', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/auth/google');

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('https://accounts.google.com/o/oauth2/v2/auth');
      expect(res.headers.location).toContain('state=');
    });

    it('define o cookie httpOnly google_oauth_state com validade de 10 min', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/auth/google');

      const cookies = res.headers['set-cookie'] as unknown as string[];
      const stateCookie = cookies?.find((c) => c.startsWith('google_oauth_state='));
      expect(stateCookie).toBeDefined();
      expect(stateCookie).toContain('HttpOnly');
      expect(stateCookie).toContain('Max-Age=600');
    });

    it('o state do cookie é o mesmo enviado ao Google', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/auth/google');

      const firstCookie = (res.headers['set-cookie'] as unknown as string[])[0];
      const cookieState = firstCookie.split(';')[0].replace('google_oauth_state=', '');
      expect(res.headers.location).toContain(`state=${cookieState}`);
    });
  });

  describe('GET /api/v1/auth/google/callback', () => {
    it('sem state na query → /login?google=error', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/v1/auth/google/callback?code=abc',
      );

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login?google=error');
    });

    it('state divergente do cookie → /login?google=error (anti-CSRF)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/google/callback?code=abc&state=invasor')
        .set('Cookie', 'google_oauth_state=estado-legitimo');

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login?google=error');
    });

    it('Google respondeu erro (consentimento negado) → /login?google=denied', async () => {
      const res = await request(app.getHttpServer()).get(
        '/api/v1/auth/google/callback?error=access_denied&state=abc',
      );

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login?google=denied');
    });

    it('expira o cookie de state após validá-lo (anti-replay)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/google/callback?code=abc&state=invasor')
        .set('Cookie', 'google_oauth_state=estado-legitimo');

      const cookies = res.headers['set-cookie'] as unknown as string[];
      const cleared = cookies?.find((c) => c.startsWith('google_oauth_state=;'));
      expect(cleared).toBeDefined();
      // clearCookie do express expira com data epoch (equivale a Max-Age=0)
      expect(cleared).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    });

    it('com state válido e code inválido, segue o fluxo e termina em /login?google=error', async () => {
      // Troca de code com um valor falso: o Google rejeita (invalid_grant) —
      // ou a rede falha — e o catch do callback redireciona para o erro.
      // Determina a cobertura real de ponta a ponta do handler (state ok,
      // cookie consumido, troca, falha tratada) sem depender do Google.
      const res = await request(app.getHttpServer())
        .get('/api/v1/auth/google/callback?code=code-invalido&state=ok')
        .set('Cookie', 'google_oauth_state=ok');

      expect(res.status).toBe(302);
      expect(res.headers.location).toContain('/login?google=error');
    }, 20000);
  });
});
