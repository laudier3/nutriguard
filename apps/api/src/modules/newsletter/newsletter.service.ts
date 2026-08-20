import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class NewsletterService {
  private readonly logger = new Logger(NewsletterService.name);

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Cadastra um email na newsletter (endpoint público do site).
   * Emails duplicados são tratados como sucesso (idempotente) e
   * assinantes inativos são reativados.
   */
  async subscribe(email?: string) {
    const clean = (email || '').trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!emailRegex.test(clean)) {
      throw new BadRequestException('Email inválido');
    }

    const existing = await this.prisma.newsletterSubscriber.findUnique({
      where: { email: clean },
    });

    if (existing) {
      if (!existing.active) {
        await this.prisma.newsletterSubscriber.update({
          where: { id: existing.id },
          data: { active: true },
        });
      }
      return { message: 'Este email já está cadastrado na newsletter.' };
    }

    await this.prisma.newsletterSubscriber.create({ data: { email: clean } });
    this.logger.log(`Novo assinante da newsletter: ${clean}`);
    return { message: 'Cadastro realizado com sucesso!' };
  }
}
