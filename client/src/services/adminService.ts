import { fetchApi } from './api';
import { 
  AdminDashboardStats, 
  CafeSubmission, 
  CafeReview, 
  Cafe, 
  User, 
  ActivityLog,
  CafeStatus,
  ReviewStatus,
  UserStatus,
  PaginatedResponse,
  ApiResponse
} from '../types';

export const adminService = {
  // Dashboard
  async getDashboardStats(): Promise<ApiResponse<AdminDashboardStats>> {
    return fetchApi<ApiResponse<AdminDashboardStats>>('/admin/dashboard');
  },

  // Cafe Submissions
  async getSubmissions(params: { status?: string; search?: string; page?: number; limit?: number }): Promise<PaginatedResponse<CafeSubmission>> {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.search) query.append('search', params.search);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<CafeSubmission>>(`/admin/cafe-submissions?${query.toString()}`);
  },

  async getSubmissionById(id: string): Promise<ApiResponse<CafeSubmission>> {
    return fetchApi<ApiResponse<CafeSubmission>>(`/admin/cafe-submissions/${id}`);
  },

  async approveSubmission(id: string): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafe-submissions/${id}/approve`, {
      method: 'POST'
    });
  },

  async rejectSubmission(id: string, reason: string): Promise<ApiResponse<CafeSubmission>> {
    return fetchApi<ApiResponse<CafeSubmission>>(`/admin/cafe-submissions/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },

  async reopenSubmission(id: string): Promise<ApiResponse<CafeSubmission>> {
    return fetchApi<ApiResponse<CafeSubmission>>(`/admin/cafe-submissions/${id}/reopen`, {
      method: 'POST'
    });
  },

  // Reviews
  async getReviews(params: { status?: string; search?: string; page?: number; limit?: number }): Promise<PaginatedResponse<CafeReview>> {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.search) query.append('search', params.search);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<CafeReview>>(`/admin/reviews?${query.toString()}`);
  },

  async getReviewById(id: string): Promise<ApiResponse<CafeReview>> {
    return fetchApi<ApiResponse<CafeReview>>(`/admin/reviews/${id}`);
  },

  async approveReview(id: string): Promise<ApiResponse<CafeReview>> {
    return fetchApi<ApiResponse<CafeReview>>(`/admin/reviews/${id}/approve`, {
      method: 'POST'
    });
  },

  async rejectReview(id: string): Promise<ApiResponse<CafeReview>> {
    return fetchApi<ApiResponse<CafeReview>>(`/admin/reviews/${id}/reject`, {
      method: 'POST'
    });
  },

  async hideReview(id: string): Promise<ApiResponse<CafeReview>> {
    return fetchApi<ApiResponse<CafeReview>>(`/admin/reviews/${id}/hide`, {
      method: 'POST'
    });
  },

  async restoreReview(id: string): Promise<ApiResponse<CafeReview>> {
    return fetchApi<ApiResponse<CafeReview>>(`/admin/reviews/${id}/restore`, {
      method: 'POST'
    });
  },

  async deleteReviewPhoto(reviewId: string, photoId: string): Promise<ApiResponse<void>> {
    return fetchApi<ApiResponse<void>>(`/admin/reviews/${reviewId}/photos/${photoId}`, {
      method: 'DELETE'
    });
  },

  // Cafes
  async getCafes(params: { 
    status?: string; 
    verified?: boolean; 
    featured?: boolean; 
    trending?: boolean; 
    isOpen247?: boolean;
    city?: string;
    search?: string; 
    sortBy?: string;
    page?: number; 
    limit?: number 
  }): Promise<PaginatedResponse<Cafe>> {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.verified !== undefined) query.append('verified', params.verified.toString());
    if (params.featured !== undefined) query.append('featured', params.featured.toString());
    if (params.trending !== undefined) query.append('trending', params.trending.toString());
    if (params.isOpen247 !== undefined) query.append('isOpen247', params.isOpen247.toString());
    if (params.city) query.append('city', params.city);
    if (params.search) query.append('search', params.search);
    if (params.sortBy) query.append('sortBy', params.sortBy);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<Cafe>>(`/admin/cafes?${query.toString()}`);
  },

  async getCafeById(id: string): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafes/${id}`);
  },

  async updateCafeStatus(id: string, status: CafeStatus): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafes/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  async toggleCafeFlag(id: string, flag: 'verified' | 'featured' | 'trending' | 'isOpen247', value: boolean): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafes/${id}/toggle-flag`, {
      method: 'PATCH',
      body: JSON.stringify({ flag, value })
    });
  },

  async updateCafePaymentModes(id: string, acceptedPayments: string[]): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafes/${id}/payment-modes`, {
      method: 'PATCH',
      body: JSON.stringify({ acceptedPayments })
    });
  },

  async updateCafeOwner(id: string, ownerId: string | null): Promise<ApiResponse<Cafe>> {
    return fetchApi<ApiResponse<Cafe>>(`/admin/cafes/${id}/owner`, {
      method: 'PATCH',
      body: JSON.stringify({ ownerId })
    });
  },

  // Users
  async getUsers(params: { role?: string; status?: string; search?: string; page?: number; limit?: number }): Promise<PaginatedResponse<User>> {
    const query = new URLSearchParams();
    if (params.role) query.append('role', params.role);
    if (params.status) query.append('status', params.status);
    if (params.search) query.append('search', params.search);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<User>>(`/admin/users?${query.toString()}`);
  },

  async getUserById(id: string): Promise<ApiResponse<User>> {
    return fetchApi<ApiResponse<User>>(`/admin/users/${id}`);
  },

  async updateUser(id: string, data: any): Promise<ApiResponse<User>> {
    return fetchApi<ApiResponse<User>>(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  },

  async createUser(data: any): Promise<ApiResponse<User>> {
    return fetchApi<ApiResponse<User>>('/admin/users', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async updateUserStatus(id: string, status: UserStatus): Promise<ApiResponse<User>> {
    return fetchApi<ApiResponse<User>>(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },

  // Activity Logs
  async getActivityLogs(params: { 
    userId?: string; 
    action?: string; 
    entityType?: string; 
    entityId?: string; 
    search?: string; 
    page?: number; 
    limit?: number 
  }): Promise<PaginatedResponse<ActivityLog>> {
    const query = new URLSearchParams();
    if (params.userId) query.append('userId', params.userId);
    if (params.action) query.append('action', params.action);
    if (params.entityType) query.append('entityType', params.entityType);
    if (params.entityId) query.append('entityId', params.entityId);
    if (params.search) query.append('search', params.search);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<ActivityLog>>(`/admin/activity-logs?${query.toString()}`);
  },

  // System
  async getSystemStatus(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/status');
  },

  async getDiagnostics(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/diagnostics');
  },

  async getSecurityOverview(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/security');
  },

  async toggleMaintenanceMode(enabled: boolean): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/maintenance', {
      method: 'POST',
      body: JSON.stringify({ enabled })
    });
  },

  async runBackup(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/backup', {
      method: 'POST'
    });
  },

  async runCleanup(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/cleanup', {
      method: 'POST'
    });
  },

  async getDataIntegrityReport(): Promise<any> {
    const response = await fetchApi<ApiResponse<any>>('/admin/system/data-integrity');
    return response.data;
  },

  // Alerts
  async getAlerts(params: { status?: string; severity?: string } = {}): Promise<ApiResponse<any[]>> {
    const query = new URLSearchParams();
    if (params.status) query.append('status', params.status);
    if (params.severity) query.append('severity', params.severity);
    return fetchApi<ApiResponse<any[]>>(`/admin/system/alerts?${query.toString()}`);
  },

  async acknowledgeAlert(id: string): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>(`/admin/system/alerts/${id}/acknowledge`, {
      method: 'POST'
    });
  },

  async resolveAlert(id: string): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>(`/admin/system/alerts/${id}/resolve`, {
      method: 'POST'
    });
  },

  async recalculateCafeRatings(id: string): Promise<any> {
    const response = await fetchApi<ApiResponse<any>>(`/admin/system/cafes/${id}/recalculate-ratings`, {
      method: 'POST'
    });
    return response.data;
  },

  async repairOrphanedReviews(): Promise<any> {
    const response = await fetchApi<ApiResponse<any>>('/admin/system/reviews/repair-orphans', {
      method: 'POST'
    });
    return response.data;
  },

  async cleanupMedia(type: 'missing' | 'orphaned'): Promise<any> {
    const response = await fetchApi<ApiResponse<any>>(`/admin/system/media/cleanup?type=${type}`, {
      method: 'POST'
    });
    return response.data;
  },

  async findDuplicateCafes(params?: { name: string; city: string; address: string }): Promise<any> {
    const query = params ? new URLSearchParams(params).toString() : '';
    const response = await fetchApi<ApiResponse<any>>(`/admin/system/cafes/duplicates${query ? `?${query}` : ''}`);
    return response.data;
  },

  async getDeployments(params?: { page?: number; limit?: number }): Promise<ApiResponse<{ deployments: any[]; pagination: any }>> {
    const query = new URLSearchParams();
    if (params?.page) query.append('page', params.page.toString());
    if (params?.limit) query.append('limit', params.limit.toString());
    return fetchApi<ApiResponse<{ deployments: any[]; pagination: any }>>(`/admin/system/deployments?${query.toString()}`);
  },

  async getReleaseMetadata(): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/release');
  },

  async getChangelog(limit: number = 25): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>(`/admin/system/changelog?limit=${limit}`);
  },

  async bumpVersion(data: {
    bump?: 'auto' | 'patch' | 'minor' | 'major';
    changeType?: 'feature' | 'fix' | 'update';
    note?: string;
    force?: boolean;
  }): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>('/admin/system/version/bump', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  // Jobs
  async getMaintenanceJobs(): Promise<ApiResponse<any[]>> {
    return fetchApi<ApiResponse<any[]>>('/admin/system/jobs');
  },

  async getJobRuns(limit: number = 20): Promise<ApiResponse<any[]>> {
    return fetchApi<ApiResponse<any[]>>(`/admin/system/jobs/runs?limit=${limit}`);
  },

  async runJob(jobName: string): Promise<ApiResponse<{ executionId: string }>> {
    return fetchApi<ApiResponse<{ executionId: string }>>(`/admin/system/jobs/${jobName}/run`, {
      method: 'POST'
    });
  },

  // Collections
  async getCollections(params: { search?: string; visibility?: string; page?: number; limit?: number }): Promise<PaginatedResponse<any>> {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.visibility) query.append('visibility', params.visibility);
    if (params.page) query.append('page', params.page.toString());
    if (params.limit) query.append('limit', params.limit.toString());

    return fetchApi<PaginatedResponse<any>>(`/admin/collections?${query.toString()}`);
  },

  async getCollectionById(id: string): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>(`/admin/collections/${id}`);
  },

  async deleteCollection(id: string): Promise<ApiResponse<void>> {
    return fetchApi<ApiResponse<void>>(`/admin/collections/${id}`, {
      method: 'DELETE'
    });
  },

  async updateCollectionVisibility(id: string, visibility: 'PRIVATE' | 'PUBLIC'): Promise<ApiResponse<any>> {
    return fetchApi<ApiResponse<any>>(`/admin/collections/${id}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility })
    });
  },

  // Sandbox Payments per Enabled Cafe Payment Method
  async getSandboxOverview(params?: {
    search?: string;
    city?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<ApiResponse<AdminSandboxOverviewData>> {
    const query = new URLSearchParams();
    if (params?.search) query.append('search', params.search);
    if (params?.city) query.append('city', params.city);
    if (params?.status) query.append('status', params.status);
    if (params?.page) query.append('page', params.page.toString());
    if (params?.limit) query.append('limit', params.limit.toString());
    const qs = query.toString();
    return fetchApi<ApiResponse<AdminSandboxOverviewData>>(
      `/admin/sandbox-payments${qs ? `?${qs}` : ''}`
    );
  },

  async getCafeSandboxPayments(cafeId: string): Promise<ApiResponse<CafeSandboxOverviewData>> {
    return fetchApi<ApiResponse<CafeSandboxOverviewData>>(`/admin/cafes/${cafeId}/sandbox-payments`);
  },

  async saveCafeSandboxConfig(
    cafeId: string,
    method: string,
    payload: Partial<SandboxPaymentConfig>
  ): Promise<ApiResponse<SandboxPaymentConfig>> {
    return fetchApi<ApiResponse<SandboxPaymentConfig>>(
      `/admin/cafes/${cafeId}/sandbox-payments/configs/${encodeURIComponent(method)}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async generateCafeSandboxConfigs(
    cafeId: string,
    method?: string,
    overwriteExisting: boolean = true
  ): Promise<ApiResponse<{ generatedCount: number; methods: string[]; configs: SandboxPaymentConfig[] }>> {
    return fetchApi<ApiResponse<{ generatedCount: number; methods: string[]; configs: SandboxPaymentConfig[] }>>(
      `/admin/cafes/${cafeId}/sandbox-payments/configs/generate`,
      {
        method: 'POST',
        body: JSON.stringify({ method, overwriteExisting }),
      }
    );
  },

  async deleteCafeSandboxConfig(
    cafeId: string,
    method: string
  ): Promise<ApiResponse<{ deleted: boolean; method: string }>> {
    return fetchApi<ApiResponse<{ deleted: boolean; method: string }>>(
      `/admin/cafes/${cafeId}/sandbox-payments/configs/${encodeURIComponent(method)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async generateCafeSandboxPayment(
    cafeId: string,
    payload: {
      method: string;
      amount: number;
      currency?: string;
      customerName?: string;
      customerEmail?: string;
      description?: string;
      simulateStatus?: 'PENDING' | 'PAID' | 'FAILED';
    }
  ): Promise<ApiResponse<{ payment: SandboxPaymentRecord; config: SandboxPaymentConfig }>> {
    return fetchApi<ApiResponse<{ payment: SandboxPaymentRecord; config: SandboxPaymentConfig }>>(
      `/admin/cafes/${cafeId}/sandbox-payments/generate`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async updateSandboxPaymentStatus(
    paymentId: string,
    status: 'PENDING' | 'PAID' | 'FAILED',
    failureReason?: string
  ): Promise<ApiResponse<SandboxPaymentRecord>> {
    return fetchApi<ApiResponse<SandboxPaymentRecord>>(
      `/admin/sandbox-payments/${encodeURIComponent(paymentId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, failureReason }),
      }
    );
  },
};

export interface SandboxPaymentConfig {
  id: string;
  cafeId: string;
  method: string;
  enabled: boolean;
  providerName: string;
  merchantId: string;
  publicKey: string;
  secretKey: string;
  accountLabel: string;
  accountNumber: string;
  webhookSecret: string;
  callbackUrl: string;
  instructions: string;
  autoApproveTestPayments: boolean;
  updatedByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SandboxPaymentRecord {
  id: string;
  cafeId: string;
  configId: string | null;
  method: string;
  referenceCode: string;
  checkoutToken: string;
  qrOrAuthPayload: string;
  amount: number;
  currency: string;
  status: 'PENDING' | 'PAID' | 'FAILED';
  customerName: string | null;
  customerEmail: string | null;
  description: string | null;
  failureReason: string | null;
  simulatedByUserId: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  cafe?: {
    id: string;
    name: string;
    slug: string;
    city: string;
  };
}

export interface CafeSandboxMethodSlot {
  method: string;
  label: string;
  isMethodEnabledOnCafe: boolean;
  configured: boolean;
  config: SandboxPaymentConfig | null;
}

export interface CafeSandboxOverviewData {
  cafe: {
    id: string;
    name: string;
    slug: string;
    city: string;
    status: string;
    acceptedPayments: string[];
  };
  methods: CafeSandboxMethodSlot[];
  payments: SandboxPaymentRecord[];
}

export interface AdminSandboxCafeSummary {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
  acceptedPayments: string[];
  configuredMethodsCount: number;
  enabledMethodsCount: number;
  sandboxPaymentsCount: number;
  configs: Array<{
    method: string;
    isMethodEnabledOnCafe: boolean;
    configured: boolean;
    enabled: boolean;
    merchantId: string | null;
    providerName: string | null;
    autoApproveTestPayments: boolean;
    updatedAt: string | null;
  }>;
}

export interface AdminSandboxOverviewData {
  cafes: AdminSandboxCafeSummary[];
  recentPayments: SandboxPaymentRecord[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

