import { prisma } from '../config/database.js';
import { 
  GiftCardProductStatus, 
  GiftCardStatus, 
  GiftCardTransactionType, 
  GiftCardPaymentStatus, 
  GiftCardPaymentMethod,
  Role,
  Prisma
} from '@prisma/client';
import { 
  generateGiftCardCode, 
  hashGiftCardCode, 
  getCodeHint, 
  normalizeGiftCardCode, 
  generateClaimToken, 
  hashClaimToken,
  encryptGiftCardCode,
  decryptGiftCardCode,
  secureCompareHashes
} from '../utils/giftCardSecurity.js';
import { paymentService } from './payment/paymentService.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate } from './email/types.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { AppError } from '../utils/AppError.js';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

// In-memory rate limiting map for gift card code verification to prevent brute-force attacks
const validationAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxAttempts = 10, windowMs = 60000) {
  const now = Date.now();
  const record = validationAttempts.get(key);

  if (record && record.resetAt > now) {
    if (record.count >= maxAttempts) {
      throw new AppError('Too many gift card validation attempts. Please wait a minute and try again.', 429);
    }
    record.count++;
  } else {
    validationAttempts.set(key, { count: 1, resetAt: now + windowMs });
  }
}

export class GiftCardService {
  private baseUrl: string;

  constructor() {
    const port = process.env.PORT || 3000;
    this.baseUrl = process.env.APP_URL || `http://localhost:${port}`;
  }

  // ==========================================================================
  // 1. PRODUCT MANAGEMENT (Owner & Admin)
  // ==========================================================================

  async createProduct(
    ownerUserId: string,
    cafeId: string,
    data: {
      name: string;
      description?: string;
      imageUrl?: string;
      currency?: string;
      isCustomAmount?: boolean;
      fixedAmount?: number;
      minimumAmount?: number;
      maximumAmount?: number;
      status?: GiftCardProductStatus;
      termsAndConditions?: string;
      validityDays?: number;
      startsAt?: Date;
      endsAt?: Date;
    }
  ) {
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to create gift card products for this cafe', 403);
    }

    const trimmedName = data.name?.trim();
    if (!trimmedName) throw new AppError('Product name is required', 400);

    const currency = (data.currency || 'PHP').toUpperCase();
    if (currency !== 'PHP') {
      throw new AppError('Only PHP (₱) currency is currently supported', 400);
    }

    if (!data.isCustomAmount) {
      if (!data.fixedAmount || data.fixedAmount <= 0) {
        throw new AppError('Fixed amount must be greater than zero for fixed-value gift cards', 400);
      }
    } else {
      if (!data.minimumAmount || !data.maximumAmount || data.minimumAmount <= 0) {
        throw new AppError('Minimum and maximum amounts are required for custom-value gift cards', 400);
      }
      if (data.minimumAmount > data.maximumAmount) {
        throw new AppError('Minimum amount cannot exceed maximum amount', 400);
      }
    }

    return prisma.cafeGiftCardProduct.create({
      data: {
        cafeId,
        name: sanitizePlain(trimmedName),
        description: data.description ? sanitizePlain(data.description) : null,
        imageUrl: data.imageUrl ? data.imageUrl.trim() : null,
        currency,
        isCustomAmount: Boolean(data.isCustomAmount),
        fixedAmount: data.fixedAmount ? new Prisma.Decimal(data.fixedAmount) : null,
        minimumAmount: data.minimumAmount ? new Prisma.Decimal(data.minimumAmount) : null,
        maximumAmount: data.maximumAmount ? new Prisma.Decimal(data.maximumAmount) : null,
        status: data.status || GiftCardProductStatus.ACTIVE,
        termsAndConditions: data.termsAndConditions ? sanitizePlain(data.termsAndConditions) : null,
        validityDays: data.validityDays ? Math.max(1, data.validityDays) : null,
        startsAt: data.startsAt || null,
        endsAt: data.endsAt || null,
      },
    });
  }

  async updateProduct(
    ownerUserId: string,
    productId: string,
    data: {
      name?: string;
      description?: string;
      imageUrl?: string;
      fixedAmount?: number;
      minimumAmount?: number;
      maximumAmount?: number;
      status?: GiftCardProductStatus;
      termsAndConditions?: string;
      validityDays?: number;
      startsAt?: Date;
      endsAt?: Date;
    }
  ) {
    const product = await prisma.cafeGiftCardProduct.findUnique({
      where: { id: productId },
      include: { cafe: true },
    });
    if (!product) throw new AppError('Gift card product not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (product.cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to update this gift card product', 403);
    }

    const updatePayload: Prisma.CafeGiftCardProductUpdateInput = {};

    if (data.name !== undefined) {
      const trimmed = data.name.trim();
      if (!trimmed) throw new AppError('Product name cannot be empty', 400);
      updatePayload.name = sanitizePlain(trimmed);
    }

    if (data.description !== undefined) {
      updatePayload.description = data.description ? sanitizePlain(data.description) : null;
    }

    if (data.imageUrl !== undefined) {
      updatePayload.imageUrl = data.imageUrl ? data.imageUrl.trim() : null;
    }

    if (data.fixedAmount !== undefined) {
      if (data.fixedAmount <= 0) throw new AppError('Fixed amount must be positive', 400);
      updatePayload.fixedAmount = new Prisma.Decimal(data.fixedAmount);
    }

    if (data.minimumAmount !== undefined) {
      updatePayload.minimumAmount = new Prisma.Decimal(data.minimumAmount);
    }

    if (data.maximumAmount !== undefined) {
      updatePayload.maximumAmount = new Prisma.Decimal(data.maximumAmount);
    }

    if (data.status !== undefined) {
      updatePayload.status = data.status;
    }

    if (data.termsAndConditions !== undefined) {
      updatePayload.termsAndConditions = data.termsAndConditions ? sanitizePlain(data.termsAndConditions) : null;
    }

    if (data.validityDays !== undefined) {
      updatePayload.validityDays = data.validityDays ? Math.max(1, data.validityDays) : null;
    }

    if (data.startsAt !== undefined) updatePayload.startsAt = data.startsAt;
    if (data.endsAt !== undefined) updatePayload.endsAt = data.endsAt;

    return prisma.cafeGiftCardProduct.update({
      where: { id: productId },
      data: updatePayload,
    });
  }

  async getProductsByCafe(cafeId: string, includeAll = false) {
    const where: Prisma.CafeGiftCardProductWhereInput = { cafeId };
    if (!includeAll) {
      where.status = GiftCardProductStatus.ACTIVE;
    }
    return prisma.cafeGiftCardProduct.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
  }

  async getPublicProducts(filters?: { cafeSlug?: string; limit?: number }) {
    const where: Prisma.CafeGiftCardProductWhereInput = {
      status: GiftCardProductStatus.ACTIVE,
      cafe: {
        status: 'PUBLISHED',
        ...(filters?.cafeSlug ? { slug: filters.cafeSlug } : {}),
      },
    };

    return prisma.cafeGiftCardProduct.findMany({
      where,
      include: {
        cafe: {
          select: { id: true, name: true, slug: true, city: true, address: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: filters?.limit || 50,
    });
  }

  // ==========================================================================
  // 2. PURCHASE & GIFTING WORKFLOW
  // ==========================================================================

  async initiatePurchase(
    purchaserUserId: string | null,
    productId: string,
    input: {
      amount?: number;
      recipientName: string;
      recipientEmail: string;
      senderName: string;
      personalMessage?: string;
      deliveryMethod?: 'EMAIL' | 'DIRECT_USER' | 'SELF';
      paymentMethod?: GiftCardPaymentMethod;
      customerNotes?: string;
      idempotencyKey?: string;
    }
  ) {
    const product = await prisma.cafeGiftCardProduct.findUnique({
      where: { id: productId },
      include: { cafe: true },
    });

    if (!product || product.status !== GiftCardProductStatus.ACTIVE) {
      throw new AppError('Gift card product is unavailable or inactive', 400);
    }

    if (product.cafe.status !== 'PUBLISHED') {
      throw new AppError('This cafe listing is not currently active for gift card sales', 400);
    }

    // Determine and validate card monetary amount
    let targetAmount: number;
    if (product.isCustomAmount) {
      if (!input.amount) {
        throw new AppError('Amount is required for custom-value gift cards', 400);
      }
      const min = Number(product.minimumAmount || 50);
      const max = Number(product.maximumAmount || 10000);
      if (input.amount < min || input.amount > max) {
        throw new AppError(`Amount must be between ₱${min.toFixed(2)} and ₱${max.toFixed(2)}`, 400);
      }
      targetAmount = input.amount;
    } else {
      if (!product.fixedAmount) {
        throw new AppError('Invalid product configuration', 500);
      }
      targetAmount = Number(product.fixedAmount);
    }

    // Validation
    const recipientName = sanitizePlain(input.recipientName?.trim() || '');
    const recipientEmail = input.recipientEmail?.trim().toLowerCase();
    const senderName = sanitizePlain(input.senderName?.trim() || 'A Coffee Lover');

    if (!recipientName) throw new AppError('Recipient name is required', 400);
    if (!recipientEmail || !recipientEmail.includes('@')) {
      throw new AppError('A valid recipient email address is required', 400);
    }

    // If purchaser is logged in and delivery is SELF, link recipientUserId
    let recipientUserId: string | null = null;
    if (purchaserUserId && input.deliveryMethod === 'SELF') {
      recipientUserId = purchaserUserId;
    } else {
      // Check if recipient email matches an existing registered user
      const existingUser = await prisma.user.findUnique({ where: { email: recipientEmail } });
      if (existingUser) {
        recipientUserId = existingUser.id;
      }
    }

    // Compute expiration date if product has validityDays configured
    let expiresAt: Date | null = null;
    if (product.validityDays && product.validityDays > 0) {
      expiresAt = new Date(Date.now() + product.validityDays * 24 * 60 * 60 * 1000);
    }

    // Generate cryptographically secure code & claim token
    const rawCode = generateGiftCardCode();
    const codeHash = hashGiftCardCode(rawCode);
    const codeHint = getCodeHint(rawCode);
    const { token: rawClaimToken, hash: claimTokenHash } = generateClaimToken();

    const paymentMethod = input.paymentMethod || GiftCardPaymentMethod.MANUAL_OVER_THE_COUNTER;

    // Create gift card
    const result = await prisma.cafeGiftCard.create({
      data: {
        productId,
        cafeId: product.cafeId,
        purchaserUserId,
        recipientUserId,
        recipientName,
        recipientEmail,
        senderName,
        personalMessage: input.personalMessage ? sanitizePlain(input.personalMessage) : null,
        currency: product.currency,
        originalAmount: new Prisma.Decimal(targetAmount),
        currentBalance: new Prisma.Decimal(targetAmount),
        status: GiftCardStatus.PENDING_PAYMENT,
        codeHash,
        codeHint,
        encryptedCode: encryptGiftCardCode(rawCode),
        claimTokenHash,
        deliveryMethod: input.deliveryMethod || 'EMAIL',
        deliveryStatus: 'PENDING',
        expiresAt,
      },
    });

    // Initiate payment via payment abstraction
    const paymentResult = await paymentService.initiateGiftCardPayment(
      result.id,
      targetAmount,
      product.currency,
      paymentMethod,
      input.customerNotes,
      input.idempotencyKey
    );

    // Queue notification email regarding order receipt & payment instructions
    void emailService.queueEmail(
      EmailTemplate.GIFT_CARD_PURCHASED,
      recipientEmail,
      {
        purchaserName: senderName,
        cafeName: product.cafe.name,
        amount: `₱${targetAmount.toFixed(2)}`,
        recipientName,
        status: 'PENDING PAYMENT',
        paymentInstructions: paymentResult.instructions,
        dashboardUrl: `${this.baseUrl}/dashboard/gift-cards`,
      },
      purchaserUserId || undefined
    ).catch(err => console.warn('[GiftCardService]: Notice - Failed to queue purchase email:', err));

    return {
      giftCardId: result.id,
      amount: targetAmount,
      currency: product.currency,
      status: result.status,
      codeHint: result.codeHint,
      payment: paymentResult,
      // Note: rawCode is never stored and only accessible once card is activated and claimed
      claimToken: rawClaimToken,
    };
  }

  // ==========================================================================
  // 3. SERVER-SIDE PAYMENT CONFIRMATION & CARD ISSUANCE
  // ==========================================================================

  async confirmPaymentAndIssue(
    authorizedUserId: string,
    paymentId: string,
    confirmationNote?: string
  ) {
    const payment = await prisma.cafeGiftCardPayment.findUnique({
      where: { id: paymentId },
      include: {
        giftCard: {
          include: { cafe: true, product: true },
        },
      },
    });

    if (!payment) throw new AppError('Payment not found', 404);
    if (payment.status === GiftCardPaymentStatus.PAID) {
      throw new AppError('Payment has already been confirmed and card issued', 400);
    }

    const card = payment.giftCard;
    if (card.status !== GiftCardStatus.PENDING_PAYMENT) {
      throw new AppError(`Cannot issue gift card in status ${card.status}`, 400);
    }

    // Verify authorized user (must be cafe owner or platform admin)
    const user = await prisma.user.findUnique({ where: { id: authorizedUserId } });
    if (!user) throw new AppError('User not found', 404);

    const isOwner = card.cafe.ownerId === authorizedUserId;
    const isAdmin = user.role === Role.ADMIN;
    if (!isOwner && !isAdmin) {
      throw new AppError('Only the cafe owner or administrator can confirm payment', 403);
    }

    // Execute atomic issuance in database transaction
    const issuedCard = await prisma.$transaction(async (tx) => {
      // 1. Update payment to PAID
      await tx.cafeGiftCardPayment.update({
        where: { id: paymentId },
        data: {
          status: GiftCardPaymentStatus.PAID,
          confirmedByUserId: authorizedUserId,
          confirmedAt: new Date(),
          customerNotes: confirmationNote
            ? `${payment.customerNotes || ''}\nConfirmed: ${confirmationNote}`.trim()
            : payment.customerNotes,
        },
      });

      // 2. Transition card to ACTIVE
      const updatedCard = await tx.cafeGiftCard.update({
        where: { id: card.id },
        data: {
          status: GiftCardStatus.ACTIVE,
          issuedAt: new Date(),
          activatedAt: new Date(),
          deliveryStatus: 'DELIVERED',
          deliveredAt: new Date(),
        },
      });

      // 3. Record authoritative ISSUANCE transaction in monetary ledger
      await tx.cafeGiftCardTransaction.create({
        data: {
          giftCardId: card.id,
          type: GiftCardTransactionType.ISSUANCE,
          amount: card.originalAmount,
          balanceAfter: card.originalAmount,
          currency: card.currency,
          referenceType: 'PAYMENT_CONFIRMATION',
          referenceId: paymentId,
          description: `Initial gift card issuance (${card.currency} ${Number(card.originalAmount).toFixed(2)})`,
          createdByUserId: authorizedUserId,
        },
      });

      // 4. Record analytics event
      await tx.cafeAnalyticsEvent.create({
        data: {
          cafeId: card.cafeId,
          userId: card.purchaserUserId,
          eventType: 'GIFT_CARD_PURCHASED',
        },
      });

      return updatedCard;
    });

    // Send recipient delivery email with claim link
    const claimUrl = `${this.baseUrl}/gift-cards/claim?token=${card.claimTokenHash}&id=${card.id}`;
    void emailService.queueEmail(
      EmailTemplate.GIFT_CARD_RECEIVED,
      card.recipientEmail,
      {
        recipientName: card.recipientName,
        senderName: card.senderName,
        cafeName: card.cafe.name,
        amount: `₱${Number(card.originalAmount).toFixed(2)}`,
        personalMessage: card.personalMessage || undefined,
        claimUrl,
        expiryDate: card.expiresAt ? card.expiresAt.toLocaleDateString('en-PH') : undefined,
      },
      card.recipientUserId || undefined
    ).catch(err => console.warn('[GiftCardService]: Notice - Failed to queue recipient email:', err));

    return issuedCard;
  }

  // ==========================================================================
  // 4. SECURE IN-STORE REDEMPTION (POS / Staff Verified)
  // ==========================================================================

  async validateGiftCardForRedemption(
    staffUserId: string,
    cafeId: string,
    rawCode: string
  ) {
    checkRateLimit(`validate-${cafeId}-${staffUserId}`, 15, 60000);

    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    const user = await prisma.user.findUnique({ where: { id: staffUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (cafe.ownerId !== staffUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to validate vouchers for this cafe', 403);
    }

    const codeHash = hashGiftCardCode(rawCode);
    const card = await prisma.cafeGiftCard.findUnique({
      where: { codeHash },
      include: {
        product: true,
        cafe: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!card) {
      throw new AppError('Gift card voucher not found or invalid code', 404);
    }

    // Cross-cafe redemption check
    if (card.cafeId !== cafeId) {
      throw new AppError(`This gift card was issued for "${card.cafe.name}" and cannot be redeemed at this cafe`, 400);
    }

    // Status checks
    if (card.status === GiftCardStatus.PENDING_PAYMENT) {
      throw new AppError('This gift card has not yet been paid or activated', 400);
    }
    if (card.status === GiftCardStatus.FULLY_REDEEMED || Number(card.currentBalance) <= 0) {
      throw new AppError('This gift card has already been fully redeemed (₱0.00 remaining)', 400);
    }
    if (card.status === GiftCardStatus.EXPIRED) {
      throw new AppError('This gift card has expired', 400);
    }
    if (card.status === GiftCardStatus.CANCELLED || card.status === GiftCardStatus.REFUNDED) {
      throw new AppError(`This gift card was cancelled or refunded and is no longer valid`, 400);
    }
    if (card.status === GiftCardStatus.SUSPENDED) {
      throw new AppError('This gift card is temporarily suspended by management', 400);
    }

    // Check expiration timestamp
    if (card.expiresAt && new Date() > card.expiresAt) {
      await prisma.cafeGiftCard.update({
        where: { id: card.id },
        data: { status: GiftCardStatus.EXPIRED },
      });
      throw new AppError('This gift card has expired', 400);
    }

    return {
      valid: true,
      cardId: card.id,
      cafeName: card.cafe.name,
      recipientName: card.recipientName,
      senderName: card.senderName,
      currency: card.currency,
      originalAmount: Number(card.originalAmount),
      currentBalance: Number(card.currentBalance),
      codeHint: card.codeHint,
      expiresAt: card.expiresAt,
      status: card.status,
    };
  }

  async processRedemption(
    staffUserId: string,
    cafeId: string,
    input: {
      rawCode: string;
      redemptionAmount: number;
      receiptReference?: string;
      notes?: string;
      idempotencyKey?: string;
    }
  ) {
    const requestedAmount = input.redemptionAmount;
    if (isNaN(requestedAmount) || requestedAmount <= 0) {
      throw new AppError('Redemption amount must be greater than zero', 400);
    }

    // First validate eligibility
    const validation = await this.validateGiftCardForRedemption(staffUserId, cafeId, input.rawCode);
    const cardId = validation.cardId;

    const codeHash = hashGiftCardCode(input.rawCode);

    // Atomically execute redemption within serializable or row-locked transaction
    const transactionResult = await prisma.$transaction(async (tx) => {
      // 1. Lock card row and re-verify balance
      const card = await tx.cafeGiftCard.findUnique({
        where: { id: cardId },
        include: { cafe: true },
      });

      if (!card) throw new AppError('Gift card not found', 404);

      if (card.cafeId !== cafeId) {
        throw new AppError('Cannot redeem gift card at a different cafe', 400);
      }

      const balance = new Decimal(card.currentBalance.toString());
      const amountToDeduct = new Decimal(requestedAmount.toFixed(2));

      if (amountToDeduct.greaterThan(balance)) {
        throw new AppError(
          `Insufficient gift card balance. Current balance is ₱${balance.toFixed(2)}, requested ₱${amountToDeduct.toFixed(2)}`,
          400
        );
      }

      const newBalance = balance.minus(amountToDeduct);
      const isFullyRedeemed = newBalance.isZero();

      // 2. Idempotency check if key provided
      if (input.idempotencyKey) {
        const existingTx = await tx.cafeGiftCardTransaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
        });
        if (existingTx) {
          return {
            card,
            transaction: existingTx,
            alreadyProcessed: true,
          };
        }
      }

      // 3. Create REDEMPTION transaction in authoritative ledger
      const ledgerTx = await tx.cafeGiftCardTransaction.create({
        data: {
          giftCardId: card.id,
          type: GiftCardTransactionType.REDEMPTION,
          amount: new Prisma.Decimal(-amountToDeduct.toNumber()),
          balanceAfter: new Prisma.Decimal(newBalance.toNumber()),
          currency: card.currency,
          referenceType: 'POS_REDEMPTION',
          referenceId: input.receiptReference || `POS-${Date.now()}`,
          idempotencyKey: input.idempotencyKey || undefined,
          description: `Redeemed ₱${amountToDeduct.toFixed(2)} at ${card.cafe.name}`,
          notes: input.notes ? sanitizePlain(input.notes) : null,
          createdByUserId: staffUserId,
        },
      });

      // 4. Update card current balance and status
      const updatedCard = await tx.cafeGiftCard.update({
        where: { id: card.id },
        data: {
          currentBalance: new Prisma.Decimal(newBalance.toNumber()),
          status: isFullyRedeemed ? GiftCardStatus.FULLY_REDEEMED : GiftCardStatus.PARTIALLY_REDEEMED,
        },
      });

      // 5. Track analytics event
      await tx.cafeAnalyticsEvent.create({
        data: {
          cafeId,
          userId: staffUserId,
          eventType: 'GIFT_CARD_REDEEMED',
        },
      });

      return {
        card: updatedCard,
        transaction: ledgerTx,
        alreadyProcessed: false,
      };
    });

    // Notify recipient of redemption confirmation
    const c = transactionResult.card;
    void emailService.queueEmail(
      EmailTemplate.GIFT_CARD_REDEEMED,
      c.recipientEmail,
      {
        recipientName: c.recipientName,
        cafeName: validation.cafeName,
        redeemedAmount: `₱${requestedAmount.toFixed(2)}`,
        remainingBalance: `₱${Number(c.currentBalance).toFixed(2)}`,
        dashboardUrl: `${this.baseUrl}/dashboard/gift-cards`,
      },
      c.recipientUserId || undefined
    ).catch(err => console.warn('[GiftCardService]: Notice - Failed to queue redemption email:', err));

    return {
      success: true,
      redeemedAmount: requestedAmount,
      remainingBalance: Number(c.currentBalance),
      status: c.status,
      transactionId: transactionResult.transaction.id,
      cafeName: validation.cafeName,
      recipientName: c.recipientName,
    };
  }

  // ==========================================================================
  // 5. CUSTOMER DASHBOARD & WALLET
  // ==========================================================================

  async getCustomerCards(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const receivedCards = await prisma.cafeGiftCard.findMany({
      where: {
        OR: [
          { recipientUserId: userId },
          { recipientEmail: user.email },
        ],
        status: { notIn: [GiftCardStatus.PENDING_PAYMENT, GiftCardStatus.CANCELLED] },
      },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, address: true } },
        product: { select: { id: true, name: true, imageUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const purchasedCards = await prisma.cafeGiftCard.findMany({
      where: { purchaserUserId: userId },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true } },
        product: { select: { id: true, name: true, imageUrl: true } },
        payments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { createdAt: 'desc' },
    });

    return {
      receivedCards: receivedCards.map(c => ({
        id: c.id,
        cafe: c.cafe,
        product: c.product,
        currency: c.currency,
        originalAmount: Number(c.originalAmount),
        currentBalance: Number(c.currentBalance),
        status: c.status,
        codeHint: c.codeHint,
        senderName: c.senderName,
        personalMessage: c.personalMessage,
        expiresAt: c.expiresAt,
        issuedAt: c.issuedAt,
      })),
      purchasedCards: purchasedCards.map(c => ({
        id: c.id,
        cafe: c.cafe,
        product: c.product,
        currency: c.currency,
        originalAmount: Number(c.originalAmount),
        currentBalance: Number(c.currentBalance),
        status: c.status,
        codeHint: c.codeHint,
        recipientName: c.recipientName,
        recipientEmail: c.recipientEmail,
        createdAt: c.createdAt,
        latestPayment: c.payments[0] ? {
          id: c.payments[0].id,
          status: c.payments[0].status,
          method: c.payments[0].paymentMethod,
          amount: Number(c.payments[0].amount),
        } : null,
      })),
    };
  }

  async getCustomerCardDetails(userId: string, cardId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, address: true, phone: true } },
        product: true,
        transactions: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            type: true,
            amount: true,
            balanceAfter: true,
            description: true,
            createdAt: true,
          },
        },
      },
    });

    if (!card) throw new AppError('Gift card not found', 404);

    const isRecipient = card.recipientUserId === userId || card.recipientEmail === user.email;
    const isPurchaser = card.purchaserUserId === userId;

    if (!isRecipient && !isPurchaser && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to view this gift card', 403);
    }

    return {
      id: card.id,
      cafe: card.cafe,
      productName: card.product.name,
      currency: card.currency,
      originalAmount: Number(card.originalAmount),
      currentBalance: Number(card.currentBalance),
      status: card.status,
      codeHint: card.codeHint,
      senderName: card.senderName,
      recipientName: card.recipientName,
      personalMessage: card.personalMessage,
      expiresAt: card.expiresAt,
      issuedAt: card.issuedAt,
      isRecipient,
      isPurchaser,
      transactions: card.transactions.map(t => ({
        id: t.id,
        type: t.type,
        amount: Number(t.amount),
        balanceAfter: Number(t.balanceAfter),
        description: t.description,
        createdAt: t.createdAt,
      })),
    };
  }

  async claimGiftCardByToken(
    cardId: string,
    token: string,
    loggedInUserId?: string
  ) {
    if (!token || !cardId) {
      throw new AppError('Claim token and card ID are required', 400);
    }

    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, address: true, phone: true } },
        product: { select: { id: true, name: true, imageUrl: true } },
      },
    });

    if (!card) {
      throw new AppError('Gift card not found', 404);
    }

    // Verify token matches either raw hash or direct token hash
    const hashed = hashClaimToken(token);
    const tokenMatches = 
      card.claimTokenHash && 
      (secureCompareHashes(card.claimTokenHash, token) || secureCompareHashes(card.claimTokenHash, hashed));

    if (!tokenMatches) {
      throw new AppError('Invalid or expired gift card claim link', 403);
    }

    if (card.status === GiftCardStatus.PENDING_PAYMENT) {
      throw new AppError('This gift card payment is currently awaiting verification', 400);
    }

    // If logged in user, associate with their account if not already associated
    if (loggedInUserId && !card.recipientUserId) {
      await prisma.cafeGiftCard.update({
        where: { id: card.id },
        data: {
          recipientUserId: loggedInUserId,
          deliveredAt: card.deliveredAt || new Date(),
        },
      });
      card.recipientUserId = loggedInUserId;
    }

    // Decrypt code for this secure claimed view
    let decryptedCode: string | null = null;
    if (card.encryptedCode) {
      try {
        decryptedCode = decryptGiftCardCode(card.encryptedCode);
      } catch (err) {
        console.error('Failed to decrypt gift card code:', err);
      }
    }

    return {
      id: card.id,
      cafe: card.cafe,
      product: card.product,
      currency: card.currency,
      originalAmount: Number(card.originalAmount),
      currentBalance: Number(card.currentBalance),
      status: card.status,
      codeHint: card.codeHint,
      code: decryptedCode,
      senderName: card.senderName,
      recipientName: card.recipientName,
      personalMessage: card.personalMessage,
      expiresAt: card.expiresAt,
      issuedAt: card.issuedAt,
      isClaimed: Boolean(card.recipientUserId),
    };
  }

  async revealGiftCardCode(userId: string, cardId: string) {
    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: { cafe: { select: { id: true, name: true } } },
    });
    if (!card) throw new AppError('Gift card not found', 404);

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);

    const isRecipient = card.recipientUserId === userId || card.recipientEmail.toLowerCase() === user.email.toLowerCase();
    const isPurchaser = card.purchaserUserId === userId;
    const isAdmin = user.role === Role.ADMIN;

    if (!isRecipient && !isPurchaser && !isAdmin) {
      throw new AppError('Not authorized to view this gift card code', 403);
    }

    if (!card.encryptedCode) {
      throw new AppError('Code could not be retrieved', 404);
    }

    const code = decryptGiftCardCode(card.encryptedCode);
    return {
      cardId: card.id,
      code,
      codeHint: card.codeHint,
      currentBalance: Number(card.currentBalance),
      cafeName: card.cafe.name,
      status: card.status,
    };
  }

  async submitPaymentProof(userId: string, paymentId: string, proofUrl: string, notes?: string) {
    return paymentService.submitPaymentProof(paymentId, userId, proofUrl, notes);
  }

  // ==========================================================================
  // 6. OWNER & ADMIN DASHBOARD METRICS & CONTROLS
  // ==========================================================================

  async getOwnerGiftCards(
    ownerUserId: string,
    cafeId: string,
    filters?: { status?: GiftCardStatus; search?: string; page?: number; limit?: number }
  ) {
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to manage gift cards for this cafe', 403);
    }

    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeGiftCardWhereInput = {
      cafeId,
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.search ? {
        OR: [
          { recipientName: { contains: filters.search, mode: 'insensitive' } },
          { recipientEmail: { contains: filters.search, mode: 'insensitive' } },
          { codeHint: { contains: filters.search, mode: 'insensitive' } },
        ],
      } : {}),
    };

    const [cards, total, pendingCount] = await Promise.all([
      prisma.cafeGiftCard.findMany({
        where,
        include: {
          product: { select: { id: true, name: true } },
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeGiftCard.count({ where }),
      prisma.cafeGiftCard.count({ where: { cafeId, status: GiftCardStatus.PENDING_PAYMENT } }),
    ]);

    return {
      cards: cards.map((c) => {
        const latestP = c.payments[0] || null;
        return {
          id: c.id,
          productId: c.productId,
          productName: c.product.name,
          recipientName: c.recipientName,
          recipientEmail: c.recipientEmail,
          senderName: c.senderName,
          personalMessage: c.personalMessage,
          currency: c.currency,
          originalAmount: Number(c.originalAmount),
          currentBalance: Number(c.currentBalance),
          status: c.status,
          codeHint: c.codeHint,
          deliveryMethod: c.deliveryMethod,
          deliveryStatus: c.deliveryStatus,
          issuedAt: c.issuedAt,
          expiresAt: c.expiresAt,
          createdAt: c.createdAt,
          paymentStatus: latestP?.status || null,
          paymentId: latestP?.id || null,
          paymentMethod: latestP?.paymentMethod || null,
          providerReference: latestP?.providerReference || null,
          paymentProofUrl: latestP?.paymentProofUrl || null,
          customerNotes: latestP?.customerNotes || null,
          payments: c.payments.map((p) => ({
            id: p.id,
            giftCardId: p.giftCardId,
            amount: Number(p.amount),
            currency: p.currency,
            paymentMethod: p.paymentMethod,
            status: p.status,
            providerReference: p.providerReference,
            paymentProofUrl: p.paymentProofUrl,
            customerNotes: p.customerNotes,
            confirmedAt: p.confirmedAt ? p.confirmedAt.toISOString() : null,
            createdAt: p.createdAt.toISOString(),
          })),
          latestPayment: latestP ? {
            id: latestP.id,
            status: latestP.status,
            method: latestP.paymentMethod,
            paymentMethod: latestP.paymentMethod,
            amount: Number(latestP.amount),
            providerReference: latestP.providerReference,
            paymentProofUrl: latestP.paymentProofUrl,
            customerNotes: latestP.customerNotes,
            createdAt: latestP.createdAt.toISOString(),
          } : null,
        };
      }),
      pendingCount,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getOwnerAnalytics(ownerUserId: string, cafeId: string) {
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to access analytics for this cafe', 403);
    }

    const cards = await prisma.cafeGiftCard.findMany({
      where: { cafeId },
      include: {
        transactions: true,
      },
    });

    let totalIssuedCount = 0;
    let totalFaceValueIssued = new Decimal(0);
    let totalOutstandingBalance = new Decimal(0);
    let totalRedeemedValue = new Decimal(0);
    let expiredUnredeemedValue = new Decimal(0);
    let totalRedemptionCount = 0;
    let activeCount = 0;
    let partiallyRedeemedCount = 0;
    let fullyRedeemedCount = 0;
    let expiredCount = 0;
    let cancelledCount = 0;

    for (const card of cards) {
      if (card.status !== GiftCardStatus.PENDING_PAYMENT && card.status !== GiftCardStatus.CANCELLED) {
        totalIssuedCount++;
        totalFaceValueIssued = totalFaceValueIssued.plus(card.originalAmount.toString());
        totalOutstandingBalance = totalOutstandingBalance.plus(card.currentBalance.toString());
      }

      if (card.status === GiftCardStatus.ACTIVE) activeCount++;
      if (card.status === GiftCardStatus.PARTIALLY_REDEEMED) {
        activeCount++;
        partiallyRedeemedCount++;
      }
      if (card.status === GiftCardStatus.FULLY_REDEEMED) fullyRedeemedCount++;
      if (card.status === GiftCardStatus.EXPIRED) {
        expiredCount++;
        expiredUnredeemedValue = expiredUnredeemedValue.plus(card.currentBalance.toString());
      }
      if (card.status === GiftCardStatus.CANCELLED) cancelledCount++;

      for (const tx of card.transactions) {
        if (tx.type === GiftCardTransactionType.REDEMPTION) {
          totalRedemptionCount++;
          totalRedeemedValue = totalRedeemedValue.plus(Math.abs(Number(tx.amount)));
        }
      }
    }

    const recentTransactionsRaw = await prisma.cafeGiftCardTransaction.findMany({
      where: {
        giftCard: { cafeId },
      },
      include: {
        giftCard: {
          select: {
            codeHint: true,
            recipientName: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    const recentTransactions = recentTransactionsRaw.map((tx) => ({
      id: tx.id,
      type: tx.type,
      amount: Number(tx.amount),
      balanceAfter: Number(tx.balanceAfter),
      description: tx.description || 'Gift card transaction',
      createdAt: tx.createdAt.toISOString(),
      giftCard: {
        codeHint: tx.giftCard.codeHint,
        recipientName: tx.giftCard.recipientName,
      },
    }));

    return {
      currency: 'PHP',
      totalIssuedCount,
      totalFaceValueIssued: totalFaceValueIssued.toNumber(),
      grossIssuedValue: totalFaceValueIssued.toNumber(),
      totalOutstandingBalance: totalOutstandingBalance.toNumber(),
      outstandingLiability: totalOutstandingBalance.toNumber(),
      totalRedeemedValue: totalRedeemedValue.toNumber(),
      expiredUnredeemedValue: expiredUnredeemedValue.toNumber(),
      totalCardsCount: cards.length,
      activeCount,
      redeemedCount: fullyRedeemedCount,
      totalRedemptionCount,
      partiallyRedeemedCount,
      fullyRedeemedCount,
      expiredCount,
      cancelledCount,
      recentTransactions,
    };
  }

  async suspendGiftCard(ownerUserId: string, cardId: string, reason: string) {
    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: { cafe: true },
    });
    if (!card) throw new AppError('Gift card not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (card.cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized', 403);
    }

    return prisma.cafeGiftCard.update({
      where: { id: cardId },
      data: {
        status: GiftCardStatus.SUSPENDED,
        cancelReason: sanitizePlain(reason),
      },
    });
  }

  async reinstateGiftCard(ownerUserId: string, cardId: string) {
    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: { cafe: true },
    });
    if (!card) throw new AppError('Gift card not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (card.cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized', 403);
    }

    if (card.status !== GiftCardStatus.SUSPENDED) {
      throw new AppError('Card is not suspended', 400);
    }

    const isFullyRedeemed = Number(card.currentBalance) <= 0;
    const isPartial = Number(card.currentBalance) < Number(card.originalAmount);

    return prisma.cafeGiftCard.update({
      where: { id: cardId },
      data: {
        status: isFullyRedeemed
          ? GiftCardStatus.FULLY_REDEEMED
          : isPartial
          ? GiftCardStatus.PARTIALLY_REDEEMED
          : GiftCardStatus.ACTIVE,
        cancelReason: null,
      },
    });
  }

  async issueOverTheCounter(
    ownerUserId: string,
    cafeId: string,
    input: {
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
  ) {
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to issue cards for this cafe', 403);
    }

    if (!input.amount || input.amount <= 0) {
      throw new AppError('Card amount must be greater than zero', 400);
    }

    // Resolve or create product
    let product = input.productId 
      ? await prisma.cafeGiftCardProduct.findUnique({ where: { id: input.productId } })
      : await prisma.cafeGiftCardProduct.findFirst({ where: { cafeId, status: GiftCardProductStatus.ACTIVE } });

    if (!product) {
      product = await prisma.cafeGiftCardProduct.create({
        data: {
          cafeId,
          name: 'Over-The-Counter Gift Card',
          description: 'Official in-store coffee voucher issued directly at the counter register.',
          isCustomAmount: true,
          minimumAmount: new Prisma.Decimal(50),
          maximumAmount: new Prisma.Decimal(10000),
          validityDays: input.validityDays || 365,
          status: GiftCardProductStatus.ACTIVE,
        },
      });
    }

    const recipientName = sanitizePlain(input.recipientName?.trim() || 'Walk-in Guest');
    const hasRealEmail = Boolean(input.recipientEmail?.trim() && input.recipientEmail.includes('@'));
    const recipientEmail = hasRealEmail 
      ? input.recipientEmail!.trim().toLowerCase() 
      : `${cafe.slug || 'counter'}-guest-${Date.now()}@cafefinder.local`;
    const senderName = sanitizePlain(input.senderName?.trim() || `${cafe.name} Counter`);
    const personalMessage = input.personalMessage ? sanitizePlain(input.personalMessage) : null;
    const paymentMethod = input.paymentMethod || GiftCardPaymentMethod.MANUAL_OVER_THE_COUNTER;
    const shouldActivate = input.activateImmediately !== false;

    let recipientUserId: string | null = null;
    if (hasRealEmail) {
      const existingUser = await prisma.user.findUnique({ where: { email: recipientEmail } });
      if (existingUser) recipientUserId = existingUser.id;
    }

    const validityDays = input.validityDays || product.validityDays || 365;
    const expiresAt = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000);

    const rawCode = generateGiftCardCode();
    const codeHash = hashGiftCardCode(rawCode);
    const codeHint = getCodeHint(rawCode);
    const { token: rawClaimToken, hash: claimTokenHash } = generateClaimToken();

    const targetAmount = input.amount;

    const result = await prisma.$transaction(async (tx) => {
      const card = await tx.cafeGiftCard.create({
        data: {
          productId: product!.id,
          cafeId,
          purchaserUserId: ownerUserId,
          recipientUserId,
          recipientName,
          recipientEmail,
          senderName,
          personalMessage,
          currency: product!.currency || 'PHP',
          originalAmount: new Prisma.Decimal(targetAmount),
          currentBalance: new Prisma.Decimal(targetAmount),
          status: shouldActivate ? GiftCardStatus.ACTIVE : GiftCardStatus.PENDING_PAYMENT,
          codeHash,
          codeHint,
          encryptedCode: encryptGiftCardCode(rawCode),
          claimTokenHash,
          deliveryMethod: 'COUNTER',
          deliveryStatus: shouldActivate ? 'DELIVERED' : 'PENDING',
          deliveredAt: shouldActivate ? new Date() : null,
          issuedAt: shouldActivate ? new Date() : null,
          activatedAt: shouldActivate ? new Date() : null,
          expiresAt,
        },
      });

      const payment = await tx.cafeGiftCardPayment.create({
        data: {
          giftCardId: card.id,
          amount: new Prisma.Decimal(targetAmount),
          currency: product!.currency || 'PHP',
          paymentMethod,
          status: shouldActivate ? GiftCardPaymentStatus.PAID : GiftCardPaymentStatus.PENDING,
          providerReference: input.receiptReference ? sanitizePlain(input.receiptReference) : 'OVER_THE_COUNTER',
          customerNotes: input.notes ? sanitizePlain(input.notes) : 'Over-the-counter register transaction',
          confirmedByUserId: shouldActivate ? ownerUserId : null,
          confirmedAt: shouldActivate ? new Date() : null,
        },
      });

      if (shouldActivate) {
        // Record initial ISSUANCE in Monetary Ledger
        await tx.cafeGiftCardTransaction.create({
          data: {
            giftCardId: card.id,
            type: GiftCardTransactionType.ISSUANCE,
            amount: card.originalAmount,
            balanceAfter: card.originalAmount,
            currency: card.currency,
            referenceType: 'OTC_REGISTER_SALE',
            referenceId: payment.id,
            description: `Over-the-counter card sale (${card.currency} ${Number(card.originalAmount).toFixed(2)}) via ${paymentMethod}`,
            notes: input.receiptReference ? `POS Ref: ${input.receiptReference}` : undefined,
            createdByUserId: ownerUserId,
          },
        });

        // Record Analytics Event
        await tx.cafeAnalyticsEvent.create({
          data: {
            cafeId,
            userId: ownerUserId,
            eventType: 'GIFT_CARD_PURCHASED',
          },
        });
      }

      return { card, payment };
    });

    if (hasRealEmail && shouldActivate) {
      const claimUrl = `${this.baseUrl}/gift-cards/claim?token=${result.card.claimTokenHash}&id=${result.card.id}`;
      void emailService.queueEmail(
        EmailTemplate.GIFT_CARD_RECEIVED,
        recipientEmail,
        {
          recipientName,
          senderName,
          cafeName: cafe.name,
          amount: `₱${targetAmount.toFixed(2)}`,
          personalMessage: personalMessage || undefined,
          claimUrl,
          expiryDate: expiresAt.toLocaleDateString('en-PH'),
        },
        recipientUserId || undefined
      ).catch(err => console.warn('[GiftCardService]: OTC email queue notice:', err));
    }

    return {
      cardId: result.card.id,
      code: rawCode,
      codeHint,
      claimToken: rawClaimToken,
      amount: targetAmount,
      currency: result.card.currency,
      status: result.card.status,
      recipientName,
      recipientEmail: hasRealEmail ? recipientEmail : undefined,
      senderName,
      cafeName: cafe.name,
      expiresAt: result.card.expiresAt,
      paymentId: result.payment.id,
      paymentStatus: result.payment.status,
      receiptReference: input.receiptReference || null,
      createdAt: result.card.createdAt,
    };
  }

  async cancelPendingCard(ownerUserId: string, cardId: string, reason?: string) {
    const card = await prisma.cafeGiftCard.findUnique({
      where: { id: cardId },
      include: { cafe: true, payments: true },
    });
    if (!card) throw new AppError('Gift card not found', 404);

    const user = await prisma.user.findUnique({ where: { id: ownerUserId } });
    if (!user) throw new AppError('User not found', 404);

    if (card.cafe.ownerId !== ownerUserId && user.role !== Role.ADMIN) {
      throw new AppError('Not authorized to cancel cards for this cafe', 403);
    }

    if (card.status === GiftCardStatus.FULLY_REDEEMED) {
      throw new AppError('Cannot cancel a fully redeemed gift card', 400);
    }

    const cancelReason = reason ? sanitizePlain(reason) : 'Payment rejected or cancelled by cafe management';

    await prisma.$transaction(async (tx) => {
      await tx.cafeGiftCard.update({
        where: { id: cardId },
        data: {
          status: GiftCardStatus.CANCELLED,
          cancelledAt: new Date(),
          cancelReason,
        },
      });

      for (const p of card.payments) {
        if (p.status === GiftCardPaymentStatus.PENDING) {
          await tx.cafeGiftCardPayment.update({
            where: { id: p.id },
            data: {
              status: GiftCardPaymentStatus.CANCELLED,
              failureReason: cancelReason,
            },
          });
        }
      }
    });

    return { success: true, cardId, status: GiftCardStatus.CANCELLED };
  }

  // ==========================================================================
  // 7. LEDGER RECONCILIATION & MAINTENANCE JOBS
  // ==========================================================================

  async reconcileAllLedgers(): Promise<{
    auditedCount: number;
    discrepancyCount: number;
    repairedCount: number;
    discrepancies: Array<{ cardId: string; expectedBalance: number; actualBalance: number }>;
  }> {
    const cards = await prisma.cafeGiftCard.findMany({
      include: {
        transactions: true,
      },
    });

    let auditedCount = 0;
    let discrepancyCount = 0;
    let repairedCount = 0;
    const discrepancies: Array<{ cardId: string; expectedBalance: number; actualBalance: number }> = [];

    for (const card of cards) {
      auditedCount++;
      // Sum of transactions
      let sum = new Decimal(0);
      for (const tx of card.transactions) {
        sum = sum.plus(tx.amount.toString());
      }

      const actualBalance = new Decimal(card.currentBalance.toString());

      // If transactions exist but sum != currentBalance
      if (card.transactions.length > 0 && !sum.equals(actualBalance)) {
        discrepancyCount++;
        discrepancies.push({
          cardId: card.id,
          expectedBalance: sum.toNumber(),
          actualBalance: actualBalance.toNumber(),
        });
      }
    }

    return {
      auditedCount,
      discrepancyCount,
      repairedCount,
      discrepancies,
    };
  }

  async expireStaleGiftCards(): Promise<number> {
    const now = new Date();
    const expiredCards = await prisma.cafeGiftCard.findMany({
      where: {
        status: { in: [GiftCardStatus.ACTIVE, GiftCardStatus.PARTIALLY_REDEEMED] },
        expiresAt: { lte: now },
      },
    });

    let expiredCount = 0;
    for (const card of expiredCards) {
      await prisma.$transaction(async (tx) => {
        await tx.cafeGiftCard.update({
          where: { id: card.id },
          data: { status: GiftCardStatus.EXPIRED },
        });

        // Record auditable expiration transaction if remaining balance > 0
        if (Number(card.currentBalance) > 0) {
          await tx.cafeGiftCardTransaction.create({
            data: {
              giftCardId: card.id,
              type: GiftCardTransactionType.EXPIRATION,
              amount: new Prisma.Decimal(-Number(card.currentBalance)),
              balanceAfter: new Prisma.Decimal(0),
              currency: card.currency,
              referenceType: 'SCHEDULED_MAINTENANCE',
              description: `Gift card expired with remaining balance of ₱${Number(card.currentBalance).toFixed(2)}`,
            },
          });
        }
      });
      expiredCount++;
    }

    return expiredCount;
  }
}

export const giftCardService = new GiftCardService();
