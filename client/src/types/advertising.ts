export type AdCampaignType =
  | 'SPONSORED_CAFE'
  | 'SPONSORED_PRODUCT'
  | 'FEATURED_CAFE'
  | 'SEARCH_SPONSORED_RESULT'
  | 'HOMEPAGE_BANNER'
  | 'CATEGORY_SPONSORED_LISTING'
  | 'LOCATION_SPONSORED_LISTING';

export type AdPlacementType =
  | 'HOMEPAGE_FEATURED'
  | 'EXPLORE_SPONSORED'
  | 'SEARCH_SPONSORED'
  | 'CATEGORY_SPONSORED'
  | 'LOCATION_SPONSORED'
  | 'PRODUCT_DISCOVERY'
  | 'CAFE_PROFILE_PROMO';

export type AdPricingModel =
  | 'FIXED_DURATION'
  | 'FIXED_PLACEMENT'
  | 'COST_PER_CLICK'
  | 'COST_PER_THOUSAND_IMPRESSIONS';

export type AdCampaignStatus =
  | 'DRAFT'
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'SCHEDULED'
  | 'ACTIVE'
  | 'PAUSED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'EXPIRED';

export type AdModerationStatus =
  | 'PENDING_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'CHANGES_REQUESTED'
  | 'SUSPENDED';

export type AdPaymentStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'CANCELLED';

export type AdCreativeFormat =
  | 'IMAGE_BANNER'
  | 'CAFE_CARD'
  | 'PRODUCT_CARD'
  | 'TEXT_SPONSORED_LISTING';

export type AdConversionType =
  | 'CAFE_PROFILE_VISIT'
  | 'WEBSITE_CLICK'
  | 'PHONE_CLICK'
  | 'DIRECTIONS_CLICK'
  | 'PRODUCT_VIEW'
  | 'ADD_TO_CART'
  | 'COMPLETED_PAID_ORDER'
  | 'RESERVATION_REQUEST';

export interface AdPlacement {
  id: string;
  key: AdPlacementType;
  name: string;
  description?: string | null;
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
  currency: string;
  attributionWindowDays: number;
  defaultFreqCapPerSession: number;
  isActive: boolean;
}

export interface SponsoredAdItem {
  isSponsored: true;
  sponsoredLabel: string;
  campaignId: string;
  creativeId: string;
  placementId: string;
  placementType: AdPlacementType;
  campaignType: AdCampaignType;
  format: AdCreativeFormat;
  headline: string;
  subheadline?: string | null;
  bodyText?: string | null;
  ctaText: string;
  imageUrl?: string | null;
  mobileImageUrl?: string | null;
  altText?: string | null;
  destinationUrl: string;
  cafe: {
    id: string;
    name: string;
    slug: string;
    city: string;
    state: string;
    ratingAverage: number;
    reviewCount: number;
    verified: boolean;
    priceRange?: number | null;
    isOpen247: boolean;
    coverImageUrl?: string | null;
  };
  product?: {
    id: string;
    name: string;
    slug: string;
    price: number;
    compareAtPrice?: number | null;
    currency: string;
    coverImageUrl?: string | null;
  } | null;
}

export interface AdvertisingCreativeDTO {
  id: string;
  campaignId: string;
  format: AdCreativeFormat;
  status: string;
  headline: string;
  subheadline?: string | null;
  bodyText?: string | null;
  ctaText: string;
  imageUrl?: string | null;
  mobileImageUrl?: string | null;
  altText?: string | null;
  destinationUrl: string;
  badgeText: string;
  rejectionReason?: string | null;
}

export interface AdvertisingCampaignDTO {
  id: string;
  cafeId: string;
  productId?: string | null;
  placementId: string;
  name: string;
  slug: string;
  description?: string | null;
  campaignType: AdCampaignType;
  placementType: AdPlacementType;
  pricingModel: AdPricingModel;
  status: AdCampaignStatus;
  moderationStatus: AdModerationStatus;
  paymentStatus: AdPaymentStatus;
  rejectionReason?: string | null;
  moderationNotes?: string | null;
  adminCompApproved?: boolean;
  startAt: string;
  endAt: string;
  timezone: string;
  targetCities: string[];
  targetCategories: string[];
  targetKeywords: string[];
  budgetAmount: number;
  spentAmount: number;
  remainingBudget?: number;
  dailyBudgetCap?: number | null;
  unitRateSnapshot: number;
  currency: string;
  frequencyCapPerSession: number;
  impressionCount: number;
  uniqueImpressionCount: number;
  clickCount: number;
  conversionCount: number;
  flaggedEventCount: number;
  ctrPercent?: number;
  conversionRatePercent?: number;
  cafe?: { id: string; name: string; slug: string; city: string; owner?: { id: string; name: string; email: string } };
  product?: { id: string; name: string; slug?: string; price: number } | null;
  placement?: { id: string; key: AdPlacementType; name: string };
  creatives: AdvertisingCreativeDTO[];
  createdAt: string;
}

export interface AdvertisingInvoiceDTO {
  id: string;
  invoiceNumber: string;
  campaignId: string;
  cafeId: string;
  status: string;
  currency: string;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  refundedAmount: number;
  lineItemsJson: any[];
  issuedAt: string;
  dueAt?: string | null;
  paidAt?: string | null;
  campaign?: { id: string; name: string };
  cafe?: { id: string; name: string };
}

export interface AdvertisingPaymentDTO {
  id: string;
  invoiceId: string;
  campaignId: string;
  cafeId: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  status: AdPaymentStatus;
  providerReference?: string | null;
  paymentProofUrl?: string | null;
  customerNotes?: string | null;
  failureReason?: string | null;
  refundedAmount: number;
  refundReason?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  invoice?: { invoiceNumber: string; status: string };
  campaign?: { id: string; name: string };
  cafe?: { id: string; name: string };
}

export interface AdvertisingLedgerDTO {
  id: string;
  campaignId: string;
  entryType: string;
  amount: number;
  balanceAfter: number;
  currency: string;
  description: string;
  createdAt: string;
  campaign?: { id: string; name: string };
}
