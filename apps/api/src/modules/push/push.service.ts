import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaClient, PushSubscription as PushSubscriptionRow } from '@prisma/client';
import * as webpush from 'web-push';
import { ConfigService } from '../../config/config.service';
import { CreatePushSubscriptionDto } from './dto/push-subscription.dto';

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  // Par efêmero de VAPID usado apenas em dev (sem VAPID_* no ambiente):
  // inscrições NÃO sobrevivem a reinícios do processo (por design — em
  // produção as chaves vêm do .env e são estáveis).
  private ephemeralKeys: { publicKey: string; privateKey: string } | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: ConfigService,
  ) {}

  private vapidKeys(): { publicKey: string; privateKey: string } {
    const publicKey = this.config.get('vapidPublicKey');
    const privateKey = this.config.get('vapidPrivateKey');
    if (publicKey && privateKey) return { publicKey, privateKey };
    if (!this.ephemeralKeys) {
      this.ephemeralKeys = webpush.generateVAPIDKeys();
      this.logger.warn(
        'VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY ausentes — usando par efêmero (dev). ' +
          'Em produção as chaves são obrigatórias (ConfigService aborta a inicialização).',
      );
    }
    return this.ephemeralKeys;
  }

  /** Chave pública VAPID que o front usa para inscrever o dispositivo. */
  getPublicKey(): { publicKey: string; subject: string } {
    return { publicKey: this.vapidKeys().publicKey, subject: this.config.get('vapidSubject') };
  }

  async listSubscriptions(userId: string) {
    return this.prisma.pushSubscription.findMany({
      where: { userId },
      select: { id: true, endpoint: true, userAgent: true, createdAt: true, updatedAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Inscreve um dispositivo. Endpoint é único globalmente: se já pertence a
   * OUTRO usuário, rejeita (409) — nunca transfere a inscrição de um usuário
   * para outro silenciosamente.
   */
  async subscribe(userId: string, dto: CreatePushSubscriptionDto) {
    // Objeto plano (JSON do Prisma) — instância de classe não é aceita como JsonValue
    const keys = { p256dh: dto.keys.p256dh, auth: dto.keys.auth };
    const existing = await this.prisma.pushSubscription.findUnique({
      where: { endpoint: dto.endpoint },
    });

    if (existing) {
      if (existing.userId !== userId) {
        throw new ConflictException('Este dispositivo já está vinculado a outro usuário.');
      }
      return this.prisma.pushSubscription.update({
        where: { id: existing.id },
        data: { keys, userAgent: dto.userAgent ?? null },
        select: { id: true, endpoint: true, createdAt: true },
      });
    }

    return this.prisma.pushSubscription.create({
      data: { userId, endpoint: dto.endpoint, keys, userAgent: dto.userAgent ?? null },
      select: { id: true, endpoint: true, createdAt: true },
    });
  }

  /** Remove a inscrição — apenas se pertencer ao usuário (IDOR-safe). */
  async unsubscribe(userId: string, endpoint: string) {
    const sub = await this.prisma.pushSubscription.findUnique({ where: { endpoint } });
    if (!sub || sub.userId !== userId) {
      throw new NotFoundException('Inscrição não encontrada');
    }
    await this.prisma.pushSubscription.delete({ where: { id: sub.id } });
    return { removed: true };
  }

  /**
   * Envia uma notificação push para TODOS os dispositivos do usuário.
   * Inscrições mortas (404/410 do push service) são removidas do banco.
   * Nunca lança — falha de envio é logada e segue (não bloqueia o chamador).
   */
  async sendToUser(userId: string, payload: PushPayload): Promise<{ sent: number; failed: number }> {
    const subs = await this.prisma.pushSubscription.findMany({ where: { userId } });
    if (subs.length === 0) return { sent: 0, failed: 0 };

    const results = await Promise.allSettled(subs.map((sub) => this.sendOne(sub, payload)));

    let sent = 0;
    let failed = 0;
    for (const r of results) {
      if (r.status === 'fulfilled') sent++;
      else failed++;
    }
    return { sent, failed };
  }

  private async sendOne(sub: PushSubscriptionRow, payload: PushPayload): Promise<void> {
    const keys = this.vapidKeys();
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: sub.keys as webpush.PushSubscription['keys'],
        },
        JSON.stringify({
          title: payload.title,
          body: payload.body,
          url: payload.url ?? '/',
          tag: payload.tag ?? 'nutriguards',
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
        }),
        {
          vapidDetails: {
            subject: this.config.get('vapidSubject'),
            publicKey: keys.publicKey,
            privateKey: keys.privateKey,
          },
        },
      );
    } catch (err: any) {
      // 404/410 = o browser cancelou a inscrição — remove do banco.
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        this.logger.log(`Inscrição inválida removida (${err.statusCode}): ${sub.id}`);
        await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
      } else if (err?.statusCode === 403 || err?.statusCode === 401) {
        // Par VAPID efêmero trocado após restart em dev, ou chaves rotacionadas:
        // a inscrição não é mais utilizável com a chave atual.
        this.logger.warn(`Inscrição ${sub.id} inválida para as chaves VAPID atuais (${err?.statusCode})`);
        await this.prisma.pushSubscription.deleteMany({ where: { id: sub.id } });
      } else {
        this.logger.warn(`Falha ao enviar push para ${sub.id}: ${err?.message || err}`);
      }
      throw err;
    }
  }
}
