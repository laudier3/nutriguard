import { ForbiddenException, Injectable, Logger, NotFoundException, Optional, BadRequestException } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { generateSlug } from '../../common/utils/slug.util';
import { CreateCompanyDto } from './dto/create-company.dto';
import { StripeService } from '../payments/stripe.service';
import { UploadService } from '../upload/upload.service';
import { TrialService } from '../../common/services/trial.service';
import { OnboardingService } from '../../common/services/onboarding.service';
import { generateLogoPng } from './logo-generator';

@Injectable()
export class CompaniesService {
  private readonly logger = new Logger(CompaniesService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly stripeService: StripeService,
    private readonly trial: TrialService,
    private readonly onboarding: OnboardingService,
    @Optional() private readonly uploadService?: UploadService,
  ) {}

  /**
   * Cria uma nova empresa sob a conta do usuário.
   * Trial de 14 dias SEM cartão ativado automaticamente (todas as abas).
   */
  async createCompany(userId: string, dto: CreateCompanyDto) {
    const company = await this.prisma.company.create({
      data: {
        name: dto.name,
        slug: generateSlug(dto.name),
        status: 'TRIALING',
        trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), // 14 days
        ownerId: userId,
      },
    });

    await this.trial.activateForCompany(company.id);

    // Onboarding: checklists RDC prontos, POPs, cliente e inspeção de exemplo
    await this.onboarding.seedForCompany(company.id, userId);

    return company;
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
    // Item 19: CNPJ obrigatório (o formulário marca com *). Valida os dígitos
    // verificadores antes de gravar — nunca aceita CNPJ inválido no perfil.
    if (data.cnpj !== undefined && data.cnpj !== '') {
      const cleaned = data.cnpj.replace(/\D/g, '');
      if (cleaned.length !== 14 || /^(\d)\1{13}$/.test(cleaned)) {
        throw new BadRequestException('CNPJ inválido');
      }
      const calc = (digits: string, weights: number[]): number => {
        const sum = digits.split('').reduce((acc, d, i) => acc + parseInt(d, 10) * weights[i], 0);
        const rest = sum % 11;
        return rest < 2 ? 0 : 11 - rest;
      };
      const body = cleaned.slice(0, 12);
      const d1 = calc(body, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
      const d2 = calc(body + d1, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
      if (d1 !== parseInt(cleaned[12], 10) || d2 !== parseInt(cleaned[13], 10)) {
        throw new BadRequestException('CNPJ inválido');
      }
      data = { ...data, cnpj: cleaned };
    }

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
