import { DeliveryTrackingEventType, FulfillmentStatus } from '@prisma/client';

export interface DeliveryDispatchRequest {
  orderId: string;
  orderNumber: string;
  cafeId: string;
  cafeName: string;
  pickupAddress: string;
  deliveryAddress: string;
  recipientName: string;
  recipientPhone?: string | null;
  deliveryInstructions?: string | null;
}

export interface DeliveryDispatchResult {
  configured: boolean;
  providerCode: string;
  supportsRealTimeCarrierTracking: boolean;
  providerReferenceId?: string | null;
  message: string;
}

export interface ParsedWebhookEvent {
  externalEventId: string;
  eventType: string;
  mappedTrackingEvent?: DeliveryTrackingEventType;
  mappedFulfillmentStatus?: FulfillmentStatus;
  orderNumber?: string;
  providerReferenceId?: string;
  description: string;
  location?: string;
  occurredAt?: Date;
}

export interface IDeliveryProvider {
  readonly providerCode: string;
  readonly supportsRealTimeCarrierTracking: boolean;

  createDispatch(req: DeliveryDispatchRequest): Promise<DeliveryDispatchResult>;

  verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, secret?: string | null): boolean;

  parseWebhookEvent(payload: any): ParsedWebhookEvent;
}
