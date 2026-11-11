import { Request, Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { giftCardService } from '../services/giftCardService.js';
import { AppError } from '../utils/AppError.js';
import { GiftCardStatus } from '@prisma/client';

export class GiftCardController {
  // ==========================================================================
  // Public Catalog & Discovery
  // ==========================================================================

  async getPublicProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const cafeSlug = req.query.cafeSlug as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const products = await giftCardService.getPublicProducts({ cafeSlug, limit });
      res.status(200).json({ success: true, data: products });
    } catch (error) {
      next(error);
    }
  }

  async getCafeProducts(req: Request, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const products = await giftCardService.getProductsByCafe(cafeId, false);
      res.status(200).json({ success: true, data: products });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================================================
  // Customer Purchase & Wallet
  // ==========================================================================

  async purchaseGiftCard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const purchaserUserId = req.user?.id || null;
      const {
        productId,
        customAmount,
        recipientName,
        recipientEmail,
        senderName,
        personalMessage,
        deliveryMethod,
        paymentMethod,
        customerNotes,
        idempotencyKey,
      } = req.body;

      if (!productId) {
        throw new AppError('Product ID is required', 400);
      }
      if (!recipientName || !recipientEmail || !senderName) {
        throw new AppError('Recipient name, recipient email, and sender name are required', 400);
      }

      const result = await giftCardService.initiatePurchase(purchaserUserId, productId, {
        amount: customAmount ? Number(customAmount) : undefined,
        recipientName,
        recipientEmail,
        senderName,
        personalMessage,
        deliveryMethod: deliveryMethod || 'EMAIL',
        paymentMethod,
        customerNotes,
        idempotencyKey,
      });

      res.status(201).json({
        success: true,
        message: 'Gift card purchase initiated successfully. Please complete payment using the provided instructions.',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getMyGiftCards(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const cards = await giftCardService.getCustomerCards(req.user.id);
      res.status(200).json({ success: true, data: cards });
    } catch (error) {
      next(error);
    }
  }

  async getGiftCardDetails(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { id } = req.params;
      const card = await giftCardService.getCustomerCardDetails(req.user.id, id);
      res.status(200).json({ success: true, data: card });
    } catch (error) {
      next(error);
    }
  }

  async revealGiftCardCode(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { id } = req.params;
      const result = await giftCardService.revealGiftCardCode(req.user.id, id);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async claimGiftCardByToken(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cardId, token } = req.body;
      const loggedInUserId = req.user?.id;
      const voucher = await giftCardService.claimGiftCardByToken(cardId, token, loggedInUserId);
      res.status(200).json({
        success: true,
        message: 'Gift card voucher retrieved successfully',
        data: voucher,
      });
    } catch (error) {
      next(error);
    }
  }

  async submitPaymentProof(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { paymentId } = req.params;
      const { proofUrl, notes } = req.body;
      if (!proofUrl) throw new AppError('Payment proof URL or reference is required', 400);

      const updatedPayment = await giftCardService.submitPaymentProof(
        req.user.id,
        paymentId,
        proofUrl,
        notes
      );

      res.status(200).json({
        success: true,
        message: 'Payment proof submitted. Cafe management will verify and issue your card.',
        data: updatedPayment,
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================================================
  // Owner & Management Operations
  // ==========================================================================

  async createProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;
      const product = await giftCardService.createProduct(req.user.id, cafeId, req.body);
      res.status(201).json({
        success: true,
        message: 'Gift card product created successfully',
        data: product,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { productId } = req.params;
      const updated = await giftCardService.updateProduct(req.user.id, productId, req.body);
      res.status(200).json({
        success: true,
        message: 'Gift card product updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerProducts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const products = await giftCardService.getProductsByCafe(cafeId, true);
      res.status(200).json({ success: true, data: products });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerGiftCards(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;
      const status = req.query.status as GiftCardStatus | undefined;
      const search = req.query.search as string | undefined;
      const page = req.query.page ? parseInt(req.query.page as string, 10) : 1;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : 20;

      const result = await giftCardService.getOwnerGiftCards(req.user.id, cafeId, {
        status,
        search,
        page,
        limit,
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async validateCode(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;
      const { code } = req.body;
      if (!code) throw new AppError('Gift card code is required', 400);

      const validation = await giftCardService.validateGiftCardForRedemption(req.user.id, cafeId, code);
      res.status(200).json({ success: true, data: validation });
    } catch (error) {
      next(error);
    }
  }

  async redeemGiftCard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;
      const { code, amount, receiptReference, notes, idempotencyKey } = req.body;

      if (!code || !amount) {
        throw new AppError('Voucher code and redemption amount are required', 400);
      }

      const redemptionResult = await giftCardService.processRedemption(req.user.id, cafeId, {
        rawCode: code,
        redemptionAmount: Number(amount),
        receiptReference,
        notes,
        idempotencyKey,
      });

      res.status(200).json({
        success: true,
        message: `Successfully redeemed ₱${redemptionResult.redeemedAmount.toFixed(2)}`,
        data: redemptionResult,
      });
    } catch (error) {
      next(error);
    }
  }

  async confirmPaymentAndIssue(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { paymentId } = req.params;
      const { note } = req.body;

      const issuedCard = await giftCardService.confirmPaymentAndIssue(req.user.id, paymentId, note);
      res.status(200).json({
        success: true,
        message: 'Payment verified and gift card activated successfully',
        data: issuedCard,
      });
    } catch (error) {
      next(error);
    }
  }

  async suspendCard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cardId } = req.params;
      const { reason } = req.body;

      const suspended = await giftCardService.suspendGiftCard(req.user.id, cardId, reason || 'Suspended by cafe management');
      res.status(200).json({
        success: true,
        message: 'Gift card has been suspended',
        data: suspended,
      });
    } catch (error) {
      next(error);
    }
  }

  async reinstateCard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cardId } = req.params;

      const reinstated = await giftCardService.reinstateGiftCard(req.user.id, cardId);
      res.status(200).json({
        success: true,
        message: 'Gift card has been reinstated',
        data: reinstated,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;

      const analytics = await giftCardService.getOwnerAnalytics(req.user.id, cafeId);
      res.status(200).json({ success: true, data: analytics });
    } catch (error) {
      next(error);
    }
  }

  async issueOverTheCounter(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cafeId } = req.params;
      const { 
        productId, 
        amount, 
        recipientName, 
        recipientEmail, 
        senderName, 
        personalMessage, 
        paymentMethod, 
        receiptReference, 
        notes, 
        validityDays,
        activateImmediately 
      } = req.body;

      if (!amount || Number(amount) <= 0) {
        throw new AppError('Valid gift card amount is required', 400);
      }

      const card = await giftCardService.issueOverTheCounter(req.user.id, cafeId, {
        productId,
        amount: Number(amount),
        recipientName,
        recipientEmail,
        senderName,
        personalMessage,
        paymentMethod,
        receiptReference,
        notes,
        validityDays: validityDays ? Number(validityDays) : undefined,
        activateImmediately: activateImmediately !== false,
      });

      res.status(201).json({
        success: true,
        message: 'Over-the-counter gift card issued successfully',
        data: card,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelPendingCard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user?.id) throw new AppError('Authentication required', 401);
      const { cardId } = req.params;
      const { reason } = req.body;

      const result = await giftCardService.cancelPendingCard(req.user.id, cardId, reason);
      res.status(200).json({
        success: true,
        message: 'Gift card has been cancelled',
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  // ==========================================================================
  // Platform Administrator Audits & Maintenance
  // ==========================================================================

  async reconcileLedgers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const report = await giftCardService.reconcileAllLedgers();
      res.status(200).json({
        success: true,
        message: `Ledger reconciliation complete. Audited ${report.auditedCount} cards. Discrepancies: ${report.discrepancyCount}.`,
        data: report,
      });
    } catch (error) {
      next(error);
    }
  }

  async expireStaleCards(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const count = await giftCardService.expireStaleGiftCards();
      res.status(200).json({
        success: true,
        message: `Expired ${count} stale gift cards`,
        data: { expiredCount: count },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const giftCardController = new GiftCardController();
