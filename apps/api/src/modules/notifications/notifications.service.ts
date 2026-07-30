import { Injectable, Logger } from '@nestjs/common';
import { PrismaClient, NotificationChannel } from '@prisma/client';
import { EmailService } from './email.service';

export interface CreateNotificationParams {
  userId: string;
  companyId?: string;
  type: string;
  title: string;
  body: string;
  channels?: NotificationChannel[];
  metadata?: Record<string, any>;
  actionUrl?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaClient,
    private readonly emailService: EmailService,
  ) {}

  async create(params: CreateNotificationParams) {
    const { userId, companyId, type, title, body, channels, metadata, actionUrl } = params;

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
      },
    });

    // Send via channels
    if (channels) {
      for (const channel of channels) {
        await this.sendViaChannel(notification.id, userId, channel, title, body);
      }
    }

    return notification;
  }

  private async sendViaChannel(
    notificationId: string,
    userId: string,
    channel: NotificationChannel,
    title: string,
    body: string,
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
            subject: title,
            html: `<p>${body}</p>`,
          });

          await this.prisma.notification.update({
            where: { id: notificationId },
            data: { emailSent: sent },
          });
          break;

        case 'PUSH':
          // TODO: Firebase Cloud Messaging integration
          this.logger.log(`Push notification to ${userId}: ${title}`);
          break;

        case 'WHATSAPP':
          // TODO: WhatsApp Business API integration
          this.logger.log(`WhatsApp notification to ${userId}: ${title}`);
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
