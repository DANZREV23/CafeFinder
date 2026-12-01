import crypto from 'crypto';
import {
  CafeOrderStatus,
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  MarketingEventType,
  OrderPaymentStatus,
  Prisma,
  RedemptionStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { auditService } from './auditService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import {
  discountEngineService,
  DiscountCartItemInput,
  normalizeCouponCode,
} from './discountEngineService.js';
import { normalizeFulfillmentMethodInput } from './fulfillmentService.js';

const Decimal = Prisma.Decimal;
const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

function slugifyPromo(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
}

export function generateCryptoCouponCode(prefix = 'CF'): string {
  const cleanPrefix = (prefix || 'CF')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6) || 'CF';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let codeBody = '';
  for (let i = 0; i < 6; i++) {
    codeBody += chars[bytes[i] % chars.length];
  }
  return `${cleanPrefix}-${codeBody}`;
}

export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export class MarketingCampaignService {
  // =========================================================================
  // OWNERSHIP & VALIDATION HELPERS
  // =========================================================================

  private async verifyCafeOwnerOrAdmin(actorUserId: string, cafeId: string) {
    const actor = await prisma.user.findUnique({ where: { id: actorUserId } });
    if (!actor) throw new AppError('User not found', 404);
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);
    if (actor.role !== Role.ADMIN && cafe.ownerId !== actorUserId) {
      throw new AppError('You do not have permission to manage promotions for this cafe', 403);
    }
    return { actor, cafe };
  }

  private async verifyAdmin(actorUserId: string) {
    const actor = await prisma.user.findUnique({ where: { id: actorUserId } });
    if (!actor || actor.role !== Role.ADMIN) {
      throw new AppError('Administrator access is required', 403);
    }
    return actor;
  }

  private serializeCampaign(c: any) {
    return {
      ...c,
      discountValue: Number(c.discountValue),
      maxDiscountAmount: c.maxDiscountAmount !== null && c.maxDiscountAmount !== undefined ? Number(c.maxDiscountAmount) : null,
      minOrderAmount: c.minOrderAmount !== null && c.minOrderAmount !== undefined ? Number(c.minOrderAmount) : null,
      getDiscountPercent: c.getDiscountPercent !== null && c.getDiscountPercent !== undefined ? Number(c.getDiscountPercent) : null,
      bundlePrice: c.bundlePrice !== null && c.bundlePrice !== undefined ? Number(c.bundlePrice) : null,
      coupons: c.coupons?.map((cp: any) => this.serializeCoupon(cp)),
    };
  }

  private serializeCoupon(cp: any) {
    return {
      ...cp,
      discountValue: cp.discountValue !== null && cp.discountValue !== undefined ? Number(cp.discountValue) : null,
      maxDiscountAmount: cp.maxDiscountAmount !== null && cp.maxDiscountAmount !== undefined ? Number(cp.maxDiscountAmount) : null,
      minOrderAmount: cp.minOrderAmount !== null && cp.minOrderAmount !== undefined ? Number(cp.minOrderAmount) : null,
    };
  }

  private validateCampaignRules(input: {
    name: string;
    description: string;
    startAt: Date;
    endAt: Date;
    timezone: string;
    discountValueType: DiscountValueType;
    discountValue: number;
    maxDiscountAmount?: number | null;
    minOrderAmount?: number | null;
    buyQuantity?: number | null;
    getQuantity?: number | null;
    getDiscountPercent?: number | null;
    bundlePrice?: number | null;
    bundleRequiredProductIds?: string[];
  }) {
    if (!input.name?.trim()) throw new AppError('Campaign name is required', 400);
    if (!input.description?.trim()) throw new AppError('Campaign description is required', 400);
    if (isNaN(input.startAt.getTime()) || isNaN(input.endAt.getTime())) {
      throw new AppError('Valid start and end dates are required', 400);
    }
    if (input.endAt <= input.startAt) {
      throw new AppError('Campaign end date/time must be after start date/time', 400);
    }
    if (!isValidTimezone(input.timezone || 'Asia/Manila')) {
      throw new AppError(`Invalid timezone "${input.timezone}"`, 400);
    }
    if (input.discountValueType === DiscountValueType.PERCENTAGE) {
      if (input.discountValue <= 0 || input.discountValue > 100) {
        throw new AppError('Percentage discount must be between 0.01 and 100', 400);
      }
    }
    if (input.discountValueType === DiscountValueType.FIXED_AMOUNT) {
      if (input.discountValue <= 0) {
        throw new AppError('Fixed discount amount must be greater than 0', 400);
      }
    }
    if (input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null && input.maxDiscountAmount < 0) {
      throw new AppError('Maximum discount cap cannot be negative', 400);
    }
    if (input.minOrderAmount !== undefined && input.minOrderAmount !== null && input.minOrderAmount < 0) {
      throw new AppError('Minimum order amount cannot be negative', 400);
    }
    if (input.discountValueType === DiscountValueType.BUY_X_GET_Y) {
      if (!input.buyQuantity || input.buyQuantity < 1 || !input.getQuantity || input.getQuantity < 1) {
        throw new AppError('Buy X Get Y requires buyQuantity >= 1 and getQuantity >= 1', 400);
      }
    }
    if (input.discountValueType === DiscountValueType.BUNDLE_FIXED_PRICE) {
      if (input.bundlePrice === undefined || input.bundlePrice === null || input.bundlePrice <= 0) {
        throw new AppError('Bundle fixed price requires a positive bundle price', 400);
      }
    }
  }

  // =========================================================================
  // 1. PUBLIC PROMOTIONAL DISCOVERY & CHECKOUT QUOTE
  // =========================================================================

  async listPublicPromotions(filters?: {
    cafeId?: string;
    cafeSlug?: string;
    scope?: CampaignScope;
    campaignType?: CampaignType;
    featured?: boolean;
    search?: string;
    limit?: number;
    page?: number;
  }) {
    const now = new Date();
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(40, Math.max(1, filters?.limit || 12));
    const skip = (page - 1) * limit;

    let resolvedCafeId = filters?.cafeId;
    if (!resolvedCafeId && filters?.cafeSlug) {
      const cafe = await prisma.cafe.findUnique({
        where: { slug: filters.cafeSlug },
        select: { id: true },
      });
      if (!cafe) return { campaigns: [], total: 0, page, limit, totalPages: 0 };
      resolvedCafeId = cafe.id;
    }

    const where: Prisma.PromotionalCampaignWhereInput = {
      status: CampaignStatus.ACTIVE,
      isPublic: true,
      startAt: { lte: now },
      endAt: { gt: now },
      ...(resolvedCafeId
        ? {
            OR: [
              { cafeId: resolvedCafeId },
              { scope: CampaignScope.PLATFORM },
              {
                scope: CampaignScope.ORGANIZATION,
                organization: { status: 'ACTIVE' },
                eligibleBranches: { some: { cafeId: resolvedCafeId, isEligible: true } },
              },
            ],
          }
        : {
            OR: [
              { organizationId: null },
              { organization: { status: 'ACTIVE' } },
            ],
          }),
      ...(filters?.scope ? { scope: filters.scope } : {}),
      ...(filters?.campaignType ? { campaignType: filters.campaignType } : {}),
      ...(filters?.featured !== undefined ? { isFeatured: filters.featured } : {}),
      ...(filters?.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { description: { contains: filters.search, mode: 'insensitive' } },
              { bannerHeadline: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [campaigns, total] = await Promise.all([
      prisma.promotionalCampaign.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true } },
          eligibleProducts: {
            take: 6,
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  price: true,
                  coverImageUrl: true,
                  currency: true,
                },
              },
            },
          },
          eligibleCategories: {
            include: { category: { select: { id: true, name: true, slug: true } } },
          },
          coupons: {
            where: {
              status: CouponStatus.ACTIVE,
              AND: [
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
                { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
              ],
            },
            select: {
              id: true,
              code: true,
              description: true,
              minOrderAmount: true,
              maxDiscountAmount: true,
              discountValueType: true,
              discountValue: true,
            },
            take: 5,
          },
        },
        orderBy: [{ isFeatured: 'desc' }, { displayPriority: 'desc' }, { startAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.promotionalCampaign.count({ where }),
    ]);

    return {
      campaigns: campaigns.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        scope: c.scope,
        campaignType: c.campaignType,
        startAt: c.startAt,
        endAt: c.endAt,
        timezone: c.timezone,
        bannerImageUrl: c.bannerImageUrl,
        bannerHeadline: c.bannerHeadline,
        badgeText: c.badgeText,
        isFeatured: c.isFeatured,
        discountValueType: c.discountValueType,
        discountValue: Number(c.discountValue),
        maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
        minOrderAmount: c.minOrderAmount ? Number(c.minOrderAmount) : null,
        customerEligibility: c.customerEligibility,
        appliesToAllProducts: c.appliesToAllProducts,
        cafe: c.cafe,
        eligibleCategories: c.eligibleCategories.map((ec) => ec.category),
        eligibleProducts: c.eligibleProducts.map((ep) => ({
          ...ep.product,
          price: Number(ep.product.price),
        })),
        publicCoupons: c.coupons.map((cp) => ({
          id: cp.id,
          code: cp.code,
          description: cp.description,
          minOrderAmount: cp.minOrderAmount ? Number(cp.minOrderAmount) : null,
          maxDiscountAmount: cp.maxDiscountAmount ? Number(cp.maxDiscountAmount) : null,
          discountValueType: cp.discountValueType,
          discountValue: cp.discountValue !== null && cp.discountValue !== undefined ? Number(cp.discountValue) : null,
        })),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async getPublicPromotionBySlug(slug: string) {
    const now = new Date();
    const campaign = await prisma.promotionalCampaign.findUnique({
      where: { slug },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, address: true } },
        eligibleProducts: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                slug: true,
                price: true,
                compareAtPrice: true,
                coverImageUrl: true,
                currency: true,
                stockQuantity: true,
                status: true,
              },
            },
          },
        },
        eligibleCategories: {
          include: { category: { select: { id: true, name: true, slug: true } } },
        },
        coupons: {
          where: {
            status: CouponStatus.ACTIVE,
            AND: [
              { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
              { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
            ],
          },
          select: {
            id: true,
            code: true,
            description: true,
            minOrderAmount: true,
            maxDiscountAmount: true,
            discountValueType: true,
            discountValue: true,
          },
        },
      },
    });

    if (
      !campaign ||
      !campaign.isPublic ||
      campaign.status !== CampaignStatus.ACTIVE ||
      now < new Date(campaign.startAt) ||
      now > new Date(campaign.endAt)
    ) {
      throw new AppError('Promotional campaign not found or no longer active', 404);
    }

    // Track public campaign view non-fatally
    try {
      await prisma.promotionalAnalyticsEvent.create({
        data: {
          campaignId: campaign.id,
          cafeId: campaign.cafeId,
          eventType: MarketingEventType.CAMPAIGN_VIEW,
        },
      });
    } catch {}

    return {
      id: campaign.id,
      name: campaign.name,
      slug: campaign.slug,
      description: campaign.description,
      scope: campaign.scope,
      campaignType: campaign.campaignType,
      startAt: campaign.startAt,
      endAt: campaign.endAt,
      timezone: campaign.timezone,
      bannerImageUrl: campaign.bannerImageUrl,
      bannerHeadline: campaign.bannerHeadline,
      badgeText: campaign.badgeText,
      isFeatured: campaign.isFeatured,
      discountValueType: campaign.discountValueType,
      discountValue: Number(campaign.discountValue),
      maxDiscountAmount: campaign.maxDiscountAmount ? Number(campaign.maxDiscountAmount) : null,
      minOrderAmount: campaign.minOrderAmount ? Number(campaign.minOrderAmount) : null,
      buyQuantity: campaign.buyQuantity,
      getQuantity: campaign.getQuantity,
      getDiscountPercent: campaign.getDiscountPercent ? Number(campaign.getDiscountPercent) : null,
      bundlePrice: campaign.bundlePrice ? Number(campaign.bundlePrice) : null,
      bundleRequiredProductIds: campaign.bundleRequiredProductIds,
      customerEligibility: campaign.customerEligibility,
      allowStackWithFreeDelivery: campaign.allowStackWithFreeDelivery,
      allowStackWithLoyalty: campaign.allowStackWithLoyalty,
      allowStackWithGiftCard: campaign.allowStackWithGiftCard,
      allowStackWithBundles: campaign.allowStackWithBundles,
      appliesToAllProducts: campaign.appliesToAllProducts,
      cafe: campaign.cafe,
      eligibleCategories: campaign.eligibleCategories.map((ec) => ec.category),
      eligibleProducts: campaign.eligibleProducts.map((ep) => ({
        ...ep.product,
        price: Number(ep.product.price),
        compareAtPrice: ep.product.compareAtPrice ? Number(ep.product.compareAtPrice) : null,
      })),
      publicCoupons: campaign.coupons.map((cp) => ({
        id: cp.id,
        code: cp.code,
        description: cp.description,
        minOrderAmount: cp.minOrderAmount ? Number(cp.minOrderAmount) : null,
        maxDiscountAmount: cp.maxDiscountAmount ? Number(cp.maxDiscountAmount) : null,
        discountValueType: cp.discountValueType,
        discountValue: cp.discountValue ? Number(cp.discountValue) : null,
      })),
    };
  }

  async trackMarketingEvent(params: {
    campaignId?: string;
    couponId?: string;
    cafeId?: string;
    userId?: string;
    eventType: 'CAMPAIGN_VIEW' | 'CAMPAIGN_CLICK';
  }) {
    await prisma.promotionalAnalyticsEvent.create({
      data: {
        campaignId: params.campaignId || undefined,
        couponId: params.couponId || undefined,
        cafeId: params.cafeId || undefined,
        userId: params.userId || undefined,
        eventType:
          params.eventType === 'CAMPAIGN_CLICK'
            ? MarketingEventType.CAMPAIGN_CLICK
            : MarketingEventType.CAMPAIGN_VIEW,
      },
    });
    return { tracked: true };
  }

  /**
   * Authoritative server-side quote for /checkout page using real database cart & store settings.
   */
  async validatePromotionForCart(
    userId: string,
    input: {
      cafeId: string;
      couponCode?: string;
      campaignId?: string;
      fulfillmentMethod?: string;
      shippingFeeOverride?: number;
      paymentMethod?: string;
    }
  ) {
    const cart = await prisma.cafeCart.findUnique({
      where: { userId },
      include: {
        items: {
          where: { product: { cafeId: input.cafeId } },
          include: { product: true, variant: true },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new AppError('Your cart for this cafe is empty', 400);
    }

    const items: DiscountCartItemInput[] = [];
    let subtotal = new Decimal(0);
    for (const ci of cart.items) {
      const unitPrice = ci.variant ? new Decimal(ci.variant.price.toString()) : new Decimal(ci.product.price.toString());
      subtotal = subtotal.plus(unitPrice.times(ci.quantity));
      items.push({
        productId: ci.productId,
        variantId: ci.variantId,
        categoryId: ci.product.categoryId,
        productName: ci.product.name,
        unitPrice,
        quantity: ci.quantity,
      });
    }

    const fulfillment = input.fulfillmentMethod
      ? normalizeFulfillmentMethodInput(input.fulfillmentMethod)
      : 'CAFE_PICKUP';

    let shippingFee = new Decimal(0);
    if (fulfillment !== 'CAFE_PICKUP') {
      if (input.shippingFeeOverride !== undefined && input.shippingFeeOverride >= 0) {
        shippingFee = new Decimal(Number(input.shippingFeeOverride).toFixed(2));
      } else {
        const settings = await prisma.cafeStoreSettings.findUnique({ where: { cafeId: input.cafeId } });
        if (settings) {
          if (fulfillment === 'LOCAL_DELIVERY') {
            if (settings.freeDeliveryThreshold && subtotal.greaterThanOrEqualTo(settings.freeDeliveryThreshold)) {
              shippingFee = new Decimal(0);
            } else {
              shippingFee = new Decimal(settings.localDeliveryFee.toString());
            }
          } else {
            if (settings.freeShippingThreshold && subtotal.greaterThanOrEqualTo(settings.freeShippingThreshold)) {
              shippingFee = new Decimal(0);
            } else {
              shippingFee = new Decimal(settings.shippingFee.toString());
            }
          }
        }
      }
    }

    const res = await discountEngineService.evaluatePromotion(prisma, {
      cafeId: input.cafeId,
      userId,
      items,
      subtotal,
      shippingFee,
      fulfillmentMethod: fulfillment,
      couponCode: input.couponCode,
      campaignId: input.campaignId,
      isUsingGiftCard: input.paymentMethod === 'GIFT_CARD',
      logAttemptEvent: true,
    });

    return {
      valid: res.valid,
      reason: res.reason || null,
      campaign: res.campaign || null,
      coupon: res.coupon || null,
      eligibleProductIds: res.eligibleProductIds,
      subtotalBeforeDiscount: Number(res.subtotalBeforeDiscount),
      shippingFeeBeforeDiscount: Number(res.shippingFeeBeforeDiscount),
      productDiscountAmount: Number(res.productDiscountAmount),
      deliveryDiscountAmount: Number(res.deliveryDiscountAmount),
      totalDiscountAmount: Number(res.totalDiscountAmount),
      totalPayable: Number(res.totalPayable),
      compatibilityNotes: res.compatibilityNotes,
      itemDiscounts: res.itemDiscounts.map((it) => ({
        productId: it.productId,
        variantId: it.variantId,
        quantity: it.quantity,
        originalUnitPrice: Number(it.originalUnitPrice),
        discountAmount: Number(it.discountAmount),
        lineTotalAfterDiscount: Number(it.lineTotalAfterDiscount),
      })),
    };
  }

  // =========================================================================
  // 2. OWNER CAMPAIGN & COUPON MANAGEMENT
  // =========================================================================

  async getOwnerCampaigns(ownerUserId: string, cafeId: string) {
    await this.verifyCafeOwnerOrAdmin(ownerUserId, cafeId);

    const campaigns = await prisma.promotionalCampaign.findMany({
      where: { cafeId },
      include: {
        eligibleProducts: {
          include: { product: { select: { id: true, name: true, price: true } } },
        },
        eligibleCategories: {
          include: { category: { select: { id: true, name: true } } },
        },
        coupons: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: [{ displayPriority: 'desc' }, { createdAt: 'desc' }],
    });

    return campaigns.map((c) => this.serializeCampaign(c));
  }

  async createOwnerCampaign(
    ownerUserId: string,
    cafeId: string,
    input: {
      name: string;
      description: string;
      campaignType: CampaignType;
      status?: CampaignStatus;
      startAt: string;
      endAt: string;
      timezone?: string;
      bannerImageUrl?: string | null;
      bannerHeadline?: string | null;
      badgeText?: string | null;
      isFeatured?: boolean;
      isPublic?: boolean;
      displayPriority?: number;
      discountValueType: DiscountValueType;
      discountValue: number;
      maxDiscountAmount?: number | null;
      minOrderAmount?: number | null;
      buyQuantity?: number | null;
      getQuantity?: number | null;
      getDiscountPercent?: number | null;
      bundleRequiredProductIds?: string[];
      bundlePrice?: number | null;
      customerEligibility?: CustomerEligibilityType;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
      allowStackWithFreeDelivery?: boolean;
      allowStackWithLoyalty?: boolean;
      allowStackWithGiftCard?: boolean;
      allowStackWithBundles?: boolean;
      appliesToAllProducts?: boolean;
      eligibleProductIds?: string[];
      eligibleCategoryIds?: string[];
    }
  ) {
    const { cafe } = await this.verifyCafeOwnerOrAdmin(ownerUserId, cafeId);

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const timezone = input.timezone || 'Asia/Manila';

    this.validateCampaignRules({
      name: input.name,
      description: input.description,
      startAt,
      endAt,
      timezone,
      discountValueType: input.discountValueType,
      discountValue: Number(input.discountValue || 0),
      maxDiscountAmount: input.maxDiscountAmount,
      minOrderAmount: input.minOrderAmount,
      buyQuantity: input.buyQuantity,
      getQuantity: input.getQuantity,
      getDiscountPercent: input.getDiscountPercent,
      bundlePrice: input.bundlePrice,
      bundleRequiredProductIds: input.bundleRequiredProductIds,
    });

    const baseSlug = slugifyPromo(`${cafe.slug}-${input.name}`) || `promo-${Date.now().toString(36)}`;
    let slug = baseSlug;
    let suffix = 1;
    while (await prisma.promotionalCampaign.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const now = new Date();
    let initialStatus: CampaignStatus = input.status || CampaignStatus.DRAFT;
    if (initialStatus === CampaignStatus.ACTIVE && startAt > now) {
      initialStatus = CampaignStatus.SCHEDULED;
    }

    const eligibleProductIds = Array.from(new Set(input.eligibleProductIds || []));
    const eligibleCategoryIds = Array.from(new Set(input.eligibleCategoryIds || []));

    if (eligibleProductIds.length > 0) {
      const validProducts = await prisma.cafeProduct.count({
        where: { id: { in: eligibleProductIds }, cafeId },
      });
      if (validProducts !== eligibleProductIds.length) {
        throw new AppError('One or more selected products do not belong to this cafe', 400);
      }
    }

    const created = await prisma.$transaction(async (tx) => {
      const camp = await tx.promotionalCampaign.create({
        data: {
          cafeId,
          scope: CampaignScope.CAFE,
          name: sanitizePlainText(input.name.trim()),
          slug,
          description: sanitizePlainText(input.description.trim()),
          campaignType: input.campaignType,
          status: initialStatus,
          startAt,
          endAt,
          timezone,
          bannerImageUrl: input.bannerImageUrl ? input.bannerImageUrl.trim() : null,
          bannerHeadline: input.bannerHeadline ? sanitizePlainText(input.bannerHeadline.trim()) : null,
          badgeText: input.badgeText ? sanitizePlainText(input.badgeText.trim()) : null,
          isFeatured: Boolean(input.isFeatured),
          isPublic: input.isPublic !== undefined ? Boolean(input.isPublic) : true,
          displayPriority: Number.isFinite(input.displayPriority) ? Number(input.displayPriority) : 0,
          discountValueType: input.discountValueType,
          discountValue: new Decimal(Number(input.discountValue || 0).toFixed(2)),
          maxDiscountAmount:
            input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
              ? new Decimal(Number(input.maxDiscountAmount).toFixed(2))
              : null,
          minOrderAmount:
            input.minOrderAmount !== undefined && input.minOrderAmount !== null
              ? new Decimal(Number(input.minOrderAmount).toFixed(2))
              : null,
          buyQuantity: input.buyQuantity || null,
          getQuantity: input.getQuantity || null,
          getDiscountPercent:
            input.getDiscountPercent !== undefined && input.getDiscountPercent !== null
              ? new Decimal(Number(input.getDiscountPercent).toFixed(2))
              : new Decimal(100),
          bundleRequiredProductIds: input.bundleRequiredProductIds || [],
          bundlePrice:
            input.bundlePrice !== undefined && input.bundlePrice !== null
              ? new Decimal(Number(input.bundlePrice).toFixed(2))
              : null,
          customerEligibility: input.customerEligibility || CustomerEligibilityType.ALL,
          usageLimitTotal: input.usageLimitTotal ? Math.max(1, Math.round(input.usageLimitTotal)) : null,
          usageLimitPerCustomer: input.usageLimitPerCustomer
            ? Math.max(1, Math.round(input.usageLimitPerCustomer))
            : null,
          allowStackWithFreeDelivery: Boolean(input.allowStackWithFreeDelivery),
          allowStackWithLoyalty: input.allowStackWithLoyalty !== undefined ? Boolean(input.allowStackWithLoyalty) : true,
          allowStackWithGiftCard: input.allowStackWithGiftCard !== undefined ? Boolean(input.allowStackWithGiftCard) : true,
          allowStackWithBundles: Boolean(input.allowStackWithBundles),
          appliesToAllProducts: input.appliesToAllProducts !== undefined ? Boolean(input.appliesToAllProducts) : true,
          createdById: ownerUserId,
        },
      });

      for (const pid of eligibleProductIds) {
        await tx.promotionalCampaignProduct.create({
          data: { campaignId: camp.id, productId: pid },
        });
      }
      for (const cid of eligibleCategoryIds) {
        await tx.promotionalCampaignCategory.create({
          data: { campaignId: camp.id, categoryId: cid },
        });
      }

      return tx.promotionalCampaign.findUnique({
        where: { id: camp.id },
        include: { eligibleProducts: true, eligibleCategories: true, coupons: true },
      });
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'PROMO_CAMPAIGN_CREATED',
      entityType: 'PromotionalCampaign',
      entityId: created!.id,
      details: { cafeId, name: created!.name, status: created!.status },
    });

    return this.serializeCampaign(created);
  }

  async updateOwnerCampaign(
    ownerUserId: string,
    campaignId: string,
    input: Partial<Parameters<MarketingCampaignService['createOwnerCampaign']>[2]>
  ) {
    const existing = await prisma.promotionalCampaign.findUnique({
      where: { id: campaignId },
    });
    if (!existing) throw new AppError('Promotional campaign not found', 404);
    if (!existing.cafeId) throw new AppError('Only administrators can modify platform campaigns', 403);
    await this.verifyCafeOwnerOrAdmin(ownerUserId, existing.cafeId);

    const startAt = input.startAt ? new Date(input.startAt) : existing.startAt;
    const endAt = input.endAt ? new Date(input.endAt) : existing.endAt;
    const timezone = input.timezone || existing.timezone;
    const dType = input.discountValueType || existing.discountValueType;
    const dVal =
      input.discountValue !== undefined ? Number(input.discountValue) : Number(existing.discountValue);

    this.validateCampaignRules({
      name: input.name || existing.name,
      description: input.description || existing.description,
      startAt,
      endAt,
      timezone,
      discountValueType: dType,
      discountValue: dVal,
      maxDiscountAmount: input.maxDiscountAmount !== undefined ? input.maxDiscountAmount : Number(existing.maxDiscountAmount),
      minOrderAmount: input.minOrderAmount !== undefined ? input.minOrderAmount : Number(existing.minOrderAmount),
      buyQuantity: input.buyQuantity !== undefined ? input.buyQuantity : existing.buyQuantity,
      getQuantity: input.getQuantity !== undefined ? input.getQuantity : existing.getQuantity,
      bundlePrice: input.bundlePrice !== undefined ? input.bundlePrice : (existing.bundlePrice ? Number(existing.bundlePrice) : null),
    });

    const updated = await prisma.$transaction(async (tx) => {
      await tx.promotionalCampaign.update({
        where: { id: campaignId },
        data: {
          ...(input.name !== undefined ? { name: sanitizePlainText(input.name.trim()) } : {}),
          ...(input.description !== undefined ? { description: sanitizePlainText(input.description.trim()) } : {}),
          ...(input.campaignType !== undefined ? { campaignType: input.campaignType } : {}),
          ...(input.startAt !== undefined ? { startAt } : {}),
          ...(input.endAt !== undefined ? { endAt } : {}),
          ...(input.timezone !== undefined ? { timezone } : {}),
          ...(input.bannerImageUrl !== undefined ? { bannerImageUrl: input.bannerImageUrl } : {}),
          ...(input.bannerHeadline !== undefined
            ? { bannerHeadline: input.bannerHeadline ? sanitizePlainText(input.bannerHeadline) : null }
            : {}),
          ...(input.badgeText !== undefined ? { badgeText: input.badgeText ? sanitizePlainText(input.badgeText) : null } : {}),
          ...(input.isFeatured !== undefined ? { isFeatured: input.isFeatured } : {}),
          ...(input.isPublic !== undefined ? { isPublic: input.isPublic } : {}),
          ...(input.displayPriority !== undefined ? { displayPriority: input.displayPriority } : {}),
          ...(input.discountValueType !== undefined ? { discountValueType: input.discountValueType } : {}),
          ...(input.discountValue !== undefined ? { discountValue: new Decimal(Number(input.discountValue).toFixed(2)) } : {}),
          ...(input.maxDiscountAmount !== undefined
            ? {
                maxDiscountAmount:
                  input.maxDiscountAmount !== null ? new Decimal(Number(input.maxDiscountAmount).toFixed(2)) : null,
              }
            : {}),
          ...(input.minOrderAmount !== undefined
            ? {
                minOrderAmount:
                  input.minOrderAmount !== null ? new Decimal(Number(input.minOrderAmount).toFixed(2)) : null,
              }
            : {}),
          ...(input.buyQuantity !== undefined ? { buyQuantity: input.buyQuantity } : {}),
          ...(input.getQuantity !== undefined ? { getQuantity: input.getQuantity } : {}),
          ...(input.getDiscountPercent !== undefined
            ? {
                getDiscountPercent:
                  input.getDiscountPercent !== null ? new Decimal(Number(input.getDiscountPercent).toFixed(2)) : null,
              }
            : {}),
          ...(input.bundleRequiredProductIds !== undefined
            ? { bundleRequiredProductIds: input.bundleRequiredProductIds }
            : {}),
          ...(input.bundlePrice !== undefined
            ? { bundlePrice: input.bundlePrice !== null ? new Decimal(Number(input.bundlePrice).toFixed(2)) : null }
            : {}),
          ...(input.customerEligibility !== undefined ? { customerEligibility: input.customerEligibility } : {}),
          ...(input.usageLimitTotal !== undefined ? { usageLimitTotal: input.usageLimitTotal } : {}),
          ...(input.usageLimitPerCustomer !== undefined ? { usageLimitPerCustomer: input.usageLimitPerCustomer } : {}),
          ...(input.allowStackWithFreeDelivery !== undefined
            ? { allowStackWithFreeDelivery: input.allowStackWithFreeDelivery }
            : {}),
          ...(input.allowStackWithLoyalty !== undefined ? { allowStackWithLoyalty: input.allowStackWithLoyalty } : {}),
          ...(input.allowStackWithGiftCard !== undefined ? { allowStackWithGiftCard: input.allowStackWithGiftCard } : {}),
          ...(input.allowStackWithBundles !== undefined ? { allowStackWithBundles: input.allowStackWithBundles } : {}),
          ...(input.appliesToAllProducts !== undefined ? { appliesToAllProducts: input.appliesToAllProducts } : {}),
        },
      });

      if (input.eligibleProductIds !== undefined) {
        await tx.promotionalCampaignProduct.deleteMany({ where: { campaignId } });
        for (const pid of Array.from(new Set(input.eligibleProductIds))) {
          await tx.promotionalCampaignProduct.create({ data: { campaignId, productId: pid } });
        }
      }

      if (input.eligibleCategoryIds !== undefined) {
        await tx.promotionalCampaignCategory.deleteMany({ where: { campaignId } });
        for (const cid of Array.from(new Set(input.eligibleCategoryIds))) {
          await tx.promotionalCampaignCategory.create({ data: { campaignId, categoryId: cid } });
        }
      }

      return tx.promotionalCampaign.findUnique({
        where: { id: campaignId },
        include: { eligibleProducts: true, eligibleCategories: true, coupons: true },
      });
    });

    return this.serializeCampaign(updated);
  }

  async updateOwnerCampaignStatus(
    ownerUserId: string,
    campaignId: string,
    nextStatus: CampaignStatus,
    options?: { activateImmediately?: boolean }
  ) {
    const campaign = await prisma.promotionalCampaign.findUnique({
      where: { id: campaignId },
      include: { cafe: { include: { owner: { select: { id: true, name: true, email: true } } } } },
    });
    if (!campaign) throw new AppError('Campaign not found', 404);
    if (!campaign.cafeId) throw new AppError('Platform campaigns can only be updated by admins', 403);
    await this.verifyCafeOwnerOrAdmin(ownerUserId, campaign.cafeId);

    const allowedOwnerStatuses: CampaignStatus[] = [
      CampaignStatus.DRAFT,
      CampaignStatus.SCHEDULED,
      CampaignStatus.ACTIVE,
      CampaignStatus.PAUSED,
      CampaignStatus.CANCELLED,
      CampaignStatus.ARCHIVED,
    ];
    if (!allowedOwnerStatuses.includes(nextStatus)) {
      throw new AppError(`Invalid target status: ${nextStatus}`, 400);
    }

    const now = new Date();
    let finalStatus = nextStatus;
    let updatedStartAt: Date | undefined;
    if ((nextStatus === CampaignStatus.ACTIVE || nextStatus === CampaignStatus.SCHEDULED) && campaign.endAt <= now) {
      throw new AppError('Cannot activate a campaign whose end date has already passed', 400);
    }
    if (nextStatus === CampaignStatus.ACTIVE && campaign.startAt > now) {
      if (options?.activateImmediately) {
        updatedStartAt = now;
        finalStatus = CampaignStatus.ACTIVE;
      } else {
        finalStatus = CampaignStatus.SCHEDULED;
      }
    }

    const updated = await prisma.promotionalCampaign.update({
      where: { id: campaignId },
      data: {
        status: finalStatus,
        ...(updatedStartAt ? { startAt: updatedStartAt } : {}),
      },
      include: { eligibleProducts: true, eligibleCategories: true, coupons: true },
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'PROMO_CAMPAIGN_STATUS_UPDATED',
      entityType: 'PromotionalCampaign',
      entityId: campaignId,
      details: { fromStatus: campaign.status, toStatus: finalStatus, activateImmediately: Boolean(options?.activateImmediately) },
    });

    if (finalStatus === CampaignStatus.ACTIVE && campaign.cafe?.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `promo-activated:${campaign.id}:${campaign.updatedAt.toISOString()}`,
        userId: campaign.cafe.owner.id,
        email: campaign.cafe.owner.email,
        title: `Campaign Live: ${campaign.name}`,
        message: `Your promotional campaign "${campaign.name}" for ${campaign.cafe.name} is now active.`,
        notificationType: 'PROMO_CAMPAIGN_ACTIVATED',
        link: `/owner/marketing`,
        template: EmailTemplate.PROMO_CAMPAIGN_ACTIVATED,
        payload: {
          ownerName: campaign.cafe.owner.name,
          cafeName: campaign.cafe.name,
          campaignName: campaign.name,
          startAtText: new Date(updated.startAt).toLocaleDateString('en-PH'),
          endAtText: new Date(updated.endAt).toLocaleDateString('en-PH'),
          manageUrl: `${CLIENT_BASE}/owner/marketing`,
        },
      });
    }

    return this.serializeCampaign(updated);
  }

  // --- Owner Coupons ---

  async getOwnerCoupons(ownerUserId: string, cafeId: string) {
    await this.verifyCafeOwnerOrAdmin(ownerUserId, cafeId);

    const coupons = await prisma.promotionalCoupon.findMany({
      where: { cafeId },
      include: {
        campaign: {
          select: {
            id: true,
            name: true,
            status: true,
            campaignType: true,
            discountValueType: true,
            discountValue: true,
            startAt: true,
            endAt: true,
            timezone: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return coupons.map((cp) => ({
      ...this.serializeCoupon(cp),
      campaign: cp.campaign
        ? { ...cp.campaign, discountValue: Number(cp.campaign.discountValue) }
        : null,
    }));
  }

  async createOwnerCoupon(
    ownerUserId: string,
    cafeId: string,
    input: {
      campaignId: string;
      code?: string;
      autoGenerate?: boolean;
      codePrefix?: string;
      description?: string;
      discountValueType?: DiscountValueType | null;
      discountValue?: number | null;
      maxDiscountAmount?: number | null;
      minOrderAmount?: number | null;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
      startsAt?: string | null;
      endsAt?: string | null;
      appliesToAllCampaignProducts?: boolean;
      eligibleProductIds?: string[];
      eligibleCategoryIds?: string[];
      allowStackWithGiftCard?: boolean | null;
      allowStackWithLoyalty?: boolean | null;
      allowStackWithFreeDelivery?: boolean | null;
    }
  ) {
    await this.verifyCafeOwnerOrAdmin(ownerUserId, cafeId);

    const campaign = await prisma.promotionalCampaign.findUnique({
      where: { id: input.campaignId },
    });
    if (!campaign || campaign.cafeId !== cafeId) {
      throw new AppError('Campaign does not belong to this cafe', 403);
    }

    const parsedStartsAt = input.startsAt ? new Date(input.startsAt) : null;
    const parsedEndsAt = input.endsAt ? new Date(input.endsAt) : null;
    if (parsedStartsAt && Number.isNaN(parsedStartsAt.getTime())) {
      throw new AppError('Invalid coupon start date/time', 400);
    }
    if (parsedEndsAt && Number.isNaN(parsedEndsAt.getTime())) {
      throw new AppError('Invalid coupon expiry date/time', 400);
    }
    if (parsedStartsAt && parsedEndsAt && parsedEndsAt <= parsedStartsAt) {
      throw new AppError('Coupon expiry date/time must be after start date/time', 400);
    }

    let rawCode = input.code?.trim();
    if (input.autoGenerate || !rawCode) {
      rawCode = generateCryptoCouponCode(input.codePrefix || 'CAFE');
      let attempts = 0;
      while (
        attempts < 10 &&
        (await prisma.promotionalCoupon.findUnique({ where: { normalizedCode: normalizeCouponCode(rawCode) } }))
      ) {
        rawCode = generateCryptoCouponCode(input.codePrefix || 'CAFE');
        attempts++;
      }
    }

    const normalizedCode = normalizeCouponCode(rawCode);
    if (normalizedCode.length < 3 || normalizedCode.length > 32 || !/^[A-Z0-9_-]+$/.test(normalizedCode)) {
      throw new AppError('Coupon code must be 3–32 characters using letters, numbers, dashes, or underscores', 400);
    }

    const existingDup = await prisma.promotionalCoupon.findUnique({
      where: { normalizedCode },
    });
    if (existingDup) {
      throw new AppError(`Coupon code "${normalizedCode}" is already in use`, 409);
    }

    const created = await prisma.promotionalCoupon.create({
      data: {
        campaignId: campaign.id,
        cafeId,
        code: normalizedCode,
        normalizedCode,
        description: input.description ? sanitizePlainText(input.description.trim()) : null,
        discountValueType: input.discountValueType || null,
        discountValue:
          input.discountValue !== undefined && input.discountValue !== null
            ? new Decimal(Number(input.discountValue).toFixed(2))
            : null,
        maxDiscountAmount:
          input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
            ? new Decimal(Number(input.maxDiscountAmount).toFixed(2))
            : null,
        minOrderAmount:
          input.minOrderAmount !== undefined && input.minOrderAmount !== null
            ? new Decimal(Number(input.minOrderAmount).toFixed(2))
            : null,
        usageLimitTotal: input.usageLimitTotal ? Math.max(1, Math.round(input.usageLimitTotal)) : null,
        usageLimitPerCustomer: input.usageLimitPerCustomer ? Math.max(1, Math.round(input.usageLimitPerCustomer)) : null,
        startsAt: parsedStartsAt,
        endsAt: parsedEndsAt,
        appliesToAllCampaignProducts:
          input.appliesToAllCampaignProducts !== undefined ? Boolean(input.appliesToAllCampaignProducts) : true,
        eligibleProductIds: input.eligibleProductIds || [],
        eligibleCategoryIds: input.eligibleCategoryIds || [],
        allowStackWithGiftCard: input.allowStackWithGiftCard ?? null,
        allowStackWithLoyalty: input.allowStackWithLoyalty ?? null,
        allowStackWithFreeDelivery: input.allowStackWithFreeDelivery ?? null,
        createdById: ownerUserId,
      },
      include: {
        campaign: {
          select: { id: true, name: true, status: true, startAt: true, endAt: true, timezone: true },
        },
      },
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'PROMO_COUPON_CREATED',
      entityType: 'PromotionalCoupon',
      entityId: created.id,
      details: { cafeId, campaignId: campaign.id, normalizedCode, startsAt: parsedStartsAt, endsAt: parsedEndsAt },
    });

    return this.serializeCoupon(created);
  }

  async updateOwnerCoupon(
    ownerUserId: string,
    couponId: string,
    input: {
      description?: string | null;
      minOrderAmount?: number | null;
      maxDiscountAmount?: number | null;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
      startsAt?: string | null;
      endsAt?: string | null;
      status?: CouponStatus;
      activateImmediately?: boolean;
      allowStackWithGiftCard?: boolean | null;
      allowStackWithLoyalty?: boolean | null;
      allowStackWithFreeDelivery?: boolean | null;
    }
  ) {
    const coupon = await prisma.promotionalCoupon.findUnique({ where: { id: couponId } });
    if (!coupon) throw new AppError('Coupon not found', 404);
    if (!coupon.cafeId) throw new AppError('Only admins can modify platform coupons', 403);
    await this.verifyCafeOwnerOrAdmin(ownerUserId, coupon.cafeId);

    const now = new Date();
    let nextStartsAt: Date | null | undefined = undefined;
    if (input.startsAt !== undefined) {
      nextStartsAt = input.startsAt ? new Date(input.startsAt) : null;
      if (nextStartsAt && Number.isNaN(nextStartsAt.getTime())) {
        throw new AppError('Invalid coupon start date/time', 400);
      }
    }

    let nextEndsAt: Date | null | undefined = undefined;
    if (input.endsAt !== undefined) {
      nextEndsAt = input.endsAt ? new Date(input.endsAt) : null;
      if (nextEndsAt && Number.isNaN(nextEndsAt.getTime())) {
        throw new AppError('Invalid coupon expiry date/time', 400);
      }
    }

    const resolvedStartsAt = nextStartsAt !== undefined ? nextStartsAt : coupon.startsAt;
    const resolvedEndsAt = nextEndsAt !== undefined ? nextEndsAt : coupon.endsAt;

    if (resolvedStartsAt && resolvedEndsAt && resolvedEndsAt <= resolvedStartsAt) {
      throw new AppError('Coupon expiry date/time must be after start date/time', 400);
    }

    let nextStatus = input.status;
    if (input.activateImmediately) {
      if (resolvedEndsAt && resolvedEndsAt <= now) {
        throw new AppError('Cannot activate coupon because its expiry date has already passed', 400);
      }
      nextStatus = CouponStatus.ACTIVE;
      if (resolvedStartsAt && resolvedStartsAt > now) {
        nextStartsAt = null;
      }
    } else if (nextStatus === CouponStatus.ACTIVE && resolvedEndsAt && resolvedEndsAt <= now) {
      throw new AppError('Cannot activate coupon because its expiry date has already passed', 400);
    }

    const updated = await prisma.promotionalCoupon.update({
      where: { id: couponId },
      data: {
        ...(input.description !== undefined
          ? { description: input.description ? sanitizePlainText(input.description.trim()) : null }
          : {}),
        ...(input.minOrderAmount !== undefined
          ? {
              minOrderAmount:
                input.minOrderAmount !== null ? new Decimal(Number(input.minOrderAmount).toFixed(2)) : null,
            }
          : {}),
        ...(input.maxDiscountAmount !== undefined
          ? {
              maxDiscountAmount:
                input.maxDiscountAmount !== null ? new Decimal(Number(input.maxDiscountAmount).toFixed(2)) : null,
            }
          : {}),
        ...(input.usageLimitTotal !== undefined
          ? { usageLimitTotal: input.usageLimitTotal ? Math.max(1, Math.round(input.usageLimitTotal)) : null }
          : {}),
        ...(input.usageLimitPerCustomer !== undefined
          ? {
              usageLimitPerCustomer: input.usageLimitPerCustomer
                ? Math.max(1, Math.round(input.usageLimitPerCustomer))
                : null,
            }
          : {}),
        ...(nextStartsAt !== undefined ? { startsAt: nextStartsAt } : {}),
        ...(nextEndsAt !== undefined ? { endsAt: nextEndsAt } : {}),
        ...(input.allowStackWithGiftCard !== undefined ? { allowStackWithGiftCard: input.allowStackWithGiftCard } : {}),
        ...(input.allowStackWithLoyalty !== undefined ? { allowStackWithLoyalty: input.allowStackWithLoyalty } : {}),
        ...(input.allowStackWithFreeDelivery !== undefined
          ? { allowStackWithFreeDelivery: input.allowStackWithFreeDelivery }
          : {}),
        ...(nextStatus !== undefined
          ? {
              status: nextStatus,
              ...(nextStatus === CouponStatus.ACTIVE
                ? { disabledReason: null, disabledByUserId: null, disabledAt: null }
                : {
                    disabledReason: `Updated to ${nextStatus} by cafe owner`,
                    disabledByUserId: ownerUserId,
                    disabledAt: now,
                  }),
            }
          : {}),
      },
      include: {
        campaign: {
          select: {
            id: true,
            name: true,
            status: true,
            campaignType: true,
            discountValueType: true,
            discountValue: true,
            startAt: true,
            endAt: true,
            timezone: true,
          },
        },
      },
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'PROMO_COUPON_UPDATED',
      entityType: 'PromotionalCoupon',
      entityId: couponId,
      details: {
        code: coupon.code,
        activateImmediately: Boolean(input.activateImmediately),
        startsAt: updated.startsAt,
        endsAt: updated.endsAt,
        status: updated.status,
      },
    });

    return {
      ...this.serializeCoupon(updated),
      campaign: updated.campaign
        ? { ...updated.campaign, discountValue: Number(updated.campaign.discountValue) }
        : null,
    };
  }

  async updateOwnerCouponStatus(
    ownerUserId: string,
    couponId: string,
    status: CouponStatus,
    reason?: string,
    options?: { activateImmediately?: boolean }
  ) {
    const coupon = await prisma.promotionalCoupon.findUnique({ where: { id: couponId } });
    if (!coupon) throw new AppError('Coupon not found', 404);
    if (!coupon.cafeId) throw new AppError('Only admins can modify platform coupons', 403);
    await this.verifyCafeOwnerOrAdmin(ownerUserId, coupon.cafeId);

    const now = new Date();
    if (status === CouponStatus.ACTIVE && coupon.endsAt && coupon.endsAt <= now) {
      throw new AppError(
        'Cannot activate coupon because its expiry date has already passed. Edit the coupon schedule first.',
        400
      );
    }

    const clearFutureStart =
      status === CouponStatus.ACTIVE &&
      Boolean(options?.activateImmediately) &&
      Boolean(coupon.startsAt && coupon.startsAt > now);

    const updated = await prisma.promotionalCoupon.update({
      where: { id: couponId },
      data: {
        status,
        ...(clearFutureStart ? { startsAt: null } : {}),
        ...(status === CouponStatus.PAUSED || status === CouponStatus.CANCELLED || status === CouponStatus.EXPIRED
          ? {
              disabledReason: reason ? sanitizePlainText(reason) : `Updated to ${status} by cafe owner`,
              disabledByUserId: ownerUserId,
              disabledAt: now,
            }
          : { disabledReason: null, disabledByUserId: null, disabledAt: null }),
      },
      include: {
        campaign: {
          select: {
            id: true,
            name: true,
            status: true,
            campaignType: true,
            discountValueType: true,
            discountValue: true,
            startAt: true,
            endAt: true,
            timezone: true,
          },
        },
      },
    });

    return {
      ...this.serializeCoupon(updated),
      campaign: updated.campaign
        ? { ...updated.campaign, discountValue: Number(updated.campaign.discountValue) }
        : null,
    };
  }

  // --- Owner Marketing Analytics (Verified Paid Revenue vs Unpaid, ZERO PII) ---

  async getOwnerMarketingAnalytics(ownerUserId: string, cafeId: string) {
    await this.verifyCafeOwnerOrAdmin(ownerUserId, cafeId);

    const [campaigns, coupons, redemptions, events] = await Promise.all([
      prisma.promotionalCampaign.findMany({
        where: { cafeId },
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          campaignType: true,
          currentReservedCount: true,
          currentRedeemedCount: true,
          startAt: true,
          endAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.promotionalCoupon.findMany({
        where: { cafeId },
        select: {
          id: true,
          code: true,
          status: true,
          currentReservedCount: true,
          currentRedeemedCount: true,
          campaign: { select: { name: true } },
        },
        orderBy: { currentRedeemedCount: 'desc' },
      }),
      prisma.promotionalRedemption.findMany({
        where: { cafeId },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              paymentStatus: true,
              totalAmount: true,
              subtotal: true,
              discountAmount: true,
              createdAt: true,
            },
          },
          campaign: { select: { id: true, name: true } },
          coupon: { select: { id: true, code: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.promotionalAnalyticsEvent.groupBy({
        by: ['eventType'],
        where: { cafeId },
        _count: { id: true },
      }),
    ]);

    let verifiedPaidRevenue = new Decimal(0);
    let pendingUnpaidOrderValue = new Decimal(0);
    let totalVerifiedDiscountGranted = new Decimal(0);
    let verifiedRedemptionCount = 0;
    let reservedCount = 0;
    let cancelledOrReversedCount = 0;

    for (const r of redemptions) {
      if (r.status === RedemptionStatus.REDEEMED && r.order.paymentStatus === OrderPaymentStatus.PAID) {
        verifiedRedemptionCount++;
        verifiedPaidRevenue = verifiedPaidRevenue.plus(r.order.totalAmount.toString());
        totalVerifiedDiscountGranted = totalVerifiedDiscountGranted.plus(r.totalDiscountAmount.toString());
      } else if (r.status === RedemptionStatus.RESERVED) {
        reservedCount++;
        pendingUnpaidOrderValue = pendingUnpaidOrderValue.plus(r.order.totalAmount.toString());
      } else {
        cancelledOrReversedCount++;
      }
    }

    const eventCounts: Record<string, number> = {};
    for (const ev of events) {
      eventCounts[ev.eventType] = ev._count.id;
    }

    const totalViews = eventCounts.CAMPAIGN_VIEW || 0;
    const totalClicks = eventCounts.CAMPAIGN_CLICK || 0;
    const couponAttemptsSuccess = eventCounts.COUPON_ATTEMPT_SUCCESS || 0;
    const couponAttemptsFailed = eventCounts.COUPON_ATTEMPT_FAILED || 0;

    return {
      summary: {
        activeCampaignsCount: campaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length,
        totalCampaignsCount: campaigns.length,
        activeCouponsCount: coupons.filter((c) => c.status === CouponStatus.ACTIVE).length,
        verifiedRedemptionsCount: verifiedRedemptionCount,
        reservedPendingCount: reservedCount,
        releasedOrReversedCount: cancelledOrReversedCount,
        verifiedPaidRevenue: Number(verifiedPaidRevenue),
        pendingUnpaidOrderValue: Number(pendingUnpaidOrderValue),
        totalVerifiedDiscountGranted: Number(totalVerifiedDiscountGranted),
        averageDiscountPerPaidOrder:
          verifiedRedemptionCount > 0
            ? Math.round((Number(totalVerifiedDiscountGranted) / verifiedRedemptionCount) * 100) / 100
            : 0,
        conversionRatePercent:
          totalViews > 0 ? Math.round((verifiedRedemptionCount / totalViews) * 10000) / 100 : 0,
        eventCounts: {
          views: totalViews,
          clicks: totalClicks,
          couponAttemptsSuccess,
          couponAttemptsFailed,
        },
      },
      campaignPerformance: campaigns.map((c) => ({
        ...c,
      })),
      topCoupons: coupons,
      recentRedemptions: redemptions.map((r) => ({
        id: r.id,
        status: r.status,
        couponCode: r.coupon?.code || r.normalizedCode || null,
        campaignName: r.campaign.name,
        orderNumber: r.order.orderNumber,
        orderStatus: r.order.status,
        paymentStatus: r.order.paymentStatus,
        orderTotalAmount: Number(r.order.totalAmount),
        totalDiscountAmount: Number(r.totalDiscountAmount),
        reservedAt: r.reservedAt,
        redeemedAt: r.redeemedAt,
        releasedAt: r.releasedAt,
        reversedAt: r.reversedAt,
      })),
    };
  }

  // =========================================================================
  // 3. ADMIN PROMOTION GOVERNANCE & PLATFORM CAMPAIGNS
  // =========================================================================

  async getAdminCampaigns(
    adminUserId: string,
    filters?: { search?: string; status?: CampaignStatus; scope?: CampaignScope; page?: number; limit?: number }
  ) {
    await this.verifyAdmin(adminUserId);
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.PromotionalCampaignWhereInput = {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.scope ? { scope: filters.scope } : {}),
      ...(filters?.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { slug: { contains: filters.search, mode: 'insensitive' } },
              { cafe: { name: { contains: filters.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [campaigns, total] = await Promise.all([
      prisma.promotionalCampaign.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true } },
          coupons: { select: { id: true, code: true, status: true, currentRedeemedCount: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.promotionalCampaign.count({ where }),
    ]);

    return {
      campaigns: campaigns.map((c) => this.serializeCampaign(c)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async createPlatformCampaign(
    adminUserId: string,
    input: {
      name: string;
      description: string;
      campaignType: CampaignType;
      status?: CampaignStatus;
      startAt: string;
      endAt: string;
      timezone?: string;
      bannerImageUrl?: string | null;
      bannerHeadline?: string | null;
      badgeText?: string | null;
      isFeatured?: boolean;
      isPublic?: boolean;
      displayPriority?: number;
      discountValueType: DiscountValueType;
      discountValue: number;
      maxDiscountAmount?: number | null;
      minOrderAmount?: number | null;
      customerEligibility?: CustomerEligibilityType;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
      allowStackWithFreeDelivery?: boolean;
      allowStackWithLoyalty?: boolean;
      allowStackWithGiftCard?: boolean;
      couponCode?: string;
    }
  ) {
    await this.verifyAdmin(adminUserId);
    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const timezone = input.timezone || 'Asia/Manila';

    this.validateCampaignRules({
      name: input.name,
      description: input.description,
      startAt,
      endAt,
      timezone,
      discountValueType: input.discountValueType,
      discountValue: Number(input.discountValue || 0),
      maxDiscountAmount: input.maxDiscountAmount,
      minOrderAmount: input.minOrderAmount,
    });

    const baseSlug = slugifyPromo(`platform-${input.name}`) || `platform-promo-${Date.now().toString(36)}`;
    let slug = baseSlug;
    let idx = 1;
    while (await prisma.promotionalCampaign.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${idx++}`;
    }

    const now = new Date();
    let status = input.status || CampaignStatus.ACTIVE;
    if (status === CampaignStatus.ACTIVE && startAt > now) status = CampaignStatus.SCHEDULED;

    const normalizedCoupon = input.couponCode ? normalizeCouponCode(input.couponCode) : null;
    if (normalizedCoupon) {
      const dup = await prisma.promotionalCoupon.findUnique({ where: { normalizedCode: normalizedCoupon } });
      if (dup) throw new AppError(`Coupon code "${normalizedCoupon}" is already in use`, 409);
    }

    const created = await prisma.$transaction(async (tx) => {
      const camp = await tx.promotionalCampaign.create({
        data: {
          cafeId: null,
          scope: CampaignScope.PLATFORM,
          name: sanitizePlainText(input.name.trim()),
          slug,
          description: sanitizePlainText(input.description.trim()),
          campaignType: input.campaignType,
          status,
          startAt,
          endAt,
          timezone,
          bannerImageUrl: input.bannerImageUrl || null,
          bannerHeadline: input.bannerHeadline ? sanitizePlainText(input.bannerHeadline) : null,
          badgeText: input.badgeText ? sanitizePlainText(input.badgeText) : null,
          isFeatured: input.isFeatured ?? true,
          isPublic: input.isPublic ?? true,
          displayPriority: input.displayPriority ?? 100,
          discountValueType: input.discountValueType,
          discountValue: new Decimal(Number(input.discountValue || 0).toFixed(2)),
          maxDiscountAmount:
            input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
              ? new Decimal(Number(input.maxDiscountAmount).toFixed(2))
              : null,
          minOrderAmount:
            input.minOrderAmount !== undefined && input.minOrderAmount !== null
              ? new Decimal(Number(input.minOrderAmount).toFixed(2))
              : null,
          customerEligibility: input.customerEligibility || CustomerEligibilityType.ALL,
          usageLimitTotal: input.usageLimitTotal || null,
          usageLimitPerCustomer: input.usageLimitPerCustomer || null,
          allowStackWithFreeDelivery: Boolean(input.allowStackWithFreeDelivery),
          allowStackWithLoyalty: input.allowStackWithLoyalty ?? true,
          allowStackWithGiftCard: input.allowStackWithGiftCard ?? true,
          appliesToAllProducts: true,
          createdById: adminUserId,
        },
      });

      if (normalizedCoupon) {
        await tx.promotionalCoupon.create({
          data: {
            campaignId: camp.id,
            cafeId: null,
            code: normalizedCoupon,
            normalizedCode: normalizedCoupon,
            description: `Platform coupon for ${camp.name}`,
            status: CouponStatus.ACTIVE,
            createdById: adminUserId,
          },
        });
      }

      return tx.promotionalCampaign.findUnique({
        where: { id: camp.id },
        include: { coupons: true },
      });
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_PLATFORM_CAMPAIGN_CREATED',
      entityType: 'PromotionalCampaign',
      entityId: created!.id,
      details: { name: created!.name, status: created!.status, couponCode: normalizedCoupon },
    });

    return this.serializeCampaign(created);
  }

  async moderateCampaign(
    adminUserId: string,
    campaignId: string,
    input: { status: CampaignStatus; reason?: string; activateImmediately?: boolean }
  ) {
    await this.verifyAdmin(adminUserId);
    const existing = await prisma.promotionalCampaign.findUnique({
      where: { id: campaignId },
      include: { cafe: { include: { owner: { select: { id: true, name: true, email: true } } } } },
    });
    if (!existing) throw new AppError('Campaign not found', 404);

    const now = new Date();
    if (input.status === CampaignStatus.ACTIVE && existing.endAt <= now) {
      throw new AppError('Cannot activate campaign whose end date has already passed', 400);
    }
    const updateStartAt =
      input.status === CampaignStatus.ACTIVE && input.activateImmediately && existing.startAt > now
        ? now
        : undefined;

    const cleanReason = input.reason ? sanitizePlainText(input.reason.trim()) : undefined;
    const updated = await prisma.promotionalCampaign.update({
      where: { id: campaignId },
      data: {
        status: input.status,
        ...(updateStartAt ? { startAt: updateStartAt } : {}),
        moderationNotes: cleanReason || existing.moderationNotes,
        moderatedById: adminUserId,
        moderatedAt: now,
      },
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_CAMPAIGN_MODERATED',
      entityType: 'PromotionalCampaign',
      entityId: campaignId,
      details: {
        fromStatus: existing.status,
        toStatus: input.status,
        reason: cleanReason,
        activateImmediately: Boolean(input.activateImmediately),
      },
    });

    if (existing.cafe?.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `promo-moderated:${campaignId}:${input.status}:${Date.now()}`,
        userId: existing.cafe.owner.id,
        email: existing.cafe.owner.email,
        title: `Campaign Moderated: ${existing.name}`,
        message: `An administrator set campaign "${existing.name}" to ${input.status}${cleanReason ? ` (${cleanReason})` : ''}.`,
        notificationType: 'PROMO_CAMPAIGN_MODERATED',
        link: `/owner/marketing`,
        template: EmailTemplate.PROMO_CAMPAIGN_MODERATED,
        payload: {
          ownerName: existing.cafe.owner.name,
          cafeName: existing.cafe.name,
          campaignName: existing.name,
          actionLabel: input.status,
          reason: cleanReason,
          manageUrl: `${CLIENT_BASE}/owner/marketing`,
        },
      });
    }

    return this.serializeCampaign(updated);
  }

  async adminUpdateCouponStatus(
    adminUserId: string,
    couponId: string,
    input: {
      status: CouponStatus;
      reason?: string;
      activateImmediately?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
    }
  ) {
    await this.verifyAdmin(adminUserId);
    const coupon = await prisma.promotionalCoupon.findUnique({ where: { id: couponId } });
    if (!coupon) throw new AppError('Coupon not found', 404);

    const now = new Date();
    let nextStartsAt: Date | null | undefined = undefined;
    if (input.startsAt !== undefined) {
      nextStartsAt = input.startsAt ? new Date(input.startsAt) : null;
      if (nextStartsAt && Number.isNaN(nextStartsAt.getTime())) {
        throw new AppError('Invalid coupon start date/time', 400);
      }
    }
    let nextEndsAt: Date | null | undefined = undefined;
    if (input.endsAt !== undefined) {
      nextEndsAt = input.endsAt ? new Date(input.endsAt) : null;
      if (nextEndsAt && Number.isNaN(nextEndsAt.getTime())) {
        throw new AppError('Invalid coupon expiry date/time', 400);
      }
    }

    const resolvedEndsAt = nextEndsAt !== undefined ? nextEndsAt : coupon.endsAt;
    if (input.status === CouponStatus.ACTIVE && resolvedEndsAt && resolvedEndsAt <= now) {
      throw new AppError('Cannot activate coupon whose expiry date has already passed', 400);
    }
    if (input.status === CouponStatus.ACTIVE && input.activateImmediately && coupon.startsAt && coupon.startsAt > now) {
      nextStartsAt = null;
    }

    const cleanReason = input.reason ? sanitizePlainText(input.reason) : undefined;
    const updated = await prisma.promotionalCoupon.update({
      where: { id: couponId },
      data: {
        status: input.status,
        ...(nextStartsAt !== undefined ? { startsAt: nextStartsAt } : {}),
        ...(nextEndsAt !== undefined ? { endsAt: nextEndsAt } : {}),
        disabledReason: input.status !== CouponStatus.ACTIVE ? cleanReason || 'Disabled by administrator' : null,
        disabledByUserId: input.status !== CouponStatus.ACTIVE ? adminUserId : null,
        disabledAt: input.status !== CouponStatus.ACTIVE ? now : null,
      },
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_COUPON_MODERATED',
      entityType: 'PromotionalCoupon',
      entityId: couponId,
      details: {
        code: coupon.code,
        status: input.status,
        reason: cleanReason,
        activateImmediately: Boolean(input.activateImmediately),
      },
    });

    return this.serializeCoupon(updated);
  }

  async getAdminCoupons(adminUserId: string, filters?: { search?: string; status?: CouponStatus }) {
    await this.verifyAdmin(adminUserId);
    const coupons = await prisma.promotionalCoupon.findMany({
      where: {
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.search
          ? {
              OR: [
                { normalizedCode: { contains: filters.search.toUpperCase() } },
                { campaign: { name: { contains: filters.search, mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, slug: true } },
        campaign: {
          select: { id: true, name: true, scope: true, status: true, startAt: true, endAt: true, timezone: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return coupons.map((c) => this.serializeCoupon(c));
  }

  async getPromotionPolicies() {
    return discountEngineService.getOrCreatePlatformPolicy(prisma);
  }

  async updatePromotionPolicies(
    adminUserId: string,
    input: {
      maxCouponsPerOrder?: number;
      allowPlatformWithCafeStacking?: boolean;
      allowFreeDeliveryStacking?: boolean;
      allowLoyaltyWithPromotions?: boolean;
      allowGiftCardWithPromotions?: boolean;
      allowBundlesWithCoupons?: boolean;
      marketingConsentRequired?: boolean;
      maxMarketingEmailsPerWeek?: number;
    }
  ) {
    await this.verifyAdmin(adminUserId);
    await discountEngineService.getOrCreatePlatformPolicy(prisma);

    const updated = await prisma.platformPromotionPolicy.update({
      where: { id: 'default' },
      data: {
        ...(input.maxCouponsPerOrder !== undefined
          ? { maxCouponsPerOrder: Math.max(1, Math.min(3, Math.round(input.maxCouponsPerOrder))) }
          : {}),
        ...(input.allowPlatformWithCafeStacking !== undefined
          ? { allowPlatformWithCafeStacking: input.allowPlatformWithCafeStacking }
          : {}),
        ...(input.allowFreeDeliveryStacking !== undefined
          ? { allowFreeDeliveryStacking: input.allowFreeDeliveryStacking }
          : {}),
        ...(input.allowLoyaltyWithPromotions !== undefined
          ? { allowLoyaltyWithPromotions: input.allowLoyaltyWithPromotions }
          : {}),
        ...(input.allowGiftCardWithPromotions !== undefined
          ? { allowGiftCardWithPromotions: input.allowGiftCardWithPromotions }
          : {}),
        ...(input.allowBundlesWithCoupons !== undefined ? { allowBundlesWithCoupons: input.allowBundlesWithCoupons } : {}),
        ...(input.marketingConsentRequired !== undefined
          ? { marketingConsentRequired: input.marketingConsentRequired }
          : {}),
        ...(input.maxMarketingEmailsPerWeek !== undefined
          ? { maxMarketingEmailsPerWeek: Math.max(0, Math.min(14, Math.round(input.maxMarketingEmailsPerWeek))) }
          : {}),
        updatedById: adminUserId,
      },
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'ADMIN_PROMOTION_POLICY_UPDATED',
      entityType: 'PlatformPromotionPolicy',
      entityId: 'default',
      details: input,
    });

    return updated;
  }

  async getAdminRedemptions(adminUserId: string, status?: RedemptionStatus) {
    await this.verifyAdmin(adminUserId);
    const list = await prisma.promotionalRedemption.findMany({
      where: { ...(status ? { status } : {}) },
      include: {
        campaign: { select: { id: true, name: true, scope: true } },
        coupon: { select: { id: true, code: true } },
        cafe: { select: { id: true, name: true, slug: true } },
        order: { select: { id: true, orderNumber: true, status: true, paymentStatus: true, totalAmount: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return list.map((r) => ({
      id: r.id,
      status: r.status,
      campaign: r.campaign,
      coupon: r.coupon,
      normalizedCode: r.normalizedCode,
      cafe: r.cafe,
      order: {
        ...r.order,
        totalAmount: Number(r.order.totalAmount),
      },
      subtotalBeforeDiscount: Number(r.subtotalBeforeDiscount),
      productDiscountAmount: Number(r.productDiscountAmount),
      deliveryDiscountAmount: Number(r.deliveryDiscountAmount),
      totalDiscountAmount: Number(r.totalDiscountAmount),
      reservedAt: r.reservedAt,
      redeemedAt: r.redeemedAt,
      releasedAt: r.releasedAt,
      reversedAt: r.reversedAt,
      releaseReason: r.releaseReason,
      reversalReason: r.reversalReason,
    }));
  }

  // =========================================================================
  // 4. CUSTOMER MARKETING CONSENT & UNSUBSCRIBE CONTROLS
  // =========================================================================

  async getUserMarketingPreferences(userId: string) {
    let pref = await prisma.userMarketingPreference.findUnique({ where: { userId } });
    if (!pref) {
      pref = await prisma.userMarketingPreference.create({
        data: {
          userId,
          emailPromotionsEnabled: false,
          campaignAnnouncementsEnabled: false,
          loyaltyOffersEnabled: false,
          unsubscribeToken: crypto.randomBytes(24).toString('hex'),
          consentSource: 'DEFAULT_OPT_OUT',
        },
      });
    }
    return pref;
  }

  async updateUserMarketingPreferences(
    userId: string,
    input: {
      emailPromotionsEnabled?: boolean;
      campaignAnnouncementsEnabled?: boolean;
      loyaltyOffersEnabled?: boolean;
      source?: string;
    }
  ) {
    const existing = await this.getUserMarketingPreferences(userId);
    const nextEmail = input.emailPromotionsEnabled ?? existing.emailPromotionsEnabled;
    const nextAnnouncements = input.campaignAnnouncementsEnabled ?? existing.campaignAnnouncementsEnabled;
    const nextLoyalty = input.loyaltyOffersEnabled ?? existing.loyaltyOffersEnabled;
    const anyEnabled = nextEmail || nextAnnouncements || nextLoyalty;

    return prisma.userMarketingPreference.update({
      where: { userId },
      data: {
        emailPromotionsEnabled: nextEmail,
        campaignAnnouncementsEnabled: nextAnnouncements,
        loyaltyOffersEnabled: nextLoyalty,
        consentedAt: anyEnabled ? new Date() : existing.consentedAt,
        unsubscribedAt: !anyEnabled ? new Date() : null,
        consentSource: input.source || 'USER_PROFILE_SETTINGS',
      },
    });
  }

  async unsubscribeByToken(token: string) {
    const pref = await prisma.userMarketingPreference.findUnique({
      where: { unsubscribeToken: token },
      include: { user: { select: { name: true, email: true } } },
    });
    if (!pref) throw new AppError('Invalid or expired unsubscribe link', 404);

    await prisma.userMarketingPreference.update({
      where: { id: pref.id },
      data: {
        emailPromotionsEnabled: false,
        campaignAnnouncementsEnabled: false,
        loyaltyOffersEnabled: false,
        unsubscribedAt: new Date(),
        consentSource: 'UNSUBSCRIBE_LINK',
      },
    });

    return {
      unsubscribed: true,
      email: pref.user.email,
      message: 'You have been unsubscribed from optional promotional marketing emails. Essential order and support receipts will still be delivered.',
    };
  }

  // =========================================================================
  // 5. SCHEDULED PROMOTION MAINTENANCE JOBS
  // =========================================================================

  async runPromotionMaintenanceJobs() {
    const now = new Date();
    let activatedCampaigns = 0;
    let expiredCampaigns = 0;
    let expiredCoupons = 0;
    let releasedStaleRedemptions = 0;

    // 1. Activate SCHEDULED campaigns whose startAt <= now and endAt > now
    const toActivate = await prisma.promotionalCampaign.findMany({
      where: {
        status: CampaignStatus.SCHEDULED,
        startAt: { lte: now },
        endAt: { gt: now },
      },
      include: {
        cafe: { include: { owner: { select: { id: true, name: true, email: true } } } },
      },
    });

    for (const c of toActivate) {
      await prisma.promotionalCampaign.update({
        where: { id: c.id },
        data: { status: CampaignStatus.ACTIVE },
      });
      activatedCampaigns++;
      if (c.cafe?.owner) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `promo-auto-activate:${c.id}`,
          userId: c.cafe.owner.id,
          email: c.cafe.owner.email,
          title: `Campaign Started: ${c.name}`,
          message: `Scheduled campaign "${c.name}" for ${c.cafe.name} is now ACTIVE.`,
          notificationType: 'PROMO_CAMPAIGN_ACTIVATED',
          link: `/owner/marketing`,
          template: EmailTemplate.PROMO_CAMPAIGN_ACTIVATED,
          payload: {
            ownerName: c.cafe.owner.name,
            cafeName: c.cafe.name,
            campaignName: c.name,
            startAtText: new Date(c.startAt).toLocaleDateString('en-PH'),
            endAtText: new Date(c.endAt).toLocaleDateString('en-PH'),
            manageUrl: `${CLIENT_BASE}/owner/marketing`,
          },
        });
      }
    }

    // 2. Expire ACTIVE or SCHEDULED campaigns past endAt
    const toExpire = await prisma.promotionalCampaign.findMany({
      where: {
        status: { in: [CampaignStatus.ACTIVE, CampaignStatus.SCHEDULED] },
        endAt: { lte: now },
      },
      include: {
        cafe: { include: { owner: { select: { id: true, name: true, email: true } } } },
      },
    });

    for (const c of toExpire) {
      await prisma.promotionalCampaign.update({
        where: { id: c.id },
        data: { status: CampaignStatus.EXPIRED },
      });
      expiredCampaigns++;
      if (c.cafe?.owner) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `promo-auto-expire:${c.id}`,
          userId: c.cafe.owner.id,
          email: c.cafe.owner.email,
          title: `Campaign Ended: ${c.name}`,
          message: `Promotional campaign "${c.name}" ended with ${c.currentRedeemedCount} verified redemptions.`,
          notificationType: 'PROMO_CAMPAIGN_EXPIRED',
          link: `/owner/marketing`,
          template: EmailTemplate.PROMO_CAMPAIGN_EXPIRED,
          payload: {
            ownerName: c.cafe.owner.name,
            cafeName: c.cafe.name,
            campaignName: c.name,
            redeemedCount: c.currentRedeemedCount,
            manageUrl: `${CLIENT_BASE}/owner/marketing`,
          },
        });
      }
    }

    // 3. Expire ACTIVE coupons past endsAt
    const expCoupons = await prisma.promotionalCoupon.updateMany({
      where: {
        status: CouponStatus.ACTIVE,
        endsAt: { lte: now },
      },
      data: { status: CouponStatus.EXPIRED },
    });
    expiredCoupons = expCoupons.count;

    // 4. Release stale RESERVED redemptions tied to CANCELLED/FAILED orders
    const staleReservations = await prisma.promotionalRedemption.findMany({
      where: {
        status: RedemptionStatus.RESERVED,
        order: {
          OR: [
            { status: CafeOrderStatus.CANCELLED },
            { paymentStatus: OrderPaymentStatus.CANCELLED },
            { paymentStatus: OrderPaymentStatus.FAILED },
          ],
        },
      },
      select: { id: true, orderId: true },
    });

    for (const r of staleReservations) {
      await prisma.$transaction(async (tx) => {
        await discountEngineService.releaseOrReverseOrderRedemptionsInTx(
          tx,
          r.orderId,
          'Maintenance job reconciled cancelled/failed order reservation',
          'CANCEL'
        );
      });
      releasedStaleRedemptions++;
    }

    return {
      activatedCampaigns,
      expiredCampaigns,
      expiredCoupons,
      releasedStaleRedemptions,
    };
  }
}

export const marketingCampaignService = new MarketingCampaignService();
