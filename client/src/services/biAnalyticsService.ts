import { fetchApi, getStoredToken } from './api';
import type {
  AdminExecutiveReport,
  AdminPlatformOperationsReport,
  AnalyticsReportScheduleItem,
  BiDataQualityIssue,
  BiDataQualitySeverity,
  BiDataQualityStatus,
  BiExportFormat,
  BiQueryParams,
  BiReportCategory,
  BiReportScope,
  BiScheduleFrequency,
  BiScheduleStatus,
  OwnerBiCafeOption,
  OwnerCustomersReport,
  OwnerDiscoveryReport,
  OwnerLoyaltySupportReport,
  OwnerMarketingReport,
  OwnerOverviewReport,
  OwnerProductsReport,
  OwnerReservationsReport,
  OwnerReviewsReport,
  OwnerSalesReport,
  StoredAnalyticsReport,
} from '../types/biAnalytics';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') {
      sp.set(key, String(val));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function authenticatedDownload(url: string, options: RequestInit, fallbackFilename: string) {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
    headers['x-auth-token'] = token;
  }
  const response = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
  if (!response.ok) {
    let message = 'Download failed';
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

export const biAnalyticsApi = {
  // --- Owner BI ---
  async getOwnerCafes(): Promise<OwnerBiCafeOption[]> {
    const res = await fetchApi<{ success: boolean; data: OwnerBiCafeOption[] }>(
      '/owner/analytics/cafes'
    );
    return res.data;
  },

  async getOwnerOverview(cafeId: string, q: BiQueryParams): Promise<OwnerOverviewReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerOverviewReport }>(
      `/owner/analytics/overview${qs}`
    );
    return res.data;
  },

  async getOwnerSales(cafeId: string, q: BiQueryParams): Promise<OwnerSalesReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerSalesReport }>(
      `/owner/analytics/sales${qs}`
    );
    return res.data;
  },

  async getOwnerProducts(
    cafeId: string,
    q: BiQueryParams & { page?: number; limit?: number; search?: string; sortBy?: string }
  ): Promise<OwnerProductsReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerProductsReport }>(
      `/owner/analytics/products${qs}`
    );
    return res.data;
  },

  async getOwnerCustomers(cafeId: string, q: BiQueryParams): Promise<OwnerCustomersReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerCustomersReport }>(
      `/owner/analytics/customers${qs}`
    );
    return res.data;
  },

  async getOwnerDiscovery(cafeId: string, q: BiQueryParams): Promise<OwnerDiscoveryReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerDiscoveryReport }>(
      `/owner/analytics/discovery${qs}`
    );
    return res.data;
  },

  async getOwnerReviews(cafeId: string, q: BiQueryParams): Promise<OwnerReviewsReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerReviewsReport }>(
      `/owner/analytics/reviews${qs}`
    );
    return res.data;
  },

  async getOwnerReservations(cafeId: string, q: BiQueryParams): Promise<OwnerReservationsReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerReservationsReport }>(
      `/owner/analytics/reservations${qs}`
    );
    return res.data;
  },

  async getOwnerMarketing(cafeId: string, q: BiQueryParams): Promise<OwnerMarketingReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerMarketingReport }>(
      `/owner/analytics/marketing${qs}`
    );
    return res.data;
  },

  async getOwnerLoyaltyAndSupport(
    cafeId: string,
    q: BiQueryParams
  ): Promise<OwnerLoyaltySupportReport> {
    const qs = buildQuery({ ...q, cafeId });
    const res = await fetchApi<{ success: boolean; data: OwnerLoyaltySupportReport }>(
      `/owner/analytics/loyalty${qs}`
    );
    return res.data;
  },

  // --- Admin Executive & Operations BI ---
  async getAdminExecutive(q: BiQueryParams): Promise<AdminExecutiveReport> {
    const qs = buildQuery({ ...q });
    const res = await fetchApi<{ success: boolean; data: AdminExecutiveReport }>(
      `/admin/analytics/executive${qs}`
    );
    return res.data;
  },

  async getAdminPlatformOperations(q: BiQueryParams): Promise<AdminPlatformOperationsReport> {
    const qs = buildQuery({ ...q });
    const res = await fetchApi<{ success: boolean; data: AdminPlatformOperationsReport }>(
      `/admin/analytics/platform${qs}`
    );
    return res.data;
  },

  async generateDailySnapshots(targetDate?: string) {
    const res = await fetchApi<{ success: boolean; data: any }>('/admin/analytics/snapshot', {
      method: 'POST',
      body: JSON.stringify(targetDate ? { targetDate } : {}),
    });
    return res.data;
  },

  // --- Exports & Reports ---
  async listReports(cafeId?: string): Promise<StoredAnalyticsReport[]> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: StoredAnalyticsReport[] }>(
      `/analytics/reports${qs}`
    );
    return res.data;
  },

  async exportAndDownloadReport(payload: {
    scope: BiReportScope;
    category: BiReportCategory;
    format: BiExportFormat;
    cafeId?: string | null;
    preset?: string;
    from?: string;
    to?: string;
    timezone?: string;
    compareMode?: string;
  }) {
    const ext = payload.format.toLowerCase();
    await authenticatedDownload(
      '/api/analytics/reports/export?download=true',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      `cafefinder-${payload.category.toLowerCase()}.${ext}`
    );
  },

  async downloadStoredReport(reportId: string, filename: string) {
    await authenticatedDownload(
      `/api/analytics/reports/${reportId}/download`,
      { method: 'GET' },
      filename
    );
  },

  // --- Scheduled Reports ---
  async listSchedules(cafeId?: string): Promise<AnalyticsReportScheduleItem[]> {
    const qs = buildQuery({ cafeId });
    const res = await fetchApi<{ success: boolean; data: AnalyticsReportScheduleItem[] }>(
      `/analytics/reports/schedules${qs}`
    );
    return res.data;
  },

  async createSchedule(payload: {
    scope: BiReportScope;
    category: BiReportCategory;
    format: BiExportFormat;
    frequency: BiScheduleFrequency;
    cafeId?: string | null;
    name: string;
    timezone?: string;
    respectPreferences?: boolean;
    includeComparison?: boolean;
  }): Promise<AnalyticsReportScheduleItem> {
    const res = await fetchApi<{ success: boolean; data: AnalyticsReportScheduleItem }>(
      '/analytics/reports/schedules',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
    return res.data;
  },

  async updateScheduleStatus(scheduleId: string, status: BiScheduleStatus) {
    const res = await fetchApi<{ success: boolean; data: AnalyticsReportScheduleItem }>(
      `/analytics/reports/schedules/${scheduleId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
    return res.data;
  },

  async deleteSchedule(scheduleId: string) {
    return fetchApi<{ success: boolean; data: { deleted: boolean } }>(
      `/analytics/reports/schedules/${scheduleId}`,
      { method: 'DELETE' }
    );
  },

  async runScheduleNow(scheduleId: string) {
    const res = await fetchApi<{ success: boolean; data: any }>(
      `/analytics/reports/schedules/${scheduleId}/run`,
      { method: 'POST' }
    );
    return res.data;
  },

  // --- Admin Data Quality ---
  async listDataQualityIssues(params: {
    status?: BiDataQualityStatus;
    severity?: BiDataQualitySeverity;
    issueCode?: string;
    page?: number;
    limit?: number;
  }) {
    const qs = buildQuery(params);
    const res = await fetchApi<{
      success: boolean;
      data: {
        issues: BiDataQualityIssue[];
        summary: Array<{ status: BiDataQualityStatus; severity: BiDataQualitySeverity; count: number }>;
        pagination: { page: number; limit: number; total: number; totalPages: number };
      };
    }>(`/admin/analytics/data-quality${qs}`);
    return res.data;
  },

  async runDataQualityScan() {
    const res = await fetchApi<{
      success: boolean;
      data: { scannedAt: string; detectedCount: number };
    }>('/admin/analytics/data-quality/scan', { method: 'POST' });
    return res.data;
  },

  async updateDataQualityIssue(
    issueId: string,
    status: BiDataQualityStatus,
    resolutionNotes?: string
  ) {
    const res = await fetchApi<{ success: boolean; data: BiDataQualityIssue }>(
      `/admin/analytics/data-quality/${issueId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status, resolutionNotes }),
      }
    );
    return res.data;
  },

  async executeDataQualityRepair(
    actionType:
      | 'RECOMPUTE_CAFE_RATINGS'
      | 'GENERATE_MISSING_SNAPSHOTS'
      | 'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
    targetDate?: string
  ) {
    const res = await fetchApi<{
      success: boolean;
      data: { actionType: string; detail: Record<string, unknown>; executedAt: string };
    }>('/admin/analytics/data-quality/repair', {
      method: 'POST',
      body: JSON.stringify({ actionType, targetDate }),
    });
    return res.data;
  },
};

export function formatMoney(amount: number, currency = 'PHP'): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: (currency || 'PHP').toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${(currency || 'PHP').toUpperCase()} ${amount.toFixed(2)}`;
  }
}
