import {
  CafeOrderStatus,
  CampaignScope,
  CampaignStatus,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  LoyaltyAccountStatus,
  MarketingEventType,
  OrderPaymentStatus,
  Prisma,
  RedemptionStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

export interface DiscountCartItemInput {
  productId: string;
  variantId?: string | null;
  categoryId?: string | null;
  productName: string;
  unitPrice: Decimal;
  quantity: number;
}

export interface CalculatedItemDiscount {
  productId: string;
  variantId: string | null;
  quantity: number;
  originalUnitPrice: Decimal;
  discountAmount: Decimal;
  lineTotalAfterDiscount: Decimal;
}

export interface DiscountCalculationResult {
  valid: boolean;
  reason?: string;
  campaign?: {
    id: string;
    name: string;
    slug: string;
    scope: CampaignScope;
    campaignType: string;
    discountValueType: DiscountValueType;
    badgeText: string | null;
    allowStackWithFreeDelivery: boolean;
    allowStackWithLoyalty: boolean;
    allowStackWithGiftCard: boolean;
    allowStackWithBundles: boolean;
  };
  coupon?: {
    id: string;
    code: string;
    normalizedCode: string;
  } | null;
  eligibleProductIds: string[];
  subtotalBeforeDiscount: Decimal;
  shippingFeeBeforeDiscount: Decimal;
  productDiscountAmount: Decimal;
  deliveryDiscountAmount: Decimal;
  totalDiscountAmount: Decimal;
  totalPayable: Decimal;
  itemDiscounts: CalculatedItemDiscount[];
  compatibilityNotes: string[];
  snapshotJson: any;
}

export function normalizeCouponCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function roundMoney(d: Decimal): Decimal {
  return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export class DiscountEngineService {
  async getOrCreatePlatformPolicy(txOrPrisma: Prisma.TransactionClient | typeof prisma = prisma) {
    let policy = await txOrPrisma.platformPromotionPolicy.findUnique({
      where: { id: 'default' },
    });
    if (!policy) {
      policy = await txOrPrisma.platformPromotionPolicy.create({
        data: {
          id: 'default',
          maxCouponsPerOrder: 1,
          allowPlatformWithCafeStacking: false,
          allowFreeDeliveryStacking: true,
          allowLoyaltyWithPromotions: true,
          allowGiftCardWithPromotions: true,
          allowBundlesWithCoupons: false,
          marketingConsentRequired: true,
          maxMarketingEmailsPerWeek: 2,
        },
      });
    }
    return policy;
  }

  /**
   * Authoritatively evaluates a couponCode and/or campaignId against real server cart/product prices.
   * Safe for both read-only checkout quotes (with analytics logging if requested) and atomic reservation inside checkoutOrder.
   */
  async evaluatePromotion(
    db: Prisma.TransactionClient | typeof prisma,
    params: {
      cafeId: string;
      userId: string;
      items: DiscountCartItemInput[];
      subtotal: Decimal;
      shippingFee: Decimal;
      fulfillmentMethod: string;
      couponCode?: string | null;
      campaignId?: string | null;
      isUsingGiftCard?: boolean;
      hasLoyaltyReward?: boolean;
      logAttemptEvent?: boolean;
    }
  ): Promise<DiscountCalculationResult> {
    const subtotalBefore = roundMoney(params.subtotal);
    const shippingBefore = roundMoney(params.shippingFee);
    const zeroResult = (reason: string): DiscountCalculationResult => ({
      valid: false,
      reason,
      eligibleProductIds: [],
      subtotalBeforeDiscount: subtotalBefore,
      shippingFeeBeforeDiscount: shippingBefore,
      productDiscountAmount: new Decimal(0),
      deliveryDiscountAmount: new Decimal(0),
      totalDiscountAmount: new Decimal(0),
      totalPayable: roundMoney(subtotalBefore.plus(shippingBefore)),
      itemDiscounts: params.items.map((it) => ({
        productId: it.productId,
        variantId: it.variantId || null,
        quantity: it.quantity,
        originalUnitPrice: roundMoney(it.unitPrice),
        discountAmount: new Decimal(0),
        lineTotalAfterDiscount: roundMoney(it.unitPrice.times(it.quantity)),
      })),
      compatibilityNotes: [],
      snapshotJson: null,
    });

    const rawCode = params.couponCode ? normalizeCouponCode(params.couponCode) : null;
    if (!rawCode && !params.campaignId) {
      return zeroResult('No coupon code or promotional campaign specified');
    }

    const now = new Date();
    const policy = await this.getOrCreatePlatformPolicy(db);

    let couponRecord: any = null;
    let campaignRecord: any = null;

    if (rawCode) {
      couponRecord = await db.promotionalCoupon.findUnique({
        where: { normalizedCode: rawCode },
        include: {
          campaign: {
            include: {
              eligibleProducts: { select: { productId: true } },
              eligibleCategories: { select: { categoryId: true } },
              eligibleBranches: { where: { isEligible: true }, select: { cafeId: true } },
              organization: { select: { id: true, status: true } },
            },
          },
        },
      });
      if (!couponRecord) {
        if (params.logAttemptEvent) {
          await this.safeLogAnalytics(db, {
            cafeId: params.cafeId,
            userId: params.userId,
            eventType: MarketingEventType.COUPON_ATTEMPT_FAILED,
            normalizedCode: rawCode,
            metadataJson: { reason: 'Coupon code not found' },
          });
        }
        return zeroResult(`Coupon code "${rawCode}" does not exist or is invalid`);
      }
      campaignRecord = couponRecord.campaign;
    } else if (params.campaignId) {
      campaignRecord = await db.promotionalCampaign.findUnique({
        where: { id: params.campaignId },
        include: {
          eligibleProducts: { select: { productId: true } },
          eligibleCategories: { select: { categoryId: true } },
          eligibleBranches: { where: { isEligible: true }, select: { cafeId: true } },
          organization: { select: { id: true, status: true } },
        },
      });
      if (!campaignRecord) {
        return zeroResult('Selected promotional campaign was not found');
      }
    }

    const logFail = async (reason: string) => {
      if (params.logAttemptEvent) {
        await this.safeLogAnalytics(db, {
          campaignId: campaignRecord?.id,
          couponId: couponRecord?.id,
          cafeId: params.cafeId,
          userId: params.userId,
          eventType: MarketingEventType.COUPON_ATTEMPT_FAILED,
          normalizedCode: rawCode || undefined,
          metadataJson: { reason },
        });
      }
      return zeroResult(reason);
    };

    // 1. Verify Cafe Scope & Organization Branch Eligibility
    if (campaignRecord.scope === CampaignScope.CAFE) {
      if (!campaignRecord.cafeId || campaignRecord.cafeId !== params.cafeId) {
        return logFail('This promotion does not apply to this cafe');
      }
    } else if (campaignRecord.scope === CampaignScope.ORGANIZATION) {
      if (!campaignRecord.organizationId || campaignRecord.organization?.status !== 'ACTIVE') {
        return logFail('This organization promotion is currently inactive or suspended');
      }
      const eligibleBranchSet = new Set<string>(
        (campaignRecord.eligibleBranches || []).map((b: any) => b.cafeId)
      );
      if (!eligibleBranchSet.has(params.cafeId)) {
        return logFail('This organization promotion does not apply to this branch');
      }
    }
    if (couponRecord?.cafeId && couponRecord.cafeId !== params.cafeId) {
      return logFail('This coupon code belongs to a different cafe');
    }

    // 2. Verify Campaign & Coupon Status & Schedule
    const tz = campaignRecord.timezone || 'Asia/Manila';
    if (campaignRecord.status !== CampaignStatus.ACTIVE) {
      if (campaignRecord.status === CampaignStatus.SCHEDULED) {
        return logFail(
          `This promotion has not started yet (scheduled for ${this.formatScheduleTime(campaignRecord.startAt, tz)})`
        );
      }
      if (campaignRecord.status === CampaignStatus.PAUSED) {
        return logFail('This promotion is currently paused');
      }
      return logFail('This promotion is no longer active');
    }
    if (now < new Date(campaignRecord.startAt)) {
      return logFail(
        `This promotion has not started yet (starts ${this.formatScheduleTime(campaignRecord.startAt, tz)})`
      );
    }
    if (now > new Date(campaignRecord.endAt)) {
      return logFail('This promotional campaign has expired');
    }

    if (couponRecord) {
      if (couponRecord.status !== CouponStatus.ACTIVE) {
        return logFail(`Coupon "${couponRecord.code}" is ${couponRecord.status.toLowerCase()}`);
      }
      if (couponRecord.startsAt && now < new Date(couponRecord.startsAt)) {
        return logFail(
          `Coupon "${couponRecord.code}" is not active yet (starts ${this.formatScheduleTime(couponRecord.startsAt, tz)})`
        );
      }
      if (couponRecord.endsAt && now > new Date(couponRecord.endsAt)) {
        return logFail(`Coupon "${couponRecord.code}" has expired`);
      }
    }

    // 3. Enforce Stacking & Payment Method Policies
    const compatibilityNotes: string[] = [];
    const effectiveAllowGiftCard =
      (couponRecord?.allowStackWithGiftCard ?? campaignRecord.allowStackWithGiftCard) &&
      policy.allowGiftCardWithPromotions;
    const effectiveAllowLoyalty =
      (couponRecord?.allowStackWithLoyalty ?? campaignRecord.allowStackWithLoyalty) &&
      policy.allowLoyaltyWithPromotions;
    const effectiveAllowFreeDelivery =
      (couponRecord?.allowStackWithFreeDelivery ?? campaignRecord.allowStackWithFreeDelivery) &&
      policy.allowFreeDeliveryStacking;

    if (params.isUsingGiftCard && !effectiveAllowGiftCard) {
      return logFail('This promotion cannot be combined with Gift Card payments');
    }
    if (params.hasLoyaltyReward && !effectiveAllowLoyalty) {
      return logFail('This promotion cannot be combined with a loyalty reward');
    }

    if (effectiveAllowGiftCard) {
      compatibilityNotes.push('Compatible with Gift Card balance payments');
    } else {
      compatibilityNotes.push('Cannot be combined with Gift Card payment');
    }
    if (effectiveAllowLoyalty) {
      compatibilityNotes.push('Eligible to earn standard loyalty points on paid balance');
    } else {
      compatibilityNotes.push('Cannot stack with loyalty reward redemptions');
    }

    // 4. Customer Eligibility Checks
    if (campaignRecord.customerEligibility === CustomerEligibilityType.NEW_CUSTOMERS) {
      const priorOrdersCount = await db.cafeOrder.count({
        where: {
          userId: params.userId,
          ...(campaignRecord.scope === CampaignScope.CAFE ? { cafeId: params.cafeId } : {}),
          status: { notIn: [CafeOrderStatus.CANCELLED] },
          paymentStatus: { notIn: [OrderPaymentStatus.FAILED, OrderPaymentStatus.CANCELLED] },
        },
      });
      if (priorOrdersCount > 0) {
        return logFail('This promotion is exclusively for first-time customers');
      }
    } else if (campaignRecord.customerEligibility === CustomerEligibilityType.LOYALTY_MEMBERS) {
      const loyaltyAccount = await db.cafeLoyaltyAccount.findFirst({
        where: {
          userId: params.userId,
          status: LoyaltyAccountStatus.ACTIVE,
          ...(campaignRecord.scope === CampaignScope.CAFE
            ? { program: { cafeId: params.cafeId } }
            : {}),
        },
      });
      if (!loyaltyAccount) {
        return logFail('Join this cafe’s Loyalty Program first to unlock this promotion');
      }
    }

    // 5. Usage Limits (Campaign & Coupon Total and Per-Customer)
    if (campaignRecord.usageLimitTotal !== null && campaignRecord.usageLimitTotal !== undefined) {
      const usedOrReserved = campaignRecord.currentReservedCount + campaignRecord.currentRedeemedCount;
      if (usedOrReserved >= campaignRecord.usageLimitTotal) {
        return logFail('This promotional campaign has reached its maximum total redemption limit');
      }
    }
    if (campaignRecord.usageLimitPerCustomer !== null && campaignRecord.usageLimitPerCustomer !== undefined) {
      const customerUsed = await db.promotionalRedemption.count({
        where: {
          campaignId: campaignRecord.id,
          userId: params.userId,
          status: { in: [RedemptionStatus.RESERVED, RedemptionStatus.REDEEMED] },
        },
      });
      if (customerUsed >= campaignRecord.usageLimitPerCustomer) {
        return logFail('You have reached the per-customer redemption limit for this promotion');
      }
    }

    if (couponRecord) {
      if (couponRecord.usageLimitTotal !== null && couponRecord.usageLimitTotal !== undefined) {
        const couponUsedOrReserved = couponRecord.currentReservedCount + couponRecord.currentRedeemedCount;
        if (couponUsedOrReserved >= couponRecord.usageLimitTotal) {
          return logFail(`Coupon "${couponRecord.code}" has reached its usage limit`);
        }
      }
      if (couponRecord.usageLimitPerCustomer !== null && couponRecord.usageLimitPerCustomer !== undefined) {
        const couponCustomerUsed = await db.promotionalRedemption.count({
          where: {
            couponId: couponRecord.id,
            userId: params.userId,
            status: { in: [RedemptionStatus.RESERVED, RedemptionStatus.REDEEMED] },
          },
        });
        if (couponCustomerUsed >= couponRecord.usageLimitPerCustomer) {
          return logFail(`You have already used coupon "${couponRecord.code}" the maximum allowed times`);
        }
      }
    }

    // 6. Determine Eligible Items in Cart
    const campProductSet = new Set<string>(
      (campaignRecord.eligibleProducts || []).map((p: any) => p.productId)
    );
    const campCategorySet = new Set<string>(
      (campaignRecord.eligibleCategories || []).map((c: any) => c.categoryId)
    );
    const couponProductSet = new Set<string>(couponRecord?.eligibleProductIds || []);
    const couponCategorySet = new Set<string>(couponRecord?.eligibleCategoryIds || []);

    const isItemEligible = (item: DiscountCartItemInput): boolean => {
      if (!campaignRecord.appliesToAllProducts) {
        const prodMatch = campProductSet.has(item.productId);
        const catMatch = Boolean(item.categoryId && campCategorySet.has(item.categoryId));
        if (!prodMatch && !catMatch) return false;
      }
      if (couponRecord && !couponRecord.appliesToAllCampaignProducts) {
        const prodMatch = couponProductSet.has(item.productId);
        const catMatch = Boolean(item.categoryId && couponCategorySet.has(item.categoryId));
        if (!prodMatch && !catMatch) return false;
      }
      return true;
    };

    const eligibleItems = params.items.filter(isItemEligible);
    const eligibleSubtotal = roundMoney(
      eligibleItems.reduce((sum, it) => sum.plus(it.unitPrice.times(it.quantity)), new Decimal(0))
    );
    const eligibleProductIds = Array.from(new Set(eligibleItems.map((i) => i.productId)));

    // Resolve effective rule (coupon override vs campaign default)
    const effectiveType: DiscountValueType =
      couponRecord?.discountValueType || campaignRecord.discountValueType;
    const effectiveValue = new Decimal(
      (couponRecord?.discountValue ?? campaignRecord.discountValue ?? 0).toString()
    );
    const effectiveMaxCap =
      couponRecord?.maxDiscountAmount !== null && couponRecord?.maxDiscountAmount !== undefined
        ? new Decimal(couponRecord.maxDiscountAmount.toString())
        : campaignRecord.maxDiscountAmount !== null && campaignRecord.maxDiscountAmount !== undefined
        ? new Decimal(campaignRecord.maxDiscountAmount.toString())
        : null;
    const effectiveMinOrder =
      couponRecord?.minOrderAmount !== null && couponRecord?.minOrderAmount !== undefined
        ? new Decimal(couponRecord.minOrderAmount.toString())
        : campaignRecord.minOrderAmount !== null && campaignRecord.minOrderAmount !== undefined
        ? new Decimal(campaignRecord.minOrderAmount.toString())
        : null;

    if (effectiveType !== DiscountValueType.FREE_DELIVERY && eligibleItems.length === 0) {
      return logFail('None of the items in your cart are eligible for this promotion');
    }

    // 7. Minimum Spend Check
    const spendBasis =
      effectiveType === DiscountValueType.FREE_DELIVERY ? subtotalBefore : eligibleSubtotal;
    if (effectiveMinOrder && spendBasis.lessThan(effectiveMinOrder)) {
      return logFail(
        `Minimum eligible order amount of ₱${effectiveMinOrder.toFixed(2)} is required (currently ₱${spendBasis.toFixed(2)})`
      );
    }

    // 8. Authoritative Discount Calculation (Decimal, deterministic sequence)
    let productDiscountAmount = new Decimal(0);
    let deliveryDiscountAmount = new Decimal(0);
    const perItemDiscountMap = new Map<string, Decimal>();
    const itemKey = (it: DiscountCartItemInput) => `${it.productId}::${it.variantId || ''}`;

    if (effectiveType === DiscountValueType.PERCENTAGE) {
      if (effectiveValue.lessThanOrEqualTo(0) || effectiveValue.greaterThan(100)) {
        return logFail('Invalid percentage discount configuration');
      }
      let rawDisc = roundMoney(eligibleSubtotal.times(effectiveValue).dividedBy(100));
      if (effectiveMaxCap && rawDisc.greaterThan(effectiveMaxCap)) {
        rawDisc = roundMoney(effectiveMaxCap);
      }
      if (rawDisc.greaterThan(eligibleSubtotal)) {
        rawDisc = eligibleSubtotal;
      }
      productDiscountAmount = rawDisc;
      this.allocateDiscountProportionally(eligibleItems, eligibleSubtotal, productDiscountAmount, perItemDiscountMap);
    } else if (effectiveType === DiscountValueType.FIXED_AMOUNT) {
      if (effectiveValue.lessThanOrEqualTo(0)) {
        return logFail('Invalid fixed discount configuration');
      }
      let rawDisc = roundMoney(effectiveValue);
      if (effectiveMaxCap && rawDisc.greaterThan(effectiveMaxCap)) {
        rawDisc = roundMoney(effectiveMaxCap);
      }
      if (rawDisc.greaterThan(eligibleSubtotal)) {
        rawDisc = eligibleSubtotal;
      }
      productDiscountAmount = rawDisc;
      this.allocateDiscountProportionally(eligibleItems, eligibleSubtotal, productDiscountAmount, perItemDiscountMap);
    } else if (effectiveType === DiscountValueType.FREE_DELIVERY) {
      if (params.fulfillmentMethod === 'CAFE_PICKUP') {
        return logFail('Free delivery coupon only applies to Local Delivery or Shipping orders');
      }
      if (shippingBefore.lessThanOrEqualTo(0)) {
        return logFail('Delivery / shipping fee is already free on this order');
      }
      let delivDisc = shippingBefore;
      if (effectiveMaxCap && delivDisc.greaterThan(effectiveMaxCap)) {
        delivDisc = roundMoney(effectiveMaxCap);
      }
      deliveryDiscountAmount = roundMoney(Decimal.min(delivDisc, shippingBefore));
    } else if (effectiveType === DiscountValueType.BUY_X_GET_Y) {
      const buyQty = Math.max(1, campaignRecord.buyQuantity || 1);
      const getQty = Math.max(1, campaignRecord.getQuantity || 1);
      const getPct = new Decimal((campaignRecord.getDiscountPercent ?? 100).toString());
      const expandedUnits: Array<{ key: string; price: Decimal }> = [];
      for (const it of eligibleItems) {
        const key = itemKey(it);
        for (let q = 0; q < it.quantity; q++) {
          expandedUnits.push({ key, price: it.unitPrice });
        }
      }
      const groupSize = buyQty + getQty;
      const numGroups = Math.floor(expandedUnits.length / groupSize);
      if (numGroups < 1) {
        return logFail(`Add at least ${groupSize} eligible item(s) to qualify for Buy ${buyQty} Get ${getQty}`);
      }
      // Sort ascending by unit price so standard retail cheapest items receive the Buy X Get Y discount
      expandedUnits.sort((a, b) => a.price.comparedTo(b.price));
      const freeUnitsCount = numGroups * getQty;
      let totalBogo = new Decimal(0);
      for (let i = 0; i < freeUnitsCount; i++) {
        const unit = expandedUnits[i];
        const disc = roundMoney(unit.price.times(getPct).dividedBy(100));
        totalBogo = totalBogo.plus(disc);
        perItemDiscountMap.set(unit.key, (perItemDiscountMap.get(unit.key) || new Decimal(0)).plus(disc));
      }
      if (effectiveMaxCap && totalBogo.greaterThan(effectiveMaxCap)) {
        totalBogo = roundMoney(effectiveMaxCap);
        perItemDiscountMap.clear();
        this.allocateDiscountProportionally(eligibleItems, eligibleSubtotal, totalBogo, perItemDiscountMap);
      }
      productDiscountAmount = roundMoney(Decimal.min(totalBogo, eligibleSubtotal));
    } else if (
      effectiveType === DiscountValueType.BUNDLE_FIXED_PRICE ||
      effectiveType === DiscountValueType.BUNDLE_PERCENTAGE
    ) {
      const requiredIds: string[] =
        campaignRecord.bundleRequiredProductIds?.length > 0
          ? campaignRecord.bundleRequiredProductIds
          : eligibleProductIds;
      if (requiredIds.length === 0) {
        return logFail('This bundle promotion has no configured products');
      }

      // Verify every required product is present in cart
      const qtyByProduct = new Map<string, number>();
      const lowestPriceByProduct = new Map<string, Decimal>();
      const bundleItems: DiscountCartItemInput[] = [];
      for (const it of params.items) {
        if (requiredIds.includes(it.productId)) {
          bundleItems.push(it);
          qtyByProduct.set(it.productId, (qtyByProduct.get(it.productId) || 0) + it.quantity);
          const curMin = lowestPriceByProduct.get(it.productId);
          if (!curMin || it.unitPrice.lessThan(curMin)) {
            lowestPriceByProduct.set(it.productId, it.unitPrice);
          }
        }
      }

      let bundleCount = Infinity;
      for (const reqId of requiredIds) {
        const q = qtyByProduct.get(reqId) || 0;
        if (q < 1) bundleCount = 0;
        else bundleCount = Math.min(bundleCount, q);
      }
      if (bundleCount < 1 || !isFinite(bundleCount)) {
        return logFail('Add all required products in this bundle to your cart to qualify');
      }

      let singleBundleSum = new Decimal(0);
      for (const reqId of requiredIds) {
        singleBundleSum = singleBundleSum.plus(lowestPriceByProduct.get(reqId) || new Decimal(0));
      }
      const totalBundleNormal = roundMoney(singleBundleSum.times(bundleCount));

      let bundleDiscount = new Decimal(0);
      if (effectiveType === DiscountValueType.BUNDLE_FIXED_PRICE && campaignRecord.bundlePrice !== null) {
        const targetBundleTotal = roundMoney(new Decimal(campaignRecord.bundlePrice.toString()).times(bundleCount));
        if (totalBundleNormal.greaterThan(targetBundleTotal)) {
          bundleDiscount = totalBundleNormal.minus(targetBundleTotal);
        }
      } else {
        bundleDiscount = roundMoney(totalBundleNormal.times(effectiveValue).dividedBy(100));
      }
      if (effectiveMaxCap && bundleDiscount.greaterThan(effectiveMaxCap)) {
        bundleDiscount = roundMoney(effectiveMaxCap);
      }
      productDiscountAmount = roundMoney(Decimal.min(bundleDiscount, eligibleSubtotal));
      this.allocateDiscountProportionally(bundleItems, totalBundleNormal, productDiscountAmount, perItemDiscountMap);
    }

    // Optional Free Delivery stacking flag when campaign explicitly allows free delivery combo
    if (
      effectiveType !== DiscountValueType.FREE_DELIVERY &&
      effectiveAllowFreeDelivery &&
      campaignRecord.campaignType === 'FREE_DELIVERY' &&
      params.fulfillmentMethod !== 'CAFE_PICKUP' &&
      shippingBefore.greaterThan(0)
    ) {
      deliveryDiscountAmount = shippingBefore;
    }

    const totalDiscountAmount = roundMoney(productDiscountAmount.plus(deliveryDiscountAmount));
    const totalPayable = roundMoney(
      Decimal.max(0, subtotalBefore.plus(shippingBefore).minus(totalDiscountAmount))
    );

    const itemDiscounts: CalculatedItemDiscount[] = params.items.map((it) => {
      const k = itemKey(it);
      const rawLineTotal = roundMoney(it.unitPrice.times(it.quantity));
      const disc = roundMoney(Decimal.min(perItemDiscountMap.get(k) || new Decimal(0), rawLineTotal));
      return {
        productId: it.productId,
        variantId: it.variantId || null,
        quantity: it.quantity,
        originalUnitPrice: roundMoney(it.unitPrice),
        discountAmount: disc,
        lineTotalAfterDiscount: roundMoney(rawLineTotal.minus(disc)),
      };
    });

    if (params.logAttemptEvent && couponRecord) {
      await this.safeLogAnalytics(db, {
        campaignId: campaignRecord.id,
        couponId: couponRecord.id,
        cafeId: params.cafeId,
        userId: params.userId,
        eventType: MarketingEventType.COUPON_ATTEMPT_SUCCESS,
        normalizedCode: couponRecord.normalizedCode,
        metadataJson: {
          discountAmount: Number(totalDiscountAmount),
        },
      });
    }

    const snapshotJson = {
      campaignId: campaignRecord.id,
      campaignName: campaignRecord.name,
      campaignSlug: campaignRecord.slug,
      campaignType: campaignRecord.campaignType,
      scope: campaignRecord.scope,
      couponId: couponRecord?.id || null,
      couponCode: couponRecord?.code || null,
      normalizedCode: couponRecord?.normalizedCode || null,
      discountValueType: effectiveType,
      discountValue: Number(effectiveValue),
      productDiscountAmount: Number(productDiscountAmount),
      deliveryDiscountAmount: Number(deliveryDiscountAmount),
      totalDiscountAmount: Number(totalDiscountAmount),
      subtotalBeforeDiscount: Number(subtotalBefore),
      shippingFeeBeforeDiscount: Number(shippingBefore),
      totalPayable: Number(totalPayable),
      eligibleProductIds,
      compatibilityNotes,
      evaluatedAt: now.toISOString(),
    };

    return {
      valid: true,
      campaign: {
        id: campaignRecord.id,
        name: campaignRecord.name,
        slug: campaignRecord.slug,
        scope: campaignRecord.scope,
        campaignType: campaignRecord.campaignType,
        discountValueType: effectiveType,
        badgeText: campaignRecord.badgeText,
        allowStackWithFreeDelivery: Boolean(campaignRecord.allowStackWithFreeDelivery),
        allowStackWithLoyalty: Boolean(campaignRecord.allowStackWithLoyalty),
        allowStackWithGiftCard: Boolean(campaignRecord.allowStackWithGiftCard),
        allowStackWithBundles: Boolean(campaignRecord.allowStackWithBundles),
      },
      coupon: couponRecord
        ? {
            id: couponRecord.id,
            code: couponRecord.code,
            normalizedCode: couponRecord.normalizedCode,
          }
        : null,
      eligibleProductIds,
      subtotalBeforeDiscount: subtotalBefore,
      shippingFeeBeforeDiscount: shippingBefore,
      productDiscountAmount,
      deliveryDiscountAmount,
      totalDiscountAmount,
      totalPayable,
      itemDiscounts,
      compatibilityNotes,
      snapshotJson,
    };
  }

  private allocateDiscountProportionally(
    eligibleItems: DiscountCartItemInput[],
    basisSubtotal: Decimal,
    totalDiscount: Decimal,
    outMap: Map<string, Decimal>
  ) {
    if (totalDiscount.lessThanOrEqualTo(0) || basisSubtotal.lessThanOrEqualTo(0) || eligibleItems.length === 0) {
      return;
    }
    let allocated = new Decimal(0);
    for (let i = 0; i < eligibleItems.length; i++) {
      const it = eligibleItems[i];
      const key = `${it.productId}::${it.variantId || ''}`;
      const lineSub = it.unitPrice.times(it.quantity);
      let share: Decimal;
      if (i === eligibleItems.length - 1) {
        share = roundMoney(Decimal.min(totalDiscount.minus(allocated), lineSub));
      } else {
        share = roundMoney(totalDiscount.times(lineSub).dividedBy(basisSubtotal));
        share = Decimal.min(share, lineSub);
      }
      allocated = allocated.plus(share);
      outMap.set(key, (outMap.get(key) || new Decimal(0)).plus(share));
    }
  }

  /**
   * Atomically creates a PromotionalRedemption record inside the checkout transaction
   * and increments usage reservation/redemption counters so concurrency cannot oversell coupon limits.
   */
  async createRedemptionInTx(
    tx: Prisma.TransactionClient,
    params: {
      evaluation: DiscountCalculationResult;
      orderId: string;
      cafeId: string;
      userId: string;
      initialPaymentPaid: boolean;
      orderNumber: string;
    }
  ) {
    const evalRes = params.evaluation;
    if (!evalRes.valid || !evalRes.campaign) {
      throw new AppError(evalRes.reason || 'Invalid promotion state', 400);
    }

    const now = new Date();
    const initialStatus = params.initialPaymentPaid
      ? RedemptionStatus.REDEEMED
      : RedemptionStatus.RESERVED;

    // Re-check hard usage cap sequentially inside transaction right before incrementing
    const freshCamp = await tx.promotionalCampaign.findUnique({
      where: { id: evalRes.campaign.id },
      select: { usageLimitTotal: true, currentReservedCount: true, currentRedeemedCount: true },
    });
    if (
      freshCamp &&
      freshCamp.usageLimitTotal !== null &&
      freshCamp.currentReservedCount + freshCamp.currentRedeemedCount >= freshCamp.usageLimitTotal
    ) {
      throw new AppError('This promotional campaign just reached its usage limit', 409);
    }

    if (evalRes.coupon) {
      const freshCoupon = await tx.promotionalCoupon.findUnique({
        where: { id: evalRes.coupon.id },
        select: { usageLimitTotal: true, currentReservedCount: true, currentRedeemedCount: true },
      });
      if (
        freshCoupon &&
        freshCoupon.usageLimitTotal !== null &&
        freshCoupon.currentReservedCount + freshCoupon.currentRedeemedCount >= freshCoupon.usageLimitTotal
      ) {
        throw new AppError(`Coupon "${evalRes.coupon.code}" just reached its usage limit`, 409);
      }
    }

    const redemption = await tx.promotionalRedemption.create({
      data: {
        campaignId: evalRes.campaign.id,
        couponId: evalRes.coupon?.id || null,
        orderId: params.orderId,
        cafeId: params.cafeId,
        userId: params.userId,
        normalizedCode: evalRes.coupon?.normalizedCode || null,
        status: initialStatus,
        subtotalBeforeDiscount: evalRes.subtotalBeforeDiscount,
        productDiscountAmount: evalRes.productDiscountAmount,
        deliveryDiscountAmount: evalRes.deliveryDiscountAmount,
        totalDiscountAmount: evalRes.totalDiscountAmount,
        currency: 'PHP',
        snapshotJson: evalRes.snapshotJson,
        reservedAt: now,
        redeemedAt: params.initialPaymentPaid ? now : null,
      },
    });

    if (params.initialPaymentPaid) {
      await tx.promotionalCampaign.update({
        where: { id: evalRes.campaign.id },
        data: { currentRedeemedCount: { increment: 1 } },
      });
      if (evalRes.coupon) {
        await tx.promotionalCoupon.update({
          where: { id: evalRes.coupon.id },
          data: { currentRedeemedCount: { increment: 1 } },
        });
      }
      await tx.promotionalAnalyticsEvent.create({
        data: {
          campaignId: evalRes.campaign.id,
          couponId: evalRes.coupon?.id || null,
          cafeId: params.cafeId,
          userId: params.userId,
          eventType: MarketingEventType.REDEMPTION_CONFIRMED,
          normalizedCode: evalRes.coupon?.normalizedCode || null,
          metadataJson: {
            orderId: params.orderId,
            orderNumber: params.orderNumber,
            totalDiscountAmount: Number(evalRes.totalDiscountAmount),
          },
        },
      });
    } else {
      await tx.promotionalCampaign.update({
        where: { id: evalRes.campaign.id },
        data: { currentReservedCount: { increment: 1 } },
      });
      if (evalRes.coupon) {
        await tx.promotionalCoupon.update({
          where: { id: evalRes.coupon.id },
          data: { currentReservedCount: { increment: 1 } },
        });
      }
      await tx.promotionalAnalyticsEvent.create({
        data: {
          campaignId: evalRes.campaign.id,
          couponId: evalRes.coupon?.id || null,
          cafeId: params.cafeId,
          userId: params.userId,
          eventType: MarketingEventType.RESERVATION_CREATED,
          normalizedCode: evalRes.coupon?.normalizedCode || null,
          metadataJson: {
            orderId: params.orderId,
            orderNumber: params.orderNumber,
            totalDiscountAmount: Number(evalRes.totalDiscountAmount),
          },
        },
      });
    }

    return redemption;
  }

  /**
   * Transitions RESERVED -> REDEEMED when payment is confirmed/verified.
   */
  async confirmOrderRedemptionsInTx(tx: Prisma.TransactionClient, orderId: string) {
    const redemptions = await tx.promotionalRedemption.findMany({
      where: { orderId, status: RedemptionStatus.RESERVED },
      include: {
        campaign: { select: { id: true, name: true, currentReservedCount: true } },
        coupon: { select: { id: true, code: true, currentReservedCount: true } },
        order: { select: { orderNumber: true } },
        cafe: {
          select: {
            id: true,
            name: true,
            ownerId: true,
            owner: { select: { id: true, name: true, email: true } },
          },
        },
      },
    });

    const now = new Date();
    const confirmedList: any[] = [];
    for (const r of redemptions) {
      await tx.promotionalRedemption.update({
        where: { id: r.id },
        data: { status: RedemptionStatus.REDEEMED, redeemedAt: now },
      });
      await tx.promotionalCampaign.update({
        where: { id: r.campaignId },
        data: {
          currentReservedCount: Math.max(0, r.campaign.currentReservedCount - 1),
          currentRedeemedCount: { increment: 1 },
        },
      });
      if (r.couponId && r.coupon) {
        await tx.promotionalCoupon.update({
          where: { id: r.couponId },
          data: {
            currentReservedCount: Math.max(0, r.coupon.currentReservedCount - 1),
            currentRedeemedCount: { increment: 1 },
          },
        });
      }
      await tx.promotionalAnalyticsEvent.create({
        data: {
          campaignId: r.campaignId,
          couponId: r.couponId,
          cafeId: r.cafeId,
          userId: r.userId,
          eventType: MarketingEventType.REDEMPTION_CONFIRMED,
          normalizedCode: r.normalizedCode,
          metadataJson: {
            orderId,
            orderNumber: r.order.orderNumber,
            totalDiscountAmount: Number(r.totalDiscountAmount),
          },
        },
      });
      confirmedList.push(r);
    }
    return confirmedList;
  }

  /**
   * Releases RESERVED redemptions or reverses REDEEMED redemptions when an order is cancelled or fully refunded.
   */
  async releaseOrReverseOrderRedemptionsInTx(
    tx: Prisma.TransactionClient,
    orderId: string,
    reason: string,
    mode: 'CANCEL' | 'REFUND' = 'CANCEL'
  ) {
    const redemptions = await tx.promotionalRedemption.findMany({
      where: {
        orderId,
        status: { in: [RedemptionStatus.RESERVED, RedemptionStatus.REDEEMED] },
      },
      include: {
        campaign: { select: { id: true, currentReservedCount: true, currentRedeemedCount: true } },
        coupon: { select: { id: true, currentReservedCount: true, currentRedeemedCount: true } },
      },
    });

    const now = new Date();
    for (const r of redemptions) {
      if (r.status === RedemptionStatus.RESERVED) {
        await tx.promotionalRedemption.update({
          where: { id: r.id },
          data: {
            status: RedemptionStatus.RELEASED,
            releasedAt: now,
            releaseReason: reason,
          },
        });
        await tx.promotionalCampaign.update({
          where: { id: r.campaignId },
          data: { currentReservedCount: Math.max(0, r.campaign.currentReservedCount - 1) },
        });
        if (r.couponId && r.coupon) {
          await tx.promotionalCoupon.update({
            where: { id: r.couponId },
            data: { currentReservedCount: Math.max(0, r.coupon.currentReservedCount - 1) },
          });
        }
        await tx.promotionalAnalyticsEvent.create({
          data: {
            campaignId: r.campaignId,
            couponId: r.couponId,
            cafeId: r.cafeId,
            userId: r.userId,
            eventType: MarketingEventType.RESERVATION_RELEASED,
            normalizedCode: r.normalizedCode,
            metadataJson: { orderId, reason },
          },
        });
      } else if (r.status === RedemptionStatus.REDEEMED) {
        await tx.promotionalRedemption.update({
          where: { id: r.id },
          data: {
            status: RedemptionStatus.REVERSED,
            reversedAt: now,
            reversalReason: `${mode}: ${reason}`,
          },
        });
        await tx.promotionalCampaign.update({
          where: { id: r.campaignId },
          data: { currentRedeemedCount: Math.max(0, r.campaign.currentRedeemedCount - 1) },
        });
        if (r.couponId && r.coupon) {
          await tx.promotionalCoupon.update({
            where: { id: r.couponId },
            data: { currentRedeemedCount: Math.max(0, r.coupon.currentRedeemedCount - 1) },
          });
        }
        await tx.promotionalAnalyticsEvent.create({
          data: {
            campaignId: r.campaignId,
            couponId: r.couponId,
            cafeId: r.cafeId,
            userId: r.userId,
            eventType: MarketingEventType.REDEMPTION_REVERSED,
            normalizedCode: r.normalizedCode,
            metadataJson: { orderId, mode, reason },
          },
        });
      }
    }
  }

  async notifyOwnerOnRedemption(redemption: {
    id: string;
    coupon?: { code: string } | null;
    campaign: { name: string };
    order: { orderNumber: string };
    cafe: { name: string; ownerId?: string | null; owner?: { id: string; name: string; email: string } | null };
    totalDiscountAmount: any;
  }) {
    if (!redemption.cafe.owner) return;
    try {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `promo-redeemed:${redemption.id}`,
        userId: redemption.cafe.owner.id,
        email: redemption.cafe.owner.email,
        title: redemption.coupon
          ? `Coupon ${redemption.coupon.code} Redeemed`
          : `Promotion "${redemption.campaign.name}" Redeemed`,
        message: `${redemption.coupon ? `Coupon ${redemption.coupon.code}` : redemption.campaign.name} was redeemed on verified order ${redemption.order.orderNumber} (₱${Number(redemption.totalDiscountAmount).toFixed(2)} discount).`,
        notificationType: 'PROMO_REDEMPTION',
        link: `/owner/marketing`,
        template: EmailTemplate.PROMO_COUPON_REDEEMED,
        payload: {
          ownerName: redemption.cafe.owner.name,
          cafeName: redemption.cafe.name,
          couponCode: redemption.coupon?.code || redemption.campaign.name,
          campaignName: redemption.campaign.name,
          orderNumber: redemption.order.orderNumber,
          discountAmount: `₱${Number(redemption.totalDiscountAmount).toFixed(2)}`,
          manageUrl: `${CLIENT_BASE}/owner/marketing`,
        },
      });
    } catch {
      // non-fatal
    }
  }

  private formatScheduleTime(dateVal: Date | string, timeZone = 'Asia/Manila'): string {
    try {
      const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
      const formatted = new Intl.DateTimeFormat('en-PH', {
        timeZone: timeZone || 'Asia/Manila',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      }).format(d);
      return `${formatted} ${timeZone || 'Asia/Manila'}`;
    } catch {
      return new Date(dateVal).toISOString();
    }
  }

  private async safeLogAnalytics(
    db: Prisma.TransactionClient | typeof prisma,
    data: {
      campaignId?: string;
      couponId?: string;
      cafeId?: string;
      userId?: string;
      eventType: MarketingEventType;
      normalizedCode?: string;
      metadataJson?: any;
    }
  ) {
    try {
      await db.promotionalAnalyticsEvent.create({ data });
    } catch {
      // non-fatal analytics failure
    }
  }
}

export const discountEngineService = new DiscountEngineService();
