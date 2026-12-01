import crypto from 'crypto';
import {
  AdAdvertiserStatus,
  AdCampaignStatus,
  AdCampaignType,
  AdConversionStatus,
  AdConversionType,
  AdCreativeFormat,
  AdCreativeStatus,
  AdEventType,
  AdInvoiceStatus,
  AdLedgerEntryType,
  AdModerationStatus,
  AdPaymentStatus,
  AdPlacementType,
  AdPricingModel,
  CafeStatus,
  OrderPaymentMethod,
  Prisma,
  ProductStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;
import { AppError } from '../utils/AppError.js';
import { auditService } from './auditService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { validateSafeDestinationUrl, validateSafeMediaUrl } from '../utils/adUrlValidator.js';
import { adServingService } from './adServingService.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';
const VISITOR_HASH_SALT = process.env.SESSION_SECRET || process.env.JWT_SECRET || 'cafefinder-ad-privacy-salt';
const SUPPORTED_CURRENCY = 'PHP';

function generateInvoiceNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randPart = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-AD-${datePart}-${randPart}`;
}

function generateCampaignSlug(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || 'ad-campaign';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

export function computeVisitorHash(params: {
  ip?: string;
  userAgent?: string;
  sessionKey?: string;
  userId?: string;
}): string {
  const raw = `${params.ip || 'unknown'}|${params.userAgent || 'unknown'}|${params.sessionKey || 'anon'}|${params.userId || 'guest'}`;
  return crypto.createHmac('sha256', VISITOR_HASH_SALT).update(raw).digest('hex').slice(0, 48);
}

export function assertSupportedCurrency(currency?: string): string {
  const code = (currency || SUPPORTED_CURRENCY).trim().toUpperCase();
  if (code !== SUPPORTED_CURRENCY) {
    throw new AppError(`Currency mismatch: only ${SUPPORTED_CURRENCY} is currently supported for CafeFinder advertising`, 400);
  }
  return code;
}

export class AdvertisingService {
  // =========================================================================
  // 1. OWNERSHIP & PRICING HELPERS
  // =========================================================================

  async verifyCafeOwnership(userId: string, cafeId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('Authentication required', 401);

    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      include: { advertiserSettings: true },
    });
    if (!cafe) throw new AppError('Cafe not found', 404);

    if (user.role !== Role.ADMIN && cafe.ownerId !== userId) {
      throw new AppError('You do not have permission to manage advertising for this cafe', 403);
    }

    return { user, cafe };
  }

  async getAdminUserIds(): Promise<Array<{ id: string; email: string; name: string }>> {
    return prisma.user.findMany({
      where: { role: Role.ADMIN, status: 'ACTIVE' },
      select: { id: true, email: true, name: true },
    });
  }

  async notifyAdmins(params: {
    idempotencyKey: string;
    title: string;
    message: string;
    notificationType: string;
    link: string;
    template: EmailTemplate;
    payload: any;
  }) {
    const admins = await this.getAdminUserIds();
    for (const admin of admins) {
      try {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `${params.idempotencyKey}:${admin.id}`,
          userId: admin.id,
          email: admin.email,
          title: params.title,
          message: params.message,
          notificationType: params.notificationType,
          link: params.link,
          template: params.template,
          payload: { ...params.payload, recipientName: admin.name },
        });
      } catch (err) {
        console.warn('[AdvertisingService]: Admin notification warning:', err);
      }
    }
  }

  calculateCampaignQuote(params: {
    placement: {
      key: AdPlacementType;
      name: string;
      allowedCampaignTypes: AdCampaignType[];
      allowedCreativeFormats: AdCreativeFormat[];
      supportedPricingModels: AdPricingModel[];
      maxDailyDurationDays: number;
      fixedDailyRate: Prisma.Decimal | number;
      fixedPlacementRate: Prisma.Decimal | number;
      cpcRate: Prisma.Decimal | number;
      cpmRate: Prisma.Decimal | number;
      minBudget: Prisma.Decimal | number;
      currency: string;
      isActive: boolean;
    };
    campaignType: AdCampaignType;
    pricingModel: AdPricingModel;
    creativeFormat: AdCreativeFormat;
    startAt: Date;
    endAt: Date;
    budgetAmount?: number;
  }) {
    const { placement } = params;
    if (!placement.isActive) {
      throw new AppError(`Advertising placement "${placement.name}" is currently disabled`, 400);
    }
    if (!placement.allowedCampaignTypes.includes(params.campaignType)) {
      throw new AppError(
        `Campaign type ${params.campaignType} is not allowed on placement ${placement.name}`,
        400
      );
    }
    if (!placement.supportedPricingModels.includes(params.pricingModel)) {
      throw new AppError(
        `Pricing model ${params.pricingModel} is not supported on placement ${placement.name}`,
        400
      );
    }
    if (!placement.allowedCreativeFormats.includes(params.creativeFormat)) {
      throw new AppError(
        `Creative format ${params.creativeFormat} is not allowed on placement ${placement.name}`,
        400
      );
    }

    if (Number.isNaN(params.startAt.getTime()) || Number.isNaN(params.endAt.getTime())) {
      throw new AppError('Valid campaign start and end dates are required', 400);
    }
    if (params.endAt.getTime() <= params.startAt.getTime()) {
      throw new AppError('Campaign end date must be after start date', 400);
    }

    const durationMs = params.endAt.getTime() - params.startAt.getTime();
    const durationDays = Math.max(1, Math.ceil(durationMs / (24 * 60 * 60 * 1000)));
    if (durationDays > placement.maxDailyDurationDays) {
      throw new AppError(
        `Maximum allowed duration for ${placement.name} is ${placement.maxDailyDurationDays} days`,
        400
      );
    }

    const fixedDailyRate = new Decimal(placement.fixedDailyRate.toString());
    const fixedPlacementRate = new Decimal(placement.fixedPlacementRate.toString());
    const cpcRate = new Decimal(placement.cpcRate.toString());
    const cpmRate = new Decimal(placement.cpmRate.toString());
    const minBudget = new Decimal(placement.minBudget.toString());

    let computedTotal: Decimal;
    let unitRate: Decimal;
    let lineItemDescription: string;

    if (params.pricingModel === AdPricingModel.FIXED_DURATION) {
      unitRate = fixedDailyRate;
      computedTotal = fixedDailyRate.times(durationDays);
      lineItemDescription = `${placement.name} — Fixed Duration (${durationDays} day${durationDays === 1 ? '' : 's'} @ ₱${fixedDailyRate.toFixed(2)}/day)`;
    } else if (params.pricingModel === AdPricingModel.FIXED_PLACEMENT) {
      unitRate = fixedPlacementRate;
      computedTotal = fixedPlacementRate;
      lineItemDescription = `${placement.name} — Fixed Placement Package (${durationDays} day window)`;
    } else {
      const requestedBudget = new Decimal(Number(params.budgetAmount || 0).toFixed(2));
      if (requestedBudget.lessThan(minBudget)) {
        throw new AppError(
          `Minimum campaign budget for ${placement.name} is ₱${minBudget.toFixed(2)}`,
          400
        );
      }
      unitRate = params.pricingModel === AdPricingModel.COST_PER_CLICK ? cpcRate : cpmRate;
      computedTotal = requestedBudget;
      lineItemDescription =
        params.pricingModel === AdPricingModel.COST_PER_CLICK
          ? `${placement.name} — Pre-funded CPC Budget (₱${cpcRate.toFixed(2)}/click)`
          : `${placement.name} — Pre-funded CPM Budget (₱${cpmRate.toFixed(2)}/1,000 visible impressions)`;
    }

    return {
      durationDays,
      unitRate: new Decimal(unitRate.toFixed(2)),
      totalAmount: new Decimal(computedTotal.toFixed(2)),
      currency: placement.currency || SUPPORTED_CURRENCY,
      lineItemDescription,
    };
  }

  // =========================================================================
  // 2. OWNER CAMPAIGN, CREATIVE & PAYMENT WORKFLOWS
  // =========================================================================

  async createOwnerCampaign(
    userId: string,
    input: {
      cafeId: string;
      productId?: string | null;
      placementKey: AdPlacementType;
      campaignType: AdCampaignType;
      pricingModel: AdPricingModel;
      name: string;
      description?: string;
      startAt: string | Date;
      endAt: string | Date;
      timezone?: string;
      targetCities?: string[];
      targetCategories?: string[];
      targetKeywords?: string[];
      budgetAmount?: number;
      dailyBudgetCap?: number | null;
      frequencyCapPerSession?: number;
      saveAsDraft?: boolean;
      currency?: string;
      paymentMethod?: OrderPaymentMethod;
      creative: {
        format: AdCreativeFormat;
        headline: string;
        subheadline?: string;
        bodyText?: string;
        ctaText?: string;
        imageUrl?: string | null;
        mobileImageUrl?: string | null;
        altText?: string;
        destinationUrl: string;
        badgeText?: string;
      };
    }
  ) {
    await adServingService.ensureDefaultPlacements();
    assertSupportedCurrency(input.currency);

    const { user, cafe } = await this.verifyCafeOwnership(userId, input.cafeId);
    if (cafe.status !== CafeStatus.PUBLISHED) {
      throw new AppError('Only published cafes can launch advertising campaigns', 400);
    }

    const advSettings = cafe.advertiserSettings;
    if (advSettings?.status === AdAdvertiserStatus.SUSPENDED) {
      throw new AppError(
        `This cafe's advertising account is currently suspended${advSettings.suspensionReason ? `: ${advSettings.suspensionReason}` : ''}`,
        403
      );
    }

    const activeCount = await prisma.advertisingCampaign.count({
      where: {
        cafeId: cafe.id,
        status: { in: [AdCampaignStatus.PENDING_REVIEW, AdCampaignStatus.APPROVED, AdCampaignStatus.SCHEDULED, AdCampaignStatus.ACTIVE] },
      },
    });
    const maxCampaigns = advSettings?.maxActiveCampaigns ?? 5;
    if (activeCount >= maxCampaigns) {
      throw new AppError(`Maximum concurrent active/pending campaigns limit (${maxCampaigns}) reached for this cafe`, 400);
    }

    const placement = await prisma.advertisingPlacement.findUnique({ where: { key: input.placementKey } });
    if (!placement) throw new AppError('Advertising placement not found', 404);

    // Product validation if SPONSORED_PRODUCT or PRODUCT_DISCOVERY
    let validatedProductId: string | null = null;
    if (
      input.campaignType === AdCampaignType.SPONSORED_PRODUCT ||
      input.placementKey === AdPlacementType.PRODUCT_DISCOVERY ||
      input.productId
    ) {
      if (!input.productId) {
        if (input.campaignType === AdCampaignType.SPONSORED_PRODUCT) {
          throw new AppError('A published product must be selected for SPONSORED_PRODUCT campaigns', 400);
        }
      } else {
        const prod = await prisma.cafeProduct.findUnique({ where: { id: input.productId } });
        if (!prod || prod.cafeId !== cafe.id) {
          throw new AppError('Selected product does not belong to this cafe', 400);
        }
        if (prod.status !== ProductStatus.PUBLISHED) {
          throw new AppError('Only published products can be promoted in advertising campaigns', 400);
        }
        validatedProductId = prod.id;
      }
    }

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const quote = this.calculateCampaignQuote({
      placement,
      campaignType: input.campaignType,
      pricingModel: input.pricingModel,
      creativeFormat: input.creative.format,
      startAt,
      endAt,
      budgetAmount: input.budgetAmount,
    });

    const cleanName = sanitizePlainText(input.name.trim());
    if (cleanName.length < 3) throw new AppError('Campaign name must be at least 3 characters', 400);

    const headline = sanitizePlainText(input.creative.headline.trim());
    if (headline.length < 3) throw new AppError('Creative headline is required', 400);

    const safeDestUrl = validateSafeDestinationUrl(input.creative.destinationUrl);
    const safeImageUrl = validateSafeMediaUrl(input.creative.imageUrl, 'Desktop creative image URL');
    const safeMobileImageUrl = validateSafeMediaUrl(input.creative.mobileImageUrl, 'Mobile creative image URL');

    if (input.creative.format === AdCreativeFormat.IMAGE_BANNER && !safeImageUrl) {
      throw new AppError('Banner creative format requires an image URL or uploaded banner asset', 400);
    }

    const dailyCapDec =
      input.dailyBudgetCap !== undefined && input.dailyBudgetCap !== null && Number(input.dailyBudgetCap) > 0
        ? new Decimal(Number(input.dailyBudgetCap).toFixed(2))
        : null;
    if (dailyCapDec && dailyCapDec.greaterThan(quote.totalAmount)) {
      throw new AppError('Daily budget cap cannot exceed total campaign budget', 400);
    }

    const initialStatus = input.saveAsDraft ? AdCampaignStatus.DRAFT : AdCampaignStatus.PENDING_REVIEW;
    const creativeInitialStatus = input.saveAsDraft ? AdCreativeStatus.DRAFT : AdCreativeStatus.PENDING_REVIEW;
    const invoiceNum = generateInvoiceNumber();

    const created = await prisma.$transaction(async (tx) => {
      const campaign = await tx.advertisingCampaign.create({
        data: {
          cafeId: cafe.id,
          productId: validatedProductId,
          placementId: placement.id,
          createdById: userId,
          name: cleanName,
          slug: generateCampaignSlug(cleanName),
          description: input.description ? sanitizePlainText(input.description.trim()) : null,
          campaignType: input.campaignType,
          placementType: placement.key,
          pricingModel: input.pricingModel,
          status: initialStatus,
          moderationStatus: AdModerationStatus.PENDING_REVIEW,
          paymentStatus: AdPaymentStatus.PENDING,
          startAt,
          endAt,
          timezone: sanitizePlain(input.timezone || 'Asia/Manila') || 'Asia/Manila',
          targetCities: (input.targetCities || []).map((c) => sanitizePlainText(c.trim())).filter(Boolean),
          targetCategories: (input.targetCategories || []).map((c) => sanitizePlainText(c.trim())).filter(Boolean),
          targetKeywords: (input.targetKeywords || []).map((k) => sanitizePlainText(k.trim())).filter(Boolean),
          budgetAmount: quote.totalAmount,
          spentAmount: new Prisma.Decimal(0),
          dailyBudgetCap: dailyCapDec,
          unitRateSnapshot: quote.unitRate,
          currency: quote.currency,
          frequencyCapPerSession: Math.max(1, Math.min(20, input.frequencyCapPerSession || placement.defaultFreqCapPerSession)),
        },
      });

      const creative = await tx.advertisingCreative.create({
        data: {
          campaignId: campaign.id,
          format: input.creative.format,
          status: creativeInitialStatus,
          headline,
          subheadline: input.creative.subheadline ? sanitizePlainText(input.creative.subheadline.trim()) : null,
          bodyText: input.creative.bodyText ? sanitizePlainText(input.creative.bodyText.trim()) : null,
          ctaText: sanitizePlainText((input.creative.ctaText || 'Explore Cafe').trim()) || 'Explore Cafe',
          imageUrl: safeImageUrl,
          mobileImageUrl: safeMobileImageUrl,
          altText: input.creative.altText ? sanitizePlainText(input.creative.altText.trim()) : headline,
          destinationUrl: safeDestUrl,
          badgeText: 'Sponsored',
          isActive: true,
        },
      });

      const invoice = await tx.advertisingInvoice.create({
        data: {
          invoiceNumber: invoiceNum,
          campaignId: campaign.id,
          cafeId: cafe.id,
          status: AdInvoiceStatus.ISSUED,
          currency: quote.currency,
          subtotal: quote.totalAmount,
          taxAmount: new Prisma.Decimal(0),
          totalAmount: quote.totalAmount,
          dueAt: startAt > new Date() ? startAt : new Date(Date.now() + 7 * 86400_000),
          lineItemsJson: [
            {
              description: quote.lineItemDescription,
              pricingModel: input.pricingModel,
              durationDays: quote.durationDays,
              unitRate: Number(quote.unitRate),
              amount: Number(quote.totalAmount),
              currency: quote.currency,
            },
          ],
          notes: `Advertising invoice for campaign "${cleanName}" (${cafe.name})`,
        },
      });

      const payment = await tx.advertisingPayment.create({
        data: {
          invoiceId: invoice.id,
          campaignId: campaign.id,
          cafeId: cafe.id,
          submittedByUserId: userId,
          amount: quote.totalAmount,
          currency: quote.currency,
          paymentMethod: input.paymentMethod || OrderPaymentMethod.GCASH_QR_MANUAL,
          status: AdPaymentStatus.PENDING,
        },
      });

      return { campaign, creative, invoice, payment };
    });

    await auditService.log({
      actorUserId: userId,
      action: 'AD_CAMPAIGN_CREATED',
      entityType: 'AdvertisingCampaign',
      entityId: created.campaign.id,
      details: {
        cafeId: cafe.id,
        placementKey: placement.key,
        pricingModel: input.pricingModel,
        budgetAmount: Number(quote.totalAmount),
        status: initialStatus,
        invoiceNumber: invoiceNum,
      },
    });

    if (!input.saveAsDraft) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `ad-submitted-owner:${created.campaign.id}`,
        userId: user.id,
        email: user.email,
        title: `Ad Campaign Submitted: ${cleanName}`,
        message: `Your ad campaign for ${cafe.name} (${placement.name}) has been submitted for moderation and billing verification (Invoice ${invoiceNum}).`,
        notificationType: 'AD_CAMPAIGN_SUBMITTED',
        link: `/owner/advertising`,
        template: EmailTemplate.AD_CAMPAIGN_SUBMITTED,
        payload: {
          recipientName: user.name,
          cafeName: cafe.name,
          campaignName: cleanName,
          placementName: placement.name,
          budgetAmount: `₱${quote.totalAmount.toFixed(2)}`,
          manageUrl: `${CLIENT_BASE}/owner/advertising`,
        },
      });

      await this.notifyAdmins({
        idempotencyKey: `ad-submitted-admin:${created.campaign.id}`,
        title: `New Ad Review Request: ${cleanName}`,
        message: `${cafe.name} submitted an advertising campaign on ${placement.name} (₱${quote.totalAmount.toFixed(2)}).`,
        notificationType: 'AD_CAMPAIGN_PENDING_REVIEW',
        link: `/admin/advertising`,
        template: EmailTemplate.AD_CAMPAIGN_SUBMITTED,
        payload: {
          cafeName: cafe.name,
          campaignName: cleanName,
          placementName: placement.name,
          budgetAmount: `₱${quote.totalAmount.toFixed(2)}`,
          manageUrl: `${CLIENT_BASE}/admin/advertising`,
        },
      });
    }

    return created;
  }

  async updateOwnerCampaign(
    userId: string,
    campaignId: string,
    input: {
      name?: string;
      description?: string;
      startAt?: string | Date;
      endAt?: string | Date;
      timezone?: string;
      targetCities?: string[];
      targetCategories?: string[];
      targetKeywords?: string[];
      dailyBudgetCap?: number | null;
      frequencyCapPerSession?: number;
      creative?: {
        headline?: string;
        subheadline?: string;
        bodyText?: string;
        ctaText?: string;
        imageUrl?: string | null;
        mobileImageUrl?: string | null;
        altText?: string;
        destinationUrl?: string;
      };
    }
  ) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: campaignId },
      include: { creatives: { orderBy: { createdAt: 'desc' }, take: 1 }, placement: true, cafe: true },
    });
    if (!campaign) throw new AppError('Advertising campaign not found', 404);
    await this.verifyCafeOwnership(userId, campaign.cafeId);

    if (
      campaign.status === AdCampaignStatus.COMPLETED ||
      campaign.status === AdCampaignStatus.CANCELLED ||
      campaign.status === AdCampaignStatus.EXPIRED
    ) {
      throw new AppError(`Cannot modify a ${campaign.status.toLowerCase()} campaign`, 400);
    }

    const nextStart = input.startAt ? new Date(input.startAt) : campaign.startAt;
    const nextEnd = input.endAt ? new Date(input.endAt) : campaign.endAt;
    if (nextEnd.getTime() <= nextStart.getTime()) {
      throw new AppError('Campaign end date must be after start date', 400);
    }

    const dailyCapDec =
      input.dailyBudgetCap !== undefined
        ? input.dailyBudgetCap && Number(input.dailyBudgetCap) > 0
          ? new Decimal(Number(input.dailyBudgetCap).toFixed(2))
          : null
        : undefined;
    if (dailyCapDec && dailyCapDec.greaterThan(campaign.budgetAmount.toString())) {
      throw new AppError('Daily budget cap cannot exceed total campaign budget', 400);
    }

    const creativeChanges = Boolean(input.creative && Object.keys(input.creative).length > 0);
    const requiresReModeration =
      creativeChanges && campaign.status !== AdCampaignStatus.DRAFT;

    const updated = await prisma.$transaction(async (tx) => {
      const nextCampaign = await tx.advertisingCampaign.update({
        where: { id: campaign.id },
        data: {
          ...(input.name ? { name: sanitizePlainText(input.name.trim()) } : {}),
          ...(input.description !== undefined ? { description: input.description ? sanitizePlainText(input.description.trim()) : null } : {}),
          ...(input.startAt ? { startAt: nextStart } : {}),
          ...(input.endAt ? { endAt: nextEnd } : {}),
          ...(input.timezone ? { timezone: sanitizePlain(input.timezone) } : {}),
          ...(input.targetCities ? { targetCities: input.targetCities.map((c) => sanitizePlainText(c.trim())).filter(Boolean) } : {}),
          ...(input.targetCategories ? { targetCategories: input.targetCategories.map((c) => sanitizePlainText(c.trim())).filter(Boolean) } : {}),
          ...(input.targetKeywords ? { targetKeywords: input.targetKeywords.map((k) => sanitizePlainText(k.trim())).filter(Boolean) } : {}),
          ...(dailyCapDec !== undefined ? { dailyBudgetCap: dailyCapDec } : {}),
          ...(input.frequencyCapPerSession ? { frequencyCapPerSession: Math.max(1, Math.min(20, input.frequencyCapPerSession)) } : {}),
          ...(requiresReModeration
            ? {
                moderationStatus: AdModerationStatus.PENDING_REVIEW,
                status: AdCampaignStatus.PENDING_REVIEW,
              }
            : {}),
        },
      });

      const primaryCreative = campaign.creatives[0];
      if (input.creative && primaryCreative) {
        const safeDest = input.creative.destinationUrl
          ? validateSafeDestinationUrl(input.creative.destinationUrl)
          : undefined;
        const safeImg =
          input.creative.imageUrl !== undefined
            ? validateSafeMediaUrl(input.creative.imageUrl, 'Desktop creative image URL')
            : undefined;
        const safeMobileImg =
          input.creative.mobileImageUrl !== undefined
            ? validateSafeMediaUrl(input.creative.mobileImageUrl, 'Mobile creative image URL')
            : undefined;

        await tx.advertisingCreative.update({
          where: { id: primaryCreative.id },
          data: {
            ...(input.creative.headline ? { headline: sanitizePlainText(input.creative.headline.trim()) } : {}),
            ...(input.creative.subheadline !== undefined ? { subheadline: input.creative.subheadline ? sanitizePlainText(input.creative.subheadline.trim()) : null } : {}),
            ...(input.creative.bodyText !== undefined ? { bodyText: input.creative.bodyText ? sanitizePlainText(input.creative.bodyText.trim()) : null } : {}),
            ...(input.creative.ctaText ? { ctaText: sanitizePlainText(input.creative.ctaText.trim()) } : {}),
            ...(safeImg !== undefined ? { imageUrl: safeImg } : {}),
            ...(safeMobileImg !== undefined ? { mobileImageUrl: safeMobileImg } : {}),
            ...(input.creative.altText !== undefined ? { altText: input.creative.altText ? sanitizePlainText(input.creative.altText.trim()) : null } : {}),
            ...(safeDest ? { destinationUrl: safeDest } : {}),
            ...(requiresReModeration ? { status: AdCreativeStatus.PENDING_REVIEW } : {}),
          },
        });
      }

      return nextCampaign;
    });

    await auditService.log({
      actorUserId: userId,
      action: 'AD_CAMPAIGN_UPDATED',
      entityType: 'AdvertisingCampaign',
      entityId: campaign.id,
      details: { requiresReModeration },
    });

    return updated;
  }

  async changeOwnerCampaignState(
    userId: string,
    campaignId: string,
    action: 'SUBMIT' | 'PAUSE' | 'RESUME' | 'CANCEL'
  ) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: campaignId },
      include: { cafe: true, placement: true, creatives: true },
    });
    if (!campaign) throw new AppError('Advertising campaign not found', 404);
    await this.verifyCafeOwnership(userId, campaign.cafeId);

    const now = new Date();
    let nextStatus = campaign.status;
    let extraData: Prisma.AdvertisingCampaignUpdateInput = {};

    if (action === 'SUBMIT') {
      if (campaign.status !== AdCampaignStatus.DRAFT && campaign.status !== AdCampaignStatus.REJECTED) {
        throw new AppError('Only draft or rejected campaigns can be submitted for review', 400);
      }
      nextStatus = AdCampaignStatus.PENDING_REVIEW;
      extraData = {
        moderationStatus: AdModerationStatus.PENDING_REVIEW,
        rejectionReason: null,
      };
      await prisma.advertisingCreative.updateMany({
        where: { campaignId: campaign.id },
        data: { status: AdCreativeStatus.PENDING_REVIEW, rejectionReason: null },
      });
    } else if (action === 'PAUSE') {
      if (campaign.status !== AdCampaignStatus.ACTIVE && campaign.status !== AdCampaignStatus.SCHEDULED) {
        throw new AppError('Only active or scheduled campaigns can be paused', 400);
      }
      nextStatus = AdCampaignStatus.PAUSED;
      extraData = { pausedAt: now };
    } else if (action === 'RESUME') {
      if (campaign.status !== AdCampaignStatus.PAUSED) {
        throw new AppError('Only paused campaigns can be resumed', 400);
      }
      if (campaign.moderationStatus !== AdModerationStatus.APPROVED) {
        throw new AppError('Campaign requires administrator approval before resuming', 400);
      }
      if (campaign.paymentStatus !== AdPaymentStatus.PAID && !campaign.adminCompApproved) {
        throw new AppError('Verified payment is required before resuming this campaign', 400);
      }
      if (now >= campaign.endAt) {
        throw new AppError('Cannot resume an expired campaign; please create a new campaign', 400);
      }
      if (new Decimal(campaign.spentAmount.toString()).greaterThanOrEqualTo(campaign.budgetAmount.toString())) {
        throw new AppError('Campaign budget is fully exhausted', 400);
      }
      nextStatus = now >= campaign.startAt ? AdCampaignStatus.ACTIVE : AdCampaignStatus.SCHEDULED;
      extraData = { pausedAt: null };
    } else if (action === 'CANCEL') {
      if (campaign.status === AdCampaignStatus.COMPLETED || campaign.status === AdCampaignStatus.CANCELLED) {
        throw new AppError(`Campaign is already ${campaign.status.toLowerCase()}`, 400);
      }
      nextStatus = AdCampaignStatus.CANCELLED;
      extraData = { cancelledAt: now };
      if (campaign.paymentStatus === AdPaymentStatus.PENDING) {
        await prisma.advertisingInvoice.updateMany({
          where: { campaignId: campaign.id, status: AdInvoiceStatus.ISSUED },
          data: { status: AdInvoiceStatus.VOID, voidedAt: now },
        });
        await prisma.advertisingPayment.updateMany({
          where: { campaignId: campaign.id, status: AdPaymentStatus.PENDING },
          data: { status: AdPaymentStatus.CANCELLED },
        });
      }
    }

    const updated = await prisma.advertisingCampaign.update({
      where: { id: campaign.id },
      data: {
        status: nextStatus,
        ...extraData,
      },
    });

    await auditService.log({
      actorUserId: userId,
      action: `AD_CAMPAIGN_${action}`,
      entityType: 'AdvertisingCampaign',
      entityId: campaign.id,
      details: { fromStatus: campaign.status, toStatus: nextStatus },
    });

    return updated;
  }

  async submitManualPaymentProof(
    userId: string,
    paymentId: string,
    input: {
      paymentMethod?: OrderPaymentMethod;
      providerReference: string;
      paymentProofUrl?: string;
      customerNotes?: string;
      idempotencyKey?: string;
    }
  ) {
    if (input.idempotencyKey) {
      const existingIdemp = await prisma.advertisingPayment.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existingIdemp && existingIdemp.id === paymentId && existingIdemp.status !== AdPaymentStatus.PENDING) {
        return existingIdemp;
      }
    }

    const payment = await prisma.advertisingPayment.findUnique({
      where: { id: paymentId },
      include: { campaign: true, invoice: true, cafe: true },
    });
    if (!payment) throw new AppError('Advertising payment record not found', 404);
    await this.verifyCafeOwnership(userId, payment.cafeId);

    if (payment.status === AdPaymentStatus.PAID) {
      throw new AppError('This advertising invoice has already been paid and verified', 409);
    }
    if (payment.status === AdPaymentStatus.CANCELLED || payment.invoice.status === AdInvoiceStatus.VOID) {
      throw new AppError('Cannot submit payment proof for a cancelled or voided invoice', 400);
    }

    const cleanRef = sanitizePlain(input.providerReference.trim());
    if (!cleanRef || cleanRef.length < 4) {
      throw new AppError('A valid payment reference / transaction number is required', 400);
    }

    const safeProofUrl = validateSafeMediaUrl(input.paymentProofUrl, 'Payment proof URL');

    const updated = await prisma.$transaction(async (tx) => {
      const pay = await tx.advertisingPayment.update({
        where: { id: payment.id },
        data: {
          paymentMethod: input.paymentMethod || payment.paymentMethod,
          providerReference: cleanRef,
          paymentProofUrl: safeProofUrl || payment.paymentProofUrl,
          customerNotes: input.customerNotes ? sanitizePlainText(input.customerNotes.trim()) : null,
          status: AdPaymentStatus.PROCESSING,
          idempotencyKey: input.idempotencyKey || payment.idempotencyKey,
        },
      });

      await tx.advertisingCampaign.update({
        where: { id: payment.campaignId },
        data: { paymentStatus: AdPaymentStatus.PROCESSING },
      });

      return pay;
    });

    await auditService.log({
      actorUserId: userId,
      action: 'AD_PAYMENT_PROOF_SUBMITTED',
      entityType: 'AdvertisingPayment',
      entityId: payment.id,
      details: { invoiceNumber: payment.invoice.invoiceNumber, providerReference: cleanRef },
    });

    await this.notifyAdmins({
      idempotencyKey: `ad-payment-proof:${payment.id}:${cleanRef}`,
      title: `Ad Payment Verification Needed: ${payment.invoice.invoiceNumber}`,
      message: `${payment.cafe.name} submitted payment proof (Ref: ${cleanRef}) for ₱${Number(payment.amount).toFixed(2)}.`,
      notificationType: 'AD_PAYMENT_VERIFICATION_PENDING',
      link: `/admin/advertising`,
      template: EmailTemplate.AD_PAYMENT_UPDATED,
      payload: {
        cafeName: payment.cafe.name,
        campaignName: payment.campaign.name,
        invoiceNumber: payment.invoice.invoiceNumber,
        amount: `₱${Number(payment.amount).toFixed(2)}`,
        statusLabel: 'PENDING VERIFICATION',
        reason: `Submitted Reference: ${cleanRef}`,
        manageUrl: `${CLIENT_BASE}/admin/advertising`,
      },
    });

    return updated;
  }

  // =========================================================================
  // 3. OWNER PORTAL QUERIES & ANALYTICS (ZERO VISITOR PII)
  // =========================================================================

  async getOwnerAdvertisingOverview(userId: string, cafeIdFilter?: string) {
    await adServingService.ensureDefaultPlacements();

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('Authentication required', 401);

    const ownedCafes = await prisma.cafe.findMany({
      where: user.role === Role.ADMIN
        ? cafeIdFilter ? { id: cafeIdFilter } : {}
        : { ownerId: userId, ...(cafeIdFilter ? { id: cafeIdFilter } : {}) },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        status: true,
        advertiserSettings: true,
        products: {
          where: { status: ProductStatus.PUBLISHED },
          select: { id: true, name: true, slug: true, price: true, currency: true, coverImageUrl: true },
          orderBy: { name: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });

    const cafeIds = ownedCafes.map((c) => c.id);
    if (cafeIds.length === 0) {
      return {
        cafes: [],
        placements: await adServingService.getPublicPlacements(),
        campaigns: [],
        invoices: [],
        payments: [],
        ledger: [],
        summary: {
          totalCampaigns: 0,
          activeCampaigns: 0,
          pendingReviewCount: 0,
          totalBudget: 0,
          totalSpend: 0,
          verifiedImpressions: 0,
          verifiedClicks: 0,
          ctrPercent: 0,
          conversions: 0,
        },
      };
    }

    const [placements, campaigns, invoices, payments, ledger] = await Promise.all([
      adServingService.getPublicPlacements(),
      prisma.advertisingCampaign.findMany({
        where: { cafeId: { in: cafeIds } },
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true } },
          product: { select: { id: true, name: true, slug: true, price: true } },
          placement: { select: { id: true, key: true, name: true } },
          creatives: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.advertisingInvoice.findMany({
        where: { cafeId: { in: cafeIds } },
        include: { campaign: { select: { id: true, name: true } }, cafe: { select: { id: true, name: true } } },
        orderBy: { issuedAt: 'desc' },
        take: 100,
      }),
      prisma.advertisingPayment.findMany({
        where: { cafeId: { in: cafeIds } },
        include: {
          invoice: { select: { invoiceNumber: true, status: true } },
          campaign: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.advertisingBudgetLedger.findMany({
        where: { cafeId: { in: cafeIds } },
        include: { campaign: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
    ]);

    let totalBudget = 0;
    let totalSpend = 0;
    let verifiedImpressions = 0;
    let verifiedClicks = 0;
    let conversions = 0;
    let activeCampaigns = 0;
    let pendingReviewCount = 0;

    const mappedCampaigns = campaigns.map((c) => {
      const budget = Number(c.budgetAmount);
      const spent = Number(c.spentAmount);
      totalBudget += budget;
      totalSpend += spent;
      verifiedImpressions += c.impressionCount;
      verifiedClicks += c.clickCount;
      conversions += c.conversionCount;
      if (c.status === AdCampaignStatus.ACTIVE) activeCampaigns++;
      if (c.status === AdCampaignStatus.PENDING_REVIEW || c.moderationStatus === AdModerationStatus.PENDING_REVIEW) {
        pendingReviewCount++;
      }
      const ctr = c.impressionCount > 0 ? Math.round((c.clickCount / c.impressionCount) * 10000) / 100 : 0;
      const convRate = c.clickCount > 0 ? Math.round((c.conversionCount / c.clickCount) * 10000) / 100 : 0;

      return {
        ...c,
        budgetAmount: budget,
        spentAmount: spent,
        remainingBudget: Math.max(0, Math.round((budget - spent) * 100) / 100),
        dailyBudgetCap: c.dailyBudgetCap ? Number(c.dailyBudgetCap) : null,
        unitRateSnapshot: Number(c.unitRateSnapshot),
        ctrPercent: ctr,
        conversionRatePercent: convRate,
      };
    });

    return {
      cafes: ownedCafes.map((c) => ({
        ...c,
        products: c.products.map((p) => ({ ...p, price: Number(p.price) })),
      })),
      placements,
      campaigns: mappedCampaigns,
      invoices: invoices.map((inv) => ({
        ...inv,
        subtotal: Number(inv.subtotal),
        taxAmount: Number(inv.taxAmount),
        totalAmount: Number(inv.totalAmount),
        refundedAmount: Number(inv.refundedAmount),
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refundedAmount: Number(p.refundedAmount),
      })),
      ledger: ledger.map((l) => ({
        ...l,
        amount: Number(l.amount),
        balanceAfter: Number(l.balanceAfter),
      })),
      summary: {
        totalCampaigns: mappedCampaigns.length,
        activeCampaigns,
        pendingReviewCount,
        totalBudget: Math.round(totalBudget * 100) / 100,
        totalSpend: Math.round(totalSpend * 100) / 100,
        verifiedImpressions,
        verifiedClicks,
        ctrPercent: verifiedImpressions > 0 ? Math.round((verifiedClicks / verifiedImpressions) * 10000) / 100 : 0,
        conversions,
      },
    };
  }

  async getCampaignAnalytics(
    userId: string,
    campaignId: string,
    range?: { startDate?: string; endDate?: string }
  ) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: campaignId },
      include: { cafe: { select: { id: true, name: true } }, placement: { select: { key: true, name: true } } },
    });
    if (!campaign) throw new AppError('Campaign not found', 404);
    await this.verifyCafeOwnership(userId, campaign.cafeId);

    const endDate = range?.endDate ? new Date(range.endDate) : new Date();
    const startDate = range?.startDate ? new Date(range.startDate) : new Date(endDate.getTime() - 14 * 86400_000);

    const [events, conversions] = await Promise.all([
      prisma.advertisingEvent.findMany({
        where: {
          campaignId: campaign.id,
          createdAt: { gte: startDate, lte: endDate },
        },
        select: {
          eventType: true,
          isValid: true,
          isDuplicate: true,
          isSuspicious: true,
          chargedAmount: true,
          visitorHash: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.advertisingConversion.findMany({
        where: {
          campaignId: campaign.id,
          createdAt: { gte: startDate, lte: endDate },
        },
        select: {
          conversionType: true,
          status: true,
          isPaidOrder: true,
          conversionValue: true,
          createdAt: true,
        },
      }),
    ]);

    const dailyMap = new Map<string, { date: string; impressions: number; clicks: number; conversions: number; spend: number }>();
    const uniqueVisitorHashes = new Set<string>();
    let validImpressions = 0;
    let validClicks = 0;
    let duplicateFiltered = 0;
    let suspiciousFiltered = 0;
    let totalRangeSpend = new Decimal(0);

    for (const ev of events) {
      const dayKey = ev.createdAt.toISOString().slice(0, 10);
      if (!dailyMap.has(dayKey)) {
        dailyMap.set(dayKey, { date: dayKey, impressions: 0, clicks: 0, conversions: 0, spend: 0 });
      }
      const bucket = dailyMap.get(dayKey)!;
      if (ev.isSuspicious) suspiciousFiltered++;
      else if (ev.isDuplicate) duplicateFiltered++;

      if (ev.isValid) {
        if (ev.eventType === AdEventType.IMPRESSION) {
          validImpressions++;
          bucket.impressions++;
          uniqueVisitorHashes.add(ev.visitorHash);
        } else if (ev.eventType === AdEventType.CLICK) {
          validClicks++;
          bucket.clicks++;
        }
        const charge = new Decimal(ev.chargedAmount.toString());
        totalRangeSpend = totalRangeSpend.plus(charge);
        bucket.spend = Math.round((bucket.spend + charge.toNumber()) * 100) / 100;
      }
    }

    const conversionByType: Record<string, number> = {};
    let activeConversionsCount = 0;
    let paidOrdersCount = 0;
    let attributedRevenue = new Decimal(0);

    for (const conv of conversions) {
      if (conv.status !== AdConversionStatus.REVERSED) {
        activeConversionsCount++;
        conversionByType[conv.conversionType] = (conversionByType[conv.conversionType] || 0) + 1;
        if (conv.isPaidOrder) {
          paidOrdersCount++;
          attributedRevenue = attributedRevenue.plus(conv.conversionValue.toString());
        }
        const dayKey = conv.createdAt.toISOString().slice(0, 10);
        if (!dailyMap.has(dayKey)) {
          dailyMap.set(dayKey, { date: dayKey, impressions: 0, clicks: 0, conversions: 0, spend: 0 });
        }
        dailyMap.get(dayKey)!.conversions++;
      }
    }

    const ctrPercent = validImpressions > 0 ? Math.round((validClicks / validImpressions) * 10000) / 100 : 0;
    const convRatePercent = validClicks > 0 ? Math.round((activeConversionsCount / validClicks) * 10000) / 100 : 0;
    const avgCpc = validClicks > 0 ? Math.round((totalRangeSpend.toNumber() / validClicks) * 100) / 100 : 0;
    const effectiveCpm = validImpressions > 0 ? Math.round((totalRangeSpend.toNumber() / (validImpressions / 1000)) * 100) / 100 : 0;

    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        cafeName: campaign.cafe.name,
        placementName: campaign.placement.name,
        status: campaign.status,
        pricingModel: campaign.pricingModel,
        budgetAmount: Number(campaign.budgetAmount),
        spentAmount: Number(campaign.spentAmount),
        remainingBudget: Math.max(0, Number(campaign.budgetAmount) - Number(campaign.spentAmount)),
        currency: campaign.currency,
      },
      metrics: {
        impressions: validImpressions,
        uniqueImpressions: uniqueVisitorHashes.size,
        clicks: validClicks,
        ctrPercent,
        conversions: activeConversionsCount,
        paidOrdersCount,
        attributedPaidRevenue: attributedRevenue.toNumber(),
        conversionRatePercent: convRatePercent,
        totalSpend: Math.round(totalRangeSpend.toNumber() * 100) / 100,
        averageCpc: avgCpc,
        effectiveCpm,
        duplicateFilteredCount: duplicateFiltered,
        suspiciousFilteredCount: suspiciousFiltered,
        conversionByType,
      },
      timeSeries: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  }

  // =========================================================================
  // 4. VALIDATED EVENT & CONVERSION ATTRIBUTION TRACKING
  // =========================================================================

  async recordImpression(input: {
    campaignId: string;
    creativeId: string;
    placementId?: string;
    sessionKey: string;
    visitorIp?: string;
    visitorUa?: string;
    userId?: string;
    visibilityRatio: number;
    visibleDurationMs: number;
    pagePath?: string;
  }) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: input.campaignId },
      include: {
        cafe: { select: { id: true, name: true, status: true, ownerId: true, advertiserSettings: true } },
        placement: true,
        creatives: { where: { id: input.creativeId } },
      },
    });
    if (!campaign) throw new AppError('Advertising campaign not found', 404);
    const creative = campaign.creatives[0];
    if (!creative || creative.status !== AdCreativeStatus.APPROVED || !creative.isActive) {
      throw new AppError('Advertising creative is not active or approved', 400);
    }

    const now = new Date();
    const isEligible =
      campaign.status === AdCampaignStatus.ACTIVE &&
      campaign.moderationStatus === AdModerationStatus.APPROVED &&
      (campaign.paymentStatus === AdPaymentStatus.PAID || campaign.adminCompApproved) &&
      campaign.cafe.status === CafeStatus.PUBLISHED &&
      campaign.cafe.advertiserSettings?.status !== AdAdvertiserStatus.SUSPENDED &&
      campaign.startAt <= now &&
      campaign.endAt > now;

    if (!isEligible) {
      return { recorded: false, valid: false, reason: 'CAMPAIGN_NOT_ELIGIBLE' };
    }

    // Genuine viewability guard (must be >= 50% visible in viewport for >= 1000ms)
    if (input.visibilityRatio < 0.5 || input.visibleDurationMs < 1000) {
      return { recorded: false, valid: false, reason: 'BELOW_VIEWABILITY_THRESHOLD' };
    }

    const visitorHash = computeVisitorHash({
      ip: input.visitorIp,
      userAgent: input.visitorUa,
      sessionKey: input.sessionKey,
      userId: input.userId,
    });

    // 15-minute deduplication window per (campaign, creative, placement, visitorHash)
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentSame = await prisma.advertisingEvent.findFirst({
      where: {
        campaignId: campaign.id,
        creativeId: creative.id,
        placementType: campaign.placementType,
        eventType: AdEventType.IMPRESSION,
        visitorHash,
        createdAt: { gte: fifteenMinAgo },
      },
      select: { id: true },
    });

    // Suspicious burst check (> 12 impressions from same visitor hash in 15 seconds)
    const fifteenSecAgo = new Date(Date.now() - 15 * 1000);
    const burstCount = await prisma.advertisingEvent.count({
      where: {
        visitorHash,
        eventType: AdEventType.IMPRESSION,
        createdAt: { gte: fifteenSecAgo },
      },
    });

    const isSuspicious = burstCount >= 12;
    const isDuplicate = !isSuspicious && Boolean(recentSame);
    const isValid = !isSuspicious && !isDuplicate;
    const dedupeBucket = `${campaign.id}:${creative.id}:${campaign.placementType}:IMP:${visitorHash}:${Math.floor(Date.now() / (15 * 60 * 1000))}`;

    const result = await prisma.$transaction(async (tx) => {
      let chargedAmount = new Decimal(0);
      let budgetAlertTriggered = false;

      if (isValid && campaign.pricingModel === AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS) {
        const freshCamp = await tx.advertisingCampaign.findUnique({ where: { id: campaign.id } });
        if (freshCamp && freshCamp.status === AdCampaignStatus.ACTIVE) {
          const budget = new Decimal(freshCamp.budgetAmount.toString());
          const spent = new Decimal(freshCamp.spentAmount.toString());
          const remaining = budget.minus(spent);

          if (remaining.greaterThan(0)) {
            const perImpression = new Decimal(freshCamp.unitRateSnapshot.toString()).div(1000);
            let candidateCharge = Decimal.min(remaining, perImpression);

            if (freshCamp.dailyBudgetCap) {
              const startOfDay = new Date();
              startOfDay.setUTCHours(0, 0, 0, 0);
              const todaySum = await tx.advertisingEvent.aggregate({
                where: { campaignId: freshCamp.id, createdAt: { gte: startOfDay }, isValid: true },
                _sum: { chargedAmount: true },
              });
              const todaySpent = new Decimal((todaySum._sum.chargedAmount ?? 0).toString());
              const dailyRemaining = new Decimal(freshCamp.dailyBudgetCap.toString()).minus(todaySpent);
              if (dailyRemaining.lessThanOrEqualTo(0)) {
                candidateCharge = new Decimal(0);
              } else {
                candidateCharge = Decimal.min(candidateCharge, dailyRemaining);
              }
            }

            if (candidateCharge.greaterThan(0)) {
              chargedAmount = new Decimal(candidateCharge.toFixed(4));
              const newSpent = spent.plus(chargedAmount);
              const exhausted = newSpent.greaterThanOrEqualTo(budget);
              const hit80 = !freshCamp.budgetAlert80SentAt && newSpent.div(budget).greaterThanOrEqualTo(0.8);
              if (hit80) budgetAlertTriggered = true;

              await tx.advertisingCampaign.update({
                where: { id: freshCamp.id },
                data: {
                  spentAmount: new Prisma.Decimal(newSpent.toFixed(2)),
                  ...(exhausted ? { status: AdCampaignStatus.COMPLETED, completedAt: now } : {}),
                  ...(hit80 ? { budgetAlert80SentAt: now } : {}),
                },
              });

              await tx.advertisingBudgetLedger.create({
                data: {
                  campaignId: freshCamp.id,
                  cafeId: freshCamp.cafeId,
                  entryType: AdLedgerEntryType.CPM_DEBIT,
                  amount: new Prisma.Decimal(chargedAmount.negated().toFixed(4)),
                  balanceAfter: new Prisma.Decimal(budget.minus(newSpent).toFixed(4)),
                  currency: freshCamp.currency,
                  referenceType: 'AD_IMPRESSION',
                  description: `CPM impression debit (1 verified visible impression)`,
                },
              });
            }
          }
        }
      }

      const priorVisitorImp = isValid
        ? await tx.advertisingEvent.findFirst({
            where: { campaignId: campaign.id, eventType: AdEventType.IMPRESSION, visitorHash, isValid: true },
            select: { id: true },
          })
        : null;

      const event = await tx.advertisingEvent.create({
        data: {
          campaignId: campaign.id,
          creativeId: creative.id,
          placementId: campaign.placementId,
          cafeId: campaign.cafeId,
          eventType: AdEventType.IMPRESSION,
          placementType: campaign.placementType,
          sessionKey: sanitizePlain(input.sessionKey).slice(0, 120) || 'anon',
          visitorHash,
          dedupeBucket,
          isValid,
          isDuplicate,
          isSuspicious,
          suspiciousReason: isSuspicious ? 'IMPRESSION_BURST_ANOMALY' : null,
          visibilityRatio: new Prisma.Decimal(Math.min(1, Math.max(0, input.visibilityRatio)).toFixed(2)),
          visibleDurationMs: Math.max(0, Math.round(input.visibleDurationMs)),
          chargedAmount: new Prisma.Decimal(chargedAmount.toFixed(4)),
          currency: campaign.currency,
          pagePath: input.pagePath ? sanitizePlain(input.pagePath).slice(0, 250) : null,
        },
      });

      if (isValid) {
        await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: {
            impressionCount: { increment: 1 },
            ...(priorVisitorImp ? {} : { uniqueImpressionCount: { increment: 1 } }),
          },
        });
      } else if (isSuspicious) {
        await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: { flaggedEventCount: { increment: 1 } },
        });
      }

      return { event, chargedAmount: chargedAmount.toNumber(), budgetAlertTriggered };
    });

    if (result.budgetAlertTriggered && campaign.cafe.ownerId) {
      await this.sendBudget80Alert(campaign.id);
    }

    return {
      recorded: true,
      valid: isValid,
      duplicate: isDuplicate,
      suspicious: isSuspicious,
      eventId: result.event.id,
      chargedAmount: result.chargedAmount,
    };
  }

  async recordClick(input: {
    campaignId: string;
    creativeId: string;
    sessionKey: string;
    visitorIp?: string;
    visitorUa?: string;
    userId?: string;
    pagePath?: string;
  }) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: input.campaignId },
      include: {
        cafe: { select: { id: true, name: true, status: true, ownerId: true, advertiserSettings: true } },
        placement: true,
        creatives: { where: { id: input.creativeId } },
      },
    });
    if (!campaign) throw new AppError('Advertising campaign not found', 404);
    const creative = campaign.creatives[0];
    if (!creative || creative.status !== AdCreativeStatus.APPROVED || !creative.isActive) {
      throw new AppError('Advertising creative is not active', 400);
    }

    const now = new Date();
    const isEligible =
      campaign.status === AdCampaignStatus.ACTIVE &&
      campaign.moderationStatus === AdModerationStatus.APPROVED &&
      (campaign.paymentStatus === AdPaymentStatus.PAID || campaign.adminCompApproved) &&
      campaign.cafe.status === CafeStatus.PUBLISHED &&
      campaign.cafe.advertiserSettings?.status !== AdAdvertiserStatus.SUSPENDED &&
      campaign.startAt <= now &&
      campaign.endAt > now;

    if (!isEligible) {
      return {
        recorded: false,
        valid: false,
        reason: 'CAMPAIGN_NOT_ELIGIBLE',
        destinationUrl: creative.destinationUrl,
      };
    }

    const visitorHash = computeVisitorHash({
      ip: input.visitorIp,
      userAgent: input.visitorUa,
      sessionKey: input.sessionKey,
      userId: input.userId,
    });

    // Check rapid burst fraud (>= 5 clicks on campaign in 2 minutes or >= 12 clicks platform-wide in 2 minutes)
    const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000);
    const [campRecentClicks, globalRecentClicks, fiveMinDup] = await Promise.all([
      prisma.advertisingEvent.count({
        where: { campaignId: campaign.id, visitorHash, eventType: AdEventType.CLICK, createdAt: { gte: twoMinAgo } },
      }),
      prisma.advertisingEvent.count({
        where: { visitorHash, eventType: AdEventType.CLICK, createdAt: { gte: twoMinAgo } },
      }),
      prisma.advertisingEvent.findFirst({
        where: {
          campaignId: campaign.id,
          creativeId: creative.id,
          visitorHash,
          eventType: AdEventType.CLICK,
          createdAt: { gte: new Date(Date.now() - 5 * 60 * 1000) },
        },
        select: { id: true },
      }),
    ]);

    const isSuspicious = campRecentClicks >= 5 || globalRecentClicks >= 12;
    const isDuplicate = !isSuspicious && Boolean(fiveMinDup);
    const isValid = !isSuspicious && !isDuplicate;
    const dedupeBucket = `${campaign.id}:${creative.id}:${campaign.placementType}:CLK:${visitorHash}:${Math.floor(Date.now() / (5 * 60 * 1000))}`;

    const result = await prisma.$transaction(async (tx) => {
      let chargedAmount = new Decimal(0);
      let budgetAlertTriggered = false;

      if (isValid && campaign.pricingModel === AdPricingModel.COST_PER_CLICK) {
        // Re-read inside transaction with fresh spend check
        const freshCamp = await tx.advertisingCampaign.findUnique({ where: { id: campaign.id } });
        if (freshCamp && freshCamp.status === AdCampaignStatus.ACTIVE) {
          const budget = new Decimal(freshCamp.budgetAmount.toString());
          const spent = new Decimal(freshCamp.spentAmount.toString());
          const remaining = budget.minus(spent);

          if (remaining.greaterThan(0)) {
            let candidateCharge = Decimal.min(remaining, new Decimal(freshCamp.unitRateSnapshot.toString()));

            if (freshCamp.dailyBudgetCap) {
              const startOfDay = new Date();
              startOfDay.setUTCHours(0, 0, 0, 0);
              const todaySum = await tx.advertisingEvent.aggregate({
                where: { campaignId: freshCamp.id, createdAt: { gte: startOfDay }, isValid: true },
                _sum: { chargedAmount: true },
              });
              const todaySpent = new Decimal((todaySum._sum.chargedAmount ?? 0).toString());
              const dailyRemaining = new Decimal(freshCamp.dailyBudgetCap.toString()).minus(todaySpent);
              if (dailyRemaining.lessThanOrEqualTo(0)) {
                candidateCharge = new Decimal(0);
              } else {
                candidateCharge = Decimal.min(candidateCharge, dailyRemaining);
              }
            }

            if (candidateCharge.greaterThan(0)) {
              chargedAmount = new Decimal(candidateCharge.toFixed(4));
              const newSpent = spent.plus(chargedAmount);
              const exhausted = newSpent.greaterThanOrEqualTo(budget);
              const hit80 = !freshCamp.budgetAlert80SentAt && newSpent.div(budget).greaterThanOrEqualTo(0.8);
              if (hit80) budgetAlertTriggered = true;

              // Atomic conditional update to enforce zero concurrent overspending
              const updateRes = await tx.advertisingCampaign.updateMany({
                where: {
                  id: freshCamp.id,
                  status: AdCampaignStatus.ACTIVE,
                  spentAmount: freshCamp.spentAmount,
                },
                data: {
                  spentAmount: new Prisma.Decimal(newSpent.toFixed(2)),
                  clickCount: { increment: 1 },
                  ...(exhausted ? { status: AdCampaignStatus.COMPLETED, completedAt: now } : {}),
                  ...(hit80 ? { budgetAlert80SentAt: now } : {}),
                },
              });

              if (updateRes.count === 0) {
                throw new AppError('Concurrent budget update conflict; please retry', 409);
              }

              await tx.advertisingBudgetLedger.create({
                data: {
                  campaignId: freshCamp.id,
                  cafeId: freshCamp.cafeId,
                  entryType: AdLedgerEntryType.CPC_DEBIT,
                  amount: new Prisma.Decimal(chargedAmount.negated().toFixed(4)),
                  balanceAfter: new Prisma.Decimal(budget.minus(newSpent).toFixed(4)),
                  currency: freshCamp.currency,
                  referenceType: 'AD_CLICK',
                  description: `CPC click debit (₱${chargedAmount.toFixed(2)})`,
                },
              });
            } else {
              // Daily cap hit; still record click without overspending beyond budget
              await tx.advertisingCampaign.update({
                where: { id: freshCamp.id },
                data: { clickCount: { increment: 1 } },
              });
            }
          }
        }
      } else if (isValid) {
        await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: { clickCount: { increment: 1 } },
        });
      }

      if (isSuspicious) {
        await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: { flaggedEventCount: { increment: 1 } },
        });
      }

      const event = await tx.advertisingEvent.create({
        data: {
          campaignId: campaign.id,
          creativeId: creative.id,
          placementId: campaign.placementId,
          cafeId: campaign.cafeId,
          eventType: AdEventType.CLICK,
          placementType: campaign.placementType,
          sessionKey: sanitizePlain(input.sessionKey).slice(0, 120) || 'anon',
          visitorHash,
          dedupeBucket,
          isValid,
          isDuplicate,
          isSuspicious,
          suspiciousReason: isSuspicious ? 'CLICK_BURST_FRAUD_SUSPECTED' : null,
          chargedAmount: new Prisma.Decimal(chargedAmount.toFixed(4)),
          currency: campaign.currency,
          pagePath: input.pagePath ? sanitizePlain(input.pagePath).slice(0, 250) : null,
        },
      });

      return { event, chargedAmount: chargedAmount.toNumber(), budgetAlertTriggered };
    });

    if (result.budgetAlertTriggered) {
      await this.sendBudget80Alert(campaign.id);
    }

    if (isSuspicious) {
      await this.notifyAdmins({
        idempotencyKey: `ad-suspicious-burst:${campaign.id}:${Math.floor(Date.now() / (15 * 60 * 1000))}`,
        title: `Suspicious Ad Click Burst: ${campaign.name}`,
        message: `Abnormal rapid click pattern detected and automatically excluded from billing on ${campaign.name} (${campaign.cafe.name}).`,
        notificationType: 'AD_SUSPICIOUS_ACTIVITY',
        link: `/admin/advertising`,
        template: EmailTemplate.AD_SUSPICIOUS_ACTIVITY,
        payload: {
          cafeName: campaign.cafe.name,
          campaignName: campaign.name,
          flaggedCount: campRecentClicks + 1,
          summary: `Blocked ${campRecentClicks + 1} rapid clicks from an automated/duplicate visitor signature.`,
          manageUrl: `${CLIENT_BASE}/admin/advertising`,
        },
      });
    }

    return {
      recorded: true,
      valid: isValid,
      duplicate: isDuplicate,
      suspicious: isSuspicious,
      clickEventId: result.event.id,
      chargedAmount: result.chargedAmount,
      destinationUrl: creative.destinationUrl,
    };
  }

  /**
   * Attributes a genuine user action (`CAFE_PROFILE_VISIT`, `WEBSITE_CLICK`, `PHONE_CLICK`,
   * `DIRECTIONS_CLICK`, `PRODUCT_VIEW`, `ADD_TO_CART`, `COMPLETED_PAID_ORDER`, `RESERVATION_REQUEST`)
   * back to the most recent valid ad click within the placement's attribution window.
   * Never fabricates attribution if no valid qualifying ad click exists.
   */
  async attributeConversion(input: {
    cafeId: string;
    conversionType: AdConversionType;
    sessionKey?: string;
    visitorIp?: string;
    visitorUa?: string;
    userId?: string;
    productId?: string;
    orderId?: string;
    conversionValue?: number;
    isPaidOrder?: boolean;
    clickEventId?: string;
    idempotencyKey?: string;
  }) {
    if (input.idempotencyKey) {
      const existing = await prisma.advertisingConversion.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
      });
      if (existing) return { attributed: true, conversion: existing, duplicate: true };
    }

    const visitorHash = computeVisitorHash({
      ip: input.visitorIp,
      userAgent: input.visitorUa,
      sessionKey: input.sessionKey,
      userId: input.userId,
    });

    const maxWindowStart = new Date(Date.now() - 30 * 86400_000);
    let clickEvent: any = null;

    if (input.clickEventId) {
      clickEvent = await prisma.advertisingEvent.findFirst({
        where: {
          id: input.clickEventId,
          cafeId: input.cafeId,
          eventType: AdEventType.CLICK,
          isValid: true,
          isSuspicious: false,
        },
        include: {
          campaign: true,
          placement: true,
        },
      });
    }

    if (!clickEvent) {
      const candidates = await prisma.advertisingEvent.findMany({
        where: {
          cafeId: input.cafeId,
          eventType: AdEventType.CLICK,
          isValid: true,
          isSuspicious: false,
          createdAt: { gte: maxWindowStart },
          OR: [
            ...(input.sessionKey ? [{ sessionKey: input.sessionKey }] : []),
            { visitorHash },
          ],
        },
        include: {
          campaign: true,
          placement: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      for (const cand of candidates) {
        const windowHours = (cand.placement?.attributionWindowDays ?? 7) * 24;
        const cutoff = new Date(Date.now() - windowHours * 3600_000);
        if (cand.createdAt < cutoff) continue;
        // If product-specific campaign and conversion specifies a different product, skip unless cafe-wide action
        if (cand.campaign.productId && input.productId && cand.campaign.productId !== input.productId) {
          continue;
        }
        clickEvent = cand;
        break;
      }
    }

    if (!clickEvent) {
      return { attributed: false };
    }

    const windowHours = (clickEvent.placement?.attributionWindowDays ?? 7) * 24;
    const cutoff = new Date(Date.now() - windowHours * 3600_000);
    if (clickEvent.createdAt < cutoff) {
      return { attributed: false, reason: 'OUTSIDE_ATTRIBUTION_WINDOW' };
    }

    const hourBucket = Math.floor(Date.now() / 3600_000);
    const derivedKey =
      input.idempotencyKey ||
      (input.orderId
        ? `conv:order:${input.orderId}:${clickEvent.campaignId}`
        : `conv:${input.conversionType}:${clickEvent.campaignId}:${visitorHash}:${hourBucket}`);

    const dupCheck = await prisma.advertisingConversion.findUnique({ where: { idempotencyKey: derivedKey } });
    if (dupCheck) {
      return { attributed: true, conversion: dupCheck, duplicate: true };
    }

    const isPaid = Boolean(input.isPaidOrder);
    const status =
      input.conversionType === AdConversionType.COMPLETED_PAID_ORDER && !isPaid
        ? AdConversionStatus.RECORDED
        : AdConversionStatus.CONFIRMED;

    const conversion = await prisma.$transaction(async (tx) => {
      const created = await tx.advertisingConversion.create({
        data: {
          campaignId: clickEvent.campaignId,
          creativeId: clickEvent.creativeId,
          clickEventId: clickEvent.id,
          cafeId: input.cafeId,
          productId: input.productId || clickEvent.campaign.productId || null,
          orderId: input.orderId || null,
          userId: input.userId || null,
          conversionType: input.conversionType,
          status,
          isPaidOrder: isPaid,
          visitorHash,
          sessionKey: input.sessionKey || null,
          conversionValue: new Prisma.Decimal(Number(input.conversionValue || 0).toFixed(2)),
          currency: clickEvent.campaign.currency,
          attributionWindowHours: windowHours,
          idempotencyKey: derivedKey,
        },
      });

      await tx.advertisingCampaign.update({
        where: { id: clickEvent.campaignId },
        data: { conversionCount: { increment: 1 } },
      });

      return created;
    });

    return { attributed: true, conversion };
  }

  async confirmPaidOrderConversion(orderId: string) {
    const conversions = await prisma.advertisingConversion.findMany({
      where: {
        orderId,
        status: { not: AdConversionStatus.REVERSED },
        isPaidOrder: false,
      },
    });
    if (conversions.length === 0) return 0;

    await prisma.advertisingConversion.updateMany({
      where: {
        id: { in: conversions.map((c) => c.id) },
      },
      data: {
        isPaidOrder: true,
        status: AdConversionStatus.CONFIRMED,
      },
    });
    return conversions.length;
  }

  async reverseOrderConversions(orderId: string, reason: string) {
    const active = await prisma.advertisingConversion.findMany({
      where: {
        orderId,
        status: { not: AdConversionStatus.REVERSED },
      },
    });
    if (active.length === 0) return 0;

    await prisma.$transaction(async (tx) => {
      const now = new Date();
      for (const conv of active) {
        await tx.advertisingConversion.update({
          where: { id: conv.id },
          data: {
            status: AdConversionStatus.REVERSED,
            reversedAt: now,
            reversalReason: sanitizePlainText(reason),
          },
        });
        await tx.advertisingCampaign.updateMany({
          where: { id: conv.campaignId, conversionCount: { gt: 0 } },
          data: { conversionCount: { decrement: 1 } },
        });
      }
    });
    return active.length;
  }

  // =========================================================================
  // 5. ADMIN GOVERNANCE, MODERATION, BILLING VERIFICATION & INVESTIGATION
  // =========================================================================

  async getAdminAdvertisingOverview() {
    await adServingService.ensureDefaultPlacements();

    const [
      placements,
      campaigns,
      invoices,
      payments,
      suspiciousEvents,
      advertisers,
    ] = await Promise.all([
      prisma.advertisingPlacement.findMany({ orderBy: { sortOrder: 'asc' } }),
      prisma.advertisingCampaign.findMany({
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true, owner: { select: { id: true, name: true, email: true } } } },
          product: { select: { id: true, name: true, price: true } },
          placement: { select: { id: true, key: true, name: true } },
          creatives: { orderBy: { createdAt: 'desc' } },
          invoices: { orderBy: { issuedAt: 'desc' }, take: 3 },
          payments: { orderBy: { createdAt: 'desc' }, take: 3 },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.advertisingInvoice.findMany({
        include: {
          cafe: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
        },
        orderBy: { issuedAt: 'desc' },
        take: 150,
      }),
      prisma.advertisingPayment.findMany({
        include: {
          cafe: { select: { id: true, name: true } },
          campaign: { select: { id: true, name: true } },
          invoice: { select: { id: true, invoiceNumber: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 150,
      }),
      prisma.advertisingEvent.findMany({
        where: { OR: [{ isSuspicious: true }, { isValid: false }] },
        include: {
          campaign: { select: { id: true, name: true } },
          cafe: { select: { id: true, name: true } },
          placement: { select: { key: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.cafe.findMany({
        where: {
          OR: [
            { advertisingCampaigns: { some: {} } },
            { advertiserSettings: { isNot: null } },
          ],
        },
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          status: true,
          advertiserSettings: true,
          _count: { select: { advertisingCampaigns: true, advertisingInvoices: true } },
        },
        orderBy: { name: 'asc' },
      }),
    ]);

    let verifiedPaidRevenue = 0;
    let pendingUnpaidInvoicesTotal = 0;
    let refundedRevenueTotal = 0;

    for (const inv of invoices) {
      if (inv.status === AdInvoiceStatus.PAID) {
        verifiedPaidRevenue += Number(inv.totalAmount);
      } else if (inv.status === AdInvoiceStatus.ISSUED) {
        pendingUnpaidInvoicesTotal += Number(inv.totalAmount);
      }
      refundedRevenueTotal += Number(inv.refundedAmount);
    }

    const totalImpressions = campaigns.reduce((s, c) => s + c.impressionCount, 0);
    const totalClicks = campaigns.reduce((s, c) => s + c.clickCount, 0);
    const totalConversions = campaigns.reduce((s, c) => s + c.conversionCount, 0);

    return {
      summary: {
        totalCampaigns: campaigns.length,
        pendingReviewCampaigns: campaigns.filter((c) => c.moderationStatus === AdModerationStatus.PENDING_REVIEW).length,
        activeCampaigns: campaigns.filter((c) => c.status === AdCampaignStatus.ACTIVE).length,
        pendingVerificationPayments: payments.filter((p) => p.status === AdPaymentStatus.PROCESSING || p.status === AdPaymentStatus.PENDING).length,
        verifiedPaidRevenue: Math.round(verifiedPaidRevenue * 100) / 100,
        pendingUnpaidInvoicesTotal: Math.round(pendingUnpaidInvoicesTotal * 100) / 100,
        refundedRevenueTotal: Math.round(refundedRevenueTotal * 100) / 100,
        suspiciousEventsCount: suspiciousEvents.filter((e) => e.isSuspicious).length,
        platformImpressions: totalImpressions,
        platformClicks: totalClicks,
        platformCtrPercent: totalImpressions > 0 ? Math.round((totalClicks / totalImpressions) * 10000) / 100 : 0,
        platformConversions: totalConversions,
      },
      placements: placements.map((p) => ({
        ...p,
        fixedDailyRate: Number(p.fixedDailyRate),
        fixedPlacementRate: Number(p.fixedPlacementRate),
        cpcRate: Number(p.cpcRate),
        cpmRate: Number(p.cpmRate),
        minBudget: Number(p.minBudget),
      })),
      campaigns: campaigns.map((c) => ({
        ...c,
        budgetAmount: Number(c.budgetAmount),
        spentAmount: Number(c.spentAmount),
        dailyBudgetCap: c.dailyBudgetCap ? Number(c.dailyBudgetCap) : null,
        unitRateSnapshot: Number(c.unitRateSnapshot),
        invoices: c.invoices.map((i) => ({ ...i, totalAmount: Number(i.totalAmount) })),
        payments: c.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
      })),
      invoices: invoices.map((i) => ({
        ...i,
        subtotal: Number(i.subtotal),
        taxAmount: Number(i.taxAmount),
        totalAmount: Number(i.totalAmount),
        refundedAmount: Number(i.refundedAmount),
      })),
      payments: payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refundedAmount: Number(p.refundedAmount),
      })),
      suspiciousEvents: suspiciousEvents.map((e) => ({
        id: e.id,
        campaignId: e.campaignId,
        campaignName: e.campaign.name,
        cafeId: e.cafeId,
        cafeName: e.cafe.name,
        placementKey: e.placement.key,
        eventType: e.eventType,
        isValid: e.isValid,
        isDuplicate: e.isDuplicate,
        isSuspicious: e.isSuspicious,
        suspiciousReason: e.suspiciousReason,
        visitorHash: e.visitorHash,
        chargedAmount: Number(e.chargedAmount),
        pagePath: e.pagePath,
        createdAt: e.createdAt,
      })),
      advertisers: advertisers.map((a) => ({
        ...a,
        advertiserSettings: a.advertiserSettings
          ? {
              ...a.advertiserSettings,
              dailySpendLimitCap: a.advertiserSettings.dailySpendLimitCap
                ? Number(a.advertiserSettings.dailySpendLimitCap)
                : null,
            }
          : null,
      })),
    };
  }

  async updatePlacementConfig(
    adminId: string,
    placementId: string,
    input: {
      name?: string;
      description?: string;
      maxSlotsPerPage?: number;
      maxDailyDurationDays?: number;
      fixedDailyRate?: number;
      fixedPlacementRate?: number;
      cpcRate?: number;
      cpmRate?: number;
      minBudget?: number;
      attributionWindowDays?: number;
      defaultFreqCapPerSession?: number;
      isActive?: boolean;
    }
  ) {
    const existing = await prisma.advertisingPlacement.findUnique({ where: { id: placementId } });
    if (!existing) throw new AppError('Advertising placement not found', 404);

    const updated = await prisma.advertisingPlacement.update({
      where: { id: placementId },
      data: {
        ...(input.name ? { name: sanitizePlainText(input.name.trim()) } : {}),
        ...(input.description !== undefined ? { description: sanitizePlainText(input.description.trim()) } : {}),
        ...(input.maxSlotsPerPage !== undefined ? { maxSlotsPerPage: Math.max(1, Math.min(8, Math.floor(input.maxSlotsPerPage))) } : {}),
        ...(input.maxDailyDurationDays !== undefined ? { maxDailyDurationDays: Math.max(1, Math.min(365, Math.floor(input.maxDailyDurationDays))) } : {}),
        ...(input.fixedDailyRate !== undefined ? { fixedDailyRate: new Prisma.Decimal(Math.max(1, input.fixedDailyRate).toFixed(2)) } : {}),
        ...(input.fixedPlacementRate !== undefined ? { fixedPlacementRate: new Prisma.Decimal(Math.max(1, input.fixedPlacementRate).toFixed(2)) } : {}),
        ...(input.cpcRate !== undefined ? { cpcRate: new Prisma.Decimal(Math.max(0.5, input.cpcRate).toFixed(2)) } : {}),
        ...(input.cpmRate !== undefined ? { cpmRate: new Prisma.Decimal(Math.max(5, input.cpmRate).toFixed(2)) } : {}),
        ...(input.minBudget !== undefined ? { minBudget: new Prisma.Decimal(Math.max(50, input.minBudget).toFixed(2)) } : {}),
        ...(input.attributionWindowDays !== undefined ? { attributionWindowDays: Math.max(1, Math.min(90, Math.floor(input.attributionWindowDays))) } : {}),
        ...(input.defaultFreqCapPerSession !== undefined ? { defaultFreqCapPerSession: Math.max(1, Math.min(20, Math.floor(input.defaultFreqCapPerSession))) } : {}),
        ...(input.isActive !== undefined ? { isActive: Boolean(input.isActive) } : {}),
        updatedById: adminId,
      },
    });

    await auditService.log({
      actorUserId: adminId,
      action: 'AD_PLACEMENT_UPDATED',
      entityType: 'AdvertisingPlacement',
      entityId: placementId,
      details: { key: existing.key, updatedFields: Object.keys(input) },
    });

    return updated;
  }

  async moderateCampaign(
    adminId: string,
    campaignId: string,
    input: {
      decision: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'PAUSE' | 'SUSPEND';
      reason?: string;
      notes?: string;
      adminCompApproved?: boolean;
      adminCompReason?: string;
    }
  ) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: campaignId },
      include: {
        cafe: { select: { id: true, name: true, ownerId: true, owner: { select: { id: true, name: true, email: true } } } },
        placement: { select: { name: true } },
        creatives: true,
      },
    });
    if (!campaign) throw new AppError('Advertising campaign not found', 404);

    if (
      (input.decision === 'REJECT' || input.decision === 'REQUEST_CHANGES' || input.decision === 'SUSPEND') &&
      !input.reason?.trim()
    ) {
      throw new AppError(`A clear reason is required when marking a campaign as ${input.decision}`, 400);
    }

    const now = new Date();
    const cleanReason = input.reason ? sanitizePlainText(input.reason.trim()) : null;
    const cleanNotes = input.notes ? sanitizePlainText(input.notes.trim()) : null;

    let nextStatus = campaign.status;
    let nextModeration = campaign.moderationStatus;
    let creativeStatus: AdCreativeStatus = AdCreativeStatus.PENDING_REVIEW;
    let compUpdate: Prisma.AdvertisingCampaignUpdateInput = {};

    if (input.decision === 'APPROVE') {
      nextModeration = AdModerationStatus.APPROVED;
      creativeStatus = AdCreativeStatus.APPROVED;

      const isPaid = campaign.paymentStatus === AdPaymentStatus.PAID;
      const isComped = Boolean(input.adminCompApproved);
      if (isComped) {
        if (!input.adminCompReason?.trim()) {
          throw new AppError('Administrator fee-waiver/override reason is required when activating without payment', 400);
        }
        compUpdate = {
          adminCompApproved: true,
          adminCompReason: sanitizePlainText(input.adminCompReason.trim()),
          adminCompApprovedBy: { connect: { id: adminId } },
          adminCompApprovedAt: now,
        };
      }

      if (isPaid || isComped || campaign.adminCompApproved) {
        if (now >= campaign.endAt) {
          nextStatus = AdCampaignStatus.EXPIRED;
        } else if (now >= campaign.startAt) {
          nextStatus = AdCampaignStatus.ACTIVE;
          compUpdate.activatedAt = now;
        } else {
          nextStatus = AdCampaignStatus.SCHEDULED;
        }
      } else {
        // Approved creatively, waiting on verified payment before serving!
        nextStatus = AdCampaignStatus.APPROVED;
      }
    } else if (input.decision === 'REJECT') {
      nextModeration = AdModerationStatus.REJECTED;
      nextStatus = AdCampaignStatus.REJECTED;
      creativeStatus = AdCreativeStatus.REJECTED;
    } else if (input.decision === 'REQUEST_CHANGES') {
      nextModeration = AdModerationStatus.CHANGES_REQUESTED;
      nextStatus = AdCampaignStatus.DRAFT;
      creativeStatus = AdCreativeStatus.DRAFT;
    } else if (input.decision === 'PAUSE') {
      nextStatus = AdCampaignStatus.PAUSED;
      compUpdate.pausedAt = now;
      creativeStatus = campaign.creatives[0]?.status || AdCreativeStatus.APPROVED;
    } else if (input.decision === 'SUSPEND') {
      nextModeration = AdModerationStatus.SUSPENDED;
      nextStatus = AdCampaignStatus.PAUSED;
      compUpdate.pausedAt = now;
      creativeStatus = AdCreativeStatus.REJECTED;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedCamp = await tx.advertisingCampaign.update({
        where: { id: campaign.id },
        data: {
          status: nextStatus,
          moderationStatus: nextModeration,
          rejectionReason: cleanReason,
          moderationNotes: cleanNotes,
          moderatedBy: { connect: { id: adminId } },
          moderatedAt: now,
          ...compUpdate,
        },
      });

      await tx.advertisingCreative.updateMany({
        where: { campaignId: campaign.id },
        data: {
          status: creativeStatus,
          rejectionReason: cleanReason,
          moderationNotes: cleanNotes,
          moderatedById: adminId,
          moderatedAt: now,
        },
      });

      return updatedCamp;
    });

    await auditService.log({
      actorUserId: adminId,
      action: `AD_CAMPAIGN_${input.decision}`,
      entityType: 'AdvertisingCampaign',
      entityId: campaign.id,
      details: {
        fromStatus: campaign.status,
        toStatus: nextStatus,
        moderationStatus: nextModeration,
        adminCompApproved: Boolean(input.adminCompApproved),
        reason: cleanReason,
      },
    });

    if (campaign.cafe.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `ad-mod:${campaign.id}:${input.decision}:${now.getTime()}`,
        userId: campaign.cafe.owner.id,
        email: campaign.cafe.owner.email,
        title: `Ad Moderation: ${campaign.name} (${nextStatus.replace(/_/g, ' ')})`,
        message: `Your ad campaign "${campaign.name}" for ${campaign.cafe.name} was updated to ${nextStatus.replace(/_/g, ' ')}.${cleanReason ? ` Notes: ${cleanReason}` : ''}`,
        notificationType: 'AD_CAMPAIGN_MODERATED',
        link: `/owner/advertising`,
        template: EmailTemplate.AD_CAMPAIGN_MODERATED,
        payload: {
          ownerName: campaign.cafe.owner.name,
          cafeName: campaign.cafe.name,
          campaignName: campaign.name,
          statusLabel: nextStatus.replace(/_/g, ' '),
          reason: cleanReason || cleanNotes || undefined,
          manageUrl: `${CLIENT_BASE}/owner/advertising`,
        },
      });
    }

    return updated;
  }

  async verifyAdvertisingPayment(
    adminId: string,
    paymentId: string,
    input: { approved: boolean; providerReference?: string; reason?: string }
  ) {
    const payment = await prisma.advertisingPayment.findUnique({
      where: { id: paymentId },
      include: {
        invoice: true,
        campaign: {
          include: {
            cafe: { select: { id: true, name: true, owner: { select: { id: true, name: true, email: true } } } },
            placement: { select: { name: true } },
          },
        },
      },
    });
    if (!payment) throw new AppError('Advertising payment not found', 404);
    if (payment.status === AdPaymentStatus.PAID && input.approved) {
      return payment; // idempotent
    }

    const now = new Date();
    const campaign = payment.campaign;
    const cleanRef = input.providerReference ? sanitizePlain(input.providerReference.trim()) : payment.providerReference;

    const updated = await prisma.$transaction(async (tx) => {
      if (input.approved) {
        const pay = await tx.advertisingPayment.update({
          where: { id: payment.id },
          data: {
            status: AdPaymentStatus.PAID,
            providerReference: cleanRef || `ADM-VERIFIED-${now.getTime()}`,
            verifiedByUserId: adminId,
            verifiedAt: now,
          },
        });

        await tx.advertisingInvoice.update({
          where: { id: payment.invoiceId },
          data: { status: AdInvoiceStatus.PAID, paidAt: now },
        });

        let nextCampStatus = campaign.status;
        if (campaign.moderationStatus === AdModerationStatus.APPROVED) {
          if (now >= campaign.endAt) nextCampStatus = AdCampaignStatus.EXPIRED;
          else if (now >= campaign.startAt) nextCampStatus = AdCampaignStatus.ACTIVE;
          else nextCampStatus = AdCampaignStatus.SCHEDULED;
        }

        // Fixed duration / fixed placement invoices represent upfront placement charges
        const updatedCamp = await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: {
            paymentStatus: AdPaymentStatus.PAID,
            status: nextCampStatus,
            ...(nextCampStatus === AdCampaignStatus.ACTIVE && !campaign.activatedAt ? { activatedAt: now } : {}),
          },
        });

        await tx.advertisingBudgetLedger.create({
          data: {
            campaignId: campaign.id,
            cafeId: campaign.cafeId,
            invoiceId: payment.invoiceId,
            paymentId: payment.id,
            entryType: AdLedgerEntryType.INVOICE_PAYMENT,
            amount: payment.amount,
            balanceAfter: campaign.budgetAmount,
            currency: payment.currency,
            referenceType: 'AD_INVOICE_PAYMENT',
            referenceId: payment.invoice.invoiceNumber,
            description: `Verified payment for ${payment.invoice.invoiceNumber} (Ref: ${cleanRef || 'Manual Verified'})`,
            createdByUserId: adminId,
          },
        });

        return { pay, updatedCamp };
      } else {
        const failReason = sanitizePlainText((input.reason || 'Payment proof rejected by administrator').trim());
        const pay = await tx.advertisingPayment.update({
          where: { id: payment.id },
          data: {
            status: AdPaymentStatus.FAILED,
            failureReason: failReason,
            verifiedByUserId: adminId,
            verifiedAt: now,
          },
        });

        const updatedCamp = await tx.advertisingCampaign.update({
          where: { id: campaign.id },
          data: {
            paymentStatus: AdPaymentStatus.FAILED,
          },
        });

        return { pay, updatedCamp };
      }
    });

    await auditService.log({
      actorUserId: adminId,
      action: input.approved ? 'AD_PAYMENT_VERIFIED' : 'AD_PAYMENT_REJECTED',
      entityType: 'AdvertisingPayment',
      entityId: payment.id,
      details: {
        invoiceNumber: payment.invoice.invoiceNumber,
        amount: Number(payment.amount),
        campaignStatus: updated.updatedCamp.status,
      },
    });

    if (campaign.cafe.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `ad-payment-verified:${payment.id}:${input.approved ? 'PAID' : 'FAILED'}`,
        userId: campaign.cafe.owner.id,
        email: campaign.cafe.owner.email,
        title: input.approved
          ? `Ad Payment Confirmed: ${payment.invoice.invoiceNumber}`
          : `Ad Payment Failed: ${payment.invoice.invoiceNumber}`,
        message: input.approved
          ? `Payment of ₱${Number(payment.amount).toFixed(2)} for "${campaign.name}" was verified. Campaign status: ${updated.updatedCamp.status}.`
          : `Payment for "${campaign.name}" was rejected: ${input.reason || 'Please submit valid proof.'}`,
        notificationType: 'AD_PAYMENT_UPDATED',
        link: `/owner/advertising`,
        template: EmailTemplate.AD_PAYMENT_UPDATED,
        payload: {
          recipientName: campaign.cafe.owner.name,
          cafeName: campaign.cafe.name,
          campaignName: campaign.name,
          invoiceNumber: payment.invoice.invoiceNumber,
          amount: `₱${Number(payment.amount).toFixed(2)}`,
          statusLabel: input.approved ? 'PAID' : 'FAILED',
          reason: input.approved ? undefined : input.reason,
          manageUrl: `${CLIENT_BASE}/owner/advertising`,
        },
      });
    }

    return updated.pay;
  }

  async refundAdvertisingPayment(
    adminId: string,
    paymentId: string,
    input: { amount: number; reason: string }
  ) {
    const payment = await prisma.advertisingPayment.findUnique({
      where: { id: paymentId },
      include: {
        invoice: true,
        campaign: {
          include: {
            cafe: { select: { id: true, name: true, owner: { select: { id: true, name: true, email: true } } } },
          },
        },
      },
    });
    if (!payment) throw new AppError('Advertising payment not found', 404);
    if (payment.status !== AdPaymentStatus.PAID && payment.status !== AdPaymentStatus.PARTIALLY_REFUNDED) {
      throw new AppError('Only verified paid advertising payments can be refunded', 400);
    }

    const reqRefund = new Decimal(Number(input.amount || 0).toFixed(2));
    if (reqRefund.lessThanOrEqualTo(0)) throw new AppError('Refund amount must be positive', 400);

    const paidTotal = new Decimal(payment.amount.toString());
    const alreadyRefunded = new Decimal(payment.refundedAmount.toString());
    const refundable = paidTotal.minus(alreadyRefunded);
    if (reqRefund.greaterThan(refundable)) {
      throw new AppError(`Requested refund ₱${reqRefund.toFixed(2)} exceeds remaining paid balance ₱${refundable.toFixed(2)}`, 400);
    }

    const cleanReason = sanitizePlainText(input.reason.trim());
    if (!cleanReason) throw new AppError('Refund reason is required', 400);

    const newRefunded = alreadyRefunded.plus(reqRefund);
    const isFull = newRefunded.greaterThanOrEqualTo(paidTotal);
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const pay = await tx.advertisingPayment.update({
        where: { id: payment.id },
        data: {
          refundedAmount: new Prisma.Decimal(newRefunded.toFixed(2)),
          refundReason: cleanReason,
          refundedAt: now,
          status: isFull ? AdPaymentStatus.REFUNDED : AdPaymentStatus.PARTIALLY_REFUNDED,
        },
      });

      await tx.advertisingInvoice.update({
        where: { id: payment.invoiceId },
        data: {
          refundedAmount: new Prisma.Decimal(newRefunded.toFixed(2)),
          status: isFull ? AdInvoiceStatus.REFUNDED : AdInvoiceStatus.PARTIALLY_REFUNDED,
        },
      });

      await tx.advertisingCampaign.update({
        where: { id: payment.campaignId },
        data: {
          paymentStatus: isFull ? AdPaymentStatus.REFUNDED : AdPaymentStatus.PARTIALLY_REFUNDED,
          ...(isFull
            ? {
                status: AdCampaignStatus.CANCELLED,
                cancelledAt: now,
              }
            : {}),
        },
      });

      await tx.advertisingBudgetLedger.create({
        data: {
          campaignId: payment.campaignId,
          cafeId: payment.cafeId,
          invoiceId: payment.invoiceId,
          paymentId: payment.id,
          entryType: AdLedgerEntryType.REFUND,
          amount: new Prisma.Decimal(reqRefund.negated().toFixed(4)),
          balanceAfter: new Prisma.Decimal(Decimal.max(0, paidTotal.minus(newRefunded)).toFixed(4)),
          currency: payment.currency,
          referenceType: 'AD_REFUND',
          referenceId: payment.invoice.invoiceNumber,
          description: `Advertising refund ₱${reqRefund.toFixed(2)} — ${cleanReason}`,
          createdByUserId: adminId,
        },
      });

      return pay;
    });

    await auditService.log({
      actorUserId: adminId,
      action: 'AD_PAYMENT_REFUNDED',
      entityType: 'AdvertisingPayment',
      entityId: payment.id,
      details: { amount: reqRefund.toNumber(), isFull, reason: cleanReason },
    });

    if (payment.campaign.cafe.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `ad-refund:${payment.id}:${newRefunded.toFixed(2)}`,
        userId: payment.campaign.cafe.owner.id,
        email: payment.campaign.cafe.owner.email,
        title: `Ad Payment Refunded (${payment.invoice.invoiceNumber})`,
        message: `A refund of ₱${reqRefund.toFixed(2)} has been recorded for "${payment.campaign.name}". Reason: ${cleanReason}`,
        notificationType: 'AD_PAYMENT_UPDATED',
        link: `/owner/advertising`,
        template: EmailTemplate.AD_PAYMENT_UPDATED,
        payload: {
          recipientName: payment.campaign.cafe.owner.name,
          cafeName: payment.campaign.cafe.name,
          campaignName: payment.campaign.name,
          invoiceNumber: payment.invoice.invoiceNumber,
          amount: `₱${reqRefund.toFixed(2)}`,
          statusLabel: isFull ? 'REFUNDED' : 'PARTIALLY REFUNDED',
          reason: cleanReason,
          manageUrl: `${CLIENT_BASE}/owner/advertising`,
        },
      });
    }

    return updated;
  }

  async updateAdvertiserSettings(
    adminId: string,
    cafeId: string,
    input: {
      status: AdAdvertiserStatus;
      suspensionReason?: string;
      maxActiveCampaigns?: number;
      dailySpendLimitCap?: number | null;
      notes?: string;
    }
  ) {
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);

    if (input.status === AdAdvertiserStatus.SUSPENDED && !input.suspensionReason?.trim()) {
      throw new AppError('A suspension reason is required when suspending an advertiser account', 400);
    }

    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const settings = await tx.advertisingAdvertiserSettings.upsert({
        where: { cafeId },
        create: {
          cafeId,
          status: input.status,
          suspensionReason: input.status === AdAdvertiserStatus.SUSPENDED ? sanitizePlainText(input.suspensionReason!.trim()) : null,
          suspendedAt: input.status === AdAdvertiserStatus.SUSPENDED ? now : null,
          suspendedByUserId: input.status === AdAdvertiserStatus.SUSPENDED ? adminId : null,
          maxActiveCampaigns: Math.max(1, Math.min(50, input.maxActiveCampaigns ?? 5)),
          dailySpendLimitCap:
            input.dailySpendLimitCap && input.dailySpendLimitCap > 0
              ? new Prisma.Decimal(input.dailySpendLimitCap.toFixed(2))
              : null,
          notes: input.notes ? sanitizePlainText(input.notes.trim()) : null,
          updatedById: adminId,
        },
        update: {
          status: input.status,
          suspensionReason: input.status === AdAdvertiserStatus.SUSPENDED ? sanitizePlainText(input.suspensionReason!.trim()) : null,
          suspendedAt: input.status === AdAdvertiserStatus.SUSPENDED ? now : null,
          suspendedByUserId: input.status === AdAdvertiserStatus.SUSPENDED ? adminId : null,
          ...(input.maxActiveCampaigns !== undefined ? { maxActiveCampaigns: Math.max(1, Math.min(50, input.maxActiveCampaigns)) } : {}),
          ...(input.dailySpendLimitCap !== undefined
            ? {
                dailySpendLimitCap:
                  input.dailySpendLimitCap && input.dailySpendLimitCap > 0
                    ? new Prisma.Decimal(input.dailySpendLimitCap.toFixed(2))
                    : null,
              }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes ? sanitizePlainText(input.notes.trim()) : null } : {}),
          updatedById: adminId,
        },
      });

      if (input.status === AdAdvertiserStatus.SUSPENDED) {
        await tx.advertisingCampaign.updateMany({
          where: { cafeId, status: { in: [AdCampaignStatus.ACTIVE, AdCampaignStatus.SCHEDULED] } },
          data: { status: AdCampaignStatus.PAUSED, pausedAt: now },
        });
      }

      return settings;
    });

    await auditService.log({
      actorUserId: adminId,
      action: input.status === AdAdvertiserStatus.SUSPENDED ? 'AD_ADVERTISER_SUSPENDED' : 'AD_ADVERTISER_UPDATED',
      entityType: 'AdvertisingAdvertiserSettings',
      entityId: result.id,
      details: { cafeId, status: input.status, reason: input.suspensionReason },
    });

    return result;
  }

  async reviewSuspiciousEvent(
    adminId: string,
    eventId: string,
    input: { action: 'CONFIRM_INVALID' | 'RESTORE_VALID'; notes?: string }
  ) {
    const ev = await prisma.advertisingEvent.findUnique({ where: { id: eventId } });
    if (!ev) throw new AppError('Advertising event not found', 404);

    const updated = await prisma.advertisingEvent.update({
      where: { id: eventId },
      data: {
        isSuspicious: input.action === 'CONFIRM_INVALID',
        isValid: input.action === 'RESTORE_VALID',
        suspiciousReason:
          input.action === 'CONFIRM_INVALID'
            ? ev.suspiciousReason || sanitizePlainText(input.notes || 'Confirmed invalid by admin')
            : null,
      },
    });

    await auditService.log({
      actorUserId: adminId,
      action: `AD_EVENT_${input.action}`,
      entityType: 'AdvertisingEvent',
      entityId: eventId,
      details: { campaignId: ev.campaignId, notes: input.notes },
    });

    return updated;
  }

  // =========================================================================
  // 6. SCHEDULED LIFECYCLE, EXPIRATION & RECONCILIATION MAINTENANCE
  // =========================================================================

  async sendBudget80Alert(campaignId: string) {
    const campaign = await prisma.advertisingCampaign.findUnique({
      where: { id: campaignId },
      include: {
        cafe: { select: { name: true, owner: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!campaign || !campaign.cafe.owner) return;

    const spent = Number(campaign.spentAmount);
    const budget = Number(campaign.budgetAmount);
    const pct = budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 80;

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `ad-budget80:${campaign.id}`,
      userId: campaign.cafe.owner.id,
      email: campaign.cafe.owner.email,
      title: `Ad Budget ${pct}% Used: ${campaign.name}`,
      message: `Your campaign "${campaign.name}" for ${campaign.cafe.name} has reached ${pct}% of its ₱${budget.toFixed(2)} budget.`,
      notificationType: 'AD_CAMPAIGN_BUDGET_ALERT',
      link: `/owner/advertising`,
      template: EmailTemplate.AD_CAMPAIGN_BUDGET_ALERT,
      payload: {
        recipientName: campaign.cafe.owner.name,
        cafeName: campaign.cafe.name,
        campaignName: campaign.name,
        spentAmount: `₱${spent.toFixed(2)}`,
        budgetAmount: `₱${budget.toFixed(2)}`,
        percentUsed: pct,
        manageUrl: `${CLIENT_BASE}/owner/advertising`,
      },
    });
  }

  async runAdvertisingMaintenanceJobs(): Promise<{
    activatedCount: number;
    expiredCount: number;
    budgetCompletedCount: number;
    brokenTargetPausedCount: number;
    reconciledCount: number;
  }> {
    await adServingService.ensureDefaultPlacements();
    const now = new Date();
    let activatedCount = 0;
    let expiredCount = 0;
    let budgetCompletedCount = 0;
    let brokenTargetPausedCount = 0;
    let reconciledCount = 0;

    // 1. Activate funded + approved + scheduled campaigns whose start window has arrived
    const readyToActivate = await prisma.advertisingCampaign.findMany({
      where: {
        status: { in: [AdCampaignStatus.APPROVED, AdCampaignStatus.SCHEDULED] },
        moderationStatus: AdModerationStatus.APPROVED,
        OR: [{ paymentStatus: AdPaymentStatus.PAID }, { adminCompApproved: true }],
        startAt: { lte: now },
        endAt: { gt: now },
        cafe: {
          status: CafeStatus.PUBLISHED,
          OR: [{ advertiserSettings: null }, { advertiserSettings: { status: AdAdvertiserStatus.ACTIVE } }],
        },
      },
      include: {
        cafe: { select: { name: true, owner: { select: { id: true, name: true, email: true } } } },
        placement: { select: { name: true } },
      },
    });

    for (const camp of readyToActivate) {
      if (new Decimal(camp.spentAmount.toString()).greaterThanOrEqualTo(camp.budgetAmount.toString())) continue;
      await prisma.advertisingCampaign.update({
        where: { id: camp.id },
        data: { status: AdCampaignStatus.ACTIVE, activatedAt: camp.activatedAt || now },
      });
      activatedCount++;
      if (camp.cafe.owner) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `ad-activated:${camp.id}`,
          userId: camp.cafe.owner.id,
          email: camp.cafe.owner.email,
          title: `Ad Campaign Active: ${camp.name}`,
          message: `Your sponsored campaign "${camp.name}" on ${camp.placement.name} is now live.`,
          notificationType: 'AD_CAMPAIGN_ACTIVATED',
          link: `/owner/advertising`,
          template: EmailTemplate.AD_CAMPAIGN_ACTIVATED,
          payload: {
            ownerName: camp.cafe.owner.name,
            cafeName: camp.cafe.name,
            campaignName: camp.name,
            placementName: camp.placement.name,
            startAtText: camp.startAt.toISOString().slice(0, 10),
            endAtText: camp.endAt.toISOString().slice(0, 10),
            manageUrl: `${CLIENT_BASE}/owner/advertising`,
          },
        });
      }
    }

    // 2. Expire campaigns past endAt
    const toExpire = await prisma.advertisingCampaign.findMany({
      where: {
        status: { in: [AdCampaignStatus.ACTIVE, AdCampaignStatus.SCHEDULED, AdCampaignStatus.APPROVED, AdCampaignStatus.PAUSED] },
        endAt: { lte: now },
      },
      include: {
        cafe: { select: { name: true, owner: { select: { id: true, name: true, email: true } } } },
      },
    });

    for (const camp of toExpire) {
      await prisma.advertisingCampaign.update({
        where: { id: camp.id },
        data: { status: AdCampaignStatus.EXPIRED, completedAt: now },
      });
      expiredCount++;
      if (camp.cafe.owner) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `ad-expired:${camp.id}`,
          userId: camp.cafe.owner.id,
          email: camp.cafe.owner.email,
          title: `Ad Campaign Completed: ${camp.name}`,
          message: `Your campaign "${camp.name}" has finished its schedule (${camp.impressionCount} impressions, ${camp.clickCount} clicks).`,
          notificationType: 'AD_CAMPAIGN_EXPIRED',
          link: `/owner/advertising`,
          template: EmailTemplate.AD_CAMPAIGN_EXPIRED,
          payload: {
            ownerName: camp.cafe.owner.name,
            cafeName: camp.cafe.name,
            campaignName: camp.name,
            impressions: camp.impressionCount,
            clicks: camp.clickCount,
            spentAmount: `₱${Number(camp.spentAmount).toFixed(2)}`,
            manageUrl: `${CLIENT_BASE}/owner/advertising`,
          },
        });
      }
    }

    // 3. Budget exhaustion & broken reference cleanup on remaining ACTIVE campaigns
    const activeCamps = await prisma.advertisingCampaign.findMany({
      where: { status: AdCampaignStatus.ACTIVE },
      include: {
        cafe: { select: { status: true } },
        product: { select: { status: true } },
      },
    });

    for (const camp of activeCamps) {
      const spent = new Decimal(camp.spentAmount.toString());
      const budget = new Decimal(camp.budgetAmount.toString());
      if (spent.greaterThanOrEqualTo(budget)) {
        await prisma.advertisingCampaign.update({
          where: { id: camp.id },
          data: { status: AdCampaignStatus.COMPLETED, completedAt: now },
        });
        budgetCompletedCount++;
        continue;
      }

      if (camp.cafe.status !== CafeStatus.PUBLISHED || (camp.productId && camp.product?.status !== ProductStatus.PUBLISHED)) {
        await prisma.advertisingCampaign.update({
          where: { id: camp.id },
          data: {
            status: AdCampaignStatus.PAUSED,
            pausedAt: now,
            moderationNotes: 'Automatically paused because linked cafe or product is no longer published',
          },
        });
        brokenTargetPausedCount++;
        continue;
      }

      // Reconcile event charges vs spentAmount for CPC/CPM models
      if (camp.pricingModel === AdPricingModel.COST_PER_CLICK || camp.pricingModel === AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS) {
        const agg = await prisma.advertisingEvent.aggregate({
          where: { campaignId: camp.id, isValid: true },
          _sum: { chargedAmount: true },
        });
        const actualSum = Decimal.min(budget, new Decimal((agg._sum.chargedAmount ?? 0).toString()));
        if (actualSum.minus(spent).abs().greaterThan(0.01)) {
          await prisma.advertisingCampaign.update({
            where: { id: camp.id },
            data: { spentAmount: new Prisma.Decimal(actualSum.toFixed(2)) },
          });
          reconciledCount++;
        }
      }
    }

    return {
      activatedCount,
      expiredCount,
      budgetCompletedCount,
      brokenTargetPausedCount,
      reconciledCount,
    };
  }
}

export const advertisingService = new AdvertisingService();
