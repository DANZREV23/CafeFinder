import { fetchApi, getStoredToken } from './api';
import type {
  AdminOrganizationSummary,
  ConsolidatedInventoryItem,
  InventoryTransactionItem,
  InventoryTransferItem,
  InventoryTransferStatus,
  MyOrganizationsResponse,
  OrgAnalyticsResponse,
  OrgBranchDetail,
  OrgCatalogProduct,
  OrgOrderItem,
  OrganizationAuditEventItem,
  OrganizationDetail,
  OrganizationInvitationItem,
  OrganizationLoyaltyScope,
  OrganizationMemberItem,
  OrganizationMemberStatus,
  OrganizationPolicy,
  OrganizationRole,
  OrganizationStatus,
} from '../types/organization';

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  });
  const q = sp.toString();
  return q ? `?${q}` : '';
}

async function authenticatedDownload(url: string, fallbackFilename: string) {
  const token = getStoredToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-auth-token'] = token;
  }
  const response = await fetch(url, {
    method: 'GET',
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    let message = 'Export download failed';
    try {
      const json = await response.json();
      message = json?.error?.message || message;
    } catch {}
    throw new Error(message);
  }
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export const organizationService = {
  // ---- Discovery, Lifecycle & Invitations ----
  async listMyOrganizations(): Promise<MyOrganizationsResponse> {
    const res = await fetchApi<{ success: boolean; data: MyOrganizationsResponse }>('/organizations/my');
    return res.data;
  },

  async createOrganization(payload: {
    name: string;
    legalName?: string;
    description?: string;
    email?: string;
    phone?: string;
    website?: string;
    address?: string;
    city?: string;
    country?: string;
    defaultCurrency?: string;
    defaultTimezone?: string;
    initialCafeIds?: string[];
  }): Promise<OrganizationDetail> {
    const res = await fetchApi<{ success: boolean; data: OrganizationDetail }>('/organizations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async acceptInvitationByToken(token: string) {
    const res = await fetchApi<{ success: boolean; data: { member: any; organization: { id: string; name: string } } }>(
      '/organizations/invitations/accept',
      {
        method: 'POST',
        body: JSON.stringify({ token }),
      }
    );
    return res.data;
  },

  async acceptInvitationById(invitationId: string) {
    const res = await fetchApi<{ success: boolean; data: { member: any; organization: { id: string; name: string } } }>(
      `/organizations/invitations/${invitationId}/accept`,
      { method: 'POST' }
    );
    return res.data;
  },

  async getOrganizationDetail(orgId: string): Promise<OrganizationDetail> {
    const res = await fetchApi<{ success: boolean; data: OrganizationDetail }>(`/organizations/${orgId}`);
    return res.data;
  },

  async updateOrganizationProfile(orgId: string, payload: Record<string, any>) {
    const res = await fetchApi<{ success: boolean; data: OrganizationDetail }>(`/organizations/${orgId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async updateOrganizationPolicy(
    orgId: string,
    payload: Partial<OrganizationPolicy>
  ): Promise<OrganizationPolicy> {
    const res = await fetchApi<{ success: boolean; data: OrganizationPolicy }>(
      `/organizations/${orgId}/policies`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Members, Roles & Audit ----
  async listMembers(orgId: string): Promise<{
    members: OrganizationMemberItem[];
    invitations: OrganizationInvitationItem[];
    canManageMembers: boolean;
    canInviteMembers: boolean;
    canTransferOwnership: boolean;
  }> {
    const res = await fetchApi<{ success: boolean; data: any }>(`/organizations/${orgId}/members`);
    return res.data;
  },

  async inviteMember(
    orgId: string,
    payload: {
      email: string;
      role: OrganizationRole;
      allBranchesAccess?: boolean;
      branchIds?: string[];
      expiresInHours?: number;
    }
  ): Promise<{ invitation: OrganizationInvitationItem; inviteToken: string; acceptUrl: string }> {
    const res = await fetchApi<{ success: boolean; data: any }>(`/organizations/${orgId}/invitations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async revokeInvitation(orgId: string, invitationId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/invitations/${invitationId}/revoke`,
      { method: 'POST' }
    );
    return res.data;
  },

  async updateMember(
    orgId: string,
    memberId: string,
    payload: {
      role?: OrganizationRole;
      status?: OrganizationMemberStatus;
      allBranchesAccess?: boolean;
      branchAccess?: Array<{
        cafeId: string;
        canManageBranch?: boolean;
        canManageProducts?: boolean;
        canManageInventory?: boolean;
        canManageOrders?: boolean;
        canManageReservations?: boolean;
        canManageEvents?: boolean;
        canManageMarketing?: boolean;
        canViewAnalytics?: boolean;
      }>;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/members/${memberId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async revokeMember(orgId: string, memberId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/members/${memberId}`,
      { method: 'DELETE' }
    );
    return res.data;
  },

  async transferOwnership(orgId: string, targetMemberId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/transfer-ownership`,
      {
        method: 'POST',
        body: JSON.stringify({ targetMemberId }),
      }
    );
    return res.data;
  },

  async listAuditLogs(
    orgId: string,
    params?: { cafeId?: string; action?: string; limit?: number }
  ): Promise<OrganizationAuditEventItem[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: OrganizationAuditEventItem[] }>(
      `/organizations/${orgId}/audit-logs${qs}`
    );
    return res.data;
  },

  // ---- Branches ----
  async listBranches(orgId: string): Promise<{
    branches: OrgBranchDetail[];
    canManageBranches: boolean;
    totalOrgBranches: number;
  }> {
    const res = await fetchApi<{ success: boolean; data: any }>(`/organizations/${orgId}/branches`);
    return res.data;
  },

  async createBranch(
    orgId: string,
    payload: {
      name: string;
      branchCode?: string;
      isFlagship?: boolean;
      shortDescription?: string;
      description?: string;
      address: string;
      city: string;
      state?: string;
      country?: string;
      postalCode?: string;
      phone?: string;
      email?: string;
      publishImmediately?: boolean;
      pickupTimezone?: string;
      timezone?: string;
    }
  ): Promise<OrgBranchDetail> {
    const res = await fetchApi<{ success: boolean; data: OrgBranchDetail }>(
      `/organizations/${orgId}/branches`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async linkBranch(
    orgId: string,
    payload: { cafeId: string; branchCode?: string; isFlagship?: boolean }
  ) {
    const res = await fetchApi<{ success: boolean; data: OrgBranchDetail }>(
      `/organizations/${orgId}/branches/link`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateBranch(orgId: string, cafeId: string, payload: Record<string, any>) {
    const res = await fetchApi<{ success: boolean; data: OrgBranchDetail }>(
      `/organizations/${orgId}/branches/${cafeId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async unlinkBranch(orgId: string, cafeId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/branches/${cafeId}`,
      { method: 'DELETE' }
    );
    return res.data;
  },

  // ---- Catalog & Branch Product Overrides ----
  async listCatalog(orgId: string): Promise<OrgCatalogProduct[]> {
    const res = await fetchApi<{ success: boolean; data: OrgCatalogProduct[] }>(
      `/organizations/${orgId}/catalog`
    );
    return res.data;
  },

  async createCatalogProduct(
    orgId: string,
    payload: {
      name: string;
      shortDescription?: string;
      description?: string;
      categoryName?: string;
      baseSku?: string;
      defaultPrice: number;
      defaultCompareAtPrice?: number | null;
      defaultCurrency?: string;
      defaultRequiresShipping?: boolean;
      defaultAvailableForPickup?: boolean;
      defaultLowStockThreshold?: number;
      assignToBranchIds?: string[];
    }
  ): Promise<OrgCatalogProduct> {
    const res = await fetchApi<{ success: boolean; data: OrgCatalogProduct }>(
      `/organizations/${orgId}/catalog`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateCatalogProduct(
    orgId: string,
    catalogProductId: string,
    payload: {
      name?: string;
      shortDescription?: string | null;
      description?: string | null;
      categoryName?: string | null;
      baseSku?: string | null;
      defaultPrice?: number;
      defaultLowStockThreshold?: number;
      isActive?: boolean;
      syncToBranches?: boolean;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: OrgCatalogProduct }>(
      `/organizations/${orgId}/catalog/${catalogProductId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async assignCatalogToBranches(orgId: string, catalogProductId: string, branchIds: string[]) {
    const res = await fetchApi<{ success: boolean; data: any[] }>(
      `/organizations/${orgId}/catalog/${catalogProductId}/assign`,
      {
        method: 'POST',
        body: JSON.stringify({ branchIds }),
      }
    );
    return res.data;
  },

  async updateBranchProductOverride(
    orgId: string,
    cafeId: string,
    productId: string,
    payload: {
      isAvailable?: boolean;
      useCustomPrice?: boolean;
      overridePrice?: number | null;
      useCustomSku?: boolean;
      overrideSku?: string | null;
      overrideRequiresShipping?: boolean | null;
      overrideAvailableForPickup?: boolean | null;
      overrideLowStockThreshold?: number | null;
      lockFromCatalogSync?: boolean;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/branches/${cafeId}/products/${productId}/override`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Inventory & Transfers ----
  async getInventory(
    orgId: string,
    params?: { cafeId?: string; lowStockOnly?: boolean; search?: string }
  ): Promise<{
    items: ConsolidatedInventoryItem[];
    recentTransactions: InventoryTransactionItem[];
    summary: {
      totalSkuEntries: number;
      totalUnitsOnHand: number;
      totalAvailableUnits: number;
      lowStockCount: number;
      outOfStockCount: number;
    };
  }> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/inventory${qs}`
    );
    return res.data;
  },

  async adjustInventory(
    orgId: string,
    cafeId: string,
    productId: string,
    payload: { deltaQuantity: number; reason?: string }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/branches/${cafeId}/inventory/${productId}/adjust`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async listTransfers(
    orgId: string,
    params?: { cafeId?: string; status?: InventoryTransferStatus }
  ): Promise<InventoryTransferItem[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem[] }>(
      `/organizations/${orgId}/transfers${qs}`
    );
    return res.data;
  },

  async createTransfer(
    orgId: string,
    payload: {
      sourceCafeId: string;
      destinationCafeId: string;
      notes?: string;
      items: Array<{ sourceProductId: string; requestedQuantity: number }>;
    }
  ): Promise<InventoryTransferItem> {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async approveTransfer(orgId: string, transferId: string) {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers/${transferId}/approve`,
      { method: 'POST' }
    );
    return res.data;
  },

  async rejectTransfer(orgId: string, transferId: string, reason: string) {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers/${transferId}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
    return res.data;
  },

  async dispatchTransfer(orgId: string, transferId: string) {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers/${transferId}/dispatch`,
      { method: 'POST' }
    );
    return res.data;
  },

  async receiveTransfer(orgId: string, transferId: string) {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers/${transferId}/receive`,
      { method: 'POST' }
    );
    return res.data;
  },

  async cancelTransfer(orgId: string, transferId: string, reason?: string) {
    const res = await fetchApi<{ success: boolean; data: InventoryTransferItem }>(
      `/organizations/${orgId}/transfers/${transferId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    );
    return res.data;
  },

  // ---- Orders, Reservations & Events ----
  async listOrders(
    orgId: string,
    params?: {
      cafeId?: string;
      status?: string;
      paymentStatus?: string;
      fulfillmentMethod?: string;
      search?: string;
      page?: number;
      limit?: number;
    }
  ): Promise<{
    orders: OrgOrderItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: any }>(`/organizations/${orgId}/orders${qs}`);
    return res.data;
  },

  async listReservationsAndEvents(
    orgId: string,
    cafeId?: string
  ): Promise<{ reservations: any[]; events: any[] }> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/reservations-events${qs}`
    );
    return res.data;
  },

  async createBranchEvent(
    orgId: string,
    payload: {
      cafeId: string;
      title: string;
      description: string;
      startAt: string;
      endAt: string;
      location?: string;
      capacity?: number;
      price?: number;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(`/organizations/${orgId}/events`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  // ---- Marketing, Ads & Loyalty ----
  async listMarketing(
    orgId: string,
    cafeId?: string
  ): Promise<{
    campaigns: any[];
    adCampaigns: any[];
    loyaltyPrograms: any[];
    loyaltyScope: OrganizationLoyaltyScope;
  }> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/marketing${qs}`
    );
    return res.data;
  },

  async createPromotionalCampaign(
    orgId: string,
    payload: {
      name: string;
      description: string;
      discountValueType?: 'PERCENTAGE' | 'FIXED_AMOUNT';
      discountValue: number;
      maxDiscountAmount?: number | null;
      minOrderAmount?: number | null;
      startAt: string;
      endAt: string;
      eligibleBranchIds: string[];
      couponCode?: string;
      activateImmediately?: boolean;
      usageLimitTotal?: number | null;
      usageLimitPerCustomer?: number | null;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/marketing/campaigns`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async configureLoyalty(
    orgId: string,
    payload: {
      primaryCafeId: string;
      name: string;
      description?: string;
      pointsPerVisit?: number;
      minimumRedemptionPoints?: number;
      loyaltyScope: OrganizationLoyaltyScope;
      participatingBranchIds: string[];
      activateProgram?: boolean;
    }
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/organizations/${orgId}/loyalty/configure`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  // ---- Analytics & Exports ----
  async getAnalytics(
    orgId: string,
    params?: {
      cafeId?: string;
      preset?: string;
      from?: string;
      to?: string;
      timezone?: string;
      granularity?: string;
    }
  ): Promise<OrgAnalyticsResponse> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: OrgAnalyticsResponse }>(
      `/organizations/${orgId}/analytics${qs}`
    );
    return res.data;
  },

  async exportAnalytics(
    orgId: string,
    format: 'CSV' | 'XLSX' | 'PDF',
    params?: { cafeId?: string; preset?: string; from?: string; to?: string; timezone?: string }
  ) {
    const qs = buildQuery({ format, ...(params || {}) });
    await authenticatedDownload(
      `/api/organizations/${orgId}/analytics/export${qs}`,
      `organization-bi.${format.toLowerCase()}`
    );
  },

  // ---- Admin Governance ----
  async adminListOrganizations(params?: {
    status?: OrganizationStatus | '';
    search?: string;
  }): Promise<AdminOrganizationSummary[]> {
    const qs = buildQuery(params || {});
    const res = await fetchApi<{ success: boolean; data: AdminOrganizationSummary[] }>(
      `/admin/organizations${qs}`
    );
    return res.data;
  },

  async adminGetOrganizationDetail(orgId: string): Promise<any> {
    const res = await fetchApi<{ success: boolean; data: any }>(`/admin/organizations/${orgId}`);
    return res.data;
  },

  async adminApproveOrganization(orgId: string, notes?: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/admin/organizations/${orgId}/approve`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    );
    return res.data;
  },

  async adminSuspendOrganization(
    orgId: string,
    reason: string,
    publicRestrictionsNotes?: string
  ) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/admin/organizations/${orgId}/suspend`,
      {
        method: 'POST',
        body: JSON.stringify({ reason, publicRestrictionsNotes }),
      }
    );
    return res.data;
  },

  async adminRestoreOrganization(orgId: string, notes?: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/admin/organizations/${orgId}/restore`,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    );
    return res.data;
  },
};
