export type CampaignScope = 'CAFE' | 'PLATFORM';

export type CampaignType =
  | 'PERCENTAGE_DISCOUNT'
  | 'FIXED_AMOUNT_DISCOUNT'
  | 'FREE_DELIVERY'
  | 'BUY_X_GET_Y'
  | 'PRODUCT_BUNDLE'
  | 'SEASONAL_PROMOTION'
  | 'NEW_CUSTOMER_PROMOTION'
  | 'LOYALTY_MEMBER_PROMOTION'
  | 'OTHER';

export type CampaignStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'ARCHIVED';

export type DiscountValueType =
  | 'PERCENTAGE'
  | 'FIXED_AMOUNT'
  | 'FREE_DELIVERY'
  | 'BUY_X_GET_Y'
  | 'BUNDLE_FIXED_PRICE';

export type CustomerEligibilityType = 'ALL' | 'NEW_CUSTOMERS' | 'LOYALTY_MEMBERS';

export type CouponStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'ARCHIVED';

export type RedemptionStatus =
  | 'RESERVED'
  | 'REDEEMED'
  | 'RELEASED'
  | 'REVERSED';

export interface PublicCouponSummary {
  id: string;
  code: string;
  description?: string | null;
  minOrderAmount?: number | null;
  maxDiscountAmount?: number | null;
  discountValueType?: DiscountValueType | null;
  discountValue?: number | null;
}

export interface PromotionalCoupon {
  id: string;
  campaignId: string;
  cafeId?: string | null;
  code: string;
  normalizedCode: string;
  description?: string | null;
  status: CouponStatus;
  discountValueType?: DiscountValueType | null;
  discountValue?: number | null;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number | null;
  currentReservedCount: number;
  currentRedeemedCount: number;
  startsAt?: string | null;
  endsAt?: string | null;
  appliesToAllCampaignProducts: boolean;
  eligibleProductIds: string[];
  eligibleCategoryIds: string[];
  allowStackWithGiftCard?: boolean | null;
  allowStackWithLoyalty?: boolean | null;
  allowStackWithFreeDelivery?: boolean | null;
  disabledReason?: string | null;
  createdAt: string;
  updatedAt: string;
  campaign?: {
    id: string;
    name: string;
    scope?: CampaignScope;
    status: CampaignStatus;
    campaignType?: CampaignType;
    discountValueType?: DiscountValueType;
    discountValue?: number;
    startAt?: string;
    endAt?: string;
    timezone?: string;
  } | null;
  cafe?: {
    id: string;
    name: string;
    slug: string;
  } | null;
}

export interface PromotionalCampaign {
  id: string;
  cafeId?: string | null;
  scope: CampaignScope;
  name: string;
  slug: string;
  description: string;
  campaignType: CampaignType;
  status: CampaignStatus;
  startAt: string;
  endAt: string;
  timezone: string;
  bannerImageUrl?: string | null;
  bannerHeadline?: string | null;
  badgeText?: string | null;
  isFeatured: boolean;
  isPublic: boolean;
  displayPriority: number;
  discountValueType: DiscountValueType;
  discountValue: number;
  maxDiscountAmount?: number | null;
  minOrderAmount?: number | null;
  buyQuantity?: number | null;
  getQuantity?: number | null;
  getDiscountPercent?: number | null;
  bundleRequiredProductIds: string[];
  bundlePrice?: number | null;
  customerEligibility: CustomerEligibilityType;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer?: number | null;
  currentReservedCount: number;
  currentRedeemedCount: number;
  allowStackWithFreeDelivery: boolean;
  allowStackWithLoyalty: boolean;
  allowStackWithGiftCard: boolean;
  allowStackWithBundles: boolean;
  appliesToAllProducts: boolean;
  moderationNotes?: string | null;
  createdAt?: string;
  updatedAt?: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city?: string;
    address?: string;
  } | null;
  eligibleProducts?: Array<{
    id: string;
    name: string;
    slug: string;
    price: number;
    compareAtPrice?: number | null;
    coverImageUrl?: string | null;
    currency?: string;
    stockQuantity?: number;
    status?: string;
    product?: {
      id: string;
      name: string;
      price: number;
    };
  }>;
  eligibleCategories?: Array<{
    id: string;
    name: string;
    slug?: string;
    category?: { id: string; name: string };
  }>;
  publicCoupons?: PublicCouponSummary[];
  coupons?: PromotionalCoupon[];
}

export interface CheckoutPromotionQuote {
  valid: boolean;
  reason?: string | null;
  campaign?: {
    id: string;
    name: string;
    slug: string;
    scope: CampaignScope;
    campaignType: CampaignType;
    discountValueType: DiscountValueType;
    badgeText?: string | null;
    allowStackWithFreeDelivery: boolean;
    allowStackWithLoyalty: boolean;
    allowStackWithGiftCard: boolean;
    allowStackWithBundles: boolean;
  } | null;
  coupon?: {
    id: string;
    code: string;
    normalizedCode: string;
  } | null;
  eligibleProductIds: string[];
  subtotalBeforeDiscount: number;
  shippingFeeBeforeDiscount: number;
  productDiscountAmount: number;
  deliveryDiscountAmount: number;
  totalDiscountAmount: number;
  totalPayable: number;
  compatibilityNotes: string[];
  itemDiscounts: Array<{
    productId: string;
    variantId: string | null;
    quantity: number;
    originalUnitPrice: number;
    discountAmount: number;
    lineTotalAfterDiscount: number;
  }>;
}

export interface OwnerMarketingAnalytics {
  summary: {
    totalCampaignsCount: number;
    activeCampaignsCount: number;
    activeCouponsCount: number;
    verifiedRedemptionsCount: number;
    reservedPendingCount: number;
    releasedOrReversedCount: number;
    verifiedPaidRevenue: number;
    pendingUnpaidOrderValue: number;
    totalVerifiedDiscountGranted: number;
    averageDiscountPerPaidOrder: number;
    conversionRatePercent: number;
    eventCounts: {
      views: number;
      clicks: number;
      couponAttemptsSuccess: number;
      couponAttemptsFailed: number;
    };
  };
  campaignPerformance: Array<{
    id: string;
    name: string;
    slug: string;
    status: CampaignStatus;
    campaignType: CampaignType;
    currentReservedCount: number;
    currentRedeemedCount: number;
    startAt: string;
    endAt: string;
  }>;
  topCoupons: Array<{
    id: string;
    code: string;
    status: CouponStatus;
    currentReservedCount: number;
    currentRedeemedCount: number;
    campaign?: { name: string } | null;
  }>;
  recentRedemptions: Array<{
    id: string;
    status: RedemptionStatus;
    couponCode?: string | null;
    campaignName: string;
    orderNumber: string;
    orderStatus: string;
    paymentStatus: string;
    orderTotalAmount: number;
    totalDiscountAmount: number;
    reservedAt: string;
    redeemedAt?: string | null;
    releasedAt?: string | null;
    reversedAt?: string | null;
  }>;
}

export interface PlatformPromotionPolicy {
  id: string;
  maxCouponsPerOrder: number;
  allowPlatformWithCafeStacking: boolean;
  allowFreeDeliveryStacking: boolean;
  allowLoyaltyWithPromotions: boolean;
  allowGiftCardWithPromotions: boolean;
  allowBundlesWithCoupons: boolean;
  marketingConsentRequired: boolean;
  maxMarketingEmailsPerWeek: number;
  updatedAt?: string;
}

export interface AdminRedemptionRecord {
  id: string;
  status: RedemptionStatus;
  campaign: { id: string; name: string; scope: CampaignScope };
  coupon?: { id: string; code: string } | null;
  normalizedCode?: string | null;
  cafe?: { id: string; name: string; slug: string } | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string;
    totalAmount: number;
  };
  subtotalBeforeDiscount: number;
  productDiscountAmount: number;
  deliveryDiscountAmount: number;
  totalDiscountAmount: number;
  reservedAt: string;
  redeemedAt?: string | null;
  releasedAt?: string | null;
  reversedAt?: string | null;
  releaseReason?: string | null;
  reversalReason?: string | null;
}

export interface UserMarketingPreference {
  id: string;
  userId: string;
  emailPromotionsEnabled: boolean;
  campaignAnnouncementsEnabled: boolean;
  loyaltyOffersEnabled: boolean;
  unsubscribeToken?: string;
  consentedAt?: string | null;
  unsubscribedAt?: string | null;
  consentSource?: string | null;
  updatedAt: string;
}
