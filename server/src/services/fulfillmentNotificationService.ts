import { prisma } from '../config/database.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate, EmailPayloads } from './email/types.js';
import { notificationService } from './notificationService.js';
import { logger } from '../utils/logger.js';

export class FulfillmentNotificationService {
  /**
   * Claims an idempotency key in `notification_deduplications`.
   * Returns true if this is the first time sending; false if already sent.
   */
  async claimIdempotencyKey(
    idempotencyKey: string,
    channel: 'IN_APP' | 'EMAIL' | 'BOTH',
    recipient: string
  ): Promise<boolean> {
    const normalizedKey = idempotencyKey.slice(0, 190);
    try {
      const existing = await prisma.notificationDeduplication.findUnique({
        where: { idempotencyKey: normalizedKey },
        select: { id: true },
      });
      if (existing) {
        return false;
      }

      await prisma.notificationDeduplication.create({
        data: {
          idempotencyKey: normalizedKey,
          channel,
          recipient: recipient.slice(0, 190),
        },
      });
      return true;
    } catch (err: any) {
      const msg = String(err?.message || '').toLowerCase();
      if (
        err?.code === 'P2002' ||
        err?.code === '23505' ||
        msg.includes('duplicate key') ||
        msg.includes('unique constraint')
      ) {
        return false;
      }
      logger.warn('[FulfillmentNotificationService]: Deduplication check error:', err?.message || err);
      return true;
    }
  }

  async notifyUserIdempotent<T extends EmailTemplate>(params: {
    idempotencyKey: string;
    userId?: string | null;
    email?: string | null;
    title: string;
    message: string;
    notificationType: string;
    link?: string;
    template?: T;
    payload?: EmailPayloads[T];
  }) {
    const recipient = params.userId || params.email || 'unknown';
    const claimed = await this.claimIdempotencyKey(params.idempotencyKey, 'BOTH', recipient);
    if (!claimed) {
      return { sent: false, deduplicated: true };
    }

    if (params.userId) {
      try {
        await notificationService.createNotification({
          userId: params.userId,
          title: params.title,
          message: params.message,
          type: params.notificationType,
          link: params.link,
        });
      } catch (err: any) {
        logger.warn('[FulfillmentNotificationService]: In-app notify failed:', err?.message || err);
      }
    }

    if (params.email && params.template && params.payload) {
      try {
        await emailService.queueEmail(
          params.template,
          params.email,
          params.payload,
          params.userId || undefined
        );
      } catch (err: any) {
        logger.warn('[FulfillmentNotificationService]: Email notify failed:', err?.message || err);
      }
    }

    return { sent: true, deduplicated: false };
  }
}

export const fulfillmentNotificationService = new FulfillmentNotificationService();
