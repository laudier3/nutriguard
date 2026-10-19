// ===================================================================
// E2E do módulo de Planilhas Inteligentes
// Banco isolado: nutriguard_test (nunca toca dados reais)
// ===================================================================

// IMPORTANTE: define o ambiente ANTES de importar o AppModule,
// para que PrismaClient/ConfigService enxerguem o banco de teste.
process.env.DATABASE_URL = process.env.DATABASE_URL_TEST || 'postgresql://admin:123hk@localhost:5433/nutriguard_test';
process.env.JWT_SECRET = 'e2e-jwt-secret-planilhas';

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import { AppModule } from '../src/app.module';
import { hashToken } from '../src/common/utils/token-hash.util';

const prisma = new PrismaClient();
// Marcador próprio da suíte. NUNCA use filtros amplos (ex.: contains 'e2e-')
// para limpar resíduos: as suítes rodam em PARALELO no mesmo banco de teste
// e uma limpeza ampla apaga usuários/sessões das outras suítes no meio da
// execução (regressão real: patients recebia 401 "sessão encerrada").
const MARK = 'e2e-sheets-';
const RUN = `${MARK}${Date.now()}`;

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

describe('Planilhas Inteligentes — E2E (banco nutriguard_test)', () => {
  let app: INestApplication;
  let companyA: { id: string };
  let companyB: { id: string };
  let adminA: TestUser;
  let employeeB: TestUser;
  let clientB: TestUser;

  beforeAll(async () => {
    // limpa resíduos de execuções anteriores DESTA suíte (marcador MARK)
    await prisma.auditLog.deleteMany({ where: { resource: 'sheets' } });
    await prisma.session.deleteMany({ where: { user: { email: { contains: MARK } } } });
    await prisma.sheetShare.deleteMany({});
    await prisma.sheetVersion.deleteMany({});
    await prisma.sheet.deleteMany({});
    await prisma.user.deleteMany({ where: { email: { contains: MARK } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: MARK } } });

    companyA = await createCompany('a');
    companyB = await createCompany('b');
    adminA = await createUser('ADMIN', companyA.id, 'admin-a');
    employeeB = await createUser('EMPLOYEE', companyB.id, 'emp-b');
    clientB = await createUser('CLIENT', companyB.id, 'client-b');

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
    // remove os dados criados por esta execução (isolamento do banco de teste)
    await prisma.auditLog.deleteMany({ where: { resource: 'sheets' } });
    await prisma.session.deleteMany({ where: { user: { email: { contains: RUN } } } });
    await prisma.sheetShare.deleteMany({});
    await prisma.sheetVersion.deleteMany({});
    await prisma.sheet.deleteMany({});
    await prisma.user.deleteMany({ where: { email: { contains: RUN } } });
    await prisma.company.deleteMany({ where: { slug: { startsWith: RUN } } });
    await prisma.$disconnect();
  });

  const server = () => app.getHttpServer();

  // ─────────────────────────────────────────────────────────────────
  // Autenticação
  // ─────────────────────────────────────────────────────────────────

  describe('autenticação', () => {
    it('sem token → 401', async () => {
      await request(server()).get('/api/v1/sheets').expect(401);
    });

    it('token inválido → 401', async () => {
      await request(server()).get('/api/v1/sheets').set('Authorization', 'Bearer token-invalido').expect(401);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Catálogo e geração
  // ─────────────────────────────────────────────────────────────────

  describe('catálogo e geração', () => {
    it('catálogo expõe os 28 modelos', async () => {
      const res = await request(server())
        .get('/api/v1/sheets/templates')
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(res.body.templates).toHaveLength(28);
    });

    it('gera planilha SEM dados inventados (medições vazias, deriváveis preenchidos)', async () => {
      const res = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-16',
          period: 'daily',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);

      expect(res.body.status).toBe('OPEN');
      expect(res.body.version).toBe(1);
      expect(res.body.content.fields.equipamento ?? null).toBeNull();
      expect(res.body.content.fields.tipo_equipamento ?? null).toBeNull();
      for (const row of res.body.content.tables.leituras_tab.rows) {
        // deriváveis vêm preenchidos na geração (data do período + responsável)
        expect(row.data).toBe('2026-10-16');
        expect(row.responsavel).toBe('Maria Nutri');
        // medições e julgamentos continuam vazios (exigem dado real)
        expect(row.hora ?? null).toBeNull();
        expect(row.temperatura ?? null).toBeNull();
        expect(row.status ?? null).toBeNull();
      }
      (global as any).sheetId = res.body.id;
    });

    it('regenerar o mesmo modelo/data → 409 (dedup)', async () => {
      await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-16',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(409);
    });

    it('CLIENT não pode criar (RBAC) → 403', async () => {
      await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${clientB.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-16',
          unitName: 'X',
          responsibleName: 'Y',
        })
        .expect(403);
    });

    it('modelo inexistente → 404; sem responsável (modelo exige) → 400', async () => {
      await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ templateId: 'nao-existe', referenceDate: '2026-10-16' })
        .expect(404);

      await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ templateId: 'controle-temperatura-equipamentos', referenceDate: '2026-10-16', unitName: 'X' })
        .expect(400);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Isolamento entre empresas (IDOR/BOLA)
  // ─────────────────────────────────────────────────────────────────

  describe('isolamento entre empresas (IDOR/BOLA)', () => {
    it('usuário da empresa B não vê planilha da empresa A → 404', async () => {
      const id = (global as any).sheetId;
      await request(server())
        .get(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${employeeB.token}`)
        .expect(404);
    });

    it('usuário da empresa B não edita planilha da empresa A → 404 (nada gravado)', async () => {
      const id = (global as any).sheetId;
      await request(server())
        .patch(`/api/v1/sheets/${id}/cells`)
        .set('Authorization', `Bearer ${employeeB.token}`)
        .send({ updates: [{ address: 'field:equipamento', value: 'INVASÃO' }] })
        .expect(404);

      const res = await request(server())
        .get(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(res.body.content.fields.equipamento ?? null).toBeNull();
    });

    it('listagem da empresa B não contém a planilha da empresa A', async () => {
      const res = await request(server())
        .get('/api/v1/sheets')
        .set('Authorization', `Bearer ${employeeB.token}`)
        .expect(200);
      const ids = res.body.data.map((s: any) => s.id);
      expect(ids).not.toContain((global as any).sheetId);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Edição com validação no servidor e alertas
  // ─────────────────────────────────────────────────────────────────

  describe('edição, validação no servidor e alertas', () => {
    const id = () => (global as any).sheetId;

    it('endereço inválido → 400', async () => {
      await request(server())
        .patch(`/api/v1/sheets/${id()}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'lixo', value: 1 }] })
        .expect(400);
    });

    it('valor fora das opções do select → 400', async () => {
      await request(server())
        .patch(`/api/v1/sheets/${id()}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'field:tipo_equipamento', value: 'Micro-ondas' }] })
        .expect(400);
    });

    it('edição válida aplica e gera alerta de limite no servidor (12°C > 5°C)', async () => {
      const res = await request(server())
        .patch(`/api/v1/sheets/${id()}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          updates: [
            { address: 'field:tipo_equipamento', value: 'Geladeira' },
            { address: 'cell:leituras_tab:0:temperatura', value: 12 },
            { address: 'cell:leituras_tab:0:status', value: 'NC' },
          ],
        })
        .expect(200);

      expect(res.body.content.fields.tipo_equipamento).toBe('Geladeira');
      const alert = res.body.meta.alerts.find((a: any) => /acima do máximo de 5/.test(a.message));
      expect(alert).toBeTruthy();
      // NC transforma o limite estourado em erro
      expect(alert.level).toBe('error');
    });

    it('campo calculado/protegido não pode ser escrito → 400', async () => {
      // usa uma ficha técnica gerada na hora
      const ficha = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'ficha-tecnica-preparo',
          referenceDate: '2026-10-17',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      (global as any).fichaId = ficha.body.id;

      await request(server())
        .patch(`/api/v1/sheets/${ficha.body.id}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'cell:ingredientes_tab:0:peso_liquido', value: 999 }] })
        .expect(400);
    });

    it('salvar cria versão 2 e histórico lista as versões', async () => {
      await request(server())
        .post(`/api/v1/sheets/${id()}/save`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ changes: 'Leituras da manhã' })
        .expect(201);

      const res = await request(server())
        .get(`/api/v1/sheets/${id()}/versions`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(res.body.data.length).toBeGreaterThanOrEqual(2);
      expect(res.body.data.some((v: any) => v.version === 2)).toBe(true);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Exportações
  // ─────────────────────────────────────────────────────────────────

  describe('exportações', () => {
    const id = () => (global as any).sheetId;

    it('CSV: UTF-8 com BOM e separador brasileiro', async () => {
      const res = await request(server())
        .get(`/api/v1/sheets/${id()}/export/csv`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(res.headers['content-type']).toContain('text/csv');
      expect(res.text.startsWith('﻿')).toBe(true);
      expect(res.text).toContain(';');
      expect(res.text).toContain('Maria Nutri');
    });

    it('XLSX: arquivo ZIP válido', async () => {
      const res = await request(server())
        .get(`/api/v1/sheets/${id()}/export/xlsx`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (c: Buffer) => chunks.push(c));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect((res.body as Buffer).subarray(0, 4).toString()).toBe('PK\u0003\u0004');
    });

    it('PDF: cabeçalho %PDF', async () => {
      const res = await request(server())
        .get(`/api/v1/sheets/${id()}/export/pdf`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (c: Buffer) => chunks.push(c));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        })
        .expect(200);
      expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    });

    it('exportação de planilha de outra empresa → 404', async () => {
      await request(server())
        .get(`/api/v1/sheets/${id()}/export/csv`)
        .set('Authorization', `Bearer ${employeeB.token}`)
        .expect(404);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Compartilhamento
  // ─────────────────────────────────────────────────────────────────

  describe('compartilhamento (link seguro)', () => {
    const id = () => (global as any).sheetId;

    it('cria link VIEW: token retornado uma vez; página pública lê sem login', async () => {
      const res = await request(server())
        .post(`/api/v1/sheets/${id()}/shares`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ role: 'VIEW' })
        .expect(201);

      expect(res.body.token).toBeDefined();
      (global as any).viewToken = res.body.token;
      (global as any).viewShareId = res.body.id;

      const pub = await request(server())
        .get(`/api/v1/sheets/shared/${res.body.token}`)
        .expect(200);
      expect(pub.body.share.role).toBe('VIEW');
      expect(pub.body.company.name).toBe(`Empresa E2E a`);
      expect(pub.body.sheet.id).toBe(id());
    });

    it('link VIEW não pode editar → 403', async () => {
      await request(server())
        .patch(`/api/v1/sheets/shared/${(global as any).viewToken}/cells`)
        .send({ updates: [{ address: 'field:equipamento', value: 'X' }] })
        .expect(403);
    });

    it('link EDIT edita com validação no servidor', async () => {
      const res = await request(server())
        .post(`/api/v1/sheets/${id()}/shares`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ role: 'EDIT' })
        .expect(201);

      const upd = await request(server())
        .patch(`/api/v1/sheets/shared/${res.body.token}/cells`)
        .send({
          updates: [{ address: 'field:equipamento', value: 'Geladeira 02' }],
        })
        .expect(200);
      expect(upd.body.content.fields.equipamento).toBe('Geladeira 02');

      // edição inválida pelo link também é bloqueada no servidor
      await request(server())
        .patch(`/api/v1/sheets/shared/${res.body.token}/cells`)
        .send({ updates: [{ address: 'field:tipo_equipamento', value: 'Inválido' }] })
        .expect(400);
    });

    it('token inválido → 404; revogado → 404; expirado → 403', async () => {
      await request(server()).get('/api/v1/sheets/shared/token-inexistente').expect(404);

      // revoga o link VIEW e confirma 404
      await request(server())
        .delete(`/api/v1/sheets/${id()}/shares/${(global as any).viewShareId}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      await request(server()).get(`/api/v1/sheets/shared/${(global as any).viewToken}`).expect(404);

      // link com expiração no passado
      const expired = await request(server())
        .post(`/api/v1/sheets/${id()}/shares`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ role: 'VIEW', expiresAt: new Date(Date.now() - 60_000).toISOString() })
        .expect(201);
      await request(server()).get(`/api/v1/sheets/shared/${expired.body.token}`).expect(403);
    });

    it('listagem de shares não expõe token nem tokenHash', async () => {
      const res = await request(server())
        .get(`/api/v1/sheets/${id()}/shares`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      for (const s of res.body.data) {
        expect(s.token).toBeUndefined();
        expect(s.tokenHash).toBeUndefined();
      }
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Preenchimento automático (um clique)
  // ─────────────────────────────────────────────────────────────────

  describe('preenchimento automático', () => {
    let autofillSheetId: string;

    it('preenche o que falta após a geração: limites legais (201, 6 células)', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-17',
          period: 'daily',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      autofillSheetId = gen.body.id;

      // a geração já entrega data (2026-10-17) e responsável preenchidos
      expect(gen.body.content.tables.leituras_tab.rows[0].data).toBe('2026-10-17');
      expect(gen.body.content.tables.leituras_tab.rows[0].responsavel).toBe('Maria Nutri');

      await request(server())
        .patch(`/api/v1/sheets/${autofillSheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'field:tipo_equipamento', value: 'Geladeira' }] })
        .expect(200);

      const res = await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      expect(res.body.filled).toHaveLength(6);
      for (let i = 0; i < 6; i++) {
        expect(res.body.content.tables.leituras_tab.rows[i].data).toBe('2026-10-17');
        expect(res.body.content.tables.leituras_tab.rows[i].limite).toBe(5);
        expect(res.body.content.tables.leituras_tab.rows[i].responsavel).toBe('Maria Nutri');
        expect(res.body.content.tables.leituras_tab.rows[i].hora ?? null).toBeNull();
        expect(res.body.content.tables.leituras_tab.rows[i].temperatura ?? null).toBeNull();
        expect(res.body.content.tables.leituras_tab.rows[i].status ?? null).toBeNull();
      }

      // inventário honesto das pendências: nada foi abortado
      expect(res.body.skipped).toEqual([]);
      const pendingByAddress: Record<string, string> = Object.fromEntries(
        res.body.pending.map((p: any) => [p.address, p.reason]),
      );
      expect(pendingByAddress['field:equipamento']).toBe('A PREENCHER');
      expect(pendingByAddress['cell:leituras_tab:0:hora']).toBe('PENDENTE DE MEDIÇÃO');
      expect(pendingByAddress['cell:leituras_tab:0:temperatura']).toBe('PENDENTE DE MEDIÇÃO');
      expect(pendingByAddress['cell:leituras_tab:0:status']).toBe('PENDENTE DE MEDIÇÃO');
      // 1 campo + 6 linhas × (hora, temperatura, status)
      expect(res.body.pending).toHaveLength(19);
    });

    it('segunda chamada é idempotente: 201 com filled vazio e conteúdo idêntico', async () => {
      const before = await request(server())
        .get(`/api/v1/sheets/${autofillSheetId}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);

      const res = await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      expect(res.body.filled).toEqual([]);
      expect(res.body.content).toEqual(before.body.content);
    });

    it('não preenche validade nem medições (modelo de estoque)', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-estoque-validade',
          referenceDate: '2026-10-18',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);

      const res = await request(server())
        .post(`/api/v1/sheets/${gen.body.id}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      for (const row of res.body.content.tables.estoque_tab.rows) {
        expect(row.data).toBe('2026-10-18');
        expect(row.responsavel).toBe('Maria Nutri');
        expect(row.validade ?? null).toBeNull();
        expect(row.quantidade ?? null).toBeNull();
      }
    });

    it('temperatura fora do limite gera NC com orientação de ação corretiva e NÃO impede o preenchimento', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-24',
          period: 'daily',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      const id = gen.body.id;

      // medição REAL violando o limite (12 °C em geladeira, máx 5 °C)
      const patch = await request(server())
        .patch(`/api/v1/sheets/${id}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          updates: [
            { address: 'field:tipo_equipamento', value: 'Geladeira' },
            { address: 'cell:leituras_tab:0:temperatura', value: 12 },
          ],
        })
        .expect(200);

      const row0 = patch.body.content.tables.leituras_tab.rows[0];
      expect(row0.status).toBe('NC');
      expect(row0.hora).toMatch(/^\d{2}:\d{2}$/);
      // orientação = instrução para o responsável, nunca registro de correção executada
      expect(row0.acao_corretiva).toContain('Segregar o produto');
      expect(row0.acao_corretiva).toContain('registrar aqui a ação executada');

      // o preenchimento automático conclui mesmo com NC presente
      const res = await request(server())
        .post(`/api/v1/sheets/${id}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);
      expect(res.body.filled.length).toBeGreaterThan(0);
      expect(res.body.content.tables.leituras_tab.rows[1].limite).toBe(5);
      // NC da linha 0 permanece, linhas sem medição continuam pendentes
      expect(res.body.content.tables.leituras_tab.rows[0].status).toBe('NC');
      expect(res.body.content.tables.leituras_tab.rows[1].status ?? null).toBeNull();
      expect(res.body.pending.some((p: any) => p.address === 'cell:leituras_tab:1:status')).toBe(true);

      // segunda execução não duplica nem altera os dados reais
      const again = await request(server())
        .post(`/api/v1/sheets/${id}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);
      expect(again.body.filled).toEqual([]);
      expect(again.body.content.tables.leituras_tab.rows[0].temperatura).toBe(12);
      expect(again.body.content.tables.leituras_tab.rows[0].acao_corretiva).toBe(row0.acao_corretiva);
    });

    it('CLIENT não pode preencher (RBAC) → 403; outra empresa → 404', async () => {
      await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/autofill`)
        .set('Authorization', `Bearer ${clientB.token}`)
        .expect(403);

      await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/autofill`)
        .set('Authorization', `Bearer ${employeeB.token}`)
        .expect(404);
    });

    it('planilha encerrada → 400; auditoria AUTOFILL registrada com count', async () => {
      await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/close`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      await request(server())
        .post(`/api/v1/sheets/${autofillSheetId}/autofill`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(400);

      const audit = await prisma.auditLog.findFirst({
        where: { resource: 'sheets', resourceId: autofillSheetId, action: 'AUTOFILL' },
      });
      expect(audit).toBeTruthy();
      expect((audit!.metadata as any).count).toBe(6);
      expect((audit!.metadata as any).addresses).toHaveLength(6);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Status e horário derivados ao digitar medição real
  // ─────────────────────────────────────────────────────────────────

  describe('derivações de status/horário (nunca inventa medição)', () => {
    let sheetId: string;

    it('digitar temperatura real preenche Status (C) e Horário naquela linha', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-19',
          period: 'daily',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      sheetId = gen.body.id;

      await request(server())
        .patch(`/api/v1/sheets/${sheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'field:tipo_equipamento', value: 'Geladeira' }] })
        .expect(200);

      const res = await request(server())
        .patch(`/api/v1/sheets/${sheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'cell:leituras_tab:0:temperatura', value: 4 }] })
        .expect(200);

      const row0 = res.body.content.tables.leituras_tab.rows[0];
      expect(row0.status).toBe('C');
      expect(row0.hora).toMatch(/^\d{2}:\d{2}$/);
      // sem medição nas outras linhas → nada de status/hora
      expect(res.body.content.tables.leituras_tab.rows[1].status ?? null).toBeNull();
      expect(res.body.content.tables.leituras_tab.rows[1].hora ?? null).toBeNull();

      const persisted = await request(server())
        .get(`/api/v1/sheets/${sheetId}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(persisted.body.content.tables.leituras_tab.rows[0].status).toBe('C');
    });

    it('violação → NC; valores manuais (NA/hora) nunca são sobrescritos', async () => {
      await request(server())
        .patch(`/api/v1/sheets/${sheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'cell:leituras_tab:0:status', value: 'NA' }] })
        .expect(200);

      const res = await request(server())
        .patch(`/api/v1/sheets/${sheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'cell:leituras_tab:0:temperatura', value: 12 }] })
        .expect(200);

      expect(res.body.content.tables.leituras_tab.rows[0].status).toBe('NA');
      expect(res.body.content.tables.leituras_tab.rows[0].hora).toMatch(/^\d{2}:\d{2}$/); // hora foi preenchida antes
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Copiar linha anterior (fill-down)
  // ─────────────────────────────────────────────────────────────────

  describe('copiar linha anterior (fill-down)', () => {
    let sheetId: string;

    it('uma medição real na linha 0 → um clique copia para as linhas seguintes', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-22',
          period: 'daily',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      sheetId = gen.body.id;

      await request(server())
        .patch(`/api/v1/sheets/${sheetId}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          updates: [
            { address: 'field:tipo_equipamento', value: 'Geladeira' },
            { address: 'cell:leituras_tab:0:temperatura', value: 4 },
          ],
        })
        .expect(200);

      const res = await request(server())
        .post(`/api/v1/sheets/${sheetId}/fill-down`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ table: 'leituras_tab' })
        .expect(201);

      // geração já preencheu data/responsável em todas as linhas;
      // linha 0 tem temperatura/hora/status → 3 colunas × 5 linhas = 15
      expect(res.body.filled).toHaveLength(15);

      const row1 = res.body.content.tables.leituras_tab.rows[1];
      expect(row1.temperatura).toBe(4);
      expect(row1.hora).toMatch(/^\d{2}:\d{2}$/);
      expect(row1.status).toBe('C');
      expect(res.body.content.tables.leituras_tab.rows[5].temperatura).toBe(4);

      const persisted = await request(server())
        .get(`/api/v1/sheets/${sheetId}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(persisted.body.content.tables.leituras_tab.rows[1].temperatura).toBe(4);

      const audit = await prisma.auditLog.findFirst({
        where: { resource: 'sheets', resourceId: sheetId, action: 'FILL_DOWN' },
      });
      expect(audit).toBeTruthy();
      expect((audit!.metadata as any).count).toBe(15);
    });

    it('segunda chamada → nada a copiar (idempotente), sem nova gravação', async () => {
      const res = await request(server())
        .post(`/api/v1/sheets/${sheetId}/fill-down`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ table: 'leituras_tab' })
        .expect(201);
      expect(res.body.filled).toEqual([]);
    });

    it('RBAC: CLIENT (empresa B) → 403; tabela inexistente → 400', async () => {
      await request(server())
        .post(`/api/v1/sheets/${sheetId}/fill-down`)
        .set('Authorization', `Bearer ${clientB.token}`)
        .send({ table: 'leituras_tab' })
        .expect(403);

      await request(server())
        .post(`/api/v1/sheets/${sheetId}/fill-down`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ table: 'tabela_que_nao_existe' })
        .expect(400);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Exclusão de planilhas
  // ─────────────────────────────────────────────────────────────────

  describe('exclusão de planilhas', () => {
    it('fluxo completo: gerar → apagar direto (qualquer status) → 404; auditoria DELETE', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-20',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      const id = gen.body.id;

      // aberta pode ser apagada quando o usuário quiser
      const del = await request(server())
        .delete(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
      expect(del.body).toEqual({ id, deleted: true });

      await request(server())
        .get(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(404);

      const audit = await prisma.auditLog.findFirst({
        where: { resource: 'sheets', resourceId: id, action: 'DELETE' },
      });
      expect(audit).toBeTruthy();
    });

    it('RBAC e isolamento: EMPLOYEE (mesma empresa) → 403; empresa B → 404', async () => {
      const gen = await request(server())
        .post('/api/v1/sheets')
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({
          templateId: 'controle-temperatura-equipamentos',
          referenceDate: '2026-10-21',
          unitName: 'Cozinha Central',
          responsibleName: 'Maria Nutri',
        })
        .expect(201);
      const id = gen.body.id;

      const employeeA = await createUser('EMPLOYEE', companyA.id, 'emp-a-del');
      await request(server())
        .delete(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${employeeA.token}`)
        .expect(403);

      const supervisorB = await createUser('SUPERVISOR', companyB.id, 'sup-b-del');
      await request(server())
        .delete(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${supervisorB.token}`)
        .expect(404);

      // a planilha continua existindo
      await request(server())
        .get(`/api/v1/sheets/${id}`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(200);
    });
  });

  // ─────────────────────────────────────────────────────────────────
  // Encerramento
  // ─────────────────────────────────────────────────────────────────

  describe('encerramento', () => {
    it('planilha encerrada bloqueia edição → 400; reabrir libera', async () => {
      const id = (global as any).sheetId;
      await request(server())
        .post(`/api/v1/sheets/${id}/close`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      await request(server())
        .patch(`/api/v1/sheets/${id}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'field:equipamento', value: 'X' }] })
        .expect(400);

      await request(server())
        .post(`/api/v1/sheets/${id}/reopen`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .expect(201);

      await request(server())
        .patch(`/api/v1/sheets/${id}/cells`)
        .set('Authorization', `Bearer ${adminA.token}`)
        .send({ updates: [{ address: 'field:equipamento', value: 'Geladeira 03' }] })
        .expect(200);
    });
  });
});
