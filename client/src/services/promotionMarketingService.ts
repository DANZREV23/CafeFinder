import { fetchApi } from './api';
import {
  AdminRedemptionRecord,
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CheckoutPromotionQuote,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  OwnerMarketingAnalytics,
  PlatformPromotionPolicy,
  PromotionalCampaign,
  PromotionalCoupon,
  RedemptionStatus,
  UserMarketingPreference,
} from '@/types/promotions';

export interface CampaignUpsertInput {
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
  couponCode?: string;
}

export const promotionMarketingService = {
  // =========================================================================
  // Public Discovery & Quote Engine
  // =========================================================================

  listPublicPromotions: async (filters?: {
    cafeId?: string;
    cafeSlug?: string;
    scope?: CampaignScope;
    campaignType?: CampaignType;
    featured?: boolean;
    search?: string;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.cafeId) params.append('cafeId', filters.cafeId);
    if (filters?.cafeSlug) params.append('cafeSlug', filters.cafeSlug);
    if (filters?.scope) params.append('scope', filters.scope);
    if (filters?.campaignType) params.append('campaignType', filters.campaignType);
    if (filters?.featured !== undefined) params.append('featured', String(filters.featured));
    if (filters?.search) params.append('search', filters.search);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));

    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchApi<{
      success: boolean;
      data: {
        campaigns: PromotionalCampaign[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/promotions${query}`);
  },

  getPublicPromotionBySlug: async (slug: string) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>(
      `/promotions/${encodeURIComponent(slug)}`
    );
  },

  trackEvent: async (input: {
    campaignId?: string;
    couponId?: string;
    cafeId?: string;
    eventType: 'CAMPAIGN_VIEW' | 'CAMPAIGN_CLICK';
  }) => {
    return fetchApi<{ success: boolean; data: { tracked: boolean } }>('/promotions/track', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  validateCheckoutPromotion: async (input: {
    cafeId: string;
    couponCode?: string;
    campaignId?: string;
    fulfillmentMethod?: string;
    shippingFeeOverride?: number;
    paymentMethod?: string;
  }) => {
    return fetchApi<{ success: boolean; data: CheckoutPromotionQuote }>('/promotions/validate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  unsubscribeByToken: async (token: string) => {
    return fetchApi<{
      success: boolean;
      data: { unsubscribed: boolean; email: string; message: string };
    }>(`/promotions/unsubscribe/${encodeURIComponent(token)}`, {
      method: 'POST',
    });
  },

  // =========================================================================
  // Customer Marketing Consent Settings
  // =========================================================================

  getMarketingPreferences: async () => {
    return fetchApi<{ success: boolean; data: UserMarketingPreference }>('/users/me/marketing-preferences');
  },

  updateMarketingPreferences: async (input: {
    emailPromotionsEnabled?: boolean;
    campaignAnnouncementsEnabled?: boolean;
    loyaltyOffersEnabled?: boolean;
    source?: string;
  }) => {
    return fetchApi<{ success: boolean; data: UserMarketingPreference }>('/users/me/marketing-preferences', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  // =========================================================================
  // Owner Marketing, Campaigns, Coupons & Analytics
  // =========================================================================

  getOwnerCampaigns: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign[] }>(
      `/owner/marketing/cafes/${cafeId}/campaigns`
    );
  },

  createOwnerCampaign: async (cafeId: string, input: CampaignUpsertInput) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>(
      `/owner/marketing/cafes/${cafeId}/campaigns`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  updateOwnerCampaign: async (campaignId: string, input: Partial<CampaignUpsertInput>) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>(
      `/owner/marketing/campaigns/${campaignId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  updateOwnerCampaignStatus: async (
    campaignId: string,
    status: CampaignStatus,
    options?: { activateImmediately?: boolean }
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>(
      `/owner/marketing/campaigns/${campaignId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, activateImmediately: options?.activateImmediately }),
      }
    );
  },

  uploadCampaignBanner: async (file: File, altText?: string) => {
    const formData = new FormData();
    formData.append('image', file);
    if (altText?.trim()) formData.append('altText', altText.trim());
    return fetchApi<{
      success: boolean;
      data: { id: string; url: string; bannerImageUrl: string };
    }>('/owner/marketing/banners/upload', {
      method: 'POST',
      body: formData,
    });
  },

  getOwnerCoupons: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: PromotionalCoupon[] }>(
      `/owner/marketing/cafes/${cafeId}/coupons`
    );
  },

  createOwnerCoupon: async (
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
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCoupon }>(
      `/owner/marketing/cafes/${cafeId}/coupons`,
      {
        method: 'POST',
        body: JSON.stringify(input),
      }
    );
  },

  previewGeneratedCouponCode: async (prefix = 'CAFE') => {
    return fetchApi<{ success: boolean; data: { code: string } }>(
      `/owner/marketing/coupons/generate-code?prefix=${encodeURIComponent(prefix)}`
    );
  },

  updateOwnerCoupon: async (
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
    }
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCoupon }>(
      `/owner/marketing/coupons/${couponId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  updateOwnerCouponStatus: async (
    couponId: string,
    status: CouponStatus,
    reason?: string,
    options?: { activateImmediately?: boolean }
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCoupon }>(
      `/owner/marketing/coupons/${couponId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          reason,
          activateImmediately: options?.activateImmediately,
        }),
      }
    );
  },

  getOwnerMarketingAnalytics: async (cafeId: string) => {
    return fetchApi<{ success: boolean; data: OwnerMarketingAnalytics }>(
      `/owner/marketing/cafes/${cafeId}/analytics`
    );
  },

  // =========================================================================
  // Admin Governance & Platform Policies
  // =========================================================================

  getAdminCampaigns: async (filters?: {
    search?: string;
    status?: CampaignStatus;
    scope?: CampaignScope;
    page?: number;
    limit?: number;
  }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.status) params.append('status', filters.status);
    if (filters?.scope) params.append('scope', filters.scope);
    if (filters?.page) params.append('page', String(filters.page));
    if (filters?.limit) params.append('limit', String(filters.limit));
    const query = params.toString() ? `?${params.toString()}` : '';

    return fetchApi<{
      success: boolean;
      data: {
        campaigns: PromotionalCampaign[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
      };
    }>(`/admin/promotions/campaigns${query}`);
  },

  createPlatformCampaign: async (input: CampaignUpsertInput) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>('/admin/promotions/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  moderateCampaign: async (
    campaignId: string,
    input: { status: CampaignStatus; reason?: string; activateImmediately?: boolean }
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCampaign }>(
      `/admin/promotions/campaigns/${campaignId}/moderate`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  getAdminCoupons: async (filters?: { search?: string; status?: CouponStatus }) => {
    const params = new URLSearchParams();
    if (filters?.search) params.append('search', filters.search);
    if (filters?.status) params.append('status', filters.status);
    const query = params.toString() ? `?${params.toString()}` : '';
    return fetchApi<{ success: boolean; data: PromotionalCoupon[] }>(
      `/admin/promotions/coupons${query}`
    );
  },

  adminUpdateCouponStatus: async (
    couponId: string,
    input: {
      status: CouponStatus;
      reason?: string;
      activateImmediately?: boolean;
      startsAt?: string | null;
      endsAt?: string | null;
    }
  ) => {
    return fetchApi<{ success: boolean; data: PromotionalCoupon }>(
      `/admin/promotions/coupons/${couponId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
  },

  getPromotionPolicies: async () => {
    return fetchApi<{ success: boolean; data: PlatformPromotionPolicy }>('/admin/promotions/policies');
  },

  updatePromotionPolicies: async (input: Partial<PlatformPromotionPolicy>) => {
    return fetchApi<{ success: boolean; data: PlatformPromotionPolicy }>('/admin/promotions/policies', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  getAdminRedemptions: async (status?: RedemptionStatus) => {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return fetchApi<{ success: boolean; data: AdminRedemptionRecord[] }>(
      `/admin/promotions/redemptions${query}`
    );
  },
};
