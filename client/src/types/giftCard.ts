export type GiftCardProductStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'ARCHIVED';

export type GiftCardStatus = 
  | 'PENDING_PAYMENT'
  | 'PENDING_ISSUANCE'
  | 'ACTIVE'
  | 'PARTIALLY_REDEEMED'
  | 'FULLY_REDEEMED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'SUSPENDED';

export type GiftCardTransactionType = 
  | 'ISSUANCE'
  | 'REDEMPTION'
  | 'REFUND'
  | 'ADJUSTMENT'
  | 'REVERSAL'
  | 'EXPIRATION';

export type GiftCardPaymentStatus = 
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'REFUNDED';

export type GiftCardPaymentMethod = 
  | 'MANUAL_OVER_THE_COUNTER'
  | 'BANK_TRANSFER_VERIFIED'
  | 'GCASH_QR_MANUAL'
  | 'PROVIDER_CHECKOUT';

export interface CafeGiftCardProduct {
  id: string;
  cafeId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  currency: string;
  isCustomAmount: boolean;
  fixedAmount?: number | null;
  minimumAmount?: number | null;
  maximumAmount?: number | null;
  status: GiftCardProductStatus;
  termsAndConditions?: string | null;
  validityDays?: number | null;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
  updatedAt: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city?: string;
    address?: string;
    coverImage?: string;
  };
  _count?: {
    giftCards?: number;
  };
}

export interface CafeGiftCardTransaction {
  id: string;
  giftCardId: string;
  type: GiftCardTransactionType;
  amount: number;
  balanceAfter: number;
  currency: string;
  referenceType?: string | null;
  referenceId?: string | null;
  description: string;
  notes?: string | null;
  createdAt: string;
}

export interface CafeGiftCardPayment {
  id: string;
  giftCardId: string;
  amount: number;
  currency: string;
  paymentMethod: GiftCardPaymentMethod;
  status: GiftCardPaymentStatus;
  providerReference?: string | null;
  paymentProofUrl?: string | null;
  customerNotes?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
}

export interface CafeGiftCard {
  id: string;
  productId: string;
  cafeId: string;
  purchaserUserId?: string | null;
  recipientUserId?: string | null;
  recipientName: string;
  recipientEmail: string;
  senderName: string;
  personalMessage?: string | null;
  currency: string;
  originalAmount: number;
  currentBalance: number;
  status: GiftCardStatus;
  codeHint: string;
  code?: string; // Decrypted code, only present when explicitly revealed or claimed
  claimToken?: string;
  deliveryMethod: string;
  deliveryStatus: string;
  deliveredAt?: string | null;
  issuedAt?: string | null;
  activatedAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city?: string;
    address?: string;
    phone?: string;
  };
  product?: {
    id: string;
    name: string;
    imageUrl?: string | null;
  };
  productName?: string;
  paymentStatus?: GiftCardPaymentStatus | null;
  paymentId?: string | null;
  paymentMethod?: GiftCardPaymentMethod | null;
  providerReference?: string | null;
  paymentProofUrl?: string | null;
  customerNotes?: string | null;
  transactions?: CafeGiftCardTransaction[];
  payments?: CafeGiftCardPayment[];
  latestPayment?: {
    id: string;
    status: GiftCardPaymentStatus;
    method?: GiftCardPaymentMethod;
    paymentMethod?: GiftCardPaymentMethod;
    amount: number;
    providerReference?: string | null;
    paymentProofUrl?: string | null;
    customerNotes?: string | null;
  } | null;
}

export interface IssueOverTheCounterInput {
  productId?: string;
  amount: number;
  recipientName?: string;
  recipientEmail?: string;
  senderName?: string;
  personalMessage?: string;
  paymentMethod?: GiftCardPaymentMethod;
  receiptReference?: string;
  notes?: string;
  validityDays?: number;
  activateImmediately?: boolean;
}

export interface IssueOverTheCounterResult {
  cardId: string;
  code: string;
  codeHint: string;
  claimToken?: string;
  amount: number;
  currency: string;
  status: GiftCardStatus;
  recipientName: string;
  recipientEmail?: string;
  senderName: string;
  cafeName: string;
  expiresAt?: string | null;
  paymentId: string;
  paymentStatus: GiftCardPaymentStatus;
  receiptReference?: string | null;
  createdAt: string;
}

export interface PurchaseGiftCardInput {
  productId: string;
  customAmount?: number;
  recipientName: string;
  recipientEmail: string;
  senderName: string;
  personalMessage?: string;
  deliveryMethod?: 'EMAIL' | 'SELF';
  paymentMethod?: GiftCardPaymentMethod;
  customerNotes?: string;
  idempotencyKey?: string;
}

export interface GiftCardValidationResult {
  valid: boolean;
  cardId: string;
  cafeName: string;
  recipientName: string;
  senderName: string;
  currency: string;
  originalAmount: number;
  currentBalance: number;
  codeHint: string;
  expiresAt?: string | null;
  status: GiftCardStatus;
}

export interface OwnerGiftCardAnalytics {
  activeCount?: number;
  redeemedCount?: number;
  totalCardsCount?: number;
  grossIssuedValue?: number;
  totalRedeemedValue?: number;
  outstandingLiability?: number;
  expiredUnredeemedValue?: number;
  totalIssuedCount?: number;
  totalFaceValueIssued?: number;
  totalOutstandingBalance?: number;
  totalRedemptionCount?: number;
  partiallyRedeemedCount?: number;
  fullyRedeemedCount?: number;
  expiredCount?: number;
  cancelledCount?: number;
  currency?: string;
  recentTransactions?: Array<{
    id: string;
    type: GiftCardTransactionType;
    amount: number;
    balanceAfter: number;
    description: string;
    createdAt: string;
    giftCard: {
      codeHint: string;
      recipientName: string;
    };
  }>;
}
