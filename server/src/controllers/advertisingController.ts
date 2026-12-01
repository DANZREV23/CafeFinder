import { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import {
  AdAdvertiserStatus,
  AdCampaignType,
  AdConversionType,
  AdCreativeFormat,
  AdPlacementType,
  AdPricingModel,
  OrderPaymentMethod,
} from '@prisma/client';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { adServingService } from '../services/adServingService.js';
import { advertisingService } from '../services/advertisingService.js';
import { MediaService } from '../services/mediaService.js';
import { MEDIA_UPLOAD_DIR } from '../config/upload.js';
import { AppError } from '../utils/AppError.js';
import { prisma } from '../config/database.js';

const mediaService = new MediaService();

function extractClientContext(req: AuthRequest) {
  const ip =
    (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
    req.socket?.remoteAddress ||
    req.ip ||
    'unknown';
  const userAgent = (req.headers['user-agent'] as string) || 'unknown';
  const sessionKey =
    (req.body?.sessionKey as string) ||
    (req.query?.sessionKey as string) ||
    (req.headers['x-ad-session'] as string) ||
    (req.user?.id ? `usr:${req.user.id}` : 'anon-session');
  return { ip, userAgent, sessionKey, userId: req.user?.id };
}

export class AdvertisingController {
  // =========================================================================
  // 1. PUBLIC PLACEMENTS, AD SERVING & TRACKING
  // =========================================================================

  async getPublicPlacements(_req: Request, res: Response, next: NextFunction) {
    try {
      const placements = await adServingService.getPublicPlacements();
      res.status(200).json({ success: true, data: placements });
    } catch (error) {
      next(error);
    }
  }

  async serveAds(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const placementKey = req.query.placementKey as AdPlacementType;
      if (!placementKey || !Object.values(AdPlacementType).includes(placementKey)) {
        throw new AppError('Valid placementKey query parameter is required', 400);
      }

      const excludeCafeIdsRaw = req.query.excludeCafeIds as string | undefined;
      const excludeCafeIds = excludeCafeIdsRaw
        ? excludeCafeIdsRaw.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined;

      const ctx = extractClientContext(req);
      const data = await adServingService.serveAds({
        placementKey,
        city: req.query.city as string | undefined,
        category: req.query.category as string | undefined,
        query: req.query.query as string | undefined,
        cafeId: req.query.cafeId as string | undefined,
        excludeCafeIds,
        sessionKey: ctx.sessionKey,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
      });

      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async recordImpression(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { campaignId, creativeId, placementId, visibilityRatio, visibleDurationMs, pagePath } = req.body || {};
      if (!campaignId || !creativeId) {
        throw new AppError('campaignId and creativeId are required', 400);
      }
      const ctx = extractClientContext(req);
      const result = await advertisingService.recordImpression({
        campaignId,
        creativeId,
        placementId,
        sessionKey: ctx.sessionKey,
        visitorIp: ctx.ip,
        visitorUa: ctx.userAgent,
        userId: ctx.userId,
        visibilityRatio: Number(visibilityRatio ?? 0),
        visibleDurationMs: Number(visibleDurationMs ?? 0),
        pagePath,
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async recordClick(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { campaignId, creativeId, pagePath } = req.body || {};
      if (!campaignId || !creativeId) {
        throw new AppError('campaignId and creativeId are required', 400);
      }
      const ctx = extractClientContext(req);
      const result = await advertisingService.recordClick({
        campaignId,
        creativeId,
        sessionKey: ctx.sessionKey,
        visitorIp: ctx.ip,
        visitorUa: ctx.userAgent,
        userId: ctx.userId,
        pagePath,
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async recordConversion(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const {
        cafeId,
        conversionType,
        productId,
        orderId,
        conversionValue,
        isPaidOrder,
        clickEventId,
        idempotencyKey,
      } = req.body || {};

      if (!cafeId || !conversionType || !Object.values(AdConversionType).includes(conversionType)) {
        throw new AppError('Valid cafeId and conversionType are required', 400);
      }

      const ctx = extractClientContext(req);
      const result = await advertisingService.attributeConversion({
        cafeId,
        conversionType: conversionType as AdConversionType,
        sessionKey: ctx.sessionKey,
        visitorIp: ctx.ip,
        visitorUa: ctx.userAgent,
        userId: ctx.userId,
        productId,
        orderId,
        conversionValue: conversionValue !== undefined ? Number(conversionValue) : undefined,
        isPaidOrder: Boolean(isPaidOrder),
        clickEventId,
        idempotencyKey,
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // 2. OWNER ADVERTISING MANAGEMENT
  // =========================================================================

  async getOwnerOverview(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      const data = await advertisingService.getOwnerAdvertisingOverview(req.user!.id, cafeId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async calculateQuote(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      await adServingService.ensureDefaultPlacements();
      const { placementKey, campaignType, pricingModel, creativeFormat, startAt, endAt, budgetAmount } = req.body || {};
      const placement = await prisma.advertisingPlacement.findUnique({
        where: { key: placementKey as AdPlacementType },
      });
      if (!placement) throw new AppError('Advertising placement not found', 404);

      const quote = advertisingService.calculateCampaignQuote({
        placement,
        campaignType: campaignType as AdCampaignType,
        pricingModel: pricingModel as AdPricingModel,
        creativeFormat: creativeFormat as AdCreativeFormat,
        startAt: new Date(startAt),
        endAt: new Date(endAt),
        budgetAmount: budgetAmount !== undefined ? Number(budgetAmount) : undefined,
      });

      res.status(200).json({
        success: true,
        data: {
          durationDays: quote.durationDays,
          unitRate: quote.unitRate.toNumber(),
          totalAmount: quote.totalAmount.toNumber(),
          currency: quote.currency,
          lineItemDescription: quote.lineItemDescription,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async uploadCreativeImage(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const file = req.file;
      if (!file) throw new AppError('Creative image file is required', 400);

      let finalFilename = file.filename;
      let finalMime = file.mimetype;
      let finalSize = file.size;
      let width: number | undefined;
      let height: number | undefined;

      try {
        const parsed = path.parse(file.filename);
        const optimizedName = `${parsed.name}.webp`;
        const optimizedPath = path.join(MEDIA_UPLOAD_DIR, optimizedName);

        const info = await sharp(file.path)
          .rotate()
          .resize(1600, 900, { fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 86 })
          .toFile(optimizedPath);

        width = info.width;
        height = info.height;
        finalSize = info.size;
        finalFilename = optimizedName;
        finalMime = 'image/webp';

        if (optimizedPath !== file.path && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      } catch {
        // Fallback to raw uploaded file
      }

      const relativeUrl = `/uploads/media/${finalFilename}`;
      const asset = await mediaService.registerAsset({
        filename: finalFilename,
        originalName: file.originalname,
        mimeType: finalMime,
        size: finalSize,
        width,
        height,
        url: relativeUrl,
        thumbnailUrl: relativeUrl,
        uploadedById: req.user!.id,
        altText: (req.body?.altText as string) || 'Advertising creative image',
        caption: 'Advertising creative upload',
      });

      res.status(201).json({
        success: true,
        data: {
          id: asset.id,
          url: relativeUrl,
          imageUrl: relativeUrl,
          width: asset.width,
          height: asset.height,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createOwnerCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const created = await advertisingService.createOwnerCampaign(req.user!.id, req.body);
      res.status(201).json({ success: true, data: created });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const updated = await advertisingService.updateOwnerCampaign(req.user!.id, req.params.campaignId, req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async changeOwnerCampaignState(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { action } = req.body || {};
      if (!['SUBMIT', 'PAUSE', 'RESUME', 'CANCEL'].includes(action)) {
        throw new AppError('Valid action (SUBMIT, PAUSE, RESUME, CANCEL) is required', 400);
      }
      const updated = await advertisingService.changeOwnerCampaignState(req.user!.id, req.params.campaignId, action);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async submitPaymentProof(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { paymentMethod, providerReference, paymentProofUrl, customerNotes, idempotencyKey } = req.body || {};
      if (!providerReference) {
        throw new AppError('Payment reference number is required', 400);
      }
      const updated = await advertisingService.submitManualPaymentProof(req.user!.id, req.params.paymentId, {
        paymentMethod: paymentMethod as OrderPaymentMethod | undefined,
        providerReference,
        paymentProofUrl,
        customerNotes,
        idempotencyKey,
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async getCampaignAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await advertisingService.getCampaignAnalytics(req.user!.id, req.params.campaignId, {
        startDate: req.query.startDate as string | undefined,
        endDate: req.query.endDate as string | undefined,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // 3. ADMIN GOVERNANCE, MODERATION & INVESTIGATION
  // =========================================================================

  async getAdminOverview(_req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await advertisingService.getAdminAdvertisingOverview();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async updatePlacementConfig(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const updated = await advertisingService.updatePlacementConfig(req.user!.id, req.params.placementId, req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async moderateCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { decision, reason, notes, adminCompApproved, adminCompReason } = req.body || {};
      if (!['APPROVE', 'REJECT', 'REQUEST_CHANGES', 'PAUSE', 'SUSPEND'].includes(decision)) {
        throw new AppError('Valid moderation decision is required', 400);
      }
      const updated = await advertisingService.moderateCampaign(req.user!.id, req.params.campaignId, {
        decision,
        reason,
        notes,
        adminCompApproved: Boolean(adminCompApproved),
        adminCompReason,
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async verifyPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { approved, providerReference, reason } = req.body || {};
      if (typeof approved !== 'boolean') {
        throw new AppError('approved boolean flag is required', 400);
      }
      const updated = await advertisingService.verifyAdvertisingPayment(req.user!.id, req.params.paymentId, {
        approved,
        providerReference,
        reason,
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async refundPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { amount, reason } = req.body || {};
      const updated = await advertisingService.refundAdvertisingPayment(req.user!.id, req.params.paymentId, {
        amount: Number(amount),
        reason,
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async updateAdvertiserSettings(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { status, suspensionReason, maxActiveCampaigns, dailySpendLimitCap, notes } = req.body || {};
      if (!status || !Object.values(AdAdvertiserStatus).includes(status)) {
        throw new AppError('Valid advertiser status (ACTIVE or SUSPENDED) is required', 400);
      }
      const updated = await advertisingService.updateAdvertiserSettings(req.user!.id, req.params.cafeId, {
        status: status as AdAdvertiserStatus,
        suspensionReason,
        maxActiveCampaigns: maxActiveCampaigns !== undefined ? Number(maxActiveCampaigns) : undefined,
        dailySpendLimitCap: dailySpendLimitCap !== undefined && dailySpendLimitCap !== null ? Number(dailySpendLimitCap) : null,
        notes,
      });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async reviewSuspiciousEvent(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { action, notes } = req.body || {};
      if (!['CONFIRM_INVALID', 'RESTORE_VALID'].includes(action)) {
        throw new AppError('Valid action (CONFIRM_INVALID or RESTORE_VALID) is required', 400);
      }
      const updated = await advertisingService.reviewSuspiciousEvent(req.user!.id, req.params.eventId, { action, notes });
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
}

export const advertisingController = new AdvertisingController();
