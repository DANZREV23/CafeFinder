import { 
  IPaymentProvider, 
  PaymentInitiateRequest, 
  PaymentInitiateResult, 
  PaymentVerifyResult, 
  PaymentRefundRequest, 
  PaymentRefundResult 
} from './payment.types.js';
import { GiftCardPaymentMethod, GiftCardPaymentStatus } from '@prisma/client';

export class ManualPaymentProvider implements IPaymentProvider {
  async initiatePayment(req: PaymentInitiateRequest): Promise<PaymentInitiateResult> {
    const providerReference = `MANUAL-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    
    let instructions = '';
    let paymentProofRequired = false;

    switch (req.paymentMethod) {
      case GiftCardPaymentMethod.GCASH_QR_MANUAL:
        instructions = `Please send PHP ${req.amount.toFixed(2)} to the cafe's registered GCash account and provide the GCash Reference Number or upload payment screenshot.`;
        paymentProofRequired = true;
        break;
      case GiftCardPaymentMethod.BANK_TRANSFER_VERIFIED:
        instructions = `Please transfer PHP ${req.amount.toFixed(2)} to the cafe's business bank account and provide the deposit/transfer reference.`;
        paymentProofRequired = true;
        break;
      case GiftCardPaymentMethod.MANUAL_OVER_THE_COUNTER:
      default:
        instructions = `Please visit the cafe cashier to pay PHP ${req.amount.toFixed(2)} via Cash, Card, or GCash. Staff will confirm receipt to activate your gift card.`;
        paymentProofRequired = false;
        break;
    }

    return {
      paymentId: '', // Filled in by caller when record created
      status: GiftCardPaymentStatus.PENDING,
      providerReference,
      instructions,
      paymentProofRequired,
      requiresManualConfirmation: true,
    };
  }

  async verifyPayment(paymentId: string, reference: string): Promise<PaymentVerifyResult> {
    // Manual payments require authorized human/staff verification
    return {
      verified: false,
      status: GiftCardPaymentStatus.PENDING,
      providerReference: reference,
      failureReason: 'Manual payments require owner or administrator confirmation',
    };
  }

  async processRefund(req: PaymentRefundRequest): Promise<PaymentRefundResult> {
    return {
      success: true,
      refundedAmount: req.amount,
      status: GiftCardPaymentStatus.REFUNDED,
    };
  }
}
