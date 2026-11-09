import { GiftCardPaymentMethod, GiftCardPaymentStatus } from '@prisma/client';

export interface PaymentInitiateRequest {
  giftCardId: string;
  amount: number;
  currency: string;
  paymentMethod: GiftCardPaymentMethod;
  customerNotes?: string;
  idempotencyKey?: string;
}

export interface PaymentInitiateResult {
  paymentId: string;
  status: GiftCardPaymentStatus;
  providerReference: string;
  instructions: string;
  paymentProofRequired: boolean;
  requiresManualConfirmation: boolean;
}

export interface PaymentVerifyResult {
  verified: boolean;
  status: GiftCardPaymentStatus;
  providerReference: string;
  confirmedAt?: Date;
  failureReason?: string;
}

export interface PaymentRefundRequest {
  paymentId: string;
  amount: number;
  reason: string;
}

export interface PaymentRefundResult {
  success: boolean;
  refundedAmount: number;
  status: GiftCardPaymentStatus;
  error?: string;
}

export interface IPaymentProvider {
  initiatePayment(req: PaymentInitiateRequest): Promise<PaymentInitiateResult>;
  verifyPayment(paymentId: string, reference: string): Promise<PaymentVerifyResult>;
  processRefund(req: PaymentRefundRequest): Promise<PaymentRefundResult>;
}
