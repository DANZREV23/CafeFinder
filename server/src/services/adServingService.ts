import {
  AdAdvertiserStatus,
  AdCampaignStatus,
  AdCampaignType,
  AdCreativeFormat,
  AdCreativeStatus,
  AdEventType,
  AdModerationStatus,
  AdPaymentStatus,
  AdPlacementType,
  AdPricingModel,
  CafeStatus,
  Prisma,
  ProductStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export interface DefaultPlacementSeed {
  key: AdPlacementType;
  name: string;
  description: string;
  allowedCampaignTypes: AdCampaignType[];
  allowedCreativeFormats: AdCreativeFormat[];
  supportedPricingModels: AdPricingModel[];
  defaultPricingModel: AdPricingModel;
  maxSlotsPerPage: number;
  maxDailyDurationDays: number;
  fixedDailyRate: number;
  fixedPlacementRate: number;
  cpcRate: number;
  cpmRate: number;
  minBudget: number;
  attributionWindowDays: number;
  defaultFreqCapPerSession: number;
  sortOrder: number;
}

export const DEFAULT_AD_PLACEMENTS: DefaultPlacementSeed[] = [
  {
    key: AdPlacementType.HOMEPAGE_FEATURED,
    name: 'Homepage Featured Showcase',
    description: 'High-visibility sponsored showcase band on the CafeFinder homepage above curated discovery sections.',
    allowedCampaignTypes: [AdCampaignType.FEATURED_CAFE, AdCampaignType.HOMEPAGE_BANNER, AdCampaignType.SPONSORED_CAFE],
    allowedCreativeFormats: [AdCreativeFormat.CAFE_CARD, AdCreativeFormat.IMAGE_BANNER],
    supportedPricingModels: [AdPricingModel.FIXED_DURATION, AdPricingModel.FIXED_PLACEMENT, AdPricingModel.COST_PER_CLICK, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.FIXED_DURATION,
    maxSlotsPerPage: 3,
    maxDailyDurationDays: 30,
    fixedDailyRate: 350,
    fixedPlacementRate: 1999,
    cpcRate: 8,
    cpmRate: 65,
    minBudget: 350,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 4,
    sortOrder: 1,
  },
  {
    key: AdPlacementType.EXPLORE_SPONSORED,
    name: 'Explore Directory Sponsored Grid',
    description: 'Dedicated sponsored cafe placement strip shown above or alongside organic directory listings on /explore.',
    allowedCampaignTypes: [AdCampaignType.SPONSORED_CAFE, AdCampaignType.FEATURED_CAFE],
    allowedCreativeFormats: [AdCreativeFormat.CAFE_CARD, AdCreativeFormat.TEXT_SPONSORED_LISTING],
    supportedPricingModels: [AdPricingModel.FIXED_DURATION, AdPricingModel.COST_PER_CLICK, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.COST_PER_CLICK,
    maxSlotsPerPage: 2,
    maxDailyDurationDays: 30,
    fixedDailyRate: 240,
    fixedPlacementRate: 1499,
    cpcRate: 6,
    cpmRate: 50,
    minBudget: 250,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 5,
    sortOrder: 2,
  },
  {
    key: AdPlacementType.SEARCH_SPONSORED,
    name: 'Search Results Sponsored Slot',
    description: 'Keyword-targeted sponsored listing highlighted above organic search matches when diners search cafes.',
    allowedCampaignTypes: [AdCampaignType.SEARCH_SPONSORED_RESULT, AdCampaignType.SPONSORED_CAFE],
    allowedCreativeFormats: [AdCreativeFormat.CAFE_CARD, AdCreativeFormat.TEXT_SPONSORED_LISTING],
    supportedPricingModels: [AdPricingModel.COST_PER_CLICK, AdPricingModel.FIXED_DURATION, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.COST_PER_CLICK,
    maxSlotsPerPage: 2,
    maxDailyDurationDays: 30,
    fixedDailyRate: 260,
    fixedPlacementRate: 1599,
    cpcRate: 7,
    cpmRate: 55,
    minBudget: 250,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 5,
    sortOrder: 3,
  },
  {
    key: AdPlacementType.CATEGORY_SPONSORED,
    name: 'Category Discovery Sponsored Slot',
    description: 'Targeted sponsored placement shown when users filter by cafe amenities, vibes, or specialties.',
    allowedCampaignTypes: [AdCampaignType.CATEGORY_SPONSORED_LISTING, AdCampaignType.SPONSORED_CAFE],
    allowedCreativeFormats: [AdCreativeFormat.CAFE_CARD, AdCreativeFormat.TEXT_SPONSORED_LISTING],
    supportedPricingModels: [AdPricingModel.FIXED_DURATION, AdPricingModel.COST_PER_CLICK, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.FIXED_DURATION,
    maxSlotsPerPage: 2,
    maxDailyDurationDays: 30,
    fixedDailyRate: 200,
    fixedPlacementRate: 1199,
    cpcRate: 5.5,
    cpmRate: 45,
    minBudget: 200,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 5,
    sortOrder: 4,
  },
  {
    key: AdPlacementType.LOCATION_SPONSORED,
    name: 'Location & City Sponsored Slot',
    description: 'City and neighborhood-targeted sponsored cafe highlight for local coffee seekers.',
    allowedCampaignTypes: [AdCampaignType.LOCATION_SPONSORED_LISTING, AdCampaignType.SPONSORED_CAFE],
    allowedCreativeFormats: [AdCreativeFormat.CAFE_CARD, AdCreativeFormat.IMAGE_BANNER],
    supportedPricingModels: [AdPricingModel.FIXED_DURATION, AdPricingModel.COST_PER_CLICK, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.FIXED_DURATION,
    maxSlotsPerPage: 2,
    maxDailyDurationDays: 30,
    fixedDailyRate: 220,
    fixedPlacementRate: 1299,
    cpcRate: 6,
    cpmRate: 48,
    minBudget: 220,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 5,
    sortOrder: 5,
  },
  {
    key: AdPlacementType.PRODUCT_DISCOVERY,
    name: 'Storefront Product Discovery',
    description: 'Sponsored merchandise and bean bag spotlight inside the CafeFinder Online Store (/shop).',
    allowedCampaignTypes: [AdCampaignType.SPONSORED_PRODUCT],
    allowedCreativeFormats: [AdCreativeFormat.PRODUCT_CARD, AdCreativeFormat.IMAGE_BANNER],
    supportedPricingModels: [AdPricingModel.COST_PER_CLICK, AdPricingModel.FIXED_DURATION, AdPricingModel.COST_PER_THOUSAND_IMPRESSIONS],
    defaultPricingModel: AdPricingModel.COST_PER_CLICK,
    maxSlotsPerPage: 3,
    maxDailyDurationDays: 30,
    fixedDailyRate: 180,
    fixedPlacementRate: 999,
    cpcRate: 4.5,
    cpmRate: 40,
    minBudget: 200,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 6,
    sortOrder: 6,
  },
  {
    key: AdPlacementType.CAFE_PROFILE_PROMO,
    name: 'Cafe Profile Spotlight',
    description: 'Promotional callout banner highlighting specialty releases or sister roasteries on discovery detail pages.',
    allowedCampaignTypes: [AdCampaignType.SPONSORED_PRODUCT, AdCampaignType.SPONSORED_CAFE, AdCampaignType.HOMEPAGE_BANNER],
    allowedCreativeFormats: [AdCreativeFormat.IMAGE_BANNER, AdCreativeFormat.PRODUCT_CARD, AdCreativeFormat.TEXT_SPONSORED_LISTING],
    supportedPricingModels: [AdPricingModel.FIXED_DURATION, AdPricingModel.FIXED_PLACEMENT, AdPricingModel.COST_PER_CLICK],
    defaultPricingModel: AdPricingModel.FIXED_PLACEMENT,
    maxSlotsPerPage: 1,
    maxDailyDurationDays: 30,
    fixedDailyRate: 160,
    fixedPlacementRate: 899,
    cpcRate: 4,
    cpmRate: 35,
    minBudget: 200,
    attributionWindowDays: 7,
    defaultFreqCapPerSession: 3,
    sortOrder: 7,
  },
];

let placementsSeededOnce = false;

export class AdServingService {
  async ensureDefaultPlacements(force = false) {
    if (placementsSeededOnce && !force) return;
    for (const seed of DEFAULT_AD_PLACEMENTS) {
      await prisma.advertisingPlacement.upsert({
        where: { key: seed.key },
        update: {},
        create: {
          key: seed.key,
          name: seed.name,
          description: seed.description,
          allowedCampaignTypes: seed.allowedCampaignTypes,
          allowedCreativeFormats: seed.allowedCreativeFormats,
          supportedPricingModels: seed.supportedPricingModels,
          defaultPricingModel: seed.defaultPricingModel,
          maxSlotsPerPage: seed.maxSlotsPerPage,
          maxDailyDurationDays: seed.maxDailyDurationDays,
          fixedDailyRate: new Prisma.Decimal(seed.fixedDailyRate.toFixed(2)),
          fixedPlacementRate: new Prisma.Decimal(seed.fixedPlacementRate.toFixed(2)),
          cpcRate: new Prisma.Decimal(seed.cpcRate.toFixed(2)),
          cpmRate: new Prisma.Decimal(seed.cpmRate.toFixed(2)),
          minBudget: new Prisma.Decimal(seed.minBudget.toFixed(2)),
          currency: 'PHP',
          attributionWindowDays: seed.attributionWindowDays,
          defaultFreqCapPerSession: seed.defaultFreqCapPerSession,
          isActive: true,
          sortOrder: seed.sortOrder,
        },
      });
    }
    placementsSeededOnce = true;
  }

  async getPublicPlacements() {
    await this.ensureDefaultPlacements();
    const placements = await prisma.advertisingPlacement.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
    });

    return placements.map((p) => ({
      id: p.id,
      key: p.key,
      name: p.name,
      description: p.description,
      allowedCampaignTypes: p.allowedCampaignTypes,
      allowedCreativeFormats: p.allowedCreativeFormats,
      supportedPricingModels: p.supportedPricingModels,
      defaultPricingModel: p.defaultPricingModel,
      maxSlotsPerPage: p.maxSlotsPerPage,
      maxDailyDurationDays: p.maxDailyDurationDays,
      fixedDailyRate: Number(p.fixedDailyRate),
      fixedPlacementRate: Number(p.fixedPlacementRate),
      cpcRate: Number(p.cpcRate),
      cpmRate: Number(p.cpmRate),
      minBudget: Number(p.minBudget),
      currency: p.currency,
      attributionWindowDays: p.attributionWindowDays,
      defaultFreqCapPerSession: p.defaultFreqCapPerSession,
      isActive: p.isActive,
    }));
  }

  /**
   * Authoritative ad serving engine.
   * Strict checks:
   * 1. Placement exists and is active.
   * 2. Campaign is ACTIVE, moderation APPROVED, and PAID (or explicitly audited adminCompApproved).
   * 3. Within startAt..endAt window.
   * 4. Linked cafe is PUBLISHED and advertiser account is NOT suspended.
   * 5. Linked product (if productId present) is PUBLISHED.
   * 6. Has remaining budget (`spentAmount < budgetAmount`) and within daily spend limit.
   * 7. Respects per-session frequency caps and maxSlotsPerPage.
   * 8. Preserves organic discovery: returns clean sponsored DTOs separately from organic lists.
   * 9. Fair rotation across eligible campaigns (never pure highest-spend monopoly).
   * 10. NEVER increments impression counts during /serve (impressions only count on real DOM visibility!).
   */
  async serveAds(params: {
    placementKey: AdPlacementType;
    city?: string;
    category?: string;
    query?: string;
    cafeId?: string;
    excludeCafeIds?: string[];
    sessionKey?: string;
    limit?: number;
  }) {
    await this.ensureDefaultPlacements();
    const placement = await prisma.advertisingPlacement.findUnique({
      where: { key: params.placementKey },
    });

    if (!placement || !placement.isActive) {
      return {
        placementKey: params.placementKey,
        maxSlots: 0,
        ads: [],
      };
    }

    const now = new Date();
    const requestedLimit = Math.max(1, Math.min(params.limit ?? placement.maxSlotsPerPage, placement.maxSlotsPerPage, 6));

    const candidates = await prisma.advertisingCampaign.findMany({
      where: {
        placementId: placement.id,
        status: AdCampaignStatus.ACTIVE,
        moderationStatus: AdModerationStatus.APPROVED,
        OR: [
          { paymentStatus: AdPaymentStatus.PAID },
          { adminCompApproved: true },
        ],
        startAt: { lte: now },
        endAt: { gt: now },
        cafe: {
          status: CafeStatus.PUBLISHED,
          OR: [
            { advertiserSettings: null },
            { advertiserSettings: { status: AdAdvertiserStatus.ACTIVE } },
          ],
        },
        creatives: {
          some: {
            isActive: true,
            status: AdCreativeStatus.APPROVED,
          },
        },
      },
      include: {
        cafe: {
          select: {
            id: true,
            name: true,
            slug: true,
            shortDescription: true,
            city: true,
            state: true,
            ratingAverage: true,
            reviewCount: true,
            verified: true,
            priceRange: true,
            isOpen247: true,
            photos: { where: { isCover: true }, take: 1, select: { url: true, thumbnailUrl: true } },
            advertiserSettings: {
              select: { status: true, dailySpendLimitCap: true },
            },
          },
        },
        product: {
          select: {
            id: true,
            name: true,
            slug: true,
            price: true,
            compareAtPrice: true,
            currency: true,
            status: true,
            stockQuantity: true,
            coverImageUrl: true,
            images: { where: { isCover: true }, take: 1, select: { url: true } },
          },
        },
        creatives: {
          where: { isActive: true, status: AdCreativeStatus.APPROVED },
          orderBy: { updatedAt: 'desc' },
        },
      },
    });

    if (candidates.length === 0) {
      return {
        placementKey: placement.key,
        maxSlots: placement.maxSlotsPerPage,
        ads: [],
      };
    }

    // Check daily spend & session frequency caps cleanly
    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const candidateIds = candidates.map((c) => c.id);
    const todaySpendRows = await prisma.advertisingEvent.groupBy({
      by: ['campaignId'],
      where: {
        campaignId: { in: candidateIds },
        createdAt: { gte: startOfToday },
        isValid: true,
      },
      _sum: { chargedAmount: true },
    });
    const todaySpendMap = new Map<string, Decimal>();
    for (const row of todaySpendRows) {
      todaySpendMap.set(row.campaignId, new Decimal((row._sum.chargedAmount ?? 0).toString()));
    }

    let sessionImpressionsMap = new Map<string, number>();
    if (params.sessionKey) {
      const sixHoursAgo = new Date(Date.now() - 6 * 60 * 60 * 1000);
      const freqRows = await prisma.advertisingEvent.groupBy({
        by: ['campaignId'],
        where: {
          campaignId: { in: candidateIds },
          sessionKey: params.sessionKey,
          eventType: AdEventType.IMPRESSION,
          isValid: true,
          createdAt: { gte: sixHoursAgo },
        },
        _count: { _all: true },
      });
      for (const row of freqRows) {
        sessionImpressionsMap.set(row.campaignId, row._count._all);
      }
    }

    const qCity = params.city?.trim().toLowerCase();
    const qCat = params.category?.trim().toLowerCase();
    const qSearch = params.query?.trim().toLowerCase();
    const excludeSet = new Set(params.excludeCafeIds || []);

    const eligible = candidates.filter((c) => {
      // Budget remaining check
      const budget = new Decimal(c.budgetAmount.toString());
      const spent = new Decimal(c.spentAmount.toString());
      if (spent.greaterThanOrEqualTo(budget)) return false;

      // Daily cap check
      const todaySpent = todaySpendMap.get(c.id) || new Decimal(0);
      if (c.dailyBudgetCap && todaySpent.greaterThanOrEqualTo(c.dailyBudgetCap.toString())) {
        return false;
      }
      if (
        c.cafe.advertiserSettings?.dailySpendLimitCap &&
        todaySpent.greaterThanOrEqualTo(c.cafe.advertiserSettings.dailySpendLimitCap.toString())
      ) {
        return false;
      }

      // Product check for product-linked ads
      if (c.campaignType === AdCampaignType.SPONSORED_PRODUCT || c.productId) {
        if (!c.product || c.product.status !== ProductStatus.PUBLISHED || c.product.stockQuantity <= 0) {
          return false;
        }
      }

      // Cafe context filters
      if (params.placementKey === AdPlacementType.CAFE_PROFILE_PROMO && params.cafeId) {
        // On a specific cafe profile, allow ads targeted at that cafe OR general promos not excluding it
        // Prefer same cafe's promo first, handled in scoring
      } else if (excludeSet.has(c.cafeId)) {
        return false;
      }

      // Session frequency cap check
      const freqCap = Math.max(1, c.frequencyCapPerSession || placement.defaultFreqCapPerSession || 4);
      const seenInSession = sessionImpressionsMap.get(c.id) || 0;
      if (seenInSession >= freqCap) return false;

      // Targeting matching
      if (qCity && c.targetCities.length > 0) {
        const matchedCity = c.targetCities.some((tc) => tc.toLowerCase() === qCity || qCity.includes(tc.toLowerCase()));
        if (!matchedCity) return false;
      }
      if (qCat && c.targetCategories.length > 0) {
        const matchedCat = c.targetCategories.some((tc) => tc.toLowerCase() === qCat || qCat.includes(tc.toLowerCase()));
        if (!matchedCat) return false;
      }
      if (qSearch && c.targetKeywords.length > 0) {
        const matchedKw = c.targetKeywords.some(
          (kw) => qSearch.includes(kw.toLowerCase()) || kw.toLowerCase().includes(qSearch)
        );
        if (!matchedKw) return false;
      }

      return c.creatives.length > 0;
    });

    if (eligible.length === 0) {
      return {
        placementKey: placement.key,
        maxSlots: placement.maxSlotsPerPage,
        ads: [],
      };
    }

    // Fair rotation scoring:
    // Combines contextual relevance + bounded priority boost + least-recently-served bonus
    // so multiple paying advertisers get fair delivery without one advertiser hogging every request.
    const scored = eligible.map((c) => {
      let score = 0;
      if (params.cafeId && c.cafeId === params.cafeId) score += 40;
      if (qCity && c.targetCities.some((tc) => tc.toLowerCase() === qCity)) score += 20;
      if (qCity && c.cafe.city.toLowerCase() === qCity) score += 10;
      if (qCat && c.targetCategories.some((tc) => tc.toLowerCase() === qCat)) score += 20;
      if (qSearch && c.targetKeywords.some((kw) => qSearch.includes(kw.toLowerCase()))) score += 25;

      // Priority clamped 0..10 -> modest boost (max +20)
      const clampedPriority = Math.max(0, Math.min(10, c.priority || 0));
      score += clampedPriority * 2;

      // Least-recently-served fairness factor (older or null lastServedAt scores higher)
      const lastServedMs = c.lastServedAt ? c.lastServedAt.getTime() : 0;
      // Normalize recency penalty in seconds since epoch (tie breaker ensures round-robin rotation!)
      return { campaign: c, score, lastServedMs, impressions: c.impressionCount };
    });

    scored.sort((a, b) => {
      // Exact score bucket comparison -> if within 10 points, rotate by oldest lastServedAt then lowest impressions
      if (Math.abs(b.score - a.score) > 10) return b.score - a.score;
      if (a.lastServedMs !== b.lastServedMs) return a.lastServedMs - b.lastServedMs;
      return a.impressions - b.impressions;
    });

    // Enforce max 1 slot per cafe per response to keep placements diverse
    const selected: typeof eligible = [];
    const selectedCafes = new Set<string>();
    for (const item of scored) {
      if (selected.length >= requestedLimit) break;
      if (selectedCafes.has(item.campaign.cafeId) && scored.length > requestedLimit) continue;
      selected.push(item.campaign);
      selectedCafes.add(item.campaign.cafeId);
    }

    // Update lastServedAt asynchronously/safely so next request rotates fairly
    const selectedIds = selected.map((s) => s.id);
    if (selectedIds.length > 0) {
      await prisma.advertisingCampaign.updateMany({
        where: { id: { in: selectedIds } },
        data: { lastServedAt: now },
      });
    }

    // Return clean, public-safe sponsored ad DTOs (zero advertiser PII or billing financials)
    const ads = selected.map((c) => {
      const creative = c.creatives[0];
      const coverPhoto = c.cafe.photos?.[0]?.url || c.cafe.photos?.[0]?.thumbnailUrl || null;
      const productImage = c.product?.coverImageUrl || c.product?.images?.[0]?.url || null;

      return {
        isSponsored: true as const,
        sponsoredLabel: creative.badgeText || 'Sponsored',
        campaignId: c.id,
        creativeId: creative.id,
        placementId: placement.id,
        placementType: placement.key,
        campaignType: c.campaignType,
        format: creative.format,
        headline: creative.headline,
        subheadline: creative.subheadline,
        bodyText: creative.bodyText,
        ctaText: creative.ctaText,
        imageUrl: creative.imageUrl || productImage || coverPhoto,
        mobileImageUrl: creative.mobileImageUrl || creative.imageUrl || productImage || coverPhoto,
        altText: creative.altText || creative.headline,
        destinationUrl: creative.destinationUrl,
        cafe: {
          id: c.cafe.id,
          name: c.cafe.name,
          slug: c.cafe.slug,
          city: c.cafe.city,
          state: c.cafe.state,
          ratingAverage: Number(c.cafe.ratingAverage),
          reviewCount: c.cafe.reviewCount,
          verified: c.cafe.verified,
          priceRange: c.cafe.priceRange,
          isOpen247: c.cafe.isOpen247,
          coverImageUrl: coverPhoto,
        },
        product: c.product
          ? {
              id: c.product.id,
              name: c.product.name,
              slug: c.product.slug,
              price: Number(c.product.price),
              compareAtPrice: c.product.compareAtPrice ? Number(c.product.compareAtPrice) : null,
              currency: c.product.currency,
              coverImageUrl: productImage,
            }
          : null,
      };
    });

    return {
      placementKey: placement.key,
      maxSlots: placement.maxSlotsPerPage,
      ads,
    };
  }
}

export const adServingService = new AdServingService();
