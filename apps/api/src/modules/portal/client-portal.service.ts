import { Injectable, Logger, UnauthorizedException, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomInt } from 'crypto';
import { MailService } from '../../common/services/mail.service';
import { ConfigService } from '../../config/config.service';

/**
 * Item 5 dos diferenciais: portal do cliente da consultora.
 *  - código de acesso de 6 dígitos (hash SHA-256 em repouso);
 *  - token JWT de 24h emitido após o código correto;
 *  - o cliente vê APENAS os dados dele (relatórios assinados, evolução do
 *    score, tarefas, documentos publicados) com a marca da consultora;
 *  - a consultora controla o que aparece e pode revogar o acesso.
 */
@Injectable()
export class ClientPortalService {
  private readonly logger = new Logger(ClientPortalService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  // ===================================================================
  // LADO DA CONSULTORA
  // ===================================================================

  /** Gera (ou informa que já existe) o acesso do cliente — devolve o código UMA vez. */
  async generateAccess(companyId: string, clientId: string, options?: { sendEmail?: boolean }) {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, companyId },
      select: { id: true, name: true, email: true },
    });
    if (!client) throw new BadRequestException('Cliente não encontrado');

    let code = '';
    do {
      code = String(randomInt(0, 1000000)).padStart(6, '0');
    } while (await this.prisma.clientPortalAccess.findUnique({ where: { codeHash: this.hashCode(code) } }));

    await this.prisma.clientPortalAccess.upsert({
      where: { clientId },
      create: {
        clientId,
        codeHash: this.hashCode(code),
        enabled: true,
        revokedAt: null,
      },
      update: {
        codeHash: this.hashCode(code),
        enabled: true,
        revokedAt: null,
      },
    });

    const portalUrl = `${this.config.get('appUrl')}/portal/cliente`;

    if (options?.sendEmail && client.email) {
      await this.mail.sendPortalAccessCode({
        to: client.email,
        name: client.name,
        clientName: client.name,
        code,
        portalUrl,
      });
    }

    return {
      clientId,
      portalUrl,
      code, // exibido UMA única vez para a consultora
      message: 'Compartilhe o link e o código com o cliente.',
    };
  }

  async getStatus(companyId: string, clientId: string) {
    const access = await this.prisma.clientPortalAccess.findUnique({
      where: { clientId },
    });
    if (!access || access.clientId !== (await this.ensureClientOwned(companyId, clientId))) {
      return { exists: false };
    }
    return {
      exists: true,
      enabled: access.enabled,
      revokedAt: access.revokedAt,
      lastAccessAt: access.lastAccessAt,
      showReports: access.showReports,
      showTasks: access.showTasks,
      showDocs: access.showDocs,
      portalUrl: `${this.config.get('appUrl')}/portal/cliente`,
    };
  }

  async updateSettings(companyId: string, clientId: string, settings: {
    showReports?: boolean; showTasks?: boolean; showDocs?: boolean;
  }) {
    await this.ensureClientOwned(companyId, clientId);
    return this.prisma.clientPortalAccess.update({
      where: { clientId },
      data: settings,
    });
  }

  /** Revoga o acesso na hora (o código deixa de funcionar). */
  async revoke(companyId: string, clientId: string) {
    await this.ensureClientOwned(companyId, clientId);
    await this.prisma.clientPortalAccess.update({
      where: { clientId },
      data: { enabled: false, revokedAt: new Date() },
    });
    return { message: 'Acesso revogado' };
  }

  /** Aviso automático ao cliente quando um relatório assinado é publicado. */
  async notifyReportPublished(clientId: string) {
    try {
      const client = await this.prisma.client.findUnique({
        where: { id: clientId },
        include: { portalAccess: true },
      });
      if (!client?.portalAccess?.enabled || !client.email || !client.portalAccess.showReports) return;
      await this.mail.sendPortalReportPublished({
        to: client.email,
        name: client.name,
        clientName: client.name,
        portalUrl: `${this.config.get('appUrl')}/portal/cliente`,
      });
    } catch (error) {
      this.logger.warn(`Falha ao notificar cliente ${clientId}: ${error?.message}`);
    }
  }

  // ===================================================================
  // LADO PÚBLICO (cliente)
  // ===================================================================

  /** Código correto → token de 24h do portal. */
  async exchangeCode(code: string) {
    const hash = this.hashCode(String(code ?? '').trim());
    const access = await this.prisma.clientPortalAccess.findUnique({ where: { codeHash: hash } });
    if (!access || !access.enabled || access.revokedAt) {
      throw new UnauthorizedException('Código de acesso inválido');
    }
    await this.prisma.clientPortalAccess.update({
      where: { id: access.id },
      data: { lastAccessAt: new Date() },
    });
    return {
      token: this.jwt.sign({ sub: access.clientId, purpose: 'client-portal' }, { expiresIn: '24h' }),
    };
  }

  /** Dados do portal — somente os do cliente do token. */
  async portalData(clientId: string) {
    const client = await this.prisma.client.findUnique({
      where: { id: clientId },
      include: {
        portalAccess: true,
        company: {
          select: { name: true, fantasyName: true, logo: true },
        },
      },
    });
    if (!client) throw new UnauthorizedException('Acesso inválido');

    const access = client.portalAccess;
    if (!access?.enabled || access.revokedAt) throw new UnauthorizedException('Acesso revogado');

    const inspections = await this.prisma.inspection.findMany({
      where: { clientId, status: 'COMPLETED' },
      orderBy: { completedAt: 'desc' },
      select: {
        id: true,
        title: true,
        completedAt: true,
        score: true,
        reports: {
          where: { status: 'SIGNED' },
          select: { id: true, title: true, signedAt: true, signedBy: true },
        },
      },
    });

    const tasks = access.showTasks
      ? await this.prisma.actionPlan.findMany({
          where: { inspection: { clientId } },
          orderBy: { deadline: 'asc' },
          select: { id: true, description: true, status: true, deadline: true, responsibleName: true },
        })
      : [];

    const documents = access.showDocs
      ? await this.prisma.document.findMany({
          where: { companyId: client.companyId, status: 'active' },
          orderBy: { updatedAt: 'desc' },
          take: 20,
          select: { id: true, title: true, type: true, description: true, version: true },
        })
      : [];

    const reports = access.showReports
      ? inspections
          .filter((i) => i.reports.length > 0)
          .map((i) => ({
            id: i.reports[0].id,
            title: i.reports[0].title,
            signedAt: i.reports[0].signedAt,
            signedBy: i.reports[0].signedBy,
            inspectionId: i.id,
          }))
      : [];

    return {
      clientName: client.name,
      company: {
        name: client.company.fantasyName || client.company.name,
        logo: client.company.logo,
      },
      scoreEvolution: inspections
        .filter((i) => i.score != null)
        .map((i) => ({
          date: i.completedAt,
          title: i.title,
          score: Math.round((i.score ?? 0) * 10) / 10,
        }))
        .reverse(),
      reports,
      tasks: tasks.map((t) => ({
        id: t.id,
        description: t.description,
        status: t.status,
        deadline: t.deadline,
        responsibleName: t.responsibleName,
      })),
      documents,
    };
  }

  // ===================================================================
  // HELPERS
  // ===================================================================

  /** Valida o token do portal (purpose client-portal) e devolve o clientId. */
  async verifyToken(token: string): Promise<string> {
    if (!token) throw new UnauthorizedException('Token ausente');
    let payload: { sub?: string; purpose?: string } | undefined;
    try {
      payload = this.jwt.verify(token);
    } catch {
      throw new UnauthorizedException('Sessão do portal expirada — insira o código novamente');
    }
    if (!payload?.sub || payload.purpose !== 'client-portal') {
      throw new UnauthorizedException('Token inválido');
    }
    return payload.sub;
  }

  private async ensureClientOwned(companyId: string, clientId: string): Promise<string> {
    const client = await this.prisma.client.findFirst({
      where: { id: clientId, companyId },
      select: { id: true },
    });
    if (!client) throw new BadRequestException('Cliente não encontrado');
    return client.id;
  }

  private hashCode(code: string): string {
    return createHash('sha256').update(code).digest('hex');
  }
}
