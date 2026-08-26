import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { MailService } from '../../common/services/mail.service';

@Injectable()
export class NewsletterService {
  private readonly logger = new Logger(NewsletterService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly mailService: MailService,
  ) {}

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

  /**
   * Envia uma promoção para todos os assinantes ativos da newsletter.
   * O envio é sequencial para respeitar os limites da Resend; falhas
   * individuais não interrompem o restante do lote.
   */
  async sendPromotion(dto: {
    subject: string;
    title: string;
    bodyText: string;
    buttonText?: string;
    buttonUrl?: string;
  }): Promise<{ sent: number; total: number }> {
    if (!dto.subject?.trim() || !dto.title?.trim() || !dto.bodyText?.trim()) {
      throw new BadRequestException('Assunto, título e texto são obrigatórios');
    }

    const subscribers = await this.prisma.newsletterSubscriber.findMany({
      where: { active: true },
      select: { email: true },
    });

    let sent = 0;
    for (const sub of subscribers) {
      const result = await this.mailService.sendPromotion({
        to: sub.email,
        subject: dto.subject.trim(),
        title: dto.title.trim(),
        bodyText: dto.bodyText.trim(),
        buttonText: dto.buttonText?.trim() || undefined,
        buttonUrl: dto.buttonUrl?.trim() || undefined,
      });
      if (result.sent) sent++;
    }

    this.logger.log(`Promoção enviada: ${sent}/${subscribers.length} assinantes`);
    return { sent, total: subscribers.length };
  }
}
