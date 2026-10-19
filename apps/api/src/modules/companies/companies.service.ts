import { ForbiddenException, Injectable, Logger, NotFoundException, Optional } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { generateSlug } from '../../common/utils/slug.util';
import { CreateCompanyDto } from './dto/create-company.dto';
import { StripeService } from '../payments/stripe.service';
import { UploadService } from '../upload/upload.service';
import { generateLogoPng } from './logo-generator';

@Injectable()
export class CompaniesService {
  private readonly logger = new Logger(CompaniesService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly stripeService: StripeService,
    @Optional() private readonly uploadService?: UploadService,
  ) {}

  /**
   * Cria uma nova empresa sob a conta do usuário.
   * Replica o comportamento do register: TRIALING + trial de 7 dias,
   * sem assinatura (a empresa assina o próprio plano depois).
   */
  async createCompany(userId: string, dto: CreateCompanyDto) {
    return this.prisma.company.create({
      data: {
        name: dto.name,
        slug: generateSlug(dto.name),
        status: 'TRIALING',
        trialEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        ownerId: userId,
      },
    });
  }

  /**
   * Lista as empresas que o usuário é dono (para o seletor de empresas).
   */
  async getMine(userId: string) {
    return this.prisma.company.findMany({
      where: { ownerId: userId },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        status: true,
        trialEndsAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Usuário sem empresa ativa (ex.: CLIENT cadastrado sem empresa)
   * passa a operar na empresa recém-criada — fecha o bypass do limite.
   */
  async activateIfNeeded(userId: string, companyId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { companyId: true },
    });

    if (user && user.companyId === null) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { companyId },
      });
    }
  }

  /**
   * Apaga definitivamente a empresa ativa (apenas o dono ou SUPER_ADMIN).
   *
   * Ordem de segurança:
   * 1. Cancela a assinatura no Stripe (evita cobranças futuras).
   * 2. Desvincula os usuários ANTES do delete — `User.company` tem
   *    `onDelete: Cascade` no schema; sem isso, as contas dos membros
   *    (e a do dono) seriam apagadas junto com a empresa.
   * 3. Deleta a empresa — o restante das relações já é Cascade
   *    (clients, recipes, checklists, inspections, inventory, documents,
   *    subscription).
   */
  async deleteCompany(userId: string, companyId: string, role: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, ownerId: true },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    if (role !== 'SUPER_ADMIN' && company.ownerId !== userId) {
      throw new ForbiddenException('Apenas o dono da empresa pode apagá-la');
    }

    // Cancela no Stripe (tolerante: o delete local não depende disso)
    try {
      const subscription = await this.prisma.subscription.findFirst({
        where: { companyId },
        select: { stripeSubscriptionId: true },
      });
      if (subscription?.stripeSubscriptionId) {
        await this.stripeService.cancelSubscription(subscription.stripeSubscriptionId);
        this.logger.log(`Assinatura Stripe cancelada para a empresa ${companyId}`);
      }
    } catch (error: any) {
      this.logger.warn(`Falha ao cancelar assinatura Stripe: ${error?.message}`);
    }

    await this.prisma.user.updateMany({
      where: { companyId },
      data: { companyId: null },
    });

    await this.prisma.company.delete({ where: { id: companyId } });

    return { message: 'Empresa apagada com sucesso' };
  }

  async getProfile(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    return company;
  }

  async updateProfile(companyId: string, data: {
    name?: string;
    fantasyName?: string;
    phone?: string;
    email?: string;
    website?: string;
    cnpj?: string;
    street?: string;
    number?: string;
    complement?: string;
    neighborhood?: string;
    city?: string;
    state?: string;
    zipCode?: string;
  }) {
    return this.prisma.company.update({
      where: { id: companyId },
      data,
    });
  }

  async updateLogo(companyId: string, logoUrl: string) {
    return this.prisma.company.update({
      where: { id: companyId },
      data: { logo: logoUrl },
      select: { id: true, logo: true },
    });
  }

  /**
   * Gera um logotipo procedimental a partir do nome da empresa e o
   * armazena no S3, substituindo o logotipo atual. Honesto sobre a
   * dependência: não há modelo de geração de imagem na stack — o logo
   * é tipográfico (iniciais + gradiente), não uma imagem "de IA".
   */
  async generateLogo(companyId: string) {
    if (!this.uploadService) {
      throw new NotFoundException('Armazenamento de arquivos não configurado neste ambiente.');
    }
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, name: true },
    });
    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    const png = generateLogoPng(company.name);
    const uploaded = await this.uploadService.uploadBuffer(
      png,
      'logo-gerado.png',
      'logos',
      'image/png',
      companyId, // prefixo {companyId}/ no namespace do bucket (auditoria A4)
    );

    await this.prisma.company.update({
      where: { id: companyId },
      data: { logo: uploaded.key },
    });
    this.logger.log(`Logotipo procedimental gerado para empresa ${companyId} (${uploaded.key})`);
    return { logo: uploaded.key, url: uploaded.url };
  }

  /** Remove o logotipo atual — as exportações voltam ao cabeçalho tipográfico. */
  async removeLogo(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { id: true, logo: true },
    });
    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }
    if (company.logo && this.uploadService) {
      try {
        await this.uploadService.deleteFile(company.logo);
      } catch (e) {
        // falha ao apagar o objeto não pode impedir a remoção do vínculo
        this.logger.warn(`Falha ao apagar arquivo de logo ${company.logo}: ${e}`);
      }
    }
    await this.prisma.company.update({
      where: { id: companyId },
      data: { logo: null },
    });
    return { logo: null };
  }

  async getSettings(companyId: string) {
    const company = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });

    if (!company) {
      throw new NotFoundException('Empresa não encontrada');
    }

    return company.settings;
  }

  async updateSettings(companyId: string, settings: Record<string, any>) {
    const current = await this.prisma.company.findUnique({
      where: { id: companyId },
      select: { settings: true },
    });

    const merged = { ...(current?.settings as object || {}), ...settings };

    return this.prisma.company.update({
      where: { id: companyId },
      data: { settings: merged },
      select: { settings: true },
    });
  }
}
