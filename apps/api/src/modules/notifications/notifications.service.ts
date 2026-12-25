import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, NotificationChannel } from '@prisma/client';
import { EmailService } from './email.service';
import { PushService } from '../push/push.service';

export interface CreateNotificationParams {
  userId: string;
  companyId?: string;
  type: string;
  title: string;
  body: string;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  actionUrl?: string;
  dedupKey?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailService: EmailService,
    private readonly pushService: PushService,
  ) {}

  async create(params: CreateNotificationParams) {
    const { userId, companyId, type, title, body, channels, metadata, actionUrl, dedupKey } = params;

    // Create notification record
    const notification = await this.prisma.notification.create({
      data: {
        userId,
        companyId,
        type,
        title,
        body,
        channel: channels?.[0] || 'EMAIL',
        metadata: metadata || {},
        actionUrl,
        dedupKey,
      },
    });

    // Send via channels
    if (channels) {
      for (const channel of channels) {
        await this.sendViaChannel(notification, userId, channel);
      }
    }

    return notification;
  }

  /**
   * Cria a notificação com dedupKey; se já existir uma com a mesma chave,
   * ATUALIZA a existente (corpo/título novos, volta a não lida, sobe na lista)
   * e reenvia pelos canais — usado para agregar eventos repetidos (ex.: copos
   * de água do paciente no mesmo dia) sem encher a lista.
   */
  async createWithDedup(params: CreateNotificationParams) {
    const { userId, companyId, type, title, body, channels, metadata, actionUrl, dedupKey } = params;

    if (!dedupKey) {
      return this.create(params);
    }

    try {
      return await this.create(params);
    } catch (error: any) {
      // P2002 = dedupKey já existe (violação de unicidade)
      if (error?.code !== 'P2002') throw error;

      const updated = await this.prisma.notification.update({
        where: { dedupKey },
        data: {
          title,
          body,
          metadata: metadata || {},
          actionUrl,
          read: false,
          readAt: null,
          createdAt: new Date(),
        },
      });

      if (channels) {
        for (const channel of channels) {
          await this.sendViaChannel(updated, userId, channel);
        }
      }

      return updated;
    }
  }

  private async sendViaChannel(
    notification: {
      id: string;
      type: string;
      title: string;
      body: string;
      actionUrl: string | null;
    },
    userId: string,
    channel: NotificationChannel,
  ) {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, name: true },
      });

      if (!user) return;

      switch (channel) {
        case 'EMAIL':
          const sent = await this.emailService.send({
            to: user.email,
            subject: notification.title,
            html: `<p>${notification.body}</p>`,
          });

          await this.prisma.notification.update({
            where: { id: notification.id },
            data: { emailSent: sent },
          });
          break;

        case 'PUSH':
          // Web Push (VAPID) — envia para todos os dispositivos inscritos
          // do usuário; inscrições mortas são removidas pelo PushService.
          const { sent: pushed } = await this.pushService.sendToUser(userId, {
            title: notification.title,
            body: notification.body,
            url: notification.actionUrl ?? undefined,
            tag: notification.type,
          });
          await this.prisma.notification.update({
            where: { id: notification.id },
            data: { pushSent: pushed > 0 },
          });
          break;

        case 'WHATSAPP':
          // TODO: WhatsApp Business API integration
          this.logger.log(`WhatsApp notification to ${userId}: ${notification.title}`);
          break;
      }
    } catch (error) {
      this.logger.error(`Failed to send ${channel} notification:`, error);
    }
  }

  async findAll(userId: string, { page = 1, limit = 20, unreadOnly = false }) {
    const where: any = { userId };

    if (unreadOnly) {
      where.read = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, read: false } }),
    ]);

    return {
      data: notifications,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string) {
    await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { read: true, readAt: new Date() },
    });

    return { message: 'Notificação marcada como lida' };
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true, readAt: new Date() },
    });

    return { message: 'Todas notificações marcadas como lidas' };
  }

  async delete(id: string, userId: string) {
    await this.prisma.notification.deleteMany({ where: { id, userId } });
    return { message: 'Notificação removida' };
  }

  async getUnreadCount(userId: string) {
    return this.prisma.notification.count({
      where: { userId, read: false },
    });
  }
}
