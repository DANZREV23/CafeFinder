import { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import sharp from 'sharp';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { marketingCampaignService, generateCryptoCouponCode } from '../services/marketingCampaignService.js';
import { MediaService } from '../services/mediaService.js';
import { MEDIA_UPLOAD_DIR } from '../config/upload.js';
import { AppError } from '../utils/AppError.js';
import {
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CouponStatus,
  RedemptionStatus,
} from '@prisma/client';

const mediaService = new MediaService();

export class PromotionMarketingController {
  // =========================================================================
  // 1. PUBLIC DISCOVERY & CUSTOMER CONSENT / UNSUBSCRIBE
  // =========================================================================

  async listPublicPromotions(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await marketingCampaignService.listPublicPromotions({
        cafeId: req.query.cafeId as string | undefined,
        cafeSlug: req.query.cafeSlug as string | undefined,
        scope: req.query.scope as CampaignScope | undefined,
        campaignType: req.query.campaignType as CampaignType | undefined,
        featured: req.query.featured !== undefined ? req.query.featured === 'true' : undefined,
        search: req.query.search as string | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 12,
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async getPublicPromotionBySlug(req: Request, res: Response, next: NextFunction) {
    try {
      const { slug } = req.params;
      const campaign = await marketingCampaignService.getPublicPromotionBySlug(slug);
      res.status(200).json({ success: true, data: campaign });
    } catch (error) {
      next(error);
    }
  }

  async trackEvent(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { campaignId, couponId, cafeId, eventType } = req.body || {};
      const result = await marketingCampaignService.trackMarketingEvent({
        campaignId,
        couponId,
        cafeId,
        userId: req.user?.id,
        eventType: eventType === 'CAMPAIGN_CLICK' ? 'CAMPAIGN_CLICK' : 'CAMPAIGN_VIEW',
      });
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  async validateCheckoutPromotion(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { cafeId, couponCode, campaignId, fulfillmentMethod, shippingFeeOverride, paymentMethod } = req.body;
      if (!cafeId) throw new AppError('Cafe ID is required', 400);

      const quote = await marketingCampaignService.validatePromotionForCart(userId, {
        cafeId,
        couponCode,
        campaignId,
        fulfillmentMethod,
        shippingFeeOverride,
        paymentMethod,
      });
      res.status(200).json({ success: true, data: quote });
    } catch (error) {
      next(error);
    }
  }

  async getUserMarketingPreferences(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const pref = await marketingCampaignService.getUserMarketingPreferences(req.user!.id);
      res.status(200).json({ success: true, data: pref });
    } catch (error) {
      next(error);
    }
  }

  async updateUserMarketingPreferences(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const pref = await marketingCampaignService.updateUserMarketingPreferences(req.user!.id, req.body || {});
      res.status(200).json({ success: true, data: pref });
    } catch (error) {
      next(error);
    }
  }

  async unsubscribeByToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { token } = req.params;
      const result = await marketingCampaignService.unsubscribeByToken(token);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // 2. OWNER CAMPAIGN, COUPON & ANALYTICS PORTAL
  // =========================================================================

  async getOwnerCampaigns(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const campaigns = await marketingCampaignService.getOwnerCampaigns(req.user!.id, req.params.cafeId);
      res.status(200).json({ success: true, data: campaigns });
    } catch (error) {
      next(error);
    }
  }

  async createOwnerCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const campaign = await marketingCampaignService.createOwnerCampaign(
        req.user!.id,
        req.params.cafeId,
        req.body
      );
      res.status(201).json({ success: true, data: campaign });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const campaign = await marketingCampaignService.updateOwnerCampaign(
        req.user!.id,
        req.params.campaignId,
        req.body
      );
      res.status(200).json({ success: true, data: campaign });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerCampaignStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { status, activateImmediately } = req.body;
      if (!status) throw new AppError('Target status is required', 400);
      const campaign = await marketingCampaignService.updateOwnerCampaignStatus(
        req.user!.id,
        req.params.campaignId,
        status as CampaignStatus,
        { activateImmediately: Boolean(activateImmediately) }
      );
      res.status(200).json({ success: true, data: campaign });
    } catch (error) {
      next(error);
    }
  }

  async uploadCampaignBanner(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const file = req.file;
      if (!file) throw new AppError('Banner image file is required', 400);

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
        altText: (req.body?.altText as string) || 'Campaign promotional banner',
        caption: `Campaign banner`,
      });

      res.status(201).json({
        success: true,
        data: { id: asset.id, url: relativeUrl, bannerImageUrl: relativeUrl },
      });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerCoupons(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const coupons = await marketingCampaignService.getOwnerCoupons(req.user!.id, req.params.cafeId);
      res.status(200).json({ success: true, data: coupons });
    } catch (error) {
      next(error);
    }
  }

  async createOwnerCoupon(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const coupon = await marketingCampaignService.createOwnerCoupon(
        req.user!.id,
        req.params.cafeId,
        req.body
      );
      res.status(201).json({ success: true, data: coupon });
    } catch (error) {
      next(error);
    }
  }

  async previewGeneratedCouponCode(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const prefix = (req.query.prefix as string) || 'CAFE';
      res.status(200).json({ success: true, data: { code: generateCryptoCouponCode(prefix) } });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerCoupon(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const coupon = await marketingCampaignService.updateOwnerCoupon(
        req.user!.id,
        req.params.couponId,
        req.body || {}
      );
      res.status(200).json({ success: true, data: coupon });
    } catch (error) {
      next(error);
    }
  }

  async updateOwnerCouponStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { status, reason, activateImmediately } = req.body;
      if (!status) throw new AppError('Target coupon status is required', 400);
      const coupon = await marketingCampaignService.updateOwnerCouponStatus(
        req.user!.id,
        req.params.couponId,
        status as CouponStatus,
        reason,
        { activateImmediately: Boolean(activateImmediately) }
      );
      res.status(200).json({ success: true, data: coupon });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerMarketingAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await marketingCampaignService.getOwnerMarketingAnalytics(
        req.user!.id,
        req.params.cafeId
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // 3. ADMIN PROMOTION GOVERNANCE & POLICIES
  // =========================================================================

  async getAdminCampaigns(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await marketingCampaignService.getAdminCampaigns(req.user!.id, {
        search: req.query.search as string | undefined,
        status: req.query.status as CampaignStatus | undefined,
        scope: req.query.scope as CampaignScope | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async createPlatformCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const campaign = await marketingCampaignService.createPlatformCampaign(req.user!.id, req.body);
      res.status(201).json({ success: true, data: campaign });
    } catch (error) {
      next(error);
    }
  }

  async moderateCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { status, reason, activateImmediately } = req.body;
      if (!status) throw new AppError('Moderation status is required', 400);
      const updated = await marketingCampaignService.moderateCampaign(
        req.user!.id,
        req.params.campaignId,
        { status: status as CampaignStatus, reason, activateImmediately: Boolean(activateImmediately) }
      );
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async getAdminCoupons(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const coupons = await marketingCampaignService.getAdminCoupons(req.user!.id, {
        search: req.query.search as string | undefined,
        status: req.query.status as CouponStatus | undefined,
      });
      res.status(200).json({ success: true, data: coupons });
    } catch (error) {
      next(error);
    }
  }

  async adminUpdateCouponStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { status, reason, activateImmediately, startsAt, endsAt } = req.body;
      if (!status) throw new AppError('Target status is required', 400);
      const updated = await marketingCampaignService.adminUpdateCouponStatus(
        req.user!.id,
        req.params.couponId,
        {
          status: status as CouponStatus,
          reason,
          activateImmediately: Boolean(activateImmediately),
          startsAt,
          endsAt,
        }
      );
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }

  async getPromotionPolicies(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const policies = await marketingCampaignService.getPromotionPolicies();
      res.status(200).json({ success: true, data: policies });
    } catch (error) {
      next(error);
    }
  }

  async updatePromotionPolicies(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const policies = await marketingCampaignService.updatePromotionPolicies(req.user!.id, req.body || {});
      res.status(200).json({ success: true, data: policies });
    } catch (error) {
      next(error);
    }
  }

  async getAdminRedemptions(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const list = await marketingCampaignService.getAdminRedemptions(
        req.user!.id,
        req.query.status as RedemptionStatus | undefined
      );
      res.status(200).json({ success: true, data: list });
    } catch (error) {
      next(error);
    }
  }
}

export const promotionMarketingController = new PromotionMarketingController();
