import {
  DeliveryTrackingEventType,
  FulfillmentStatus,
  WebhookProcessingStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { hashPayload, verifyHmacSignature } from '../../utils/orderSecurity.js';
import { auditService } from '../auditService.js';
import { sanitizePlainText } from '../../utils/sanitize.js';
import {
  DeliveryDispatchRequest,
  DeliveryDispatchResult,
  IDeliveryProvider,
  ParsedWebhookEvent,
} from './delivery.types.js';

export class ManualDeliveryProvider implements IDeliveryProvider {
  readonly providerCode = 'MANUAL';
  readonly supportsRealTimeCarrierTracking = false;

  async createDispatch(req: DeliveryDispatchRequest): Promise<DeliveryDispatchResult> {
    return {
      configured: true,
      providerCode: this.providerCode,
      supportsRealTimeCarrierTracking: false,
      providerReferenceId: null,
      message: `Manual dispatch queued for order ${req.orderNumber}. Updates are managed by cafe staff.`,
    };
  }

  verifyWebhookSignature(): boolean {
    // Manual provider never accepts unauthenticated external carrier webhooks
    return false;
  }

  parseWebhookEvent(): ParsedWebhookEvent {
    throw new AppError('Manual delivery mode does not accept automated carrier webhooks', 400);
  }
}

export class ConfiguredWebhookDeliveryProvider implements IDeliveryProvider {
  readonly providerCode: string;
  readonly supportsRealTimeCarrierTracking = true;

  constructor(providerCode: string) {
    this.providerCode = providerCode.toUpperCase();
  }

  async createDispatch(req: DeliveryDispatchRequest): Promise<DeliveryDispatchResult> {
    throw new AppError(
      `External delivery carrier "${this.providerCode}" API credentials are not configured on this server. Switch delivery provider mode to MANUAL or configure a signed webhook receiver.`,
      400
    );
  }

  verifyWebhookSignature(
    rawBody: string,
    signatureHeader: string | undefined,
    secret?: string | null
  ): boolean {
    const resolvedSecret = secret || process.env.DELIVERY_WEBHOOK_SECRET;
    if (!resolvedSecret) return false;
    return verifyHmacSignature(rawBody, signatureHeader, resolvedSecret);
  }

  parseWebhookEvent(payload: any): ParsedWebhookEvent {
    if (!payload || typeof payload !== 'object') {
      throw new AppError('Invalid webhook JSON payload', 400);
    }
    const externalEventId = String(payload.eventId || payload.id || '').trim();
    const eventType = String(payload.eventType || payload.type || '').trim().toUpperCase();
    if (!externalEventId || !eventType) {
      throw new AppError('Webhook payload must include eventId and eventType', 400);
    }

    const trackingMap: Record<string, { tracking: DeliveryTrackingEventType; status?: FulfillmentStatus }> = {
      DRIVER_ASSIGNED: { tracking: DeliveryTrackingEventType.DRIVER_ASSIGNED },
      PICKED_UP_BY_DRIVER: { tracking: DeliveryTrackingEventType.PICKED_UP_BY_DRIVER },
      OUT_FOR_DELIVERY: {
        tracking: DeliveryTrackingEventType.OUT_FOR_DELIVERY,
        status: FulfillmentStatus.OUT_FOR_DELIVERY,
      },
      DELIVERY_ATTEMPTED: { tracking: DeliveryTrackingEventType.DELIVERY_ATTEMPTED },
      DELIVERED: {
        tracking: DeliveryTrackingEventType.DELIVERED,
        status: FulfillmentStatus.DELIVERED,
      },
      DELIVERY_FAILED: {
        tracking: DeliveryTrackingEventType.DELIVERY_FAILED,
        status: FulfillmentStatus.FULFILLMENT_FAILED,
      },
      RETURNED_TO_CAFE: {
        tracking: DeliveryTrackingEventType.RETURNED_TO_CAFE,
        status: FulfillmentStatus.FULFILLMENT_FAILED,
      },
    };

    const mapped = trackingMap[eventType];
    return {
      externalEventId,
      eventType,
      mappedTrackingEvent: mapped?.tracking,
      mappedFulfillmentStatus: mapped?.status,
      orderNumber: payload.orderNumber ? String(payload.orderNumber).trim() : undefined,
      providerReferenceId: payload.providerReferenceId ? String(payload.providerReferenceId).trim() : undefined,
      description: payload.description
        ? sanitizePlainText(String(payload.description))
        : `Carrier webhook event: ${eventType}`,
      location: payload.location ? sanitizePlainText(String(payload.location)) : undefined,
      occurredAt: payload.occurredAt ? new Date(payload.occurredAt) : new Date(),
    };
  }
}

export class DeliveryProviderService {
  getProvider(providerType?: string | null): IDeliveryProvider {
    const normalized = (providerType || 'MANUAL').trim().toUpperCase();
    if (normalized === 'MANUAL' || !normalized) {
      return new ManualDeliveryProvider();
    }
    return new ConfiguredWebhookDeliveryProvider(normalized);
  }

  /**
   * Processes incoming third-party delivery carrier webhooks with:
   * - HMAC signature validation against cafe/global webhook secret
   * - Duplicate/replay protection via DeliveryProviderWebhookEvent unique key
   * - Safe tracking timeline + status recording
   */
  async processWebhook(params: {
    provider: string;
    rawBody: string;
    signatureHeader?: string;
    parsedBody: any;
  }) {
    const providerKey = params.provider.trim().toUpperCase();
    if (!providerKey || providerKey === 'MANUAL') {
      throw new AppError('Manual delivery provider does not accept external webhooks', 400);
    }

    const providerImpl = this.getProvider(providerKey);
    const parsed = providerImpl.parseWebhookEvent(params.parsedBody);
    const bodyHash = hashPayload(params.rawBody);

    // Resolve target order safely first so we know which cafe's webhook secret applies
    let order = null as any;
    if (parsed.orderNumber) {
      order = await prisma.cafeOrder.findUnique({
        where: { orderNumber: parsed.orderNumber },
        include: { cafe: { include: { storeSettings: true } } },
      });
    } else if (parsed.providerReferenceId) {
      order = await prisma.cafeOrder.findFirst({
        where: { deliveryProviderRef: parsed.providerReferenceId },
        include: { cafe: { include: { storeSettings: true } } },
      });
    }

    const secret =
      order?.cafe?.storeSettings?.deliveryWebhookSecret || process.env.DELIVERY_WEBHOOK_SECRET || null;

    if (!providerImpl.verifyWebhookSignature(params.rawBody, params.signatureHeader, secret)) {
      await auditService.log({
        action: 'DELIVERY_WEBHOOK_SIGNATURE_INVALID',
        entityType: 'CafeOrder',
        entityId: order?.id || parsed.orderNumber || 'unknown',
        details: { provider: providerKey, externalEventId: parsed.externalEventId },
      });
      throw new AppError('Invalid or unconfigured webhook signature', 401);
    }

    // Check duplicate webhook event before processing
    const existing = await prisma.deliveryProviderWebhookEvent.findUnique({
      where: {
        provider_externalEventId: {
          provider: providerKey,
          externalEventId: parsed.externalEventId,
        },
      },
    });
    if (existing) {
      return {
        duplicate: true,
        eventRecord: existing,
        message: 'Duplicate webhook event ignored safely',
      };
    }

    const eventRecord = await prisma.$transaction(async (tx) => {
      if (!order) {
        return tx.deliveryProviderWebhookEvent.create({
          data: {
            provider: providerKey,
            externalEventId: parsed.externalEventId,
            eventType: parsed.eventType,
            payloadHash: bodyHash,
            status: WebhookProcessingStatus.IGNORED,
            errorMessage: 'Referenced order not found',
            processedAt: new Date(),
          },
        });
      }

      if (!parsed.mappedTrackingEvent) {
        return tx.deliveryProviderWebhookEvent.create({
          data: {
            provider: providerKey,
            externalEventId: parsed.externalEventId,
            eventType: parsed.eventType,
            payloadHash: bodyHash,
            status: WebhookProcessingStatus.IGNORED,
            orderId: order.id,
            errorMessage: `Unmapped event type: ${parsed.eventType}`,
            processedAt: new Date(),
          },
        });
      }

      await tx.cafeOrderTrackingEvent.create({
        data: {
          orderId: order.id,
          eventType: parsed.mappedTrackingEvent,
          description: parsed.description,
          location: parsed.location || null,
          actorName: `${providerKey} Webhook`,
          isPublic: true,
          externalEventId: parsed.externalEventId,
        },
      });

      if (parsed.mappedFulfillmentStatus) {
        const orderUpdate: any = {
          fulfillmentStatus: parsed.mappedFulfillmentStatus,
          deliveryProvider: providerKey,
        };
        if (parsed.providerReferenceId && !order.deliveryProviderRef) {
          orderUpdate.deliveryProviderRef = parsed.providerReferenceId;
        }
        if (parsed.mappedFulfillmentStatus === FulfillmentStatus.DELIVERED) {
          orderUpdate.status = 'DELIVERED';
          orderUpdate.completedAt = order.completedAt || new Date();
        } else if (parsed.mappedFulfillmentStatus === FulfillmentStatus.OUT_FOR_DELIVERY) {
          orderUpdate.status = 'SHIPPED';
          orderUpdate.shippedAt = order.shippedAt || new Date();
        }
        await tx.cafeOrder.update({
          where: { id: order.id },
          data: orderUpdate,
        });
      }

      return tx.deliveryProviderWebhookEvent.create({
        data: {
          provider: providerKey,
          externalEventId: parsed.externalEventId,
          eventType: parsed.eventType,
          payloadHash: bodyHash,
          status: WebhookProcessingStatus.PROCESSED,
          orderId: order.id,
          processedAt: new Date(),
        },
      });
    });

    await auditService.log({
      action: 'DELIVERY_WEBHOOK_PROCESSED',
      entityType: 'CafeOrder',
      entityId: order?.id || parsed.externalEventId,
      details: {
        provider: providerKey,
        externalEventId: parsed.externalEventId,
        eventType: parsed.eventType,
        status: eventRecord.status,
      },
    });

    return {
      duplicate: false,
      eventRecord,
    };
  }
}

export const deliveryProviderService = new DeliveryProviderService();
