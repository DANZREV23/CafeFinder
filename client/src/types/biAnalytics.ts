export type BiDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'previous_year'
  | 'custom';

export type BiCompareMode = 'none' | 'previous_period' | 'previous_month' | 'previous_year';
export type BiGranularity = 'day' | 'week' | 'month' | 'year';

export type BiReportScope = 'CAFE' | 'PLATFORM';
export type BiReportCategory =
  | 'OVERVIEW'
  | 'SALES'
  | 'PRODUCTS'
  | 'CUSTOMERS'
  | 'DISCOVERY'
  | 'REVIEWS'
  | 'RESERVATIONS'
  | 'MARKETING'
  | 'ADVERTISING'
  | 'LOYALTY'
  | 'SUPPORT'
  | 'EXECUTIVE';
export type BiExportFormat = 'CSV' | 'XLSX' | 'PDF';
export type BiScheduleFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export type BiScheduleStatus = 'ACTIVE' | 'PAUSED' | 'DISABLED';
export type BiDataQualitySeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type BiDataQualityStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'DISMISSED';

export interface BiQueryParams {
  preset: BiDatePreset;
  from?: string;
  to?: string;
  timezone?: string;
  compareMode: BiCompareMode;
  granularity?: BiGranularity;
  cafeId?: string;
}

export interface MetricDelta {
  current: number;
  previous: number;
  delta: number;
  percentChange: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT';
}

export interface CurrencyFinancialSummary {
  currency: string;
  grossOrderCount: number;
  grossOrderValue: number;
  unpaidOrderCount: number;
  unpaidOrderValue: number;
  paidOrderCount: number;
  paidOrderValue: number;
  confirmedPaymentsCount: number;
  confirmedPaymentsValue: number;
  confirmedRefundsCount: number;
  confirmedRefundsAmount: number;
  netSalesAmount: number;
  averageOrderValuePaid: number;
  promotionalDiscountsAmount: number;
  giftCardSalesCount: number;
  giftCardSalesAmount: number;
  giftCardRedemptionsCount: number;
  giftCardRedeemedAmount: number;
}

export interface FinancialComparisonByCurrency {
  currency: string;
  grossOrderValue: MetricDelta;
  paidOrderValue: MetricDelta;
  netSalesAmount: MetricDelta;
  confirmedRefundsAmount: MetricDelta;
  paidOrderCount: MetricDelta;
  giftCardSalesAmount: MetricDelta;
}

export interface BiMetricDefinition {
  key: string;
  category: string;
  label: string;
  formula: string;
}

export interface OwnerBiCafeOption {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
  ratingAverage: number;
  reviewCount: number;
  timezone: string;
}

export interface BiWindowInfo {
  preset: BiDatePreset;
  timezone: string;
  localStartDate: string;
  localEndDate: string;
  dayCount?: number;
  granularity?: BiGranularity;
  compareMode?: BiCompareMode;
  comparison?: {
    localStartDate: string;
    localEndDate: string;
    dayCount: number;
  } | null;
}

export interface OwnerOverviewReport {
  cafe: {
    id: string;
    name: string;
    slug: string;
    city: string;
    status: string;
    timezone: string;
    lifetimeRatingAverage: number;
    lifetimeApprovedReviewCount: number;
    totalFollowers: number;
  };
  window: BiWindowInfo;
  primaryCurrencyNote: string;
  financialByCurrency: CurrencyFinancialSummary[];
  financialComparisonByCurrency: FinancialComparisonByCurrency[];
  operationalKpis: {
    organicProfileViews: MetricDelta;
    approvedReviews: MetricDelta;
    periodApprovedAvgRating: number;
    prevPeriodApprovedAvgRating: number;
    pendingModerationReviewsCount: number;
    reservationInquiries: MetricDelta;
    totalNonSpamInquiries: number;
    favoritesAdded: number;
    followsAdded: number;
    loyaltyEnrollments: number;
    verifiedAdImpressions: number;
    verifiedAdClicks: number;
    openSupportCasesCount: number;
  };
  timeSeries: Array<{
    period: string;
    profileViews: number;
    ordersPlaced: number;
    paidOrders: number;
    paidRevenueByCurrency: Record<string, number>;
  }>;
  metricDefinitions: BiMetricDefinition[];
  meta?: { cached: boolean; generatedAt: string };
}

export interface OwnerSalesReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  financialByCurrency: CurrencyFinancialSummary[];
  financialComparisonByCurrency: FinancialComparisonByCurrency[];
  totalPlacedOrders: number;
  statusBreakdown: Record<string, number>;
  paymentStatusBreakdown: Record<string, number>;
  paymentMethodBreakdown: Record<string, { count: number; byCurrency: Record<string, number> }>;
  fulfillmentMethodBreakdown: Record<
    string,
    { count: number; paidCount: number; byCurrency: Record<string, number> }
  >;
  returns: {
    totalReturnRequests: number;
    byStatus: Record<string, number>;
  };
  refundsByStatus: Record<string, { count: number; byCurrency: Record<string, number> }>;
  trendSeries: Array<{
    period: string;
    totalOrders: number;
    paidOrders: number;
    cancelledOrFailedOrders: number;
    paidRevenueByCurrency: Record<string, number>;
  }>;
}

export interface OwnerProductsReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  inventorySummary: {
    totalProducts: number;
    publishedCount: number;
    lowStockCount: number;
    outOfStockCount: number;
  };
  categoryBreakdown: Array<{
    categoryName: string;
    productCount: number;
    unitsPaid: number;
    byCurrency: Record<string, number>;
  }>;
  products: Array<{
    productId: string;
    name: string;
    sku: string | null;
    categoryName: string;
    status: string;
    currency: string;
    unitPrice: number;
    stockQuantity: number;
    lowStockThreshold: number;
    isLowStock: boolean;
    isOutOfStock: boolean;
    unitsOrdered: number;
    unitsPaid: number;
    unitsReturned: number;
    unitsRefunded: number;
    returnRatePercent: number;
    grossOrderRevenue: number;
    paidRevenue: number;
  }>;
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface OwnerCustomersReport {
  cafe: { id: string; name: string; timezone: string };
  privacyNotice: string;
  window: BiWindowInfo;
  summary: {
    uniqueRegisteredOrderingCustomers: number;
    newRegisteredOrderingCustomers: number;
    returningRegisteredOrderingCustomers: number;
    repeatCustomerRatePercent: number;
    guestCheckoutOrdersCount: number;
    activeLoyaltyMembers: number;
    loyaltyPointsOutstandingBalance: number;
    lifetimeFavorites: number;
    lifetimeFollowers: number;
  };
}

export interface OwnerDiscoveryReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  organicDiscovery: {
    profileViews: number;
    directionsClicks: number;
    websiteClicks: number;
    phoneClicks: number;
    instagramClicks: number;
    facebookClicks: number;
    productViews: number;
    productOrdersTracked: number;
    favoritesAdded: number;
    inquiriesSubmitted: number;
  };
  paidAdvertisingTraffic: {
    totalVerifiedImpressions: number;
    totalVerifiedClicks: number;
    ctrPercent: number;
    byPlacement: Record<string, { impressions: number; clicks: number; ctrPercent: number }>;
    attributedConversions: Record<string, number>;
  };
}

export interface OwnerReviewsReport {
  cafe: {
    id: string;
    name: string;
    lifetimeApprovedAverage: number;
    lifetimeApprovedCount: number;
  };
  window: BiWindowInfo;
  periodApprovedCount: number;
  periodApprovedAverageRating: number;
  subRatingsAverage: {
    coffee: number | null;
    ambiance: number | null;
    service: number | null;
  };
  ownerResponsesCount: number;
  responseRatePercent: number;
  moderationStatusBreakdown: Record<string, number>;
  approvedRatingDistribution: Record<number, number>;
}

export interface OwnerReservationsReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  reservations: {
    totalNonSpamRequests: number;
    openOrPendingRequests: number;
    respondedOrClosedRequests: number;
    spamFilteredRequests: number;
    byStatus: Record<string, number>;
  };
  allInquiriesByCategory: Record<string, number>;
  events: { totalCreated: number; byStatus: Record<string, number> };
  specials: { totalCreated: number; byStatus: Record<string, number> };
  publishedAnnouncementsCount: number;
}

export interface OwnerMarketingReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  promotions: {
    totalCampaigns: number;
    activeCampaigns: number;
    redeemedCount: number;
    discountsGivenByCurrency: Record<string, number>;
    attributedPaidRevenueByCurrency: Record<string, number>;
    topCoupons: Array<{ code: string; count: number; byCurrency: Record<string, number> }>;
    funnelEvents: Record<string, number>;
  };
  advertising: {
    totalAdCampaigns: number;
    activeAdCampaigns: number;
    verifiedImpressionsInPeriod: number;
    verifiedClicksInPeriod: number;
    suspiciousFilteredEventsInPeriod: number;
    ctrPercent: number;
    totalConversionsInPeriod: number;
    paidOrderConversionsInPeriod: number;
    attributedPaidOrderRevenueByCurrency: Record<string, number>;
    verifiedAdInvoicesPaidByCurrency: Record<string, number>;
    campaigns: Array<{
      id: string;
      name: string;
      status: string;
      placementType: string;
      pricingModel: string;
      currency: string;
      budgetAmount: number;
      spentAmount: number;
      impressions: number;
      clicks: number;
      conversions: number;
    }>;
  };
}

export interface OwnerLoyaltySupportReport {
  cafe: { id: string; name: string; timezone: string };
  window: BiWindowInfo;
  loyalty: {
    note: string;
    program: { id: string; name: string; status: string; pointsPerVisit: number } | null;
    pointsIssuedNonCash: number;
    pointsRedeemedNonCash: number;
    redemptionsByStatus: Record<string, { count: number; pointsSpent: number }>;
  };
  giftCards: {
    activeLiabilityByCurrency: Record<string, { activeCards: number; unredeemedBalance: number }>;
  };
  support: {
    totalCasesInPeriod: number;
    byStatus: Record<string, number>;
    byCategory: Record<string, number>;
    avgFirstResponseHours: number | null;
    avgResolutionHours: number | null;
  };
}

export interface AdminExecutiveReport {
  window: BiWindowInfo;
  platformFootprint: {
    totalUsers: number;
    activeUsers: number;
    totalCafes: number;
    publishedCafes: number;
    cafesByStatus: Record<string, number>;
    activePromotionalCampaigns: number;
    activeAdvertisingCampaigns: number;
    openSupportCases: number;
    escalatedDisputes: number;
  };
  periodActivity: {
    newUsers: MetricDelta;
    newCafeSubmissions: number;
    approvedOwnerClaims: number;
    approvedReviews: MetricDelta;
    reservationInquiries: MetricDelta;
    auditActivityLogCount: number;
  };
  financialByCurrency: CurrencyFinancialSummary[];
  financialComparisonByCurrency: FinancialComparisonByCurrency[];
  advertisingRevenueByCurrency: Record<string, number>;
  previousAdvertisingRevenueByCurrency: Record<string, number>;
  topCafesByPaidOrders: Array<{
    cafeId: string;
    cafeName: string;
    city: string;
    currency: string;
    paidOrderCount: number;
    paidOrderValue: number;
  }>;
  timeSeries: Array<{
    period: string;
    newUsers: number;
    ordersPlaced: number;
    paidOrders: number;
    paidRevenueByCurrency: Record<string, number>;
  }>;
  metricDefinitions: BiMetricDefinition[];
  meta?: { cached: boolean; generatedAt: string };
}

export interface AdminPlatformOperationsReport {
  window: BiWindowInfo;
  fulfillmentBreakdown: Array<{ method: string; status: string; count: number }>;
  returnsBreakdown: Array<{ status: string; count: number }>;
  supportBreakdown: Array<{ category: string; status: string; count: number }>;
  promotionalEvents: Array<{ eventType: string; count: number }>;
  advertisingEvents: Array<{ eventType: string; isSuspicious: boolean; count: number }>;
  openDataQualityIssuesBySeverity: Array<{ severity: string; count: number }>;
  topSystemActivityActions: Array<{ action: string; count: number }>;
}

export interface StoredAnalyticsReport {
  id: string;
  scope: BiReportScope;
  category: BiReportCategory;
  format: BiExportFormat;
  status: string;
  filename: string;
  mimeType: string;
  fileSizeBytes: number;
  rowCount: number;
  datePreset: string;
  timezone: string;
  periodStart: string;
  periodEnd: string;
  createdAt: string;
  cafe?: { id: string; name: string } | null;
}

export interface AnalyticsReportScheduleItem {
  id: string;
  scope: BiReportScope;
  category: BiReportCategory;
  format: BiExportFormat;
  frequency: BiScheduleFrequency;
  status: BiScheduleStatus;
  name: string;
  timezone: string;
  cafeId: string | null;
  respectPreferences: boolean;
  includeComparison: boolean;
  lastRunAt: string | null;
  nextRunAt: string;
  lastError: string | null;
  cafe?: { id: string; name: string } | null;
  runs?: Array<{
    id: string;
    periodKey: string;
    status: string;
    recipientsNotified: number;
    recipientsSkipped: number;
    executedAt: string;
  }>;
}

export interface BiDataQualityIssue {
  id: string;
  issueCode: string;
  severity: BiDataQualitySeverity;
  status: BiDataQualityStatus;
  entityType: string;
  entityId: string;
  cafeId: string | null;
  title: string;
  description: string;
  recommendedAction: string | null;
  resolutionNotes: string | null;
  detectedAt: string;
  lastSeenAt: string;
  resolvedAt: string | null;
  cafe?: { id: string; name: string } | null;
  resolvedBy?: { id: string; name: string } | null;
}
