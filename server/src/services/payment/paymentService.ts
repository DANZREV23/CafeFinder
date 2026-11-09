import { prisma } from '../../config/database.js';
import { 
  IPaymentProvider, 
  PaymentInitiateRequest, 
  PaymentInitiateResult 
} from './payment.types.js';
import { ManualPaymentProvider } from './manual.provider.js';
import { GiftCardPaymentMethod, GiftCardPaymentStatus, Role } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';

export class PaymentService {
  private manualProvider = new ManualPaymentProvider();

  private getProvider(method: GiftCardPaymentMethod): IPaymentProvider {
    switch (method) {
      case GiftCardPaymentMethod.GCASH_QR_MANUAL:
      case GiftCardPaymentMethod.BANK_TRANSFER_VERIFIED:
      case GiftCardPaymentMethod.MANUAL_OVER_THE_COUNTER:
      default:
        return this.manualProvider;
    }
  }

  async initiateGiftCardPayment(
    giftCardId: string,
    amount: number,
    currency: string,
    method: GiftCardPaymentMethod,
    customerNotes?: string,
    idempotencyKey?: string
  ): Promise<PaymentInitiateResult & { paymentRecordId: string }> {
    if (amount <= 0) {
      throw new AppError('Payment amount must be greater than zero', 400);
    }

    const provider = this.getProvider(method);
    const initResult = await provider.initiatePayment({
      giftCardId,
      amount,
      currency,
      paymentMethod: method,
      customerNotes,
      idempotencyKey,
    });

    const payment = await prisma.cafeGiftCardPayment.create({
      data: {
        giftCardId,
        amount,
        currency,
        paymentMethod: method,
        status: initResult.status,
        providerReference: initResult.providerReference,
        customerNotes,
        idempotencyKey: idempotencyKey || undefined,
      },
    });

    return {
      ...initResult,
      paymentId: payment.id,
      paymentRecordId: payment.id,
    };
  }

  async submitPaymentProof(
    paymentId: string,
    userId: string,
    proofUrl: string,
    notes?: string
  ) {
    const payment = await prisma.cafeGiftCardPayment.findUnique({
      where: { id: paymentId },
      include: { giftCard: true },
    });

    if (!payment) {
      throw new AppError('Payment record not found', 404);
    }

    if (payment.giftCard.purchaserUserId && payment.giftCard.purchaserUserId !== userId) {
      throw new AppError('Not authorized to update this payment', 403);
    }

    if (payment.status === GiftCardPaymentStatus.PAID) {
      throw new AppError('Payment is already confirmed and paid', 400);
    }

    return prisma.cafeGiftCardPayment.update({
      where: { id: paymentId },
      data: {
        paymentProofUrl: proofUrl,
        customerNotes: notes ? `${payment.customerNotes || ''}\nProof Note: ${notes}`.trim() : payment.customerNotes,
        status: GiftCardPaymentStatus.PROCESSING,
      },
    });
  }

  async confirmManualPayment(
    paymentId: string,
    confirmedByUserId: string,
    referenceNote?: string
  ) {
    const payment = await prisma.cafeGiftCardPayment.findUnique({
      where: { id: paymentId },
      include: {
        giftCard: {
          include: { cafe: true },
        },
      },
    });

    if (!payment) {
      throw new AppError('Payment record not found', 404);
    }

    if (payment.status === GiftCardPaymentStatus.PAID) {
      throw new AppError('Payment has already been confirmed', 400);
    }

    // Verify authorized user (must be cafe owner or platform admin)
    const user = await prisma.user.findUnique({ where: { id: confirmedByUserId } });
    if (!user) throw new AppError('User not found', 404);

    const isOwner = payment.giftCard.cafe.ownerId === confirmedByUserId;
    const isAdmin = user.role === Role.ADMIN;

    if (!isOwner && !isAdmin) {
      throw new AppError('Only the cafe owner or administrator can confirm payment', 403);
    }

    const updatedPayment = await prisma.cafeGiftCardPayment.update({
      where: { id: paymentId },
      data: {
        status: GiftCardPaymentStatus.PAID,
        confirmedByUserId,
        confirmedAt: new Date(),
        customerNotes: referenceNote ? `${payment.customerNotes || ''}\nConfirmation Note: ${referenceNote}`.trim() : payment.customerNotes,
      },
    });

    return updatedPayment;
  }
}

export const paymentService = new PaymentService();
