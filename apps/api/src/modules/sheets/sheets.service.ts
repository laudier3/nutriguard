import {
  Injectable, Logger, NotFoundException, BadRequestException,
  ConflictException, ForbiddenException, Optional,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import {
  SheetTemplate, SheetContent, SheetMeta, SHEET_CATEGORIES, parseCellAddress,
} from './sheets.types';
import {
  buildSheetContent, evaluateSheet, validateCellUpdate,
  validateAddRows, addRows, validateRemoveRow, removeRow,
  cloneContent, parseLocalDate, computeAutofill, computeFillDown,
  computeClassification, computePending, applyAutofillEntries,
  computeDemoFill, findTable, hasLimitConfig, deriveConformityStatus,
  formatLocalTimeIso, DEFAULT_CORRECTIVE_GUIDANCE,
} from './sheet-engine';
import { getTemplate, SHEET_TEMPLATES } from './templates';
import {
  GenerateSheetDto, UpdateCellsDto, SaveSheetDto, UpdateSheetMetaDto,
  DuplicateSheetDto, AddRowsDto, RemoveRowDto, FillDownDto, ShareSheetDto,
  SharedUpdateCellsDto, RestoreVersionDto,
} from './dto/sheet.dto';
import { SheetExportService, SheetExportContext } from './sheet-export.service';
import { UploadService } from '../upload/upload.service';

// ===================================================================
// Serviço de Planilhas Inteligentes.
//
// Isolamento multi-empresa: toda consulta é escopada por companyId
// (vindo do JWT). companyId nulo = SUPER_ADMIN, que acessa tudo.
// Toda mutação relevante gera registro de auditoria (AuditLog).
// ===================================================================

type SheetRecord = {
  id: string;
  companyId: string;
  clientId: string | null;
  templateId: string;
  templateVersion: number;
  category: string;
  name: string;
  referenceDate: Date;
  referenceEndAt: Date | null;
  period: string | null;
  unitName: string | null;
  responsibleName: string | null;
  verifiedByName: string | null;
  content: unknown;
  meta: unknown;
  status: string;
  version: number;
  demo: boolean;
  mode: string;
  lockedAt: Date | null;
  closedAt: Date | null;
};

type SheetShareRecord = {
  id: string;
  sheetId: string;
  role: string;
  expiresAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  createdById: string | null;
};

const SHARE_TOKEN_SECRET = process.env.SHEET_SHARE_SECRET || 'nutriguard-share';

function hashToken(token: string): string {
  return createHash('sha256').update(`${SHARE_TOKEN_SECRET}:${token}`).digest('hex');
}

@Injectable()
export class SheetsService {
  private readonly logger = new Logger(SheetsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly exportService: SheetExportService,
    @Optional() private readonly uploadService?: UploadService,
  ) {}

  // ===================================================================
  // Catálogo de modelos
  // ===================================================================

  getCatalog() {
    return {
      categories: SHEET_CATEGORIES,
      templates: SHEET_TEMPLATES.map((t) => ({
        id: t.id,
        name: t.name,
        description: t.description,
        category: t.category,
        version: t.version,
        updatedAt: t.updatedAt,
        periods: t.periods,
        unitRequired: t.unitRequired,
        responsibleRequired: t.responsibleRequired,
        legalRefs: t.legalRefs,
        instructions: t.instructions,
      })),
    };
  }

  getTemplateDetail(id: string): SheetTemplate {
    const template = getTemplate(id);
    if (!template) throw new NotFoundException(`Modelo de planilha "${id}" não encontrado.`);
    return template;
  }

  // ===================================================================
  // Listagem + indicadores
  // ===================================================================

  async findAll(companyId: string | null, query: {
    search?: string;
    category?: string;
    status?: string;
    templateId?: string;
    clientId?: string;
    referenceFrom?: string;
    referenceTo?: string;
    page?: number;
    limit?: number;
  }) {
    const {
      search, category, status, templateId, clientId,
      referenceFrom, referenceTo, page = 1, limit = 20,
    } = query;

    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (category) where.category = category;
    if (status) where.status = status;
    if (templateId) where.templateId = templateId;
    if (clientId) where.clientId = clientId;
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { responsibleName: { contains: search, mode: 'insensitive' } },
        { unitName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (referenceFrom || referenceTo) {
      where.referenceDate = {};
      if (referenceFrom) where.referenceDate.gte = new Date(referenceFrom);
      if (referenceTo) where.referenceDate.lte = new Date(referenceTo);
    }

    const [total, items] = await Promise.all([
      this.prisma.sheet.count({ where }),
      this.prisma.sheet.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true, name: true, templateId: true, templateVersion: true,
          category: true, status: true, version: true,
          referenceDate: true, referenceEndAt: true, period: true,
          unitName: true, responsibleName: true, verifiedByName: true,
          meta: true, createdAt: true, updatedAt: true,
        },
      }),
    ]);

    const summary = await this.computeSummary(companyId);

    return {
      data: items,
      meta: {
        total, page, limit, totalPages: Math.ceil(total / limit) || 1,
        summary,
      },
    };
  }

  /**
   * Indicadores da empresa: pendentes, preenchidas e não conformidades,
   * calculados a partir do meta persistido na última avaliação.
   */
  private async computeSummary(companyId: string | null) {
    const where: any = companyId ? { companyId } : {};
    const sheets = await this.prisma.sheet.findMany({
      where: { ...where, status: { not: 'ARCHIVED' } },
      select: { status: true, meta: true },
      take: 5000,
    });

    let pending = 0;
    let filled = 0;
    let nonConformities = 0;
    let open = 0;
    let closed = 0;
    let withAlerts = 0;

    for (const sheet of sheets) {
      const meta = (sheet.meta ?? {}) as Partial<SheetMeta>;
      if (sheet.status === 'OPEN') open++;
      if (sheet.status === 'CLOSED') closed++;
      if ((meta.progressPercent ?? 0) >= 100) filled++;
      else pending++;
      nonConformities += meta.nonConformityCount ?? 0;
      if ((meta.alerts?.length ?? 0) > 0) withAlerts++;
    }

    return { total: sheets.length, open, closed, pending, filled, nonConformities, withAlerts };
  }

  // ===================================================================
  // Geração (um clique)
  // ===================================================================

  async generate(companyId: string | null, userId: string, dto: GenerateSheetDto) {
    const template = this.getTemplateDetail(dto.templateId);

    // Modo "filled" (default) preserva o comportamento histórico; "blank"
    // gera a estrutura completa com os campos de medição vazios.
    const mode = dto.mode ?? 'filled';
    const demo = mode !== 'blank' && dto.demo === true;

    if (dto.period && !template.periods.includes(dto.period as any)) {
      throw new BadRequestException(
        `O período "${dto.period}" não é válido para o modelo "${template.name}".`,
      );
    }
    if (template.unitRequired && !dto.clientId && !dto.unitName) {
      throw new BadRequestException('Este modelo exige a unidade (cliente ou nome da unidade).');
    }
    // Em branco, o responsável fica para preenchimento posterior ("A PREENCHER")
    if (mode === 'filled' && template.responsibleRequired && !dto.responsibleName) {
      throw new BadRequestException('Este modelo exige o responsável pelo preenchimento.');
    }

    // SUPER_ADMIN sem empresa: associa à primeira empresa (padrão do projeto)
    let targetCompanyId = companyId;
    if (!targetCompanyId) {
      const first = await this.prisma.company.findFirst({ orderBy: { createdAt: 'asc' }, select: { id: true } });
      if (!first) throw new BadRequestException('Nenhuma empresa cadastrada no sistema.');
      targetCompanyId = first.id;
    }

    // Valida cliente pertencente à empresa (evita vazamento entre empresas)
    let clientForUnit: { id: string; name: string } | null = null;
    if (dto.clientId) {
      clientForUnit = await this.prisma.client.findFirst({
        where: { id: dto.clientId, companyId: targetCompanyId },
        select: { id: true, name: true },
      });
      if (!clientForUnit) throw new BadRequestException('Cliente/unidade não encontrado para esta empresa.');
    }

    const referenceDate = parseLocalDate(dto.referenceDate) ?? new Date(dto.referenceDate);
    if (Number.isNaN(referenceDate.getTime())) {
      throw new BadRequestException('Data de referência inválida.');
    }
    const referenceEndAt = dto.referenceEndAt
      ? parseLocalDate(dto.referenceEndAt) ?? new Date(dto.referenceEndAt)
      : null;

    // Proteção contra duplicidade na regeneração (empresa + modelo + período
    // + unidade + modo + demo). Um documento simulado não bloqueia o real,
    // e uma planilha em branco não bloqueia a preenchida.
    const existing = await this.prisma.sheet.findFirst({
      where: {
        companyId: targetCompanyId,
        templateId: dto.templateId,
        referenceDate,
        clientId: dto.clientId ?? null,
        demo,
        mode,
        status: { not: 'ARCHIVED' },
      },
    });
    if (existing) {
      throw new ConflictException(
        `Já existe uma planilha${demo ? ' simulada' : ''} deste modelo para esta data${dto.clientId ? ' e unidade' : ''} (id ${existing.id}). Use "Duplicar" para um novo período.`,
      );
    }

    // Geração já preenchida: data do período (inclusive final), responsável
    // e limites legais deriváveis entram preenchidos; medições continuam
    // vazias (exigem dado real). No modo "blank" nem o responsável é
    // preenchido nas células. A planilha nasce OPEN e totalmente editável.
    const baseContent = buildSheetContent(template);
    const initial = applyAutofillEntries(
      template,
      baseContent,
      computeAutofill(template, baseContent, {
        referenceDate,
        referenceEndAt: referenceEndAt ?? undefined,
        responsibleName: mode === 'filled' ? dto.responsibleName ?? undefined : undefined,
      }),
    );
    let content = initial.content;

    // Simulação: medições de exemplo determinísticas (mesmo seed = mesmos
    // valores) e classificação C/NC derivada delas. O sistema nunca inventa
    // medições fora do modo demo.
    let simulated = 0;
    if (demo) {
      const demoApplied = applyAutofillEntries(
        template,
        content,
        computeDemoFill(template, content, { referenceDate, referenceEndAt: referenceEndAt ?? undefined }),
      );
      content = demoApplied.content;
      simulated = demoApplied.applied.length;
      content = applyAutofillEntries(
        template,
        content,
        computeClassification(template, content),
      ).content;
    }

    const evaluated = evaluateSheet(template, content, { referenceDate });

    const period = dto.period ?? 'custom';
    const sheet = await this.prisma.sheet.create({
      data: {
        companyId: targetCompanyId,
        clientId: dto.clientId ?? null,
        templateId: template.id,
        templateVersion: template.version,
        category: template.category,
        name: `${demo ? '[SIMULAÇÃO] ' : ''}${template.name} — ${formatRefDate(referenceDate)}`,
        referenceDate,
        referenceEndAt,
        period,
        // Item 20: unidade selecionada precisa aparecer na planilha — deriva
        // o nome do cliente quando o usuário escolheu a unidade pela lista.
        unitName: dto.unitName ?? clientForUnit?.name ?? null,
        responsibleName: dto.responsibleName ?? null,
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        status: 'OPEN',
        version: 1,
        demo,
        mode,
        createdById: userId,
      },
    });

    // Snapshot da versão 1 (geração)
    await this.prisma.sheetVersion.create({
      data: {
        sheetId: sheet.id,
        version: 1,
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        changes: 'Geração inicial',
        createdById: userId,
      },
    });

    await this.audit(userId, targetCompanyId, 'CREATE', sheet.id, {
      after: { templateId: template.id, referenceDate: dto.referenceDate, mode, demo },
      autofilled: initial.applied.length,
      simulated,
    });

    this.logger.log(`Planilha ${sheet.id} gerada (${template.id}, ${mode}${demo ? ', demo' : ''}) para empresa ${targetCompanyId}`);
    return this.present(sheet, template, evaluated.content, evaluated.meta);
  }

  // ===================================================================
  // Verificação pré-exportação (estrutura esperada + pendências honestas)
  // ===================================================================

  /**
   * Confere a estrutura esperada (linhas por tabela), o inventário de
   * células pendentes e o percentual preenchido. NUNCA bloqueia a
   * exportação — informa o que falta para a decisão do usuário.
   */
  async verify(id: string, companyId: string | null) {
    const sheet = await this.loadSheet(id, companyId);
    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(sheet.content), {
      referenceDate: sheet.referenceDate,
    });
    const pending = computePending(template, evaluated.content);

    const tables = template.sections
      .flatMap((section) => section.tables ?? [])
      .map((table) => {
        const expected = Math.max(table.initialRows ?? 0, table.initialRowValues?.length ?? 0);
        const actual = evaluated.content.tables[table.key]?.rows.length ?? 0;
        return {
          key: table.key,
          title: table.title,
          expected,
          actual,
          ok: actual >= expected,
        };
      });

    const ok =
      tables.every((t) => t.ok) &&
      pending.length === 0 &&
      evaluated.meta.progressPercent >= 100;

    return {
      id: sheet.id,
      ok,
      tables,
      pendingCount: pending.length,
      pending,
      progressPercent: evaluated.meta.progressPercent,
    };
  }

  // ===================================================================
  // Detalhe
  // ===================================================================

  async findById(id: string, companyId: string | null) {
    const sheet = await this.loadSheet(id, companyId);
    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(sheet.content));
    return this.present(sheet, template, evaluated.content, evaluated.meta);
  }

  // ===================================================================
  // Edição de células (validação no servidor)
  // ===================================================================

  async updateCells(id: string, companyId: string | null, userId: string, dto: UpdateCellsDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const result = await this.applyUpdates(sheet, dto.updates, undefined);
    await this.audit(userId, sheet.companyId, 'UPDATE_CELLS', sheet.id, {
      count: dto.updates.length,
      addresses: dto.updates.map((u) => u.address).slice(0, 50),
    });
    return result;
  }

  // ===================================================================
  // Preenchimento automático (um clique)
  // ===================================================================

  /**
   * Preenche células vazias com dados derivados do período (data) e do
   * responsável, com limites legais fixos quando o modelo os declara, e
   * classifica (C/NC) linhas que já têm medição real — com orientação de
   * ação corretiva quando deriva NC. NUNCA aborta: entradas inválidas são
   * ignoradas e relatadas; o que falta fica listado em `pending`.
   * Nunca sobrescreve células preenchidas nem inventa medições.
   */
  async autofill(id: string, companyId: string | null, userId: string) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    const content = this.toContent(sheet.content);

    const entries = [
      ...computeAutofill(template, content, {
        referenceDate: sheet.referenceDate,
        responsibleName: sheet.responsibleName ?? undefined,
      }),
      ...computeClassification(template, content),
    ];

    const { content: next, applied, skipped } = applyAutofillEntries(template, content, entries);

    // Avalia com a data de referência (alertas comparam com o período).
    const evaluated = evaluateSheet(template, next, { referenceDate: sheet.referenceDate });
    // Inventário honesto do que ainda falta (nunca vira conformidade fictícia).
    const pending = computePending(template, evaluated.content);

    // Nada aplicado: não grava nem audita (idempotente).
    if (applied.length === 0) {
      return {
        id: sheet.id,
        content: evaluated.content,
        meta: evaluated.meta,
        filled: [],
        skipped,
        pending,
      };
    }

    await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        content: evaluated.content as any,
        meta: evaluated.meta as any,
      },
    });
    await this.audit(userId, sheet.companyId, 'AUTOFILL', sheet.id, {
      count: applied.length,
      skipped: skipped.length,
      pending: pending.length,
      addresses: applied.map((u) => u.address).slice(0, 50),
    });

    return {
      id: sheet.id,
      content: evaluated.content,
      meta: evaluated.meta,
      filled: applied,
      skipped,
      pending,
    };
  }

  /**
   * Copia valores da linha anterior (fill-down): o usuário digita uma
   * medição real na primeira linha e o botão propaga ESSES valores para
   * as células vazias das linhas seguintes. O usuário é o autor de cada
   * valor copiado — o sistema nunca inventa medições.
   */
  async fillDown(id: string, companyId: string | null, userId: string, dto: FillDownDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    if (!findTable(template, dto.table)) {
      throw new BadRequestException(`Tabela "${dto.table}" não existe neste modelo`);
    }
    const content = this.toContent(sheet.content);

    const entries = computeFillDown(template, dto.table, content);

    // Nada a copiar: não grava nem audita (idempotente).
    if (entries.length === 0) {
      const evaluated = evaluateSheet(template, content, { referenceDate: sheet.referenceDate });
      return { id: sheet.id, content: evaluated.content, meta: evaluated.meta, filled: [], skipped: [] };
    }

    const { content: next, applied, skipped } = applyAutofillEntries(template, content, entries);

    // Avalia com a data de referência (alertas comparam com o período).
    const evaluated = evaluateSheet(template, next, { referenceDate: sheet.referenceDate });

    await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        content: evaluated.content as any,
        meta: evaluated.meta as any,
      },
    });
    await this.audit(userId, sheet.companyId, 'FILL_DOWN', sheet.id, {
      table: dto.table,
      count: applied.length,
      skipped: skipped.length,
      addresses: applied.map((u) => u.address).slice(0, 50),
    });

    return {
      id: sheet.id,
      content: evaluated.content,
      meta: evaluated.meta,
      filled: applied,
      skipped,
    };
  }

  /**
   * Aplica atualizações de células com validação completa no servidor.
   * Compartilhado entre a edição autenticada e a edição via link.
   */
  private async applyUpdates(
    sheet: SheetRecord,
    updates: { address: string; value: unknown }[],
    shareContext: { authorName?: string } | undefined,
  ) {
    const template = this.getTemplateDetail(sheet.templateId);
    const content = this.toContent(sheet.content);

    // 1) Valida TODAS as células antes de aplicar qualquer mudança
    const normalized: { address: string; value: unknown }[] = [];
    for (const update of updates) {
      const result = validateCellUpdate(template, content, update.address, update.value as any);
      if (result.error) {
        throw new BadRequestException(`Célula "${update.address}": ${result.error}`);
      }
      normalized.push({ address: update.address, value: result.value });
    }

    // 2) Aplica
    const parsedAddresses = normalized.map((u) => ({
      address: u.address,
      parsed: u.address.startsWith('field:')
        ? { kind: 'field' as const, key: u.address.slice(6) }
        : parseCell(u.address)!,
    }));

    const next = cloneContent(content);
    for (const update of normalized) {
      const addr = parsedAddresses.find((p) => p.address === update.address)!;
      if (addr.parsed.kind === 'field') {
        next.fields[addr.parsed.key] = update.value as any;
      } else {
        next.tables[addr.parsed.table].rows[addr.parsed.row][addr.parsed.col] = update.value as any;
      }
    }

    // 2.1) Derivações honestas: ao digitar uma medição real, preenche
    //      Status (C/NC contra o limite legal) e Horário (hora atual) nas
    //      linhas tocadas — somente em células vazias, nunca sobrescreve.
    const stampTime = formatLocalTimeIso(new Date());
    const touched = new Set<string>();
    for (const update of normalized) {
      const addr = parsedAddresses.find((p) => p.address === update.address)!;
      const parsed = addr.parsed;
      if (parsed.kind !== 'cell') continue;
      const table = findTable(template, parsed.table);
      const column = table?.columns.find((c) => c.key === parsed.col);
      if (
        !column ||
        (column.type !== 'number' && column.type !== 'integer') ||
        !hasLimitConfig(column)
      ) {
        continue;
      }
      touched.add(`${parsed.table}:${parsed.row}`);
    }
    for (const key of touched) {
      const [tableKey, rowStr] = key.split(':');
      const rowIndex = Number(rowStr);
      const table = findTable(template, tableKey);
      const data = table ? next.tables[tableKey] : undefined;
      if (!table || !data || rowIndex < 0 || rowIndex >= data.rows.length) continue;
      const row = data.rows[rowIndex];

      const statusColumn = table.columns.find(
        (c) => c.options && c.options.includes('C') && c.options.includes('NC'),
      );
      let derivedStatus: 'C' | 'NC' | null = null;
      if (
        statusColumn &&
        (row[statusColumn.key] === null || row[statusColumn.key] === undefined || row[statusColumn.key] === '')
      ) {
        const derived = deriveConformityStatus(template, tableKey, rowIndex, next);
        if (derived) {
          row[statusColumn.key] = derived;
          derivedStatus = derived;
        }
      }

      // NC derivada → orientação de ação corretiva (instrução, nunca
      // registro de correção executada), somente em célula vazia.
      if (derivedStatus === 'NC') {
        const guidanceCol = table.columns.find(
          (c) => c.key === 'acao_corretiva' && c.type === 'text' && !c.readonly,
        );
        if (
          guidanceCol &&
          (row[guidanceCol.key] === null || row[guidanceCol.key] === undefined || row[guidanceCol.key] === '')
        ) {
          row[guidanceCol.key] = DEFAULT_CORRECTIVE_GUIDANCE;
        }
      }

      const timeColumn = table.columns.find((c) => c.key === 'hora' && c.type === 'time');
      if (
        timeColumn &&
        stampTime &&
        (row[timeColumn.key] === null || row[timeColumn.key] === undefined || row[timeColumn.key] === '')
      ) {
        row[timeColumn.key] = stampTime;
      }
    }

    // 3) Identifica autor em edições via link
    let responsibleName = sheet.responsibleName;
    if (shareContext) {
      if (!responsibleName) {
        if (!shareContext.authorName) {
          throw new BadRequestException(
            'Informe o nome do autor (authorName) para editar por link compartilhado.',
          );
        }
        responsibleName = shareContext.authorName;
      }
    }

    const evaluated = evaluateSheet(template, next);

    await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        ...(responsibleName !== sheet.responsibleName ? { responsibleName } : {}),
      },
    });

    return {
      id: sheet.id,
      content: evaluated.content,
      meta: evaluated.meta,
      responsibleName,
    };
  }

  // ===================================================================
  // Salvar (nova versão no histórico)
  // ===================================================================

  async save(id: string, companyId: string | null, userId: string, dto: SaveSheetDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(sheet.content));

    const nextVersion = sheet.version + 1;
    const updated = await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        version: nextVersion,
      },
    });

    await this.prisma.sheetVersion.create({
      data: {
        sheetId: sheet.id,
        version: nextVersion,
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        changes: dto.changes ?? 'Salvamento',
        createdById: userId,
      },
    });

    await this.audit(userId, sheet.companyId, 'SAVE_VERSION', sheet.id, { version: nextVersion });
    return this.present(updated, template, evaluated.content, evaluated.meta);
  }

  // ===================================================================
  // Linhas
  // ===================================================================

  async addRows(id: string, companyId: string | null, userId: string, dto: AddRowsDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    const content = this.toContent(sheet.content);

    const check = validateAddRows(template, dto.table, dto.count ?? 1);
    if (check.error) throw new BadRequestException(check.error);

    addRows(content, template, dto.table, dto.count ?? 1);
    const evaluated = evaluateSheet(template, content);

    await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: { content: evaluated.content as any, meta: evaluated.meta as any },
    });
    await this.audit(userId, sheet.companyId, 'ADD_ROWS', sheet.id, { table: dto.table, count: dto.count ?? 1 });
    return { id: sheet.id, content: evaluated.content, meta: evaluated.meta };
  }

  async removeRow(id: string, companyId: string | null, userId: string, dto: RemoveRowDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    const content = this.toContent(sheet.content);

    const check = validateRemoveRow(template, content, dto.table, dto.rowIndex);
    if (check.error) throw new BadRequestException(check.error);

    removeRow(content, dto.table, dto.rowIndex);
    const evaluated = evaluateSheet(template, content);

    await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: { content: evaluated.content as any, meta: evaluated.meta as any },
    });
    await this.audit(userId, sheet.companyId, 'REMOVE_ROW', sheet.id, { table: dto.table, rowIndex: dto.rowIndex });
    return { id: sheet.id, content: evaluated.content, meta: evaluated.meta };
  }

  // ===================================================================
  // Metadados
  // ===================================================================

  async updateMeta(id: string, companyId: string | null, userId: string, dto: UpdateSheetMetaDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);

    const data: any = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.unitName !== undefined) data.unitName = dto.unitName;
    if (dto.responsibleName !== undefined) data.responsibleName = dto.responsibleName;
    if (dto.verifiedByName !== undefined) data.verifiedByName = dto.verifiedByName;
    if (dto.period !== undefined) data.period = dto.period;

    if (dto.referenceDate !== undefined) {
      const template = this.getTemplateDetail(sheet.templateId);
      const referenceDate = parseLocalDate(dto.referenceDate) ?? new Date(dto.referenceDate);
      if (Number.isNaN(referenceDate.getTime())) {
        throw new BadRequestException('Data de referência inválida.');
      }
      // Re-checa duplicidade ao mudar a data
      const dup = await this.prisma.sheet.findFirst({
        where: {
          companyId: sheet.companyId,
          templateId: sheet.templateId,
          referenceDate,
          clientId: sheet.clientId,
          status: { not: 'ARCHIVED' },
          id: { not: sheet.id },
        },
      });
      if (dup) {
        throw new ConflictException('Já existe outra planilha deste modelo para a nova data.');
      }
      data.referenceDate = referenceDate;
      if (template.periods.includes(dto.period as any) === false && dto.period) {
        throw new BadRequestException(`O período "${dto.period}" não é válido para o modelo.`);
      }
    }
    if (dto.referenceEndAt !== undefined) data.referenceEndAt = parseLocalDate(dto.referenceEndAt) ?? new Date(dto.referenceEndAt);

    const updated = await this.prisma.sheet.update({ where: { id: sheet.id }, data });
    await this.audit(userId, sheet.companyId, 'UPDATE_META', sheet.id, { fields: Object.keys(data) });
    return this.present(updated, this.getTemplateDetail(sheet.templateId), this.toContent(updated.content), (updated.meta ?? {}) as unknown as SheetMeta);
  }

  // ===================================================================
  // Ciclo de vida
  // ===================================================================

  async close(id: string, companyId: string | null, userId: string) {
    const sheet = await this.loadSheet(id, companyId);
    if (sheet.status === 'CLOSED') throw new BadRequestException('A planilha já está encerrada.');
    this.ensureOpen(sheet);
    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(sheet.content));

    const nextVersion = sheet.version + 1;
    const updated = await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        lockedAt: new Date(),
        version: nextVersion,
        content: evaluated.content as any,
        meta: evaluated.meta as any,
      },
    });
    await this.prisma.sheetVersion.create({
      data: {
        sheetId: sheet.id, version: nextVersion,
        content: evaluated.content as any, meta: evaluated.meta as any,
        changes: 'Encerramento da planilha',
        createdById: userId,
      },
    });
    await this.audit(userId, sheet.companyId, 'CLOSE', sheet.id, {});
    return this.present(updated, template, evaluated.content, evaluated.meta);
  }

  async reopen(id: string, companyId: string | null, userId: string) {
    const sheet = await this.loadSheet(id, companyId);
    if (sheet.status !== 'CLOSED') {
      throw new BadRequestException('Somente planilhas encerradas podem ser reabertas.');
    }
    const updated = await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: { status: 'OPEN', closedAt: null, lockedAt: null },
    });
    await this.audit(userId, sheet.companyId, 'REOPEN', sheet.id, {});
    return this.present(updated, this.getTemplateDetail(sheet.templateId), this.toContent(updated.content), (updated.meta ?? {}) as unknown as SheetMeta);
  }

  async archive(id: string, companyId: string | null, userId: string) {
    const sheet = await this.loadSheet(id, companyId);
    if (sheet.status === 'ARCHIVED') throw new BadRequestException('A planilha já está arquivada.');
    const updated = await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: { status: 'ARCHIVED', lockedAt: new Date() },
    });
    await this.audit(userId, sheet.companyId, 'ARCHIVE', sheet.id, {});
    return this.present(updated, this.getTemplateDetail(sheet.templateId), this.toContent(updated.content), (updated.meta ?? {}) as unknown as SheetMeta);
  }

  /**
   * Apaga definitivamente uma planilha em qualquer status (decisão do
   * usuário). Versões e links compartilhados caem em cascata; a auditoria
   * da exclusão permanece no histórico.
   */
  async remove(id: string, companyId: string | null, userId: string) {
    const sheet = await this.loadSheet(id, companyId);
    const snapshot = {
      name: sheet.name,
      templateId: sheet.templateId,
      referenceDate: sheet.referenceDate,
      status: sheet.status,
    };
    await this.prisma.sheet.delete({ where: { id: sheet.id } });
    await this.audit(userId, sheet.companyId, 'DELETE', sheet.id, { before: snapshot });
    this.logger.log(`Planilha ${sheet.id} apagada (empresa ${sheet.companyId})`);
    return { id: sheet.id, deleted: true };
  }

  // ===================================================================
  // Duplicação
  // ===================================================================

  async duplicate(id: string, companyId: string | null, userId: string, dto: DuplicateSheetDto) {
    const sheet = await this.loadSheet(id, companyId);
    const template = this.getTemplateDetail(sheet.templateId);
    const referenceDate = parseLocalDate(dto.referenceDate) ?? new Date(dto.referenceDate);
    if (Number.isNaN(referenceDate.getTime())) {
      throw new BadRequestException('Data de referência inválida.');
    }

    const dup = await this.prisma.sheet.findFirst({
      where: {
        companyId: sheet.companyId,
        templateId: sheet.templateId,
        referenceDate,
        clientId: sheet.clientId,
        mode: sheet.mode,
        demo: sheet.demo,
        status: { not: 'ARCHIVED' },
      },
    });
    if (dup) {
      throw new ConflictException('Já existe uma planilha deste modelo para a nova data.');
    }

    // Copia o conteúdo preservando apenas dados digitados; células
    // calculadas são recalculadas na avaliação.
    const content = cloneContent(this.toContent(sheet.content));
    const evaluated = evaluateSheet(template, content, { referenceDate });

    const created = await this.prisma.sheet.create({
      data: {
        companyId: sheet.companyId,
        clientId: sheet.clientId,
        templateId: sheet.templateId,
        templateVersion: template.version,
        category: sheet.category,
        name: `${template.name} — ${formatRefDate(referenceDate)}`,
        referenceDate,
        referenceEndAt: dto.referenceEndAt ? parseLocalDate(dto.referenceEndAt) ?? new Date(dto.referenceEndAt) : null,
        period: dto.period ?? sheet.period ?? 'custom',
        unitName: sheet.unitName,
        responsibleName: sheet.responsibleName,
        verifiedByName: sheet.verifiedByName,
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        status: 'OPEN',
        version: 1,
        demo: sheet.demo,
        mode: sheet.mode,
        createdById: userId,
      },
    });
    await this.prisma.sheetVersion.create({
      data: {
        sheetId: created.id, version: 1,
        content: evaluated.content as any, meta: evaluated.meta as any,
        changes: `Duplicada da planilha ${sheet.id}`,
        createdById: userId,
      },
    });
    await this.audit(userId, sheet.companyId, 'DUPLICATE', created.id, { from: sheet.id });
    return this.present(created, template, evaluated.content, evaluated.meta);
  }

  // ===================================================================
  // Versões
  // ===================================================================

  async listVersions(id: string, companyId: string | null) {
    const sheet = await this.loadSheet(id, companyId);
    const versions = await this.prisma.sheetVersion.findMany({
      where: { sheetId: sheet.id },
      orderBy: { version: 'desc' },
      select: {
        version: true, changes: true, createdAt: true,
        createdById: true, meta: true,
      },
    });
    return { data: versions, meta: { total: versions.length } };
  }

  async getVersion(id: string, companyId: string | null, version: number) {
    const sheet = await this.loadSheet(id, companyId);
    const snapshot = await this.prisma.sheetVersion.findFirst({
      where: { sheetId: sheet.id, version },
    });
    if (!snapshot) throw new NotFoundException(`Versão ${version} não encontrada.`);
    const template = this.getTemplateDetail(sheet.templateId);
    return {
      sheetId: sheet.id,
      version: snapshot.version,
      changes: snapshot.changes,
      createdAt: snapshot.createdAt,
      content: snapshot.content,
      meta: snapshot.meta,
      template,
    };
  }

  async restoreVersion(id: string, companyId: string | null, userId: string, dto: RestoreVersionDto) {
    const sheet = await this.loadSheet(id, companyId);
    this.ensureOpen(sheet);
    const snapshot = await this.prisma.sheetVersion.findFirst({
      where: { sheetId: sheet.id, version: dto.version },
    });
    if (!snapshot) throw new NotFoundException(`Versão ${dto.version} não encontrada.`);

    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(snapshot.content));
    const nextVersion = sheet.version + 1;

    const updated = await this.prisma.sheet.update({
      where: { id: sheet.id },
      data: {
        content: evaluated.content as any,
        meta: evaluated.meta as any,
        version: nextVersion,
      },
    });
    await this.prisma.sheetVersion.create({
      data: {
        sheetId: sheet.id, version: nextVersion,
        content: evaluated.content as any, meta: evaluated.meta as any,
        changes: `Restauração da versão ${dto.version}`,
        createdById: userId,
      },
    });
    await this.audit(userId, sheet.companyId, 'RESTORE_VERSION', sheet.id, { from: dto.version, to: nextVersion });
    return this.present(updated, template, evaluated.content, evaluated.meta);
  }

  // ===================================================================
  // Compartilhamento
  // ===================================================================

  async createShare(id: string, companyId: string | null, userId: string, dto: ShareSheetDto) {
    const sheet = await this.loadSheet(id, companyId);
    const token = randomBytes(24).toString('base64url');
    const share = await this.prisma.sheetShare.create({
      data: {
        sheetId: sheet.id,
        tokenHash: hashToken(token),
        role: dto.role,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdById: userId,
      },
    });
    await this.audit(userId, sheet.companyId, 'SHARE_CREATE', sheet.id, {
      shareId: share.id, role: dto.role,
    });
    // O token em texto claro é retornado somente neste momento.
    return {
      id: share.id,
      role: share.role,
      expiresAt: share.expiresAt,
      revokedAt: share.revokedAt,
      createdAt: share.createdAt,
      token,
      url: `/sheets/shared/${token}`,
    };
  }

  async listShares(id: string, companyId: string | null) {
    const sheet = await this.loadSheet(id, companyId);
    const shares = await this.prisma.sheetShare.findMany({
      where: { sheetId: sheet.id },
      orderBy: { createdAt: 'desc' },
    });
    // Nunca expor o hash do token
    return {
      data: shares.map((s) => ({
        id: s.id, role: s.role, expiresAt: s.expiresAt, revokedAt: s.revokedAt,
        createdAt: s.createdAt,
        active: !s.revokedAt && (!s.expiresAt || s.expiresAt > new Date()),
      })),
    };
  }

  async revokeShare(id: string, companyId: string | null, userId: string, shareId: string) {
    const sheet = await this.loadSheet(id, companyId);
    const share = await this.prisma.sheetShare.findFirst({
      where: { id: shareId, sheetId: sheet.id },
    });
    if (!share) throw new NotFoundException('Compartilhamento não encontrado.');
    if (share.revokedAt) throw new BadRequestException('Este link já foi revogado.');
    await this.prisma.sheetShare.update({
      where: { id: share.id },
      data: { revokedAt: new Date() },
    });
    await this.audit(userId, sheet.companyId, 'SHARE_REVOKE', sheet.id, { shareId: share.id });
    return { id: share.id, revokedAt: new Date() };
  }

  // ===================================================================
  // Acesso público via link (sem login)
  // ===================================================================

  private async loadShareByToken(token: string): Promise<{ share: SheetShareRecord; sheet: SheetRecord }> {
    const tokenHash = hashToken(token);
    const share = await this.prisma.sheetShare.findFirst({
      where: { tokenHash, revokedAt: null },
    }) as unknown as SheetShareRecord | null;

    if (!share) {
      throw new NotFoundException('Link de compartilhamento inválido ou revogado.');
    }
    if (share.expiresAt && share.expiresAt <= new Date()) {
      throw new ForbiddenException('Este link de compartilhamento expirou.');
    }
    const sheet = await this.prisma.sheet.findUnique({ where: { id: share.sheetId } }) as unknown as SheetRecord | null;
    if (!sheet) throw new NotFoundException('Planilha não encontrada.');

    return { share, sheet };
  }

  async getSharedSheet(token: string) {
    const { share, sheet } = await this.loadShareByToken(token);
    const template = this.getTemplateDetail(sheet.templateId);
    const company = await this.prisma.company.findUnique({
      where: { id: sheet.companyId },
      select: { name: true, cnpj: true },
    });
    const evaluated = evaluateSheet(template, this.toContent(sheet.content));
    return {
      share: {
        role: share.role,
        expiresAt: share.expiresAt,
        createdAt: share.createdAt,
      },
      sheet: this.present(sheet, template, evaluated.content, evaluated.meta),
      company: company ?? { name: null, cnpj: null },
    };
  }

  async updateSharedCells(token: string, dto: SharedUpdateCellsDto) {
    const { share, sheet } = await this.loadShareByToken(token);
    if (share.role !== 'EDIT') {
      throw new ForbiddenException('Este link permite apenas visualização.');
    }
    if (sheet.status !== 'OPEN') {
      throw new BadRequestException('Esta planilha está encerrada e não aceita edições.');
    }
    const result = await this.applyUpdates(sheet, dto.updates, { authorName: dto.authorName });
    await this.audit(share.createdById, sheet.companyId, 'SHARE_EDIT', sheet.id, {
      shareId: share.id, count: dto.updates.length,
    });
    return result;
  }

  // ===================================================================
  // Exportação
  // ===================================================================

  async export(id: string, companyId: string | null, format: 'xlsx' | 'pdf' | 'csv') {
    const sheet = await this.loadSheet(id, companyId);
    const template = this.getTemplateDetail(sheet.templateId);
    const evaluated = evaluateSheet(template, this.toContent(sheet.content));

    const company = await this.prisma.company.findUnique({
      where: { id: sheet.companyId },
      select: {
        name: true, fantasyName: true, cnpj: true, logo: true,
        street: true, number: true, complement: true, neighborhood: true,
        city: true, state: true, zipCode: true,
      },
    });
    const client = sheet.clientId
      ? await this.prisma.client.findUnique({ where: { id: sheet.clientId }, select: { name: true } })
      : null;

    // Logotipo da empresa embutido na exportação (se configurado e acessível).
    let logo: { data: Buffer; mimeType: string } | null = null;
    if (company?.logo && this.uploadService) {
      try {
        const file = await this.uploadService.getFileBuffer(company.logo);
        logo = { data: file.buffer, mimeType: file.mimeType };
      } catch (error) {
        this.logger.warn(`Logotipo "${company.logo}" indisponível na exportação: ${error}`);
      }
    }

    const companyAddress = company
      ? [
          company.street, company.number, company.complement,
          company.neighborhood, company.city, company.state,
          company.zipCode ? `CEP ${company.zipCode}` : null,
        ].filter(Boolean).join(', ')
      : null;

    const context: SheetExportContext = {
      companyName: company?.name ?? 'Empresa',
      companyDoc: company?.cnpj ?? null,
      fantasyName: company?.fantasyName ?? null,
      companyAddress,
      unitName: sheet.unitName ?? client?.name ?? null,
      responsibleName: sheet.responsibleName,
      verifiedByName: sheet.verifiedByName,
      referenceDate: sheet.referenceDate,
      referenceEndAt: sheet.referenceEndAt,
      demo: sheet.demo,
      logo,
    };

    const safeId = sheet.templateId.replace(/[^a-z0-9-]/gi, '');
    const safeDate = sheet.referenceDate.toISOString().slice(0, 10);
    const baseName = `${safeId}-${safeDate}`;

    if (format === 'csv') {
      const csv = this.exportService.toCsv(template, evaluated.content, context);
      return {
        buffer: Buffer.from(csv, 'utf8'),
        contentType: 'text/csv; charset=utf-8',
        filename: `${baseName}.csv`,
      };
    }
    if (format === 'pdf') {
      const buffer = await this.exportService.toPdf(template, evaluated.content, context);
      return { buffer, contentType: 'application/pdf', filename: `${baseName}.pdf` };
    }
    const buffer = await this.exportService.toXlsx(template, evaluated.content, context);
    return {
      buffer,
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${baseName}.xlsx`,
    };
  }

  // ===================================================================
  // Helpers
  // ===================================================================

  private async loadSheet(id: string, companyId: string | null): Promise<SheetRecord> {
    const sheet = await this.prisma.sheet.findFirst({
      where: companyId ? { id, companyId } : { id },
    }) as unknown as SheetRecord | null;
    if (!sheet) throw new NotFoundException('Planilha não encontrada.');
    return sheet;
  }

  private ensureOpen(sheet: SheetRecord) {
    if (sheet.status === 'CLOSED') {
      throw new BadRequestException('Esta planilha está encerrada. Reabra para editar.');
    }
    if (sheet.status === 'ARCHIVED') {
      throw new BadRequestException('Esta planilha está arquivada.');
    }
  }

  private toContent(json: unknown): SheetContent {
    if (!json) return { fields: {}, tables: {} };
    const parsed = json as Partial<SheetContent>;
    return {
      fields: parsed.fields ?? {},
      tables: parsed.tables ?? {},
    };
  }

  private present(sheet: SheetRecord, template: SheetTemplate, content: SheetContent, meta: SheetMeta) {
    return {
      id: sheet.id,
      companyId: sheet.companyId,
      clientId: sheet.clientId,
      templateId: sheet.templateId,
      templateVersion: sheet.templateVersion,
      category: sheet.category,
      name: sheet.name,
      referenceDate: sheet.referenceDate,
      referenceEndAt: sheet.referenceEndAt,
      period: sheet.period,
      unitName: sheet.unitName,
      responsibleName: sheet.responsibleName,
      verifiedByName: sheet.verifiedByName,
      status: sheet.status,
      version: sheet.version,
      demo: sheet.demo ?? false,
      lockedAt: sheet.lockedAt,
      closedAt: sheet.closedAt,
      template,
      content,
      meta,
    };
  }

  private async audit(
    userId: string | null,
    companyId: string,
    action: string,
    resourceId: string,
    metadata: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId,
          companyId,
          action,
          resource: 'sheets',
          resourceId,
          metadata: metadata as any,
        },
      });
    } catch (error) {
      // Auditoria não pode impedir a operação principal
      this.logger.error(`Falha ao registrar auditoria (${action} ${resourceId}): ${error}`);
    }
  }
}

function formatRefDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

function parseCell(address: string): { kind: 'cell'; table: string; row: number; col: string } | null {
  const parts = address.split(':');
  if (parts.length !== 4 || parts[0] !== 'cell') return null;
  const row = Number(parts[2]);
  if (!Number.isInteger(row) || row < 0) return null;
  return { kind: 'cell', table: parts[1], row, col: parts[3] };
}
