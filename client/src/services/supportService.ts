import { fetchApi, getStoredToken } from './api';
import {
  SupportCategory,
  SupportCase,
  SupportCaseAttachment,
  SupportCaseMessage,
  SupportCaseStatus,
  SupportPriority,
  SupportMessageVisibility,
  SupportResolutionOutcome,
  SupportAnalytics,
  SupportSlaConfiguration,
  CustomerLinkableRecords,
} from '../types/support';

export const supportService = {
  // ---- Customer Support Endpoints ----

  async getLinkableRecords() {
    return fetchApi<{ success: boolean; data: CustomerLinkableRecords }>('/support/linkable-records');
  },

  async listMyCases(params?: { status?: string; category?: string; page?: number; limit?: number }) {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.category) q.set('category', params.category);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return fetchApi<{
      success: boolean;
      data: {
        cases: SupportCase[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    }>(`/support/cases${qs ? `?${qs}` : ''}`);
  },

  async createCustomerCase(payload: {
    category: SupportCategory;
    subject: string;
    description: string;
    priority?: SupportPriority;
    cafeId?: string | null;
    orderId?: string | null;
    returnRequestId?: string | null;
    refundId?: string | null;
    inquiryId?: string | null;
    referenceType?: string | null;
    referenceId?: string | null;
  }) {
    return fetchApi<{ success: boolean; data: SupportCase }>('/support/cases', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getMyCaseById(caseId: string) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/support/cases/${caseId}`);
  },

  async addCustomerMessage(caseId: string, body: string) {
    return fetchApi<{ success: boolean; data: SupportCaseMessage }>(`/support/cases/${caseId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  },

  async transitionMyCase(caseId: string, action: 'REOPEN' | 'CLOSE' | 'CANCEL', reason?: string) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/support/cases/${caseId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ action, reason }),
    });
  },

  // ---- Private Attachments ----

  async uploadAttachment(
    caseId: string,
    file: File,
    options?: { messageId?: string; visibilityScope?: SupportMessageVisibility }
  ) {
    const form = new FormData();
    form.append('file', file);
    if (options?.messageId) form.append('messageId', options.messageId);
    if (options?.visibilityScope) form.append('visibilityScope', options.visibilityScope);

    return fetchApi<{ success: boolean; data: SupportCaseAttachment }>(
      `/support/cases/${caseId}/attachments`,
      {
        method: 'POST',
        body: form,
      }
    );
  },

  async deleteAttachment(attachmentId: string) {
    return fetchApi<{ success: boolean; data: { removed: boolean; attachmentId: string } }>(
      `/support/attachments/${attachmentId}`,
      { method: 'DELETE' }
    );
  },

  /**
   * Fetches a private attachment with Bearer credentials and returns a local object URL
   * so evidence renders securely inside React without exposing files via public /uploads URLs.
   */
  async fetchAuthorizedAttachmentObjectUrl(attachmentId: string): Promise<string> {
    const headers: Record<string, string> = {};
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
      headers['x-auth-token'] = token;
    }

    const res = await fetch(`/api/support/attachments/${attachmentId}`, {
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      throw new Error('Unable to load private attachment');
    }
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },

  // ---- Owner Portal Endpoints ----

  async getOwnerAnalytics(cafeId?: string) {
    const q = cafeId ? `?cafeId=${encodeURIComponent(cafeId)}` : '';
    return fetchApi<{ success: boolean; data: SupportAnalytics }>(`/owner/support/analytics${q}`);
  },

  async listOwnerCases(params?: {
    cafeId?: string;
    status?: string;
    category?: string;
    priority?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const q = new URLSearchParams();
    if (params?.cafeId) q.set('cafeId', params.cafeId);
    if (params?.status) q.set('status', params.status);
    if (params?.category) q.set('category', params.category);
    if (params?.priority) q.set('priority', params.priority);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return fetchApi<{
      success: boolean;
      data: {
        cafes: { id: string; name: string; slug: string }[];
        cases: SupportCase[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    }>(`/owner/support/cases${qs ? `?${qs}` : ''}`);
  },

  async getOwnerCaseById(caseId: string) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/owner/support/cases/${caseId}`);
  },

  async addOwnerMessage(caseId: string, body: string, isInternalNote = false) {
    return fetchApi<{ success: boolean; data: SupportCaseMessage }>(
      `/owner/support/cases/${caseId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body, isInternalNote }),
      }
    );
  },

  async updateOwnerCaseStatus(
    caseId: string,
    status: 'IN_PROGRESS' | 'WAITING_FOR_CUSTOMER' | 'ESCALATED',
    reason?: string
  ) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/owner/support/cases/${caseId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  },

  // ---- Admin Support Operations Endpoints ----

  async getAdminAnalytics(cafeId?: string) {
    const q = cafeId ? `?cafeId=${encodeURIComponent(cafeId)}` : '';
    return fetchApi<{ success: boolean; data: SupportAnalytics }>(`/admin/support/analytics${q}`);
  },

  async getAdminSlaConfigs() {
    return fetchApi<{ success: boolean; data: SupportSlaConfiguration[] }>('/admin/support/sla');
  },

  async updateAdminSlaConfig(
    priority: SupportPriority,
    payload: {
      firstResponseTargetMinutes: number;
      resolutionTargetMinutes: number;
      isBusinessHoursTarget?: boolean;
      businessHoursStart?: string;
      businessHoursEnd?: string;
      businessTimezone?: string;
    }
  ) {
    return fetchApi<{ success: boolean; data: SupportSlaConfiguration }>(
      `/admin/support/sla/${priority}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async listAdminCases(params?: {
    search?: string;
    status?: string;
    category?: string;
    priority?: string;
    assignedAdminId?: string;
    cafeId?: string;
    overdueOnly?: boolean;
    page?: number;
    limit?: number;
  }) {
    const q = new URLSearchParams();
    if (params?.search) q.set('search', params.search);
    if (params?.status) q.set('status', params.status);
    if (params?.category) q.set('category', params.category);
    if (params?.priority) q.set('priority', params.priority);
    if (params?.assignedAdminId) q.set('assignedAdminId', params.assignedAdminId);
    if (params?.cafeId) q.set('cafeId', params.cafeId);
    if (params?.overdueOnly) q.set('overdueOnly', 'true');
    if (params?.page) q.set('page', String(params.page));
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return fetchApi<{
      success: boolean;
      data: {
        cases: SupportCase[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
        staffAdmins: { id: string; name: string; email: string }[];
        cafes: { id: string; name: string; city: string; ownerId?: string | null }[];
      };
    }>(`/admin/support/cases${qs ? `?${qs}` : ''}`);
  },

  async getAdminCaseById(caseId: string) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/admin/support/cases/${caseId}`);
  },

  async assignAdminCase(
    caseId: string,
    payload: { assignedAdminId?: string | null; assignedOwnerId?: string | null; notes?: string }
  ) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/admin/support/cases/${caseId}/assign`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async addAdminMessage(
    caseId: string,
    body: string,
    mode: 'PUBLIC_REPLY' | 'INTERNAL_OWNER_ADMIN' | 'INTERNAL_ADMIN_ONLY'
  ) {
    return fetchApi<{ success: boolean; data: SupportCaseMessage }>(
      `/admin/support/cases/${caseId}/messages`,
      {
        method: 'POST',
        body: JSON.stringify({ body, mode }),
      }
    );
  },

  async adminUpdateCase(
    caseId: string,
    payload: {
      status?: SupportCaseStatus;
      priority?: SupportPriority;
      cafeId?: string | null;
      orderId?: string | null;
      returnRequestId?: string | null;
      refundId?: string | null;
      escalationReason?: string;
      statusReason?: string;
    }
  ) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/admin/support/cases/${caseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async recordResolution(
    caseId: string,
    payload: {
      outcome: SupportResolutionOutcome;
      summary: string;
      investigationNotes?: string;
      customerVisibleNotes?: string;
      recommendedRefundAmount?: number | null;
      approvedRefundAmount?: number | null;
      linkedOrderId?: string | null;
      linkedReturnId?: string | null;
      linkedRefundId?: string | null;
      markResolved?: boolean;
    }
  ) {
    return fetchApi<{ success: boolean; data: SupportCase }>(`/admin/support/cases/${caseId}/resolve`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteAdminCase(caseId: string) {
    return fetchApi<{ success: boolean; data: { deleted: boolean; caseId: string } }>(
      `/admin/support/cases/${caseId}`,
      { method: 'DELETE' }
    );
  },
};
