import { fetchApi } from './api';
import type {
  AdConversionType,
  AdPlacement,
  AdPlacementType,
  SponsoredAdItem,
} from '@/types/advertising';

export function getAdSessionKey(): string {
  try {
    let sid = sessionStorage.getItem('cafefinder_ad_session');
    if (!sid) {
      sid = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `ads_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      sessionStorage.setItem('cafefinder_ad_session', sid);
    }
    return sid;
  } catch {
    return 'anon-session';
  }
}

async function fetchUnwrapped<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const res = await fetchApi<{ success?: boolean; data?: T } | T>(endpoint, options);
  if (res && typeof res === 'object' && 'data' in res && 'success' in res) {
    return (res as { data: T }).data;
  }
  return res as T;
}

export const advertisingApiService = {
  // Public placements, serving & tracking
  async getPublicPlacements(): Promise<AdPlacement[]> {
    return fetchUnwrapped<AdPlacement[]>('/advertising/placements');
  },

  async serveAds(params: {
    placementKey: AdPlacementType;
    city?: string;
    category?: string;
    query?: string;
    cafeId?: string;
    excludeCafeIds?: string[];
    limit?: number;
  }): Promise<{ placementKey: AdPlacementType; maxSlots: number; ads: SponsoredAdItem[] }> {
    const search = new URLSearchParams();
    search.set('placementKey', params.placementKey);
    if (params.city) search.set('city', params.city);
    if (params.category) search.set('category', params.category);
    if (params.query) search.set('query', params.query);
    if (params.cafeId) search.set('cafeId', params.cafeId);
    if (params.excludeCafeIds?.length) search.set('excludeCafeIds', params.excludeCafeIds.join(','));
    if (params.limit) search.set('limit', String(params.limit));
    search.set('sessionKey', getAdSessionKey());
    return fetchUnwrapped(`/advertising/serve?${search.toString()}`);
  },

  async recordImpression(payload: {
    campaignId: string;
    creativeId: string;
    placementId?: string;
    visibilityRatio: number;
    visibleDurationMs: number;
    pagePath?: string;
  }) {
    return fetchUnwrapped<{ recorded: boolean; valid: boolean; reason?: string }>('/advertising/events/impression', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        sessionKey: getAdSessionKey(),
      }),
    });
  },

  async recordClick(payload: {
    campaignId: string;
    creativeId: string;
    pagePath?: string;
  }) {
    return fetchUnwrapped<{ recorded: boolean; valid: boolean; clickEventId?: string; destinationUrl: string }>(
      '/advertising/events/click',
      {
        method: 'POST',
        body: JSON.stringify({
          ...payload,
          sessionKey: getAdSessionKey(),
        }),
      }
    );
  },

  async recordConversion(payload: {
    cafeId: string;
    conversionType: AdConversionType;
    productId?: string;
    orderId?: string;
    conversionValue?: number;
    isPaidOrder?: boolean;
    clickEventId?: string;
    idempotencyKey?: string;
  }) {
    return fetchUnwrapped<{ attributed: boolean }>('/advertising/events/conversion', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        sessionKey: getAdSessionKey(),
      }),
    });
  },

  // Owner advertising workspace
  async getOwnerOverview(cafeId?: string) {
    const q = cafeId ? `?cafeId=${encodeURIComponent(cafeId)}` : '';
    return fetchUnwrapped<any>(`/owner/advertising/overview${q}`);
  },

  async calculateQuote(payload: any) {
    return fetchUnwrapped<{
      durationDays: number;
      unitRate: number;
      totalAmount: number;
      currency: string;
      lineItemDescription: string;
    }>('/owner/advertising/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async uploadCreativeImage(file: File): Promise<{ id: string; url: string; imageUrl: string }> {
    const formData = new FormData();
    formData.append('image', file);
    return fetchUnwrapped('/owner/advertising/creatives/upload', {
      method: 'POST',
      body: formData,
    });
  },

  async createOwnerCampaign(payload: any) {
    return fetchUnwrapped<any>('/owner/advertising/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateOwnerCampaign(campaignId: string, payload: any) {
    return fetchUnwrapped<any>(`/owner/advertising/campaigns/${campaignId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async changeOwnerCampaignState(campaignId: string, action: 'SUBMIT' | 'PAUSE' | 'RESUME' | 'CANCEL') {
    return fetchUnwrapped<any>(`/owner/advertising/campaigns/${campaignId}/state`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
  },

  async submitPaymentProof(
    paymentId: string,
    payload: {
      paymentMethod?: string;
      providerReference: string;
      paymentProofUrl?: string;
      customerNotes?: string;
      idempotencyKey?: string;
    }
  ) {
    return fetchUnwrapped<any>(`/owner/advertising/payments/${paymentId}/proof`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getCampaignAnalytics(campaignId: string, range?: { startDate?: string; endDate?: string }) {
    const q = new URLSearchParams();
    if (range?.startDate) q.set('startDate', range.startDate);
    if (range?.endDate) q.set('endDate', range.endDate);
    const qs = q.toString() ? `?${q.toString()}` : '';
    return fetchUnwrapped<any>(`/owner/advertising/campaigns/${campaignId}/analytics${qs}`);
  },

  // Admin governance & moderation
  async getAdminOverview() {
    return fetchUnwrapped<any>('/admin/advertising/overview');
  },

  async updatePlacementConfig(placementId: string, payload: any) {
    return fetchUnwrapped<any>(`/admin/advertising/placements/${placementId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async moderateCampaign(campaignId: string, payload: {
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'PAUSE' | 'SUSPEND';
    reason?: string;
    notes?: string;
    adminCompApproved?: boolean;
    adminCompReason?: string;
  }) {
    return fetchUnwrapped<any>(`/admin/advertising/campaigns/${campaignId}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async verifyPayment(paymentId: string, payload: { approved: boolean; providerReference?: string; reason?: string }) {
    return fetchUnwrapped<any>(`/admin/advertising/payments/${paymentId}/verify`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async refundPayment(paymentId: string, payload: { amount: number; reason: string }) {
    return fetchUnwrapped<any>(`/admin/advertising/payments/${paymentId}/refund`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateAdvertiserSettings(cafeId: string, payload: {
    status: 'ACTIVE' | 'SUSPENDED';
    suspensionReason?: string;
    maxActiveCampaigns?: number;
    dailySpendLimitCap?: number | null;
    notes?: string;
  }) {
    return fetchUnwrapped<any>(`/admin/advertising/advertisers/${cafeId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  async reviewSuspiciousEvent(eventId: string, payload: { action: 'CONFIRM_INVALID' | 'RESTORE_VALID'; notes?: string }) {
    return fetchUnwrapped<any>(`/admin/advertising/events/${eventId}/review`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },
};
