import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { createHash } from 'crypto';
import { SheetsService } from './sheets.service';
import { buildSheetContent, evaluateSheet, addRows, DEFAULT_CORRECTIVE_GUIDANCE } from './sheet-engine';
import { getTemplate } from './templates';
import type { SheetContent } from './sheets.types';

const SECRET = 'nutriguard-share'; // default quando SHEET_SHARE_SECRET não está definido
const hash = (token: string) => createHash('sha256').update(`${SECRET}:${token}`).digest('hex');

const TEMPLATE = getTemplate('controle-temperatura-equipamentos')!;

function makeSheet(overrides: Record<string, unknown> = {}) {
  const content = buildSheetContent(TEMPLATE);
  const evaluated = evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) });
  return {
    id: 'sheet-1',
    companyId: 'company-a',
    clientId: null,
    templateId: TEMPLATE.id,
    templateVersion: TEMPLATE.version,
    category: TEMPLATE.category,
    name: `${TEMPLATE.name} — 16/10/2026`,
    referenceDate: new Date(2026, 9, 16),
    referenceEndAt: null,
    period: 'daily',
    unitName: null,
    responsibleName: 'Maria',
    verifiedByName: null,
    content: evaluated.content,
    meta: evaluated.meta,
    status: 'OPEN',
    version: 1,
    lockedAt: null,
    closedAt: null,
    createdById: 'user-1',
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

function makeService(prismaMock: Record<string, any>) {
  return new SheetsService(prismaMock as any, {} as any);
}

const prismaFor = () => ({
  company: { findFirst: jest.fn(), findUnique: jest.fn() },
  client: { findFirst: jest.fn() },
  sheet: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn(), delete: jest.fn() },
  sheetVersion: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn() },
  sheetShare: { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  auditLog: { create: jest.fn() },
});

// ===================================================================
// Catálogo
// ===================================================================

describe('SheetsService: catálogo', () => {
  it('expõe os 28 modelos e lança NotFound para modelo inexistente', () => {
    const service = makeService(prismaFor());
    const catalog = service.getCatalog();
    expect(catalog.templates).toHaveLength(28);
    expect(() => service.getTemplateDetail('nao-existe')).toThrow(NotFoundException);
  });
});

// ===================================================================
// Geração (sem dados inventados, deduplicação, isolamento de cliente)
// ===================================================================

describe('SheetsService: geração de planilhas', () => {
  const dto = { templateId: TEMPLATE.id, referenceDate: '2026-10-16', unitName: 'Cozinha 1', responsibleName: 'Maria' };

  it('gera já preenchida com dados deriváveis (nenhuma medição inventada), versão 1 e auditoria', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    prisma.sheet.create.mockImplementation(({ data }: any) => Promise.resolve({ ...data, id: 'sheet-new' }));
    prisma.sheetVersion.create.mockResolvedValue({ id: 'v1' });
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', dto as any);

    // sem empresa falsa: não busca a primeira empresa quando companyId existe
    expect(prisma.company.findFirst).not.toHaveBeenCalled();

    // conteúdo gerado com data do período e responsável preenchidos;
    // medições e julgamentos continuam vazios (exigem dado real)
    const content = result.content as SheetContent;
    expect(content.fields.equipamento ?? null).toBeNull();
    expect(content.fields.tipo_equipamento ?? null).toBeNull();
    for (const row of content.tables.leituras_tab.rows) {
      expect(row.data).toBe('2026-10-16');
      expect(row.responsavel).toBe('Maria');
      expect(row.hora ?? null).toBeNull();
      expect(row.temperatura ?? null).toBeNull();
      expect(row.status ?? null).toBeNull();
    }
    expect(result.name).toContain(TEMPLATE.name);
    expect(result.name).toContain('16/10/2026');

    // versão 1 + auditoria CREATE (com contagem do preenchimento inicial)
    expect(prisma.sheetVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 1, changes: 'Geração inicial' }) }),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'CREATE', resource: 'sheets', metadata: expect.objectContaining({ autofilled: 12 }) }),
      }),
    );
  });

  it('SUPER_ADMIN (sem companyId) associa à primeira empresa', async () => {
    const prisma = prismaFor();
    prisma.company.findFirst.mockResolvedValue({ id: 'first-company' });
    prisma.sheet.findFirst.mockResolvedValue(null);
    prisma.sheet.create.mockImplementation(({ data }: any) => Promise.resolve({ ...data, id: 'sheet-new' }));
    prisma.sheetVersion.create.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    await service.generate(null, 'user-1', dto as any);

    expect(prisma.sheet.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ companyId: 'first-company' }) }),
    );
  });

  it('rejeita cliente de outra empresa (isolamento)', async () => {
    const prisma = prismaFor();
    prisma.client.findFirst.mockResolvedValue(null); // não pertence à empresa
    const service = makeService(prisma);
    await expect(
      service.generate('company-a', 'user-1', { ...dto, clientId: 'client-de-outra-empresa' } as any),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.client.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: 'client-de-outra-empresa', companyId: 'company-a' }) }),
    );
  });

  it('impede regenerar a mesma planilha no mesmo período (409)', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue({ id: 'dup' });
    const service = makeService(prisma);
    await expect(service.generate('company-a', 'user-1', dto as any)).rejects.toThrow(ConflictException);
    // dedup considera empresa + modelo + data + unidade
    expect(prisma.sheet.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          companyId: 'company-a',
          templateId: TEMPLATE.id,
          status: { not: 'ARCHIVED' },
        }),
      }),
    );
  });

  it('valida período, unidade e responsável obrigatórios', async () => {
    const prisma = prismaFor();
    const service = makeService(prisma);
    await expect(service.generate('company-a', 'u', { ...dto, period: 'mensal' } as any)).rejects.toThrow('não é válido');
    await expect(service.generate('company-a', 'u', { ...dto, unitName: undefined, responsibleName: 'X' } as any)).rejects.toThrow('unidade');
    await expect(service.generate('company-a', 'u', { ...dto, responsibleName: undefined } as any)).rejects.toThrow('responsável');
  });
});

// ===================================================================
// Modos de geração: em branco × preenchida × simulação
// ===================================================================

describe('SheetsService: modos de geração (blank / filled / demo)', () => {
  const dto = { templateId: TEMPLATE.id, referenceDate: '2026-10-16', unitName: 'Cozinha 1', responsibleName: 'Maria' };

  function prismaGenerate(overrides: Record<string, unknown> = {}) {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    prisma.sheet.create.mockImplementation(({ data }: any) => Promise.resolve({ ...data, id: 'sheet-new' }));
    prisma.sheetVersion.create.mockResolvedValue({});
    prisma.auditLog.create.mockResolvedValue({});
    Object.assign(prisma, overrides);
    return prisma;
  }

  it('modo "blank": estrutura completa com datas, mas responsável e medições vazios', async () => {
    const prisma = prismaGenerate();
    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', { ...dto, mode: 'blank' } as any);

    expect(result.demo).toBe(false);
    expect(result.name).not.toContain('SIMULAÇÃO');
    const content = result.content as SheetContent;
    for (const row of content.tables.leituras_tab.rows) {
      expect(row.data).toBe('2026-10-16'); // data do período é estrutura
      expect(row.responsavel ?? null).toBeNull(); // preenchimento manual
      expect(row.temperatura ?? null).toBeNull();
    }
    expect(prisma.sheet.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ demo: false }) }),
    );
  });

  it('modo "filled" (default) preserva o comportamento: responsável preenchido', async () => {
    const prisma = prismaGenerate();
    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', dto as any);

    const content = result.content as SheetContent;
    expect(content.tables.leituras_tab.rows[0].responsavel).toBe('Maria');
    expect(content.tables.leituras_tab.rows[0].temperatura ?? null).toBeNull(); // sem medição inventada
  });

  it('modo "filled" + demo: medições simuladas, nome marcado e demo persistido', async () => {
    const prisma = prismaGenerate();
    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', {
      templateId: 'controle-buffet-frio',
      referenceDate: '2026-10-16',
      unitName: 'Buffet 1',
      responsibleName: 'Maria',
      demo: true,
    } as any);

    expect(result.demo).toBe(true);
    expect(result.name).toContain('[SIMULAÇÃO]');
    const content = result.content as SheetContent;
    const rows = content.tables.alimentos_tab.rows;
    expect(rows).toHaveLength(49);
    const medidas = rows.map((r) => r.temp1_11);
    expect(medidas.filter((v) => v !== null && v !== undefined)).toHaveLength(medidas.length);
    // classificação derivada das medições simuladas (C/NC, nunca vazia)
    const statuses = rows.map((r) => r.status);
    expect(statuses.every((s) => s === 'C' || s === 'NC')).toBe(true);

    expect(prisma.sheet.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ demo: true }) }),
    );
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'CREATE',
          metadata: expect.objectContaining({
            after: expect.objectContaining({ mode: 'filled', demo: true }),
            simulated: expect.any(Number),
          }),
        }),
      }),
    );
  });

  it('demo não bloqueia o documento real (e vice-versa); repetição da MESMA combinação bloqueia', async () => {
    const prisma = prismaGenerate();
    // já existe o documento REAL deste período — a simulação é permitida
    prisma.sheet.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(where.demo === false ? { id: 'real' } : null),
    );
    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', { ...dto, demo: true } as any);
    expect(result.demo).toBe(true);
    expect(prisma.sheet.create).toHaveBeenCalled();

    // e o inverso: simulação existente não bloqueia o real
    prisma.sheet.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(where.demo === true ? { id: 'simulada' } : null),
    );
    prisma.sheet.create.mockClear();
    const real = await service.generate('company-a', 'user-1', dto as any);
    expect(real.demo).toBe(false);
    expect(prisma.sheet.create).toHaveBeenCalled();

    // mas repetir a MESMA combinação (real+real) continua bloqueando
    prisma.sheet.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(where.demo === false ? { id: 'real' } : null),
    );
    await expect(service.generate('company-a', 'user-1', dto as any)).rejects.toThrow(ConflictException);
  });

  it('em branco e preenchida não se bloqueiam (mesmo modelo + mesma data)', async () => {
    const prisma = prismaGenerate();
    // já existe a versão EM BRANCO deste período — a preenchida é permitida
    prisma.sheet.findFirst.mockImplementation(({ where }: any) =>
      Promise.resolve(where.mode === 'blank' && where.demo === false ? { id: 'blank' } : null),
    );
    const service = makeService(prisma);
    const result = await service.generate('company-a', 'user-1', dto as any);
    expect(result.demo).toBe(false);
    expect(prisma.sheet.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ mode: 'filled' }) }),
    );
  });
});

// ===================================================================
// Verificação pré-exportação (estrutura + pendências)
// ===================================================================

describe('SheetsService: verificação pré-exportação', () => {
  it('lista linhas esperadas × existentes e pendências honestas', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    const service = makeService(prisma);

    const result = await service.verify('sheet-1', 'company-a');
    expect(result.ok).toBe(false); // medições pendentes = não completo
    expect(result.tables).toEqual([
      expect.objectContaining({ key: 'leituras_tab', expected: 6, actual: 6, ok: true }),
    ]);
    expect(result.pendingCount).toBeGreaterThan(0);
    const enderecos = result.pending.map((p: any) => p.address);
    expect(enderecos.some((a: string) => a.includes(':temperatura'))).toBe(true);
  });

  it('ok = true somente com linhas completas, sem pendências e progresso 100%', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    // preenche tudo o que é obrigatório — dado do usuário (ou autofill)
    const content = sheet.content as SheetContent;
    content.fields.equipamento = 'Geladeira';
    content.fields.tipo_equipamento = 'Refrigeração';
    for (const row of content.tables.leituras_tab.rows) {
      row.data = '2026-10-16';
      row.hora = '11:00';
      row.temperatura = 3;
      row.status = 'C';
      row.responsavel = 'Maria';
    }
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    const service = makeService(prisma);

    const result = await service.verify('sheet-1', 'company-a');
    expect(result.ok).toBe(true);
    expect(result.pendingCount).toBe(0);
    expect(result.progressPercent).toBeGreaterThanOrEqual(100);
  });

  it('aponta linha faltante quando a estrutura esperada foi reduzida', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    (sheet.content as SheetContent).tables.leituras_tab.rows.splice(0, 2); // só 4 das 6
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    const service = makeService(prisma);

    const result = await service.verify('sheet-1', 'company-a');
    const tabela = result.tables.find((t: any) => t.key === 'leituras_tab');
    expect(tabela).toEqual(expect.objectContaining({ expected: 6, actual: 4, ok: false }));
    expect(result.ok).toBe(false);
  });
});

// ===================================================================
// Isolamento por empresa (IDOR/BOLA)
// ===================================================================

describe('SheetsService: isolamento por empresa (IDOR/BOLA)', () => {
  it('restringe findById ao companyId do token; SUPER_ADMIN sem filtro', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    const service = makeService(prisma);

    await expect(service.findById('sheet-x', 'company-b')).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'sheet-x', companyId: 'company-b' } }));

    await expect(service.findById('sheet-x', null)).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'sheet-x' } }));
  });

  it('updateCells de planilha de outra empresa → 404, sem aplicar nada', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    const service = makeService(prisma);
    await expect(
      service.updateCells('sheet-x', 'company-b', 'u', { updates: [{ address: 'field:equipamento', value: 'X' }] } as any),
    ).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.update).not.toHaveBeenCalled();
  });
});

// ===================================================================
// Edição com validação no servidor
// ===================================================================

describe('SheetsService: edição de células', () => {
  it('valida TODAS as células antes de aplicar qualquer mudança (tudo ou nada)', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    const service = makeService(prisma);

    await expect(
      service.updateCells(sheet.id, 'company-a', 'u', {
        updates: [
          { address: 'cell:leituras_tab:0:temperatura', value: 12 },
          { address: 'cell:leituras_tab:0:peso_liquido', value: 99 }, // coluna inexistente
        ],
      } as any),
    ).rejects.toThrow(BadRequestException);
    // nada foi gravado
    expect(prisma.sheet.update).not.toHaveBeenCalled();
  });

  it('aplica atualização válida e reavalia alertas no servidor', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    const result = await service.updateCells(sheet.id, 'company-a', 'u', {
      updates: [
        { address: 'field:tipo_equipamento', value: 'Geladeira' },
        { address: 'cell:leituras_tab:0:temperatura', value: 12 },
      ],
    } as any);

    const updateCall = prisma.sheet.update.mock.calls[0][0];
    expect(updateCall.data.content.fields.tipo_equipamento).toBe('Geladeira');
    // alerta de limite gerado no servidor (12 > 5)
    expect(updateCall.data.meta.alerts.some((a: any) => /acima do máximo de 5/.test(a.message))).toBe(true);
    expect(result.meta.alerts.length).toBeGreaterThan(0);
  });

  it('deriva Status e Horário ao digitar medição real (nunca inventa sozinho)', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    const result = await service.updateCells(sheet.id, 'company-a', 'u', {
      updates: [
        { address: 'field:tipo_equipamento', value: 'Geladeira' },
        { address: 'cell:leituras_tab:0:temperatura', value: 4 },
      ],
    } as any);

    const row = (result.content as SheetContent).tables.leituras_tab.rows[0];
    expect(row.status).toBe('C');
    expect(row.hora).toMatch(/^\d{2}:\d{2}$/);
    // as demais linhas (sem medição) continuam sem hora/status
    const row1 = (result.content as SheetContent).tables.leituras_tab.rows[1];
    expect(row1.status).toBeNull();
    expect(row1.hora).toBeNull();
  });

  it('deriva NC quando a medição viola o limite e nunca sobrescreve valores existentes', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    // linha 0 já tem status manual 'NA' e hora preenchida → intocadas
    (sheet.content as SheetContent).tables.leituras_tab.rows[0].status = 'NA';
    (sheet.content as SheetContent).tables.leituras_tab.rows[0].hora = '08:00';

    const result = await service.updateCells(sheet.id, 'company-a', 'u', {
      updates: [
        { address: 'field:tipo_equipamento', value: 'Geladeira' },
        { address: 'cell:leituras_tab:0:temperatura', value: 12 },
        { address: 'cell:leituras_tab:1:temperatura', value: 3 },
      ],
    } as any);

    const rows = (result.content as SheetContent).tables.leituras_tab.rows;
    expect(rows[0].status).toBe('NA');
    expect(rows[0].hora).toBe('08:00');
    expect(rows[1].status).toBe('C');
    expect(rows[1].hora).toMatch(/^\d{2}:\d{2}$/);
  });

  it('não deriva nada quando a célula editada não é uma medição com limite', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    const result = await service.updateCells(sheet.id, 'company-a', 'u', {
      updates: [{ address: 'cell:leituras_tab:0:limite', value: 5 }],
    } as any);

    const row = (result.content as SheetContent).tables.leituras_tab.rows[0];
    expect(row.status).toBeNull();
    expect(row.hora).toBeNull();
  });

  it('rejeita edição em planilha encerrada ou arquivada', async () => {
    const prisma = prismaFor();
    const closed = makeSheet({ status: 'CLOSED' });
    prisma.sheet.findFirst.mockResolvedValue(closed);
    const service = makeService(prisma);
    await expect(
      service.updateCells(closed.id, 'company-a', 'u', { updates: [{ address: 'field:equipamento', value: 'X' }] } as any),
    ).rejects.toThrow('encerrada');
  });
});

// ===================================================================
// Versões
// ===================================================================

// ===================================================================
// Exclusão
// ===================================================================

describe('SheetsService: apagar planilha', () => {
  it('apaga em QUALQUER status, com cascata e auditoria DELETE', async () => {
    for (const status of ['OPEN', 'CLOSED', 'ARCHIVED']) {
      const prisma = prismaFor();
      const sheet = makeSheet({ status });
      prisma.sheet.findFirst.mockResolvedValue(sheet);
      prisma.sheet.delete.mockResolvedValue({ id: sheet.id });
      const service = makeService(prisma);

      const result = await service.remove(sheet.id, 'company-a', 'u');

      expect(result).toEqual({ id: sheet.id, deleted: true });
      expect(prisma.sheet.delete).toHaveBeenCalledWith({ where: { id: sheet.id } });
      expect(prisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'DELETE', resource: 'sheets', resourceId: sheet.id,
            metadata: expect.objectContaining({ before: expect.objectContaining({ name: sheet.name }) }),
          }),
        }),
      );
    }
  });

  it('IDOR: planilha de outra empresa → 404, sem apagar', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    const service = makeService(prisma);
    await expect(service.remove('sheet-x', 'company-b', 'u')).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.delete).not.toHaveBeenCalled();
  });
});

describe('SheetsService: salvar e versões', () => {
  it('save incrementa a versão e cria snapshot no histórico', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet({ version: 3 });
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    await service.save(sheet.id, 'company-a', 'u', { changes: 'Preenchimento diário' } as any);

    expect(prisma.sheet.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 4 }) }),
    );
    expect(prisma.sheetVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 4, changes: 'Preenchimento diário' }) }),
    );
  });
});

// ===================================================================
// Compartilhamento
// ===================================================================

describe('SheetsService: compartilhamento (hash, revogação, expiração)', () => {
  it('armazena apenas o hash do token e retorna o token somente na criação', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheetShare.create.mockImplementation(({ data }: any) =>
      Promise.resolve({ id: 'share-1', createdAt: new Date(), revokedAt: null, ...data }),
    );
    const service = makeService(prisma);

    const created = await service.createShare(sheet.id, 'company-a', 'u', { role: 'EDIT' } as any);

    // token retornado: texto claro, 32 caracteres base64url
    expect(created.token).toBeDefined();
    expect(created.token.length).toBeGreaterThanOrEqual(30);

    // armazenado apenas o hash (sha256 do segredo + token) — nunca o token puro
    const createCall = prisma.sheetShare.create.mock.calls[0][0];
    expect(createCall.data.tokenHash).toBe(hash(created.token));
    expect(createCall.data.tokenHash).not.toContain(created.token);
  });

  it('listShares nunca expõe token nem tokenHash', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheetShare.findMany.mockResolvedValue([
      {
        id: 's1', role: 'VIEW', expiresAt: null, revokedAt: null,
        createdAt: new Date(), tokenHash: 'hash-secreto-que-nao-pode-vazar',
      },
    ]);
    const service = makeService(prisma);

    const result = await service.listShares(sheet.id, 'company-a');
    const share = (result as any).data[0];
    expect(share.tokenHash).toBeUndefined();
    expect(share.token).toBeUndefined();
    expect(share.active).toBe(true);
  });

  it('link revogado → NotFound; link expirado → Forbidden', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    prisma.sheet.findFirst.mockResolvedValue(sheet);

    // revogado
    prisma.sheetShare.findFirst.mockResolvedValue({ id: 's1', sheetId: sheet.id, role: 'VIEW', expiresAt: null, revokedAt: new Date() });
    const service = makeService(prisma);
    await expect(service.getSharedSheet('token-revogado')).rejects.toThrow(NotFoundException);

    // expirado
    prisma.sheetShare.findFirst.mockResolvedValue({
      id: 's2', sheetId: sheet.id, role: 'VIEW',
      expiresAt: new Date(Date.now() - 1000), revokedAt: null,
    });
    await expect(service.getSharedSheet('token-expirado')).rejects.toThrow(ForbiddenException);
  });

  it('getSharedSheet consulta o hash e expõe apenas nome e CNPJ da empresa', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet();
    const share = { id: 's1', sheetId: sheet.id, role: 'VIEW' as const, expiresAt: null, revokedAt: null, createdAt: new Date(), createdById: null };
    prisma.sheetShare.findFirst.mockResolvedValue(share);
    prisma.sheet.findUnique.mockResolvedValue(sheet);
    prisma.company.findUnique.mockResolvedValue({ name: 'Cozinha Ltda', cnpj: '123' });
    const service = makeService(prisma);

    const result = await service.getSharedSheet('token-valido');
    expect(prisma.sheetShare.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tokenHash: hash('token-valido'), revokedAt: null } }),
    );
    expect(prisma.company.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ select: { name: true, cnpj: true } }),
    );
    expect((result as any).company).toEqual({ name: 'Cozinha Ltda', cnpj: '123' });
  });

  it('link VIEW não edita; sem responsável exige authorName; encerrada não aceita edição', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet(); // responsável 'Maria' preenchido
    const share = { id: 's1', sheetId: sheet.id, role: 'VIEW' as const, expiresAt: null, revokedAt: null, createdAt: new Date(), createdById: 'user-1' };
    prisma.sheetShare.findFirst.mockResolvedValue(share);
    prisma.sheet.findUnique.mockResolvedValue(sheet);
    const service = makeService(prisma);

    // VIEW → 403
    await expect(
      service.updateSharedCells('tok', { updates: [{ address: 'field:equipamento', value: 'X' }] } as any),
    ).rejects.toThrow(ForbiddenException);

    // EDIT, mas planilha encerrada → 400
    const closed = makeSheet({ status: 'CLOSED' });
    prisma.sheetShare.findFirst.mockResolvedValue({ ...share, role: 'EDIT' });
    prisma.sheet.findUnique.mockResolvedValue(closed);
    await expect(
      service.updateSharedCells('tok', { updates: [{ address: 'field:equipamento', value: 'X' }] } as any),
    ).rejects.toThrow('encerrada');

    // EDIT + aberta, mas sem responsável e sem authorName → 400
    const noResp = makeSheet({ responsibleName: null });
    prisma.sheet.findUnique.mockResolvedValue(noResp);
    await expect(
      service.updateSharedCells('tok', { updates: [{ address: 'field:equipamento', value: 'X' }] } as any),
    ).rejects.toThrow('authorName');
  });

  it('edição via link registra auditoria SHARE_EDIT com o autor', async () => {
    const prisma = prismaFor();
    const sheet = makeSheet({ responsibleName: null });
    const share = { id: 's1', sheetId: sheet.id, role: 'EDIT' as const, expiresAt: null, revokedAt: null, createdAt: new Date(), createdById: 'user-1' };
    prisma.sheetShare.findFirst.mockResolvedValue(share);
    prisma.sheet.findUnique.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    const service = makeService(prisma);

    const result = await service.updateSharedCells('tok', {
      updates: [{ address: 'field:equipamento', value: 'Geladeira 2' }],
      authorName: 'Visitante Ana',
    } as any);

    expect(result.responsibleName).toBe('Visitante Ana');
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'SHARE_EDIT', resourceId: sheet.id, resource: 'sheets' }),
      }),
    );
  });
});

// ===================================================================
// Preenchimento automático (autofill)
// ===================================================================

describe('SheetsService: preenchimento automático', () => {
  const sheetComGeladeira = () => {
    const content = buildSheetContent(TEMPLATE);
    content.fields.tipo_equipamento = 'Geladeira';
    return makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
  };

  it('preenche data, limite e responsável; grava 1× e audita AUTOFILL', async () => {
    const prisma = prismaFor();
    const sheet = sheetComGeladeira();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.autofill(sheet.id, 'company-a', 'user-1');

    // 6 linhas × (data + limite + responsável)
    expect(result.filled).toHaveLength(18);
    expect(prisma.sheet.update).toHaveBeenCalledTimes(1);

    const updateCall = prisma.sheet.update.mock.calls[0][0];
    const content = updateCall.data.content as SheetContent;
    expect(content.tables.leituras_tab.rows[0].data).toBe('2026-10-16');
    expect(content.tables.leituras_tab.rows[0].limite).toBe(5);
    expect(content.tables.leituras_tab.rows[0].responsavel).toBe('Maria');
    expect(content.tables.leituras_tab.rows[0].hora ?? null).toBeNull();
    expect(content.tables.leituras_tab.rows[0].temperatura ?? null).toBeNull();
    // sem nova versão (contrato do PATCH cells)
    expect(updateCall.data.version).toBeUndefined();

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'AUTOFILL', resource: 'sheets', resourceId: sheet.id,
          metadata: expect.objectContaining({ count: 18 }),
        }),
      }),
    );
    // meta avaliado com a data de referência do período
    expect(updateCall.data.meta.evaluatedAt).toBeTruthy();
  });

  it('nada a preencher: retorna filled vazio SEM gravar nem auditar (idempotente)', async () => {
    const prisma = prismaFor();
    const content = buildSheetContent(TEMPLATE);
    content.fields.tipo_equipamento = 'Geladeira';
    for (const row of content.tables.leituras_tab.rows) {
      row.data = '2026-10-16';
      row.limite = 5;
      row.responsavel = 'Maria';
    }
    const sheet = makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
    prisma.sheet.findFirst.mockResolvedValue(sheet);

    const service = makeService(prisma);
    const result = await service.autofill(sheet.id, 'company-a', 'user-1');

    expect(result.filled).toEqual([]);
    expect(prisma.sheet.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('planilha encerrada ou arquivada → 400', async () => {
    const prisma = prismaFor();
    const closed = sheetComGeladeira();
    prisma.sheet.findFirst.mockResolvedValue({ ...closed, status: 'CLOSED' });
    const service = makeService(prisma);
    await expect(service.autofill(closed.id, 'company-a', 'u')).rejects.toThrow('encerrada');

    const archived = sheetComGeladeira();
    prisma.sheet.findFirst.mockResolvedValue({ ...archived, status: 'ARCHIVED' });
    await expect(service.autofill(archived.id, 'company-a', 'u')).rejects.toThrow('arquivada');
    expect(prisma.sheet.update).not.toHaveBeenCalled();
  });

  it('planilha de outra empresa → 404, sem gravar nada', async () => {
    const prisma = prismaFor();
    prisma.sheet.findFirst.mockResolvedValue(null);
    const service = makeService(prisma);
    await expect(service.autofill('sheet-x', 'company-b', 'u')).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('auditoria trunca a lista de endereços em 50', async () => {
    const prisma = prismaFor();
    const content = buildSheetContent(TEMPLATE);
    content.fields.tipo_equipamento = 'Geladeira';
    addRows(content, TEMPLATE, 'leituras_tab', 30); // 36 linhas × 3 = 108 endereços
    const sheet = makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.autofill(sheet.id, 'company-a', 'u');

    expect(result.filled.length).toBeGreaterThan(50);
    const auditCall = prisma.auditLog.create.mock.calls[0][0];
    expect(auditCall.data.metadata.count).toBe(result.filled.length);
    expect(auditCall.data.metadata.addresses).toHaveLength(50);
  });

  it('com medição real conforme, classifica C e relata pendências SEM bloquear', async () => {
    const prisma = prismaFor();
    const content = buildSheetContent(TEMPLATE);
    content.fields.tipo_equipamento = 'Geladeira';
    for (const row of content.tables.leituras_tab.rows) {
      row.data = '2026-10-16';
      row.responsavel = 'Maria';
    }
    content.tables.leituras_tab.rows[0].temperatura = 4;
    const sheet = makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.autofill(sheet.id, 'company-a', 'user-1');

    // 6 limites + 1 status C (derivado da medição real)
    expect(result.filled).toHaveLength(7);
    expect((result.content as SheetContent).tables.leituras_tab.rows[0].status).toBe('C');
    // inventário honesto do que falta: equipamento + 6 horas + 5 temperaturas + 5 status
    expect(result.pending).toHaveLength(17);
    expect(result.skipped).toEqual([]);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'AUTOFILL',
          metadata: expect.objectContaining({ count: 7, pending: 17, skipped: 0 }),
        }),
      }),
    );
  });

  it('medição real violando o limite: classifica NC e preenche orientação de ação corretiva', async () => {
    const prisma = prismaFor();
    const content = buildSheetContent(TEMPLATE);
    content.fields.tipo_equipamento = 'Geladeira';
    for (const row of content.tables.leituras_tab.rows) {
      row.data = '2026-10-16';
      row.responsavel = 'Maria';
    }
    content.tables.leituras_tab.rows[0].temperatura = 12; // > 5 °C
    const sheet = makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.autofill(sheet.id, 'company-a', 'user-1');

    const row0 = (result.content as SheetContent).tables.leituras_tab.rows[0];
    expect(row0.status).toBe('NC');
    // orientação = instrução para o responsável, nunca registro de correção executada
    expect(row0.acao_corretiva).toBe(DEFAULT_CORRECTIVE_GUIDANCE);
    // a temperatura fora do limite NÃO abortou a execução
    expect(result.filled.length).toBeGreaterThan(0);
  });
});

// ===================================================================
// Copiar linha anterior (fill-down)
// ===================================================================

describe('SheetsService: copiar linha anterior (fill-down)', () => {
  const sheetComLinha0 = () => {
    const content = buildSheetContent(TEMPLATE);
    const row0 = content.tables.leituras_tab.rows[0];
    row0.data = '2026-10-16';
    row0.hora = '08:00';
    row0.temperatura = 4;
    row0.status = 'C';
    row0.responsavel = 'Maria';
    return makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
  };

  it('copia os valores reais da linha 0 para as linhas seguintes; grava 1× e audita FILL_DOWN', async () => {
    const prisma = prismaFor();
    const sheet = sheetComLinha0();
    prisma.sheet.findFirst.mockResolvedValue(sheet);
    prisma.sheet.update.mockImplementation(({ data }: any) => Promise.resolve({ ...sheet, ...data }));
    prisma.auditLog.create.mockResolvedValue({});

    const service = makeService(prisma);
    const result = await service.fillDown(sheet.id, 'company-a', 'user-1', { table: 'leituras_tab' });

    // 5 linhas seguintes × 5 colunas preenchidas na linha 0
    expect(result.filled).toHaveLength(25);
    expect(prisma.sheet.update).toHaveBeenCalledTimes(1);

    const updateCall = prisma.sheet.update.mock.calls[0][0];
    const content = updateCall.data.content as SheetContent;
    expect(content.tables.leituras_tab.rows[1].temperatura).toBe(4);
    expect(content.tables.leituras_tab.rows[5].temperatura).toBe(4);
    expect(content.tables.leituras_tab.rows[1].hora).toBe('08:00');
    expect(content.tables.leituras_tab.rows[1].status).toBe('C');
    expect(content.tables.leituras_tab.rows[1].responsavel).toBe('Maria');
    // sem nova versão (contrato do PATCH cells)
    expect(updateCall.data.version).toBeUndefined();

    expect(prisma.auditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'FILL_DOWN', resource: 'sheets', resourceId: sheet.id,
          metadata: expect.objectContaining({ table: 'leituras_tab', count: 25 }),
        }),
      }),
    );
  });

  it('nada a copiar (menos de 2 linhas): retorna filled vazio SEM gravar nem auditar', async () => {
    const prisma = prismaFor();
    const content = buildSheetContent(TEMPLATE);
    content.tables.leituras_tab.rows = [content.tables.leituras_tab.rows[0]];
    const sheet = makeSheet({ content: evaluateSheet(TEMPLATE, content, { referenceDate: new Date(2026, 9, 16) }).content });
    prisma.sheet.findFirst.mockResolvedValue(sheet);

    const service = makeService(prisma);
    const result = await service.fillDown(sheet.id, 'company-a', 'user-1', { table: 'leituras_tab' });

    expect(result.filled).toEqual([]);
    expect(prisma.sheet.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('planilha encerrada → 400; planilha de outra empresa → 404', async () => {
    const prisma = prismaFor();
    const closed = sheetComLinha0();
    prisma.sheet.findFirst.mockResolvedValue({ ...closed, status: 'CLOSED' });
    const service = makeService(prisma);
    await expect(service.fillDown(closed.id, 'company-a', 'u', { table: 'leituras_tab' })).rejects.toThrow('encerrada');

    prisma.sheet.findFirst.mockResolvedValue(null);
    await expect(service.fillDown('sheet-x', 'company-b', 'u', { table: 'leituras_tab' })).rejects.toThrow(NotFoundException);
    expect(prisma.sheet.update).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
