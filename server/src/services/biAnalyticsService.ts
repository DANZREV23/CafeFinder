import {
  AdCampaignStatus,
  AdConversionStatus,
  AdEventType,
  AdPaymentStatus,
  BiReportScope,
  BiSnapshotGranularity,
  CafeAnalyticsEventType,
  CafeOrderStatus,
  CafeStatus,
  CampaignStatus,
  FulfillmentMethod,
  GiftCardPaymentStatus,
  GiftCardStatus,
  GiftCardTransactionType,
  InquiryCategory,
  InquiryStatus,
  LoyaltyAccountStatus,
  LoyaltyRedemptionStatus,
  LoyaltyTransactionType,
  MarketingEventType,
  OrderPaymentStatus,
  Prisma,
  RedemptionStatus,
  RefundStatus,
  ReturnStatus,
  ReviewStatus,
  SupportCaseStatus,
  TimeSensitiveStatus,
  UserStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import {
  BiResolvedDateWindow,
  computeMetricDelta,
  DEFAULT_PLATFORM_TIMEZONE,
  generateBucketKeys,
  getBucketKeyForDate,
  resolveBiDateWindow,
} from '../utils/biDateUtils.js';
import { analyticsCacheService } from './analyticsCacheService.js';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

export const BI_METRIC_DEFINITIONS = [
  {
    key: 'grossOrderValue',
    category: 'Financial',
    label: 'Gross Merchandise Order Value',
    formula: 'SUM(CafeOrder.totalAmount) for orders placed in period excluding CANCELLED and FAILED orders. Includes pending/unpaid orders.',
  },
  {
    key: 'paidOrderValue',
    category: 'Financial',
    label: 'Paid Order Revenue (Gross Paid)',
    formula: 'SUM(CafeOrder.totalAmount) for orders with paymentStatus PAID or REFUNDED (confirmed payments before refunds).',
  },
  {
    key: 'confirmedRefundsAmount',
    category: 'Financial',
    label: 'Confirmed Refunds',
    formula: 'SUM(CafeOrderRefund.amount) where status IN (CONFIRMED, MANUAL_VERIFIED).',
  },
  {
    key: 'netSalesAmount',
    category: 'Financial',
    label: 'Net Merchandise Sales',
    formula: 'paidOrderValue - confirmedRefundsAmount, calculated per currency without cross-currency mixing.',
  },
  {
    key: 'averageOrderValuePaid',
    category: 'Financial',
    label: 'Average Paid Order Value (AOV)',
    formula: 'paidOrderValue / paidOrderCount (0 when paidOrderCount is 0).',
  },
  {
    key: 'giftCardSalesAmount',
    category: 'Financial',
    label: 'Gift Card Sales (Prepaid Liability)',
    formula: 'SUM(CafeGiftCardPayment.amount) where status IN (PAID, REFUNDED), reported separately from store merchandise sales.',
  },
  {
    key: 'giftCardRedeemedAmount',
    category: 'Financial',
    label: 'Gift Card Redemptions',
    formula: 'SUM(ABS(CafeGiftCardTransaction.amount)) where type = REDEMPTION.',
  },
  {
    key: 'loyaltyPointsIssued',
    category: 'Customer & Loyalty',
    label: 'Loyalty Points Issued (Non-Cash)',
    formula: 'SUM(CafeLoyaltyTransaction.points) for EARN and positive ADJUSTMENT transactions. Points are non-monetary.',
  },
  {
    key: 'promotionalDiscountTotal',
    category: 'Marketing',
    label: 'Promotional Discount Given',
    formula: 'SUM(PromotionalRedemption.totalDiscountAmount) for REDEEMED promotions.',
  },
  {
    key: 'organicProfileViews',
    category: 'Discovery',
    label: 'Organic Profile Views',
    formula: 'COUNT(CafeAnalyticsEvent) where eventType = PROFILE_VIEW (24h visitor-hash deduplicated). Separate from paid ad impressions.',
  },
  {
    key: 'verifiedAdImpressions',
    category: 'Advertising',
    label: 'Verified Ad Impressions / Clicks',
    formula: 'COUNT(AdvertisingEvent) where isValid = true AND isDuplicate = false AND isSuspicious = false.',
  },
  {
    key: 'verifiedAdRevenue',
    category: 'Marketplace',
    label: 'Verified Advertising Revenue (Platform)',
    formula: 'SUM(AdvertisingPayment.amount - refundedAmount) where status IN (PAID, PARTIALLY_REFUNDED). Excludes unpaid invoices and admin comps.',
  },
  {
    key: 'approvedReviewRating',
    category: 'Reputation',
    label: 'Approved Review Average Rating',
    formula: 'AVG(CafeReview.overallRating) across status = APPROVED reviews only. Rejected/hidden reviews are excluded.',
  },
  {
    key: 'reservationInquiries',
    category: 'Operations',
    label: 'Reservation & Private Event Inquiries',
    formula: 'COUNT(CafeInquiry) where category IN (RESERVATION, PRIVATE_EVENT), grouped by workflow status (open vs responded/closed vs spam).',
  },
] as const;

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

function toDec(val: Decimal | number | string | null | undefined): Decimal {
  if (val === null || val === undefined) return new Decimal(0);
  return val instanceof Decimal ? val : new Decimal(val);
}

function decToNum(d: Decimal): number {
  return Number(d.toFixed(2));
}

function createEmptyCurrencyAcc(currency: string) {
  return {
    currency,
    grossOrderCount: 0,
    grossOrderValue: new Decimal(0),
    unpaidOrderCount: 0,
    unpaidOrderValue: new Decimal(0),
    paidOrderCount: 0,
    paidOrderValue: new Decimal(0),
    confirmedPaymentsCount: 0,
    confirmedPaymentsValue: new Decimal(0),
    confirmedRefundsCount: 0,
    confirmedRefundsAmount: new Decimal(0),
    promotionalDiscountsAmount: new Decimal(0),
    giftCardSalesCount: 0,
    giftCardSalesAmount: new Decimal(0),
    giftCardRedemptionsCount: 0,
    giftCardRedeemedAmount: new Decimal(0),
  };
}

export interface BiQueryParams {
  preset?: string;
  from?: string;
  to?: string;
  timezone?: string;
  compareMode?: string;
  granularity?: string;
  bypassCache?: boolean;
}

class BiAnalyticsService {
  async resolveCafeContext(cafeId: string, actorUserId: string, actorRole: string) {
    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        status: true,
        ownerId: true,
        ratingAverage: true,
        reviewCount: true,
        followerCount: true,
        storeSettings: {
          select: { pickupTimezone: true },
        },
      },
    });
    if (!cafe) {
      throw new AppError('Cafe not found', 404, 'CAFE_NOT_FOUND');
    }
    if (actorRole !== 'ADMIN' && cafe.ownerId !== actorUserId) {
      throw new AppError('Forbidden: You do not own this cafe', 403, 'FORBIDDEN_CAFE_ACCESS');
    }
    return {
      ...cafe,
      timezone: cafe.storeSettings?.pickupTimezone || DEFAULT_PLATFORM_TIMEZONE,
    };
  }

  async getOwnerCafes(actorUserId: string, actorRole: string) {
    const where: Prisma.CafeWhereInput = actorRole === 'ADMIN' ? {} : { ownerId: actorUserId };
    const cafes = await prisma.cafe.findMany({
      where,
      select: {
        id: true,
        name: true,
        slug: true,
        city: true,
        status: true,
        ratingAverage: true,
        reviewCount: true,
        storeSettings: { select: { pickupTimezone: true } },
      },
      orderBy: [{ status: 'asc' }, { name: 'asc' }],
      take: 100,
    });
    return cafes.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      city: c.city,
      status: c.status,
      ratingAverage: Number(c.ratingAverage),
      reviewCount: c.reviewCount,
      timezone: c.storeSettings?.pickupTimezone || DEFAULT_PLATFORM_TIMEZONE,
    }));
  }

  /**
   * Computes currency-separated financial metrics for a cafe or platform window.
   */
  private async computeFinancialBuckets(
    whereCafe: { cafeId?: string },
    start: Date,
    end: Date
  ): Promise<CurrencyFinancialSummary[]> {
    const [orders, paidPayments, refunds, promoRedemptions, gcPayments, gcRedemptions] =
      await Promise.all([
        prisma.cafeOrder.findMany({
          where: {
            ...whereCafe,
            createdAt: { gte: start, lte: end },
            status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
          },
          select: {
            id: true,
            currency: true,
            totalAmount: true,
            paymentStatus: true,
            status: true,
          },
        }),
        prisma.cafeOrderPayment.findMany({
          where: {
            order: whereCafe.cafeId ? { cafeId: whereCafe.cafeId } : undefined,
            status: { in: [OrderPaymentStatus.PAID, OrderPaymentStatus.REFUNDED] },
            createdAt: { gte: start, lte: end },
          },
          select: { currency: true, amount: true },
        }),
        prisma.cafeOrderRefund.findMany({
          where: {
            ...whereCafe,
            status: { in: [RefundStatus.CONFIRMED, RefundStatus.MANUAL_VERIFIED] },
            createdAt: { gte: start, lte: end },
          },
          select: { currency: true, amount: true },
        }),
        prisma.promotionalRedemption.findMany({
          where: {
            ...whereCafe,
            status: RedemptionStatus.REDEEMED,
            createdAt: { gte: start, lte: end },
          },
          select: { currency: true, totalDiscountAmount: true },
        }),
        prisma.cafeGiftCardPayment.findMany({
          where: {
            giftCard: whereCafe.cafeId ? { cafeId: whereCafe.cafeId } : undefined,
            status: { in: [GiftCardPaymentStatus.PAID, GiftCardPaymentStatus.REFUNDED] },
            createdAt: { gte: start, lte: end },
          },
          select: { currency: true, amount: true },
        }),
        prisma.cafeGiftCardTransaction.findMany({
          where: {
            giftCard: whereCafe.cafeId ? { cafeId: whereCafe.cafeId } : undefined,
            type: GiftCardTransactionType.REDEMPTION,
            createdAt: { gte: start, lte: end },
          },
          select: { currency: true, amount: true },
        }),
      ]);

    const map = new Map<string, ReturnType<typeof createEmptyCurrencyAcc>>();
    const ensureBucket = (cur?: string | null) => {
      const code = (cur || 'PHP').toUpperCase();
      let b = map.get(code);
      if (!b) {
        b = createEmptyCurrencyAcc(code);
        map.set(code, b);
      }
      return b;
    };

    for (const o of orders) {
      const b = ensureBucket(o.currency);
      const amt = toDec(o.totalAmount);
      b.grossOrderCount++;
      b.grossOrderValue = b.grossOrderValue.plus(amt);

      if (
        o.paymentStatus === OrderPaymentStatus.PAID ||
        o.paymentStatus === OrderPaymentStatus.REFUNDED
      ) {
        b.paidOrderCount++;
        b.paidOrderValue = b.paidOrderValue.plus(amt);
      } else if (
        o.paymentStatus === OrderPaymentStatus.PENDING ||
        o.paymentStatus === OrderPaymentStatus.PROCESSING
      ) {
        b.unpaidOrderCount++;
        b.unpaidOrderValue = b.unpaidOrderValue.plus(amt);
      }
    }

    for (const p of paidPayments) {
      const b = ensureBucket(p.currency);
      b.confirmedPaymentsCount++;
      b.confirmedPaymentsValue = b.confirmedPaymentsValue.plus(toDec(p.amount));
    }

    for (const r of refunds) {
      const b = ensureBucket(r.currency);
      b.confirmedRefundsCount++;
      b.confirmedRefundsAmount = b.confirmedRefundsAmount.plus(toDec(r.amount));
    }

    for (const pr of promoRedemptions) {
      const b = ensureBucket(pr.currency);
      b.promotionalDiscountsAmount = b.promotionalDiscountsAmount.plus(
        toDec(pr.totalDiscountAmount)
      );
    }

    for (const gp of gcPayments) {
      const b = ensureBucket(gp.currency);
      b.giftCardSalesCount++;
      b.giftCardSalesAmount = b.giftCardSalesAmount.plus(toDec(gp.amount));
    }

    for (const gr of gcRedemptions) {
      const b = ensureBucket(gr.currency);
      b.giftCardRedemptionsCount++;
      b.giftCardRedeemedAmount = b.giftCardRedeemedAmount.plus(toDec(gr.amount).abs());
    }

    return Array.from(map.values())
      .map((b) => {
        const net = b.paidOrderValue.minus(b.confirmedRefundsAmount);
        const aov =
          b.paidOrderCount > 0 ? b.paidOrderValue.dividedBy(b.paidOrderCount) : new Decimal(0);
        return {
          currency: b.currency,
          grossOrderCount: b.grossOrderCount,
          grossOrderValue: decToNum(b.grossOrderValue),
          unpaidOrderCount: b.unpaidOrderCount,
          unpaidOrderValue: decToNum(b.unpaidOrderValue),
          paidOrderCount: b.paidOrderCount,
          paidOrderValue: decToNum(b.paidOrderValue),
          confirmedPaymentsCount: b.confirmedPaymentsCount,
          confirmedPaymentsValue: decToNum(b.confirmedPaymentsValue),
          confirmedRefundsCount: b.confirmedRefundsCount,
          confirmedRefundsAmount: decToNum(b.confirmedRefundsAmount),
          netSalesAmount: decToNum(net),
          averageOrderValuePaid: decToNum(aov),
          promotionalDiscountsAmount: decToNum(b.promotionalDiscountsAmount),
          giftCardSalesCount: b.giftCardSalesCount,
          giftCardSalesAmount: decToNum(b.giftCardSalesAmount),
          giftCardRedemptionsCount: b.giftCardRedemptionsCount,
          giftCardRedeemedAmount: decToNum(b.giftCardRedeemedAmount),
        };
      })
      .sort((a, b) => a.currency.localeCompare(b.currency));
  }

  private formatComparisonForCurrency(
    current: CurrencyFinancialSummary[],
    previous: CurrencyFinancialSummary[]
  ) {
    const prevMap = new Map(previous.map((p) => [p.currency, p]));
    return current.map((cur) => {
      const prev = prevMap.get(cur.currency) || {
        grossOrderValue: 0,
        paidOrderValue: 0,
        netSalesAmount: 0,
        confirmedRefundsAmount: 0,
        paidOrderCount: 0,
        giftCardSalesAmount: 0,
      };
      return {
        currency: cur.currency,
        grossOrderValue: computeMetricDelta(cur.grossOrderValue, prev.grossOrderValue),
        paidOrderValue: computeMetricDelta(cur.paidOrderValue, prev.paidOrderValue),
        netSalesAmount: computeMetricDelta(cur.netSalesAmount, prev.netSalesAmount),
        confirmedRefundsAmount: computeMetricDelta(
          cur.confirmedRefundsAmount,
          prev.confirmedRefundsAmount
        ),
        paidOrderCount: computeMetricDelta(cur.paidOrderCount, prev.paidOrderCount),
        giftCardSalesAmount: computeMetricDelta(cur.giftCardSalesAmount, prev.giftCardSalesAmount),
      };
    });
  }

  // =========================================================================
  // OWNER ANALYTICS: OVERVIEW & EXECUTIVE SUMMARY
  // =========================================================================
  async getOwnerOverview(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({
      ...query,
      timezone: query.timezone || cafe.timezone,
    });

    const { data, cached } = await analyticsCacheService.getOrCompute(
      {
        scope: 'OWNER',
        cafeId,
        ownerUserId: actorUserId,
        reportKey: 'overview',
        queryParams: {
          preset: window.preset,
          from: window.localStartDate,
          to: window.localEndDate,
          tz: window.timezone,
          cmp: window.compareMode,
          granularity: window.granularity,
        },
        bypassCache: query.bypassCache,
      },
      async () => {
        const whereCafe = { cafeId };
        const [
          financialByCurrency,
          prevFinancialByCurrency,
          profileViews,
          prevProfileViews,
          approvedReviews,
          prevApprovedReviews,
          pendingReviewsCount,
          reservationInquiries,
          prevReservationInquiries,
          allInquiriesCount,
          favoritesAdded,
          followsAdded,
          loyaltyEnrollments,
          adEvents,
          openSupportCases,
          ordersForSeries,
          eventsForSeries,
        ] = await Promise.all([
          this.computeFinancialBuckets(whereCafe, window.start, window.end),
          window.comparison
            ? this.computeFinancialBuckets(
                whereCafe,
                window.comparison.start,
                window.comparison.end
              )
            : Promise.resolve([]),
          prisma.cafeAnalyticsEvent.count({
            where: {
              cafeId,
              eventType: CafeAnalyticsEventType.PROFILE_VIEW,
              createdAt: { gte: window.start, lte: window.end },
            },
          }),
          window.comparison
            ? prisma.cafeAnalyticsEvent.count({
                where: {
                  cafeId,
                  eventType: CafeAnalyticsEventType.PROFILE_VIEW,
                  createdAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
              })
            : Promise.resolve(0),
          prisma.cafeReview.aggregate({
            where: {
              cafeId,
              status: ReviewStatus.APPROVED,
              createdAt: { gte: window.start, lte: window.end },
            },
            _count: { id: true },
            _avg: { overallRating: true },
          }),
          window.comparison
            ? prisma.cafeReview.aggregate({
                where: {
                  cafeId,
                  status: ReviewStatus.APPROVED,
                  createdAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
                _count: { id: true },
                _avg: { overallRating: true },
              })
            : Promise.resolve({ _count: { id: 0 }, _avg: { overallRating: null } }),
          prisma.cafeReview.count({
            where: { cafeId, status: ReviewStatus.PENDING },
          }),
          prisma.cafeInquiry.count({
            where: {
              cafeId,
              category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
              status: { not: InquiryStatus.SPAM },
              createdAt: { gte: window.start, lte: window.end },
            },
          }),
          window.comparison
            ? prisma.cafeInquiry.count({
                where: {
                  cafeId,
                  category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
                  status: { not: InquiryStatus.SPAM },
                  createdAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
              })
            : Promise.resolve(0),
          prisma.cafeInquiry.count({
            where: {
              cafeId,
              status: { not: InquiryStatus.SPAM },
              createdAt: { gte: window.start, lte: window.end },
            },
          }),
          prisma.cafeFavorite.count({
            where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
          }),
          prisma.cafeFollow.count({
            where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
          }),
          prisma.cafeLoyaltyAccount.count({
            where: {
              program: { cafeId },
              status: LoyaltyAccountStatus.ACTIVE,
              joinedAt: { gte: window.start, lte: window.end },
            },
          }),
          prisma.advertisingEvent.groupBy({
            by: ['eventType'],
            where: {
              cafeId,
              isValid: true,
              isDuplicate: false,
              isSuspicious: false,
              createdAt: { gte: window.start, lte: window.end },
            },
            _count: { id: true },
          }),
          prisma.supportCase.count({
            where: {
              cafeId,
              deletedAt: null,
              status: {
                in: [
                  SupportCaseStatus.OPEN,
                  SupportCaseStatus.ASSIGNED,
                  SupportCaseStatus.IN_PROGRESS,
                  SupportCaseStatus.WAITING_FOR_CAFE,
                  SupportCaseStatus.ESCALATED,
                  SupportCaseStatus.REOPENED,
                ],
              },
            },
          }),
          prisma.cafeOrder.findMany({
            where: {
              cafeId,
              createdAt: { gte: window.start, lte: window.end },
              status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
            },
            select: {
              createdAt: true,
              currency: true,
              totalAmount: true,
              paymentStatus: true,
            },
          }),
          prisma.cafeAnalyticsEvent.findMany({
            where: {
              cafeId,
              eventType: CafeAnalyticsEventType.PROFILE_VIEW,
              createdAt: { gte: window.start, lte: window.end },
            },
            select: { createdAt: true },
          }),
        ]);

        const adImpressions =
          adEvents.find((a) => a.eventType === AdEventType.IMPRESSION)?._count.id || 0;
        const adClicks = adEvents.find((a) => a.eventType === AdEventType.CLICK)?._count.id || 0;

        // Build clean time series in cafe timezone
        const buckets = generateBucketKeys(
          window.localStartDate,
          window.localEndDate,
          window.granularity
        );
        const seriesMap = new Map<
          string,
          {
            period: string;
            profileViews: number;
            ordersPlaced: number;
            paidOrders: number;
            paidRevenueByCurrency: Record<string, number>;
          }
        >();
        for (const key of buckets) {
          seriesMap.set(key, {
            period: key,
            profileViews: 0,
            ordersPlaced: 0,
            paidOrders: 0,
            paidRevenueByCurrency: {},
          });
        }
        for (const ev of eventsForSeries) {
          const k = getBucketKeyForDate(ev.createdAt, window.granularity, window.timezone);
          const row = seriesMap.get(k);
          if (row) row.profileViews++;
        }
        for (const ord of ordersForSeries) {
          const k = getBucketKeyForDate(ord.createdAt, window.granularity, window.timezone);
          const row = seriesMap.get(k);
          if (row) {
            row.ordersPlaced++;
            if (
              ord.paymentStatus === OrderPaymentStatus.PAID ||
              ord.paymentStatus === OrderPaymentStatus.REFUNDED
            ) {
              row.paidOrders++;
              const cur = (ord.currency || 'PHP').toUpperCase();
              row.paidRevenueByCurrency[cur] = Number(
                ((row.paidRevenueByCurrency[cur] || 0) + Number(ord.totalAmount)).toFixed(2)
              );
            }
          }
        }

        const primaryCurrency = financialByCurrency[0]?.currency || 'PHP';

        return {
          cafe: {
            id: cafe.id,
            name: cafe.name,
            slug: cafe.slug,
            city: cafe.city,
            status: cafe.status,
            timezone: cafe.timezone,
            lifetimeRatingAverage: Number(cafe.ratingAverage),
            lifetimeApprovedReviewCount: cafe.reviewCount,
            totalFollowers: cafe.followerCount,
          },
          window: {
            preset: window.preset,
            timezone: window.timezone,
            localStartDate: window.localStartDate,
            localEndDate: window.localEndDate,
            dayCount: window.dayCount,
            granularity: window.granularity,
            compareMode: window.compareMode,
            comparison: window.comparison
              ? {
                  localStartDate: window.comparison.localStartDate,
                  localEndDate: window.comparison.localEndDate,
                  dayCount: window.comparison.dayCount,
                }
              : null,
          },
          primaryCurrencyNote:
            financialByCurrency.length > 1
              ? 'Multiple currencies detected. Revenue metrics are strictly separated per currency below.'
              : `All currency totals shown in ${primaryCurrency}.`,
          financialByCurrency,
          financialComparisonByCurrency: window.comparison
            ? this.formatComparisonForCurrency(financialByCurrency, prevFinancialByCurrency)
            : [],
          operationalKpis: {
            organicProfileViews: computeMetricDelta(profileViews, prevProfileViews),
            approvedReviews: computeMetricDelta(
              approvedReviews._count.id || 0,
              prevApprovedReviews._count.id || 0
            ),
            periodApprovedAvgRating: approvedReviews._avg.overallRating
              ? Number(Number(approvedReviews._avg.overallRating).toFixed(2))
              : 0,
            prevPeriodApprovedAvgRating: prevApprovedReviews._avg.overallRating
              ? Number(Number(prevApprovedReviews._avg.overallRating).toFixed(2))
              : 0,
            pendingModerationReviewsCount: pendingReviewsCount,
            reservationInquiries: computeMetricDelta(
              reservationInquiries,
              prevReservationInquiries
            ),
            totalNonSpamInquiries: allInquiriesCount,
            favoritesAdded,
            followsAdded,
            loyaltyEnrollments,
            verifiedAdImpressions: adImpressions,
            verifiedAdClicks: adClicks,
            openSupportCasesCount: openSupportCases,
          },
          timeSeries: Array.from(seriesMap.values()),
          metricDefinitions: BI_METRIC_DEFINITIONS,
        };
      }
    );

    return { ...data, meta: { cached, generatedAt: new Date().toISOString() } };
  }

  // =========================================================================
  // OWNER ANALYTICS: SALES, ORDERS & REFUNDS
  // =========================================================================
  async getOwnerSalesAnalytics(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const { data, cached } = await analyticsCacheService.getOrCompute(
      {
        scope: 'OWNER',
        cafeId,
        ownerUserId: actorUserId,
        reportKey: 'sales',
        queryParams: {
          preset: window.preset,
          from: window.localStartDate,
          to: window.localEndDate,
          tz: window.timezone,
          cmp: window.compareMode,
          granularity: window.granularity,
        },
        bypassCache: query.bypassCache,
      },
      async () => {
        const [financialByCurrency, prevFinancialByCurrency, orders, returns, refunds] =
          await Promise.all([
            this.computeFinancialBuckets({ cafeId }, window.start, window.end),
            window.comparison
              ? this.computeFinancialBuckets(
                  { cafeId },
                  window.comparison.start,
                  window.comparison.end
                )
              : Promise.resolve([]),
            prisma.cafeOrder.findMany({
              where: { cafeId, createdAt: { gte: window.start, lte: endOr(window.end) } },
              select: {
                id: true,
                status: true,
                paymentStatus: true,
                paymentMethod: true,
                fulfillmentMethod: true,
                fulfillmentStatus: true,
                currency: true,
                subtotal: true,
                shippingFee: true,
                deliveryFee: true,
                discountAmount: true,
                promotionDiscountAmount: true,
                deliveryDiscountAmount: true,
                totalAmount: true,
                totalRefundedAmount: true,
                createdAt: true,
              },
            }),
            prisma.cafeReturnRequest.groupBy({
              by: ['status'],
              where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
              _count: { id: true },
            }),
            prisma.cafeOrderRefund.findMany({
              where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
              select: { status: true, refundType: true, currency: true, amount: true },
            }),
          ]);

        const statusBreakdown: Record<string, number> = {};
        const paymentStatusBreakdown: Record<string, number> = {};
        const paymentMethodBreakdown: Record<string, { count: number; byCurrency: Record<string, number> }> = {};
        const fulfillmentMethodBreakdown: Record<string, { count: number; paidCount: number; byCurrency: Record<string, number> }> = {};

        for (const o of orders) {
          statusBreakdown[o.status] = (statusBreakdown[o.status] || 0) + 1;
          paymentStatusBreakdown[o.paymentStatus] =
            (paymentStatusBreakdown[o.paymentStatus] || 0) + 1;

          const cur = (o.currency || 'PHP').toUpperCase();
          if (!paymentMethodBreakdown[o.paymentMethod]) {
            paymentMethodBreakdown[o.paymentMethod] = { count: 0, byCurrency: {} };
          }
          paymentMethodBreakdown[o.paymentMethod].count++;
          if (
            o.paymentStatus === OrderPaymentStatus.PAID ||
            o.paymentStatus === OrderPaymentStatus.REFUNDED
          ) {
            paymentMethodBreakdown[o.paymentMethod].byCurrency[cur] = Number(
              (
                (paymentMethodBreakdown[o.paymentMethod].byCurrency[cur] || 0) +
                Number(o.totalAmount)
              ).toFixed(2)
            );
          }

          if (!fulfillmentMethodBreakdown[o.fulfillmentMethod]) {
            fulfillmentMethodBreakdown[o.fulfillmentMethod] = {
              count: 0,
              paidCount: 0,
              byCurrency: {},
            };
          }
          fulfillmentMethodBreakdown[o.fulfillmentMethod].count++;
          if (
            o.paymentStatus === OrderPaymentStatus.PAID ||
            o.paymentStatus === OrderPaymentStatus.REFUNDED
          ) {
            fulfillmentMethodBreakdown[o.fulfillmentMethod].paidCount++;
            fulfillmentMethodBreakdown[o.fulfillmentMethod].byCurrency[cur] = Number(
              (
                (fulfillmentMethodBreakdown[o.fulfillmentMethod].byCurrency[cur] || 0) +
                Number(o.totalAmount)
              ).toFixed(2)
            );
          }
        }

        const returnCountsByStatus: Record<string, number> = {};
        let totalReturns = 0;
        for (const r of returns) {
          returnCountsByStatus[r.status] = r._count.id;
          totalReturns += r._count.id;
        }

        const refundsByStatus: Record<string, { count: number; byCurrency: Record<string, number> }> = {};
        for (const rf of refunds) {
          if (!refundsByStatus[rf.status]) {
            refundsByStatus[rf.status] = { count: 0, byCurrency: {} };
          }
          refundsByStatus[rf.status].count++;
          const cur = (rf.currency || 'PHP').toUpperCase();
          refundsByStatus[rf.status].byCurrency[cur] = Number(
            ((refundsByStatus[rf.status].byCurrency[cur] || 0) + Number(rf.amount)).toFixed(2)
          );
        }

        const buckets = generateBucketKeys(
          window.localStartDate,
          window.localEndDate,
          window.granularity
        );
        const trendMap = new Map<
          string,
          {
            period: string;
            totalOrders: number;
            paidOrders: number;
            cancelledOrFailedOrders: number;
            paidRevenueByCurrency: Record<string, number>;
          }
        >();
        for (const b of buckets) {
          trendMap.set(b, {
            period: b,
            totalOrders: 0,
            paidOrders: 0,
            cancelledOrFailedOrders: 0,
            paidRevenueByCurrency: {},
          });
        }
        for (const o of orders) {
          const k = getBucketKeyForDate(o.createdAt, window.granularity, window.timezone);
          const row = trendMap.get(k);
          if (!row) continue;
          row.totalOrders++;
          if (
            o.status === CafeOrderStatus.CANCELLED ||
            o.status === CafeOrderStatus.FAILED
          ) {
            row.cancelledOrFailedOrders++;
          } else if (
            o.paymentStatus === OrderPaymentStatus.PAID ||
            o.paymentStatus === OrderPaymentStatus.REFUNDED
          ) {
            row.paidOrders++;
            const cur = (o.currency || 'PHP').toUpperCase();
            row.paidRevenueByCurrency[cur] = Number(
              ((row.paidRevenueByCurrency[cur] || 0) + Number(o.totalAmount)).toFixed(2)
            );
          }
        }

        return {
          cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
          window: {
            preset: window.preset,
            timezone: window.timezone,
            localStartDate: window.localStartDate,
            localEndDate: window.localEndDate,
            granularity: window.granularity,
            compareMode: window.compareMode,
          },
          financialByCurrency,
          financialComparisonByCurrency: window.comparison
            ? this.formatComparisonForCurrency(financialByCurrency, prevFinancialByCurrency)
            : [],
          totalPlacedOrders: orders.length,
          statusBreakdown,
          paymentStatusBreakdown,
          paymentMethodBreakdown,
          fulfillmentMethodBreakdown,
          returns: {
            totalReturnRequests: totalReturns,
            byStatus: returnCountsByStatus,
          },
          refundsByStatus,
          trendSeries: Array.from(trendMap.values()),
        };
      }
    );

    return { ...data, meta: { cached } };
  }

  // =========================================================================
  // OWNER ANALYTICS: PRODUCTS & MERCHANDISE PERFORMANCE
  // =========================================================================
  async getOwnerProductAnalytics(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams & { page?: number; limit?: number; search?: string; sortBy?: string }
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });
    const page = Math.max(1, Number(query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit || 25)));
    const search = (query.search || '').trim().toLowerCase();
    const sortBy = query.sortBy || 'paidRevenue';

    const [products, orderItems] = await Promise.all([
      prisma.cafeProduct.findMany({
        where: { cafeId },
        select: {
          id: true,
          name: true,
          sku: true,
          slug: true,
          status: true,
          currency: true,
          price: true,
          stockQuantity: true,
          lowStockThreshold: true,
          trackInventory: true,
          category: { select: { id: true, name: true } },
        },
      }),
      prisma.cafeOrderItem.findMany({
        where: {
          order: {
            cafeId,
            createdAt: { gte: window.start, lte: window.end },
            status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
          },
        },
        select: {
          productId: true,
          quantity: true,
          returnedQuantity: true,
          refundedQuantity: true,
          lineTotal: true,
          currency: true,
          order: { select: { paymentStatus: true } },
        },
      }),
    ]);

    const statsMap = new Map<
      string,
      {
        unitsOrdered: number;
        unitsPaid: number;
        unitsReturned: number;
        unitsRefunded: number;
        grossOrderRevenue: Decimal;
        paidRevenue: Decimal;
        currency: string;
      }
    >();

    for (const item of orderItems) {
      let s = statsMap.get(item.productId);
      if (!s) {
        s = {
          unitsOrdered: 0,
          unitsPaid: 0,
          unitsReturned: 0,
          unitsRefunded: 0,
          grossOrderRevenue: new Decimal(0),
          paidRevenue: new Decimal(0),
          currency: (item.currency || 'PHP').toUpperCase(),
        };
        statsMap.set(item.productId, s);
      }
      s.unitsOrdered += item.quantity;
      s.unitsReturned += item.returnedQuantity;
      s.unitsRefunded += item.refundedQuantity;
      const line = toDec(item.lineTotal);
      s.grossOrderRevenue = s.grossOrderRevenue.plus(line);
      if (
        item.order.paymentStatus === OrderPaymentStatus.PAID ||
        item.order.paymentStatus === OrderPaymentStatus.REFUNDED
      ) {
        s.unitsPaid += item.quantity;
        s.paidRevenue = s.paidRevenue.plus(line);
      }
    }

    const categoryAgg = new Map<
      string,
      { categoryName: string; productCount: number; unitsPaid: number; byCurrency: Record<string, number> }
    >();

    let rows = products.map((p) => {
      const s = statsMap.get(p.id);
      const unitsOrdered = s?.unitsOrdered || 0;
      const unitsPaid = s?.unitsPaid || 0;
      const unitsReturned = s?.unitsReturned || 0;
      const unitsRefunded = s?.unitsRefunded || 0;
      const returnRatePercent =
        unitsPaid > 0 ? Number(((unitsReturned / unitsPaid) * 100).toFixed(2)) : 0;
      const isLowStock =
        p.trackInventory && p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold;
      const isOutOfStock = p.trackInventory && p.stockQuantity <= 0;

      const catKey = p.category?.id || 'uncategorized';
      const catName = p.category?.name || 'Uncategorized';
      let catEntry = categoryAgg.get(catKey);
      if (!catEntry) {
        catEntry = { categoryName: catName, productCount: 0, unitsPaid: 0, byCurrency: {} };
        categoryAgg.set(catKey, catEntry);
      }
      catEntry.productCount++;
      catEntry.unitsPaid += unitsPaid;
      const cur = (s?.currency || p.currency || 'PHP').toUpperCase();
      if (s && s.paidRevenue.gt(0)) {
        catEntry.byCurrency[cur] = Number(
          ((catEntry.byCurrency[cur] || 0) + decToNum(s.paidRevenue)).toFixed(2)
        );
      }

      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        categoryName: catName,
        status: p.status,
        currency: cur,
        unitPrice: Number(p.price),
        stockQuantity: p.stockQuantity,
        lowStockThreshold: p.lowStockThreshold,
        isLowStock,
        isOutOfStock,
        unitsOrdered,
        unitsPaid,
        unitsReturned,
        unitsRefunded,
        returnRatePercent,
        grossOrderRevenue: s ? decToNum(s.grossOrderRevenue) : 0,
        paidRevenue: s ? decToNum(s.paidRevenue) : 0,
      };
    });

    if (search) {
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(search) ||
          (r.sku || '').toLowerCase().includes(search) ||
          r.categoryName.toLowerCase().includes(search)
      );
    }

    rows.sort((a, b) => {
      if (sortBy === 'unitsPaid') return b.unitsPaid - a.unitsPaid;
      if (sortBy === 'returnRate') return b.returnRatePercent - a.returnRatePercent;
      if (sortBy === 'stockQuantity') return a.stockQuantity - b.stockQuantity;
      return b.paidRevenue - a.paidRevenue;
    });

    const total = rows.length;
    const pagedRows = rows.slice((page - 1) * limit, page * limit);

    return {
      cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
        timezone: window.timezone,
      },
      inventorySummary: {
        totalProducts: products.length,
        publishedCount: products.filter((p) => p.status === 'PUBLISHED').length,
        lowStockCount: products.filter(
          (p) => p.trackInventory && p.stockQuantity > 0 && p.stockQuantity <= p.lowStockThreshold
        ).length,
        outOfStockCount: products.filter((p) => p.trackInventory && p.stockQuantity <= 0).length,
      },
      categoryBreakdown: Array.from(categoryAgg.values()),
      products: pagedRows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  // =========================================================================
  // OWNER ANALYTICS: PRIVACY-SAFE CUSTOMER COHORT & ENGAGEMENT ANALYTICS
  // =========================================================================
  async getOwnerCustomerAnalytics(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const { data, cached } = await analyticsCacheService.getOrCompute(
      {
        scope: 'OWNER',
        cafeId,
        ownerUserId: actorUserId,
        reportKey: 'customers',
        queryParams: {
          preset: window.preset,
          from: window.localStartDate,
          to: window.localEndDate,
          tz: window.timezone,
        },
        bypassCache: query.bypassCache,
      },
      async () => {
        // Strictly select non-PII identifiers & aggregate attributes ONLY
        const [periodOrders, allPriorCustomerIds, loyaltyStats, favoritesTotal, followersTotal] =
          await Promise.all([
            prisma.cafeOrder.findMany({
              where: {
                cafeId,
                createdAt: { gte: window.start, lte: window.end },
                status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
              },
              select: {
                userId: true,
                paymentStatus: true,
                totalAmount: true,
                currency: true,
              },
            }),
            prisma.cafeOrder.findMany({
              where: {
                cafeId,
                createdAt: { lt: window.start },
                userId: { not: null },
                status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
              },
              select: { userId: true },
              distinct: ['userId'],
            }),
            prisma.cafeLoyaltyAccount.aggregate({
              where: { program: { cafeId }, status: LoyaltyAccountStatus.ACTIVE },
              _count: { id: true },
              _sum: { pointsBalance: true, lifetimePointsEarned: true, lifetimePointsRedeemed: true },
            }),
            prisma.cafeFavorite.count({ where: { cafeId } }),
            prisma.cafeFollow.count({ where: { cafeId } }),
          ]);

        const priorSet = new Set(allPriorCustomerIds.map((r) => r.userId!).filter(Boolean));
        const customerOrderCounts = new Map<string, number>();
        let guestOrderCount = 0;

        for (const o of periodOrders) {
          if (!o.userId) {
            guestOrderCount++;
          } else {
            customerOrderCounts.set(o.userId, (customerOrderCounts.get(o.userId) || 0) + 1);
          }
        }

        let newRegisteredCustomers = 0;
        let returningRegisteredCustomers = 0;
        let repeatInPeriodCustomers = 0;

        for (const [uid, cnt] of customerOrderCounts.entries()) {
          if (priorSet.has(uid)) {
            returningRegisteredCustomers++;
          } else {
            newRegisteredCustomers++;
          }
          if (cnt > 1 || priorSet.has(uid)) {
            repeatInPeriodCustomers++;
          }
        }

        const uniqueRegisteredCustomers = customerOrderCounts.size;
        const repeatRatePercent =
          uniqueRegisteredCustomers > 0
            ? Number(((repeatInPeriodCustomers / uniqueRegisteredCustomers) * 100).toFixed(2))
            : 0;

        return {
          cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
          privacyNotice:
            'All customer insights are strictly anonymized and aggregated. Personal names, emails, addresses, and phone numbers are never exposed in BI analytics.',
          window: {
            preset: window.preset,
            localStartDate: window.localStartDate,
            localEndDate: window.localEndDate,
            timezone: window.timezone,
          },
          summary: {
            uniqueRegisteredOrderingCustomers: uniqueRegisteredCustomers,
            newRegisteredOrderingCustomers: newRegisteredCustomers,
            returningRegisteredOrderingCustomers: returningRegisteredCustomers,
            repeatCustomerRatePercent: repeatRatePercent,
            guestCheckoutOrdersCount: guestOrderCount,
            activeLoyaltyMembers: loyaltyStats._count.id || 0,
            loyaltyPointsOutstandingBalance: loyaltyStats._sum.pointsBalance || 0,
            lifetimeFavorites: favoritesTotal,
            lifetimeFollowers: followersTotal,
          },
        };
      }
    );

    return { ...data, meta: { cached } };
  }

  // =========================================================================
  // OWNER ANALYTICS: DISCOVERY, TRAFFIC, REVIEWS, RESERVATIONS, MARKETING, LOYALTY
  // =========================================================================
  async getOwnerDiscoveryAndTraffic(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const [analyticsEvents, adEvents, adConversions] = await Promise.all([
      prisma.cafeAnalyticsEvent.groupBy({
        by: ['eventType'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.advertisingEvent.groupBy({
        by: ['eventType', 'placementType'],
        where: {
          cafeId,
          isValid: true,
          isDuplicate: false,
          isSuspicious: false,
          createdAt: { gte: window.start, lte: window.end },
        },
        _count: { id: true },
      }),
      prisma.advertisingConversion.groupBy({
        by: ['conversionType'],
        where: {
          cafeId,
          status: { not: AdConversionStatus.REVERSED },
          createdAt: { gte: window.start, lte: window.end },
        },
        _count: { id: true },
      }),
    ]);

    const organicEvents: Record<string, number> = {};
    for (const ev of analyticsEvents) {
      organicEvents[ev.eventType] = ev._count.id;
    }

    const paidAdsByPlacement: Record<string, { impressions: number; clicks: number; ctrPercent: number }> = {};
    let totalAdImpressions = 0;
    let totalAdClicks = 0;
    for (const row of adEvents) {
      if (!paidAdsByPlacement[row.placementType]) {
        paidAdsByPlacement[row.placementType] = { impressions: 0, clicks: 0, ctrPercent: 0 };
      }
      if (row.eventType === AdEventType.IMPRESSION) {
        paidAdsByPlacement[row.placementType].impressions += row._count.id;
        totalAdImpressions += row._count.id;
      } else if (row.eventType === AdEventType.CLICK) {
        paidAdsByPlacement[row.placementType].clicks += row._count.id;
        totalAdClicks += row._count.id;
      }
    }
    for (const val of Object.values(paidAdsByPlacement)) {
      val.ctrPercent =
        val.impressions > 0 ? Number(((val.clicks / val.impressions) * 100).toFixed(2)) : 0;
    }

    const adAttributedConversions: Record<string, number> = {};
    for (const c of adConversions) {
      adAttributedConversions[c.conversionType] = c._count.id;
    }

    return {
      cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
      },
      organicDiscovery: {
        profileViews: organicEvents[CafeAnalyticsEventType.PROFILE_VIEW] || 0,
        directionsClicks: organicEvents[CafeAnalyticsEventType.DIRECTIONS_CLICK] || 0,
        websiteClicks: organicEvents[CafeAnalyticsEventType.WEBSITE_CLICK] || 0,
        phoneClicks: organicEvents[CafeAnalyticsEventType.PHONE_CLICK] || 0,
        instagramClicks: organicEvents[CafeAnalyticsEventType.INSTAGRAM_CLICK] || 0,
        facebookClicks: organicEvents[CafeAnalyticsEventType.FACEBOOK_CLICK] || 0,
        productViews: organicEvents[CafeAnalyticsEventType.PRODUCT_VIEW] || 0,
        productOrdersTracked: organicEvents[CafeAnalyticsEventType.PRODUCT_ORDERED] || 0,
        favoritesAdded: organicEvents[CafeAnalyticsEventType.FAVORITE_ADDED] || 0,
        inquiriesSubmitted: organicEvents[CafeAnalyticsEventType.INQUIRY_SUBMITTED] || 0,
      },
      paidAdvertisingTraffic: {
        totalVerifiedImpressions: totalAdImpressions,
        totalVerifiedClicks: totalAdClicks,
        ctrPercent:
          totalAdImpressions > 0
            ? Number(((totalAdClicks / totalAdImpressions) * 100).toFixed(2))
            : 0,
        byPlacement: paidAdsByPlacement,
        attributedConversions: adAttributedConversions,
      },
    };
  }

  async getOwnerReviewsAnalytics(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const [reviews, responseCount] = await Promise.all([
      prisma.cafeReview.findMany({
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        select: {
          status: true,
          overallRating: true,
          coffeeRating: true,
          ambianceRating: true,
          serviceRating: true,
          helpfulCount: true,
        },
      }),
      prisma.cafeReviewResponse.count({
        where: {
          review: { cafeId, createdAt: { gte: window.start, lte: window.end } },
          status: ReviewStatus.APPROVED,
        },
      }),
    ]);

    const statusCounts: Record<string, number> = {};
    const ratingDistribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let approvedSum = 0;
    let approvedCount = 0;
    let coffeeSum = 0;
    let coffeeCount = 0;
    let ambianceSum = 0;
    let ambianceCount = 0;
    let serviceSum = 0;
    let serviceCount = 0;

    for (const r of reviews) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
      if (r.status === ReviewStatus.APPROVED) {
        approvedCount++;
        approvedSum += r.overallRating;
        const bucket = Math.min(5, Math.max(1, Math.round(r.overallRating)));
        ratingDistribution[bucket]++;
        if (r.coffeeRating && r.coffeeRating > 0) {
          coffeeSum += r.coffeeRating;
          coffeeCount++;
        }
        if (r.ambianceRating && r.ambianceRating > 0) {
          ambianceSum += r.ambianceRating;
          ambianceCount++;
        }
        if (r.serviceRating && r.serviceRating > 0) {
          serviceSum += r.serviceRating;
          serviceCount++;
        }
      }
    }

    return {
      cafe: {
        id: cafe.id,
        name: cafe.name,
        lifetimeApprovedAverage: Number(cafe.ratingAverage),
        lifetimeApprovedCount: cafe.reviewCount,
      },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
      },
      periodApprovedCount: approvedCount,
      periodApprovedAverageRating:
        approvedCount > 0 ? Number((approvedSum / approvedCount).toFixed(2)) : 0,
      subRatingsAverage: {
        coffee: coffeeCount > 0 ? Number((coffeeSum / coffeeCount).toFixed(2)) : null,
        ambiance: ambianceCount > 0 ? Number((ambianceSum / ambianceCount).toFixed(2)) : null,
        service: serviceCount > 0 ? Number((serviceSum / serviceCount).toFixed(2)) : null,
      },
      ownerResponsesCount: responseCount,
      responseRatePercent:
        approvedCount > 0 ? Number(((responseCount / approvedCount) * 100).toFixed(2)) : 0,
      moderationStatusBreakdown: statusCounts,
      approvedRatingDistribution: ratingDistribution,
    };
  }

  async getOwnerReservationsAndEvents(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const [inquiries, events, specials, announcements] = await Promise.all([
      prisma.cafeInquiry.groupBy({
        by: ['category', 'status'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.cafeEvent.groupBy({
        by: ['status'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.cafeSpecial.groupBy({
        by: ['status'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.cafeAnnouncement.count({
        where: {
          cafeId,
          status: TimeSensitiveStatus.PUBLISHED,
          createdAt: { gte: window.start, lte: window.end },
        },
      }),
    ]);

    const reservationBreakdown: Record<string, number> = {};
    let reservationRequestsTotal = 0;
    let reservationOpenCount = 0;
    let reservationRespondedOrClosedCount = 0;
    let reservationSpamCount = 0;

    const allInquiriesByCategory: Record<string, number> = {};

    for (const row of inquiries) {
      allInquiriesByCategory[row.category] =
        (allInquiriesByCategory[row.category] || 0) + row._count.id;
      if (
        row.category === InquiryCategory.RESERVATION ||
        row.category === InquiryCategory.PRIVATE_EVENT
      ) {
        reservationBreakdown[row.status] =
          (reservationBreakdown[row.status] || 0) + row._count.id;
        if (row.status === InquiryStatus.SPAM) {
          reservationSpamCount += row._count.id;
        } else {
          reservationRequestsTotal += row._count.id;
          if (
            row.status === InquiryStatus.RESPONDED ||
            row.status === InquiryStatus.CLOSED
          ) {
            reservationRespondedOrClosedCount += row._count.id;
          } else {
            reservationOpenCount += row._count.id;
          }
        }
      }
    }

    const eventStatusBreakdown: Record<string, number> = {};
    for (const e of events) eventStatusBreakdown[e.status] = e._count.id;

    const specialStatusBreakdown: Record<string, number> = {};
    for (const s of specials) specialStatusBreakdown[s.status] = s._count.id;

    return {
      cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
      },
      reservations: {
        totalNonSpamRequests: reservationRequestsTotal,
        openOrPendingRequests: reservationOpenCount,
        respondedOrClosedRequests: reservationRespondedOrClosedCount,
        spamFilteredRequests: reservationSpamCount,
        byStatus: reservationBreakdown,
      },
      allInquiriesByCategory,
      events: {
        totalCreated: Object.values(eventStatusBreakdown).reduce((a, b) => a + b, 0),
        byStatus: eventStatusBreakdown,
      },
      specials: {
        totalCreated: Object.values(specialStatusBreakdown).reduce((a, b) => a + b, 0),
        byStatus: specialStatusBreakdown,
      },
      publishedAnnouncementsCount: announcements,
    };
  }

  async getOwnerMarketingAndAds(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const [
      promoCampaigns,
      promoRedemptions,
      promoEvents,
      adCampaigns,
      adEvents,
      adConversions,
      adInvoices,
    ] = await Promise.all([
      prisma.promotionalCampaign.findMany({
        where: { cafeId },
        select: { id: true, name: true, status: true, campaignType: true, currentRedeemedCount: true },
      }),
      prisma.promotionalRedemption.findMany({
        where: {
          cafeId,
          status: RedemptionStatus.REDEEMED,
          createdAt: { gte: window.start, lte: window.end },
        },
        select: {
          campaignId: true,
          normalizedCode: true,
          currency: true,
          totalDiscountAmount: true,
          order: { select: { totalAmount: true, paymentStatus: true } },
        },
      }),
      prisma.promotionalAnalyticsEvent.groupBy({
        by: ['eventType'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.advertisingCampaign.findMany({
        where: { cafeId },
        select: {
          id: true,
          name: true,
          status: true,
          moderationStatus: true,
          paymentStatus: true,
          placementType: true,
          pricingModel: true,
          budgetAmount: true,
          spentAmount: true,
          currency: true,
          impressionCount: true,
          clickCount: true,
          conversionCount: true,
        },
      }),
      prisma.advertisingEvent.groupBy({
        by: ['eventType', 'isSuspicious'],
        where: { cafeId, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
        _sum: { chargedAmount: true },
      }),
      prisma.advertisingConversion.findMany({
        where: {
          cafeId,
          status: { not: AdConversionStatus.REVERSED },
          createdAt: { gte: window.start, lte: window.end },
        },
        select: { conversionType: true, isPaidOrder: true, conversionValue: true, currency: true },
      }),
      prisma.advertisingInvoice.findMany({
        where: { cafeId, issuedAt: { gte: window.start, lte: window.end } },
        select: { status: true, currency: true, totalAmount: true, refundedAmount: true },
      }),
    ]);

    const promoDiscountsByCurrency: Record<string, number> = {};
    const promoAttributedPaidRevByCurrency: Record<string, number> = {};
    const couponRedemptionMap = new Map<string, { code: string; count: number; byCurrency: Record<string, number> }>();

    for (const r of promoRedemptions) {
      const cur = (r.currency || 'PHP').toUpperCase();
      promoDiscountsByCurrency[cur] = Number(
        ((promoDiscountsByCurrency[cur] || 0) + Number(r.totalDiscountAmount)).toFixed(2)
      );
      if (
        r.order.paymentStatus === OrderPaymentStatus.PAID ||
        r.order.paymentStatus === OrderPaymentStatus.REFUNDED
      ) {
        promoAttributedPaidRevByCurrency[cur] = Number(
          ((promoAttributedPaidRevByCurrency[cur] || 0) + Number(r.order.totalAmount)).toFixed(2)
        );
      }
      if (r.normalizedCode) {
        let entry = couponRedemptionMap.get(r.normalizedCode);
        if (!entry) {
          entry = { code: r.normalizedCode, count: 0, byCurrency: {} };
          couponRedemptionMap.set(r.normalizedCode, entry);
        }
        entry.count++;
        entry.byCurrency[cur] = Number(
          ((entry.byCurrency[cur] || 0) + Number(r.totalDiscountAmount)).toFixed(2)
        );
      }
    }

    const promoEventCounts: Record<string, number> = {};
    for (const ev of promoEvents) promoEventCounts[ev.eventType] = ev._count.id;

    let validImpressions = 0;
    let validClicks = 0;
    let suspiciousEvents = 0;
    for (const row of adEvents) {
      if (row.isSuspicious) {
        suspiciousEvents += row._count.id;
      } else if (row.eventType === AdEventType.IMPRESSION) {
        validImpressions += row._count.id;
      } else if (row.eventType === AdEventType.CLICK) {
        validClicks += row._count.id;
      }
    }

    const adConversionRevenueByCurrency: Record<string, number> = {};
    let paidOrderConversions = 0;
    for (const c of adConversions) {
      if (c.isPaidOrder) {
        paidOrderConversions++;
        const cur = (c.currency || 'PHP').toUpperCase();
        adConversionRevenueByCurrency[cur] = Number(
          ((adConversionRevenueByCurrency[cur] || 0) + Number(c.conversionValue)).toFixed(2)
        );
      }
    }

    const adInvoicedPaidByCurrency: Record<string, number> = {};
    for (const inv of adInvoices) {
      if (inv.status === 'PAID' || inv.status === 'PARTIALLY_REFUNDED') {
        const cur = (inv.currency || 'PHP').toUpperCase();
        const netInv = Number(inv.totalAmount) - Number(inv.refundedAmount || 0);
        adInvoicedPaidByCurrency[cur] = Number(
          ((adInvoicedPaidByCurrency[cur] || 0) + netInv).toFixed(2)
        );
      }
    }

    return {
      cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
      },
      promotions: {
        totalCampaigns: promoCampaigns.length,
        activeCampaigns: promoCampaigns.filter((c) => c.status === CampaignStatus.ACTIVE).length,
        redeemedCount: promoRedemptions.length,
        discountsGivenByCurrency: promoDiscountsByCurrency,
        attributedPaidRevenueByCurrency: promoAttributedPaidRevByCurrency,
        topCoupons: Array.from(couponRedemptionMap.values())
          .sort((a, b) => b.count - a.count)
          .slice(0, 15),
        funnelEvents: promoEventCounts,
      },
      advertising: {
        totalAdCampaigns: adCampaigns.length,
        activeAdCampaigns: adCampaigns.filter((c) => c.status === AdCampaignStatus.ACTIVE).length,
        verifiedImpressionsInPeriod: validImpressions,
        verifiedClicksInPeriod: validClicks,
        suspiciousFilteredEventsInPeriod: suspiciousEvents,
        ctrPercent:
          validImpressions > 0
            ? Number(((validClicks / validImpressions) * 100).toFixed(2))
            : 0,
        totalConversionsInPeriod: adConversions.length,
        paidOrderConversionsInPeriod: paidOrderConversions,
        attributedPaidOrderRevenueByCurrency: adConversionRevenueByCurrency,
        verifiedAdInvoicesPaidByCurrency: adInvoicedPaidByCurrency,
        campaigns: adCampaigns.map((c) => ({
          id: c.id,
          name: c.name,
          status: c.status,
          placementType: c.placementType,
          pricingModel: c.pricingModel,
          currency: c.currency,
          budgetAmount: Number(c.budgetAmount),
          spentAmount: Number(c.spentAmount),
          impressions: c.impressionCount,
          clicks: c.clickCount,
          conversions: c.conversionCount,
        })),
      },
    };
  }

  async getOwnerLoyaltyAndSupport(
    cafeId: string,
    actorUserId: string,
    actorRole: string,
    query: BiQueryParams
  ) {
    const cafe = await this.resolveCafeContext(cafeId, actorUserId, actorRole);
    const window = resolveBiDateWindow({ ...query, timezone: query.timezone || cafe.timezone });

    const [
      program,
      loyaltyTx,
      rewardRedemptions,
      giftCardsByStatus,
      supportCases,
    ] = await Promise.all([
      prisma.cafeLoyaltyProgram.findUnique({
        where: { cafeId },
        select: { id: true, name: true, status: true, pointsPerVisit: true },
      }),
      prisma.cafeLoyaltyTransaction.groupBy({
        by: ['type'],
        where: {
          account: { program: { cafeId } },
          createdAt: { gte: window.start, lte: window.end },
        },
        _sum: { points: true },
        _count: { id: true },
      }),
      prisma.cafeRewardRedemption.groupBy({
        by: ['status'],
        where: {
          reward: { program: { cafeId } },
          requestedAt: { gte: window.start, lte: window.end },
        },
        _count: { id: true },
        _sum: { pointsSpent: true },
      }),
      prisma.cafeGiftCard.groupBy({
        by: ['status', 'currency'],
        where: { cafeId },
        _count: { id: true },
        _sum: { currentBalance: true, originalAmount: true },
      }),
      prisma.supportCase.findMany({
        where: {
          cafeId,
          deletedAt: null,
          createdAt: { gte: window.start, lte: window.end },
        },
        select: {
          status: true,
          category: true,
          priority: true,
          createdAt: true,
          firstResponseAt: true,
          resolvedAt: true,
        },
      }),
    ]);

    let pointsIssuedNonCash = 0;
    let pointsRedeemedNonCash = 0;
    for (const tx of loyaltyTx) {
      if (tx.type === LoyaltyTransactionType.EARN) {
        pointsIssuedNonCash += Math.max(0, tx._sum.points || 0);
      } else if (tx.type === LoyaltyTransactionType.REDEEM) {
        pointsRedeemedNonCash += Math.abs(tx._sum.points || 0);
      }
    }

    const redemptionsByStatus: Record<string, { count: number; pointsSpent: number }> = {};
    for (const rr of rewardRedemptions) {
      redemptionsByStatus[rr.status] = {
        count: rr._count.id,
        pointsSpent: rr._sum.pointsSpent || 0,
      };
    }

    const giftCardLiabilityByCurrency: Record<string, { activeCards: number; unredeemedBalance: number }> = {};
    for (const gc of giftCardsByStatus) {
      if (gc.status === GiftCardStatus.ACTIVE || gc.status === GiftCardStatus.PARTIALLY_REDEEMED) {
        const cur = (gc.currency || 'PHP').toUpperCase();
        if (!giftCardLiabilityByCurrency[cur]) {
          giftCardLiabilityByCurrency[cur] = { activeCards: 0, unredeemedBalance: 0 };
        }
        giftCardLiabilityByCurrency[cur].activeCards += gc._count.id;
        giftCardLiabilityByCurrency[cur].unredeemedBalance = Number(
          (
            giftCardLiabilityByCurrency[cur].unredeemedBalance +
            Number(gc._sum.currentBalance || 0)
          ).toFixed(2)
        );
      }
    }

    const supportByStatus: Record<string, number> = {};
    const supportByCategory: Record<string, number> = {};
    let firstRespSumHrs = 0;
    let firstRespCount = 0;
    let resolvedSumHrs = 0;
    let resolvedCount = 0;
    for (const sc of supportCases) {
      supportByStatus[sc.status] = (supportByStatus[sc.status] || 0) + 1;
      supportByCategory[sc.category] = (supportByCategory[sc.category] || 0) + 1;
      if (sc.firstResponseAt) {
        firstRespSumHrs += (sc.firstResponseAt.getTime() - sc.createdAt.getTime()) / 3600000;
        firstRespCount++;
      }
      if (sc.resolvedAt) {
        resolvedSumHrs += (sc.resolvedAt.getTime() - sc.createdAt.getTime()) / 3600000;
        resolvedCount++;
      }
    }

    return {
      cafe: { id: cafe.id, name: cafe.name, timezone: window.timezone },
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
      },
      loyalty: {
        note: 'Loyalty points are non-cash customer engagement rewards and are excluded from monetary revenue totals.',
        program,
        pointsIssuedNonCash,
        pointsRedeemedNonCash,
        redemptionsByStatus,
      },
      giftCards: {
        activeLiabilityByCurrency: giftCardLiabilityByCurrency,
      },
      support: {
        totalCasesInPeriod: supportCases.length,
        byStatus: supportByStatus,
        byCategory: supportByCategory,
        avgFirstResponseHours:
          firstRespCount > 0 ? Number((firstRespSumHrs / firstRespCount).toFixed(2)) : null,
        avgResolutionHours:
          resolvedCount > 0 ? Number((resolvedSumHrs / resolvedCount).toFixed(2)) : null,
      },
    };
  }

  // =========================================================================
  // ADMIN PLATFORM-WIDE & EXECUTIVE ANALYTICS
  // =========================================================================
  async getAdminExecutiveReport(query: BiQueryParams) {
    const window = resolveBiDateWindow({
      ...query,
      timezone: query.timezone || DEFAULT_PLATFORM_TIMEZONE,
    });

    const { data, cached } = await analyticsCacheService.getOrCompute(
      {
        scope: 'ADMIN',
        reportKey: 'executive',
        queryParams: {
          preset: window.preset,
          from: window.localStartDate,
          to: window.localEndDate,
          tz: window.timezone,
          cmp: window.compareMode,
          granularity: window.granularity,
        },
        bypassCache: query.bypassCache,
      },
      async () => {
        const [
          totalUsers,
          activeUsers,
          newUsersInPeriod,
          prevNewUsersInPeriod,
          cafesByStatus,
          newSubmissions,
          approvedClaims,
          approvedReviewsInPeriod,
          prevApprovedReviewsInPeriod,
          reservationInquiries,
          prevReservationInquiries,
          financialByCurrency,
          prevFinancialByCurrency,
          activePromoCampaigns,
          activeAdCampaigns,
          verifiedAdPayments,
          prevVerifiedAdPayments,
          openSupportCases,
          escalatedDisputes,
          activityLogsInPeriod,
          ordersForSeries,
          usersForSeries,
          topCafesOrders,
        ] = await Promise.all([
          prisma.user.count(),
          prisma.user.count({ where: { status: UserStatus.ACTIVE } }),
          prisma.user.count({ where: { createdAt: { gte: window.start, lte: window.end } } }),
          window.comparison
            ? prisma.user.count({
                where: { createdAt: { gte: window.comparison.start, lte: window.comparison.end } },
              })
            : Promise.resolve(0),
          prisma.cafe.groupBy({ by: ['status'], _count: { id: true } }),
          prisma.cafeSubmission.count({
            where: { createdAt: { gte: window.start, lte: window.end } },
          }),
          prisma.cafeOwnerClaim.count({
            where: { status: 'APPROVED', reviewedAt: { gte: window.start, lte: window.end } },
          }),
          prisma.cafeReview.count({
            where: {
              status: ReviewStatus.APPROVED,
              createdAt: { gte: window.start, lte: window.end },
            },
          }),
          window.comparison
            ? prisma.cafeReview.count({
                where: {
                  status: ReviewStatus.APPROVED,
                  createdAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
              })
            : Promise.resolve(0),
          prisma.cafeInquiry.count({
            where: {
              category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
              status: { not: InquiryStatus.SPAM },
              createdAt: { gte: window.start, lte: window.end },
            },
          }),
          window.comparison
            ? prisma.cafeInquiry.count({
                where: {
                  category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
                  status: { not: InquiryStatus.SPAM },
                  createdAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
              })
            : Promise.resolve(0),
          this.computeFinancialBuckets({}, window.start, window.end),
          window.comparison
            ? this.computeFinancialBuckets({}, window.comparison.start, window.comparison.end)
            : Promise.resolve([]),
          prisma.promotionalCampaign.count({ where: { status: CampaignStatus.ACTIVE } }),
          prisma.advertisingCampaign.count({ where: { status: AdCampaignStatus.ACTIVE } }),
          prisma.advertisingPayment.findMany({
            where: {
              status: { in: [AdPaymentStatus.PAID, AdPaymentStatus.PARTIALLY_REFUNDED] },
              verifiedAt: { gte: window.start, lte: window.end },
            },
            select: { currency: true, amount: true, refundedAmount: true },
          }),
          window.comparison
            ? prisma.advertisingPayment.findMany({
                where: {
                  status: { in: [AdPaymentStatus.PAID, AdPaymentStatus.PARTIALLY_REFUNDED] },
                  verifiedAt: { gte: window.comparison.start, lte: window.comparison.end },
                },
                select: { currency: true, amount: true, refundedAmount: true },
              })
            : Promise.resolve([]),
          prisma.supportCase.count({
            where: {
              deletedAt: null,
              status: {
                in: [
                  SupportCaseStatus.OPEN,
                  SupportCaseStatus.ASSIGNED,
                  SupportCaseStatus.IN_PROGRESS,
                  SupportCaseStatus.WAITING_FOR_CUSTOMER,
                  SupportCaseStatus.WAITING_FOR_CAFE,
                  SupportCaseStatus.ESCALATED,
                  SupportCaseStatus.REOPENED,
                ],
              },
            },
          }),
          prisma.supportCase.count({
            where: { deletedAt: null, status: SupportCaseStatus.ESCALATED },
          }),
          prisma.activityLog.count({
            where: { createdAt: { gte: window.start, lte: window.end } },
          }),
          prisma.cafeOrder.findMany({
            where: {
              createdAt: { gte: window.start, lte: window.end },
              status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
            },
            select: { createdAt: true, currency: true, totalAmount: true, paymentStatus: true },
          }),
          prisma.user.findMany({
            where: { createdAt: { gte: window.start, lte: window.end } },
            select: { createdAt: true },
          }),
          prisma.cafeOrder.groupBy({
            by: ['cafeId', 'currency'],
            where: {
              createdAt: { gte: window.start, lte: window.end },
              paymentStatus: { in: [OrderPaymentStatus.PAID, OrderPaymentStatus.REFUNDED] },
            },
            _count: { id: true },
            _sum: { totalAmount: true },
          }),
        ]);

        const cafeCountMap: Record<string, number> = {};
        let totalCafes = 0;
        for (const c of cafesByStatus) {
          cafeCountMap[c.status] = c._count.id;
          totalCafes += c._count.id;
        }

        const sumAdPayments = (rows: typeof verifiedAdPayments) => {
          const acc: Record<string, number> = {};
          for (const p of rows) {
            const cur = (p.currency || 'PHP').toUpperCase();
            const net = Number(p.amount) - Number(p.refundedAmount || 0);
            acc[cur] = Number(((acc[cur] || 0) + net).toFixed(2));
          }
          return acc;
        };
        const adRevenueByCurrency = sumAdPayments(verifiedAdPayments);
        const prevAdRevenueByCurrency = sumAdPayments(prevVerifiedAdPayments);

        // Top cafes by paid order volume (grouped per currency)
        const sortedTopCafeRows = [...topCafesOrders]
          .sort((a, b) => Number(b._sum.totalAmount || 0) - Number(a._sum.totalAmount || 0))
          .slice(0, 10);
        const topCafeIds = Array.from(new Set(sortedTopCafeRows.map((r) => r.cafeId)));
        const topCafeMeta =
          topCafeIds.length > 0
            ? await prisma.cafe.findMany({
                where: { id: { in: topCafeIds } },
                select: { id: true, name: true, city: true, slug: true },
              })
            : [];
        const cafeMetaMap = new Map(topCafeMeta.map((c) => [c.id, c]));
        const topCafesByPaidOrders = sortedTopCafeRows.map((r) => {
          const meta = cafeMetaMap.get(r.cafeId);
          return {
            cafeId: r.cafeId,
            cafeName: meta?.name || r.cafeId,
            city: meta?.city || '',
            currency: r.currency,
            paidOrderCount: r._count.id,
            paidOrderValue: Number(Number(r._sum.totalAmount || 0).toFixed(2)),
          };
        });

        const buckets = generateBucketKeys(
          window.localStartDate,
          window.localEndDate,
          window.granularity
        );
        const seriesMap = new Map<
          string,
          {
            period: string;
            newUsers: number;
            ordersPlaced: number;
            paidOrders: number;
            paidRevenueByCurrency: Record<string, number>;
          }
        >();
        for (const b of buckets) {
          seriesMap.set(b, {
            period: b,
            newUsers: 0,
            ordersPlaced: 0,
            paidOrders: 0,
            paidRevenueByCurrency: {},
          });
        }
        for (const u of usersForSeries) {
          const k = getBucketKeyForDate(u.createdAt, window.granularity, window.timezone);
          const row = seriesMap.get(k);
          if (row) row.newUsers++;
        }
        for (const o of ordersForSeries) {
          const k = getBucketKeyForDate(o.createdAt, window.granularity, window.timezone);
          const row = seriesMap.get(k);
          if (row) {
            row.ordersPlaced++;
            if (
              o.paymentStatus === OrderPaymentStatus.PAID ||
              o.paymentStatus === OrderPaymentStatus.REFUNDED
            ) {
              row.paidOrders++;
              const cur = (o.currency || 'PHP').toUpperCase();
              row.paidRevenueByCurrency[cur] = Number(
                ((row.paidRevenueByCurrency[cur] || 0) + Number(o.totalAmount)).toFixed(2)
              );
            }
          }
        }

        return {
          window: {
            preset: window.preset,
            timezone: window.timezone,
            localStartDate: window.localStartDate,
            localEndDate: window.localEndDate,
            dayCount: window.dayCount,
            granularity: window.granularity,
            compareMode: window.compareMode,
            comparison: window.comparison
              ? {
                  localStartDate: window.comparison.localStartDate,
                  localEndDate: window.comparison.localEndDate,
                  dayCount: window.comparison.dayCount,
                }
              : null,
          },
          platformFootprint: {
            totalUsers,
            activeUsers,
            totalCafes,
            publishedCafes: cafeCountMap[CafeStatus.PUBLISHED] || 0,
            cafesByStatus: cafeCountMap,
            activePromotionalCampaigns: activePromoCampaigns,
            activeAdvertisingCampaigns: activeAdCampaigns,
            openSupportCases,
            escalatedDisputes,
          },
          periodActivity: {
            newUsers: computeMetricDelta(newUsersInPeriod, prevNewUsersInPeriod),
            newCafeSubmissions: newSubmissions,
            approvedOwnerClaims: approvedClaims,
            approvedReviews: computeMetricDelta(approvedReviewsInPeriod, prevApprovedReviewsInPeriod),
            reservationInquiries: computeMetricDelta(
              reservationInquiries,
              prevReservationInquiries
            ),
            auditActivityLogCount: activityLogsInPeriod,
          },
          financialByCurrency,
          financialComparisonByCurrency: window.comparison
            ? this.formatComparisonForCurrency(financialByCurrency, prevFinancialByCurrency)
            : [],
          advertisingRevenueByCurrency: adRevenueByCurrency,
          previousAdvertisingRevenueByCurrency: prevAdRevenueByCurrency,
          topCafesByPaidOrders,
          timeSeries: Array.from(seriesMap.values()),
          metricDefinitions: BI_METRIC_DEFINITIONS,
        };
      }
    );

    return { ...data, meta: { cached, generatedAt: new Date().toISOString() } };
  }

  async getAdminPlatformOperationsReport(query: BiQueryParams) {
    const window = resolveBiDateWindow({
      ...query,
      timezone: query.timezone || DEFAULT_PLATFORM_TIMEZONE,
    });

    const [
      ordersByFulfillment,
      returnsByStatus,
      supportByCategory,
      promoEvents,
      adEvents,
      openQualityIssues,
      topActions,
    ] = await Promise.all([
      prisma.cafeOrder.groupBy({
        by: ['fulfillmentMethod', 'fulfillmentStatus'],
        where: { createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.cafeReturnRequest.groupBy({
        by: ['status'],
        where: { createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.supportCase.groupBy({
        by: ['category', 'status'],
        where: { deletedAt: null, createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.promotionalAnalyticsEvent.groupBy({
        by: ['eventType'],
        where: { createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.advertisingEvent.groupBy({
        by: ['eventType', 'isSuspicious'],
        where: { createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
      }),
      prisma.analyticsDataQualityIssue.groupBy({
        by: ['severity'],
        where: { status: { in: ['OPEN', 'ACKNOWLEDGED'] } },
        _count: { id: true },
      }),
      prisma.activityLog.groupBy({
        by: ['action'],
        where: { createdAt: { gte: window.start, lte: window.end } },
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 15,
      }),
    ]);

    return {
      window: {
        preset: window.preset,
        localStartDate: window.localStartDate,
        localEndDate: window.localEndDate,
        timezone: window.timezone,
      },
      fulfillmentBreakdown: ordersByFulfillment.map((f) => ({
        method: f.fulfillmentMethod,
        status: f.fulfillmentStatus,
        count: f._count.id,
      })),
      returnsBreakdown: returnsByStatus.map((r) => ({ status: r.status, count: r._count.id })),
      supportBreakdown: supportByCategory.map((s) => ({
        category: s.category,
        status: s.status,
        count: s._count.id,
      })),
      promotionalEvents: promoEvents.map((p) => ({ eventType: p.eventType, count: p._count.id })),
      advertisingEvents: adEvents.map((a) => ({
        eventType: a.eventType,
        isSuspicious: a.isSuspicious,
        count: a._count.id,
      })),
      openDataQualityIssuesBySeverity: openQualityIssues.map((q) => ({
        severity: q.severity,
        count: q._count.id,
      })),
      topSystemActivityActions: topActions.map((a) => ({ action: a.action, count: a._count.id })),
    };
  }

  // =========================================================================
  // DAILY AGGREGATION SNAPSHOT GENERATION (IDEMPOTENT)
  // =========================================================================
  async generateDailyAggregationSnapshots(targetDate?: string) {
    const timezone = DEFAULT_PLATFORM_TIMEZONE;
    const window = resolveBiDateWindow({
      preset: targetDate ? 'custom' : 'yesterday',
      from: targetDate,
      to: targetDate,
      timezone,
      compareMode: 'none',
    });

    const periodKey = window.localStartDate;
    const platformFinancials = await this.computeFinancialBuckets({}, window.start, window.end);
    const [platformViews, platformOrders, platformUsers] = await Promise.all([
      prisma.cafeAnalyticsEvent.count({
        where: {
          eventType: CafeAnalyticsEventType.PROFILE_VIEW,
          createdAt: { gte: window.start, lte: window.end },
        },
      }),
      prisma.cafeOrder.count({ where: { createdAt: { gte: window.start, lte: window.end } } }),
      prisma.user.count({ where: { createdAt: { gte: window.start, lte: window.end } } }),
    ]);

    await prisma.analyticsAggregationSnapshot.upsert({
      where: {
        scopeKey_granularity_periodKey: {
          scopeKey: '__PLATFORM__',
          granularity: BiSnapshotGranularity.DAY,
          periodKey,
        },
      },
      create: {
        scope: BiReportScope.PLATFORM,
        scopeKey: '__PLATFORM__',
        cafeId: null,
        granularity: BiSnapshotGranularity.DAY,
        periodKey,
        timezone,
        periodStart: window.start,
        periodEnd: window.end,
        metricsJson: {
          financialByCurrency: platformFinancials,
          profileViews: platformViews,
          ordersCount: platformOrders,
          newUsersCount: platformUsers,
        } as unknown as Prisma.InputJsonValue,
      },
      update: {
        metricsJson: {
          financialByCurrency: platformFinancials,
          profileViews: platformViews,
          ordersCount: platformOrders,
          newUsersCount: platformUsers,
        } as unknown as Prisma.InputJsonValue,
        generatedAt: new Date(),
      },
    });

    // Active/published cafes snapshots
    const cafes = await prisma.cafe.findMany({
      where: { status: CafeStatus.PUBLISHED },
      select: { id: true, storeSettings: { select: { pickupTimezone: true } } },
    });

    let cafeCount = 0;
    for (const cafe of cafes) {
      const tz = cafe.storeSettings?.pickupTimezone || timezone;
      const cafeWin = resolveBiDateWindow({
        preset: targetDate ? 'custom' : 'yesterday',
        from: targetDate,
        to: targetDate,
        timezone: tz,
        compareMode: 'none',
      });
      const cafeFinancials = await this.computeFinancialBuckets(
        { cafeId: cafe.id },
        cafeWin.start,
        cafeWin.end
      );
      const cafeViews = await prisma.cafeAnalyticsEvent.count({
        where: {
          cafeId: cafe.id,
          eventType: CafeAnalyticsEventType.PROFILE_VIEW,
          createdAt: { gte: cafeWin.start, lte: cafeWin.end },
        },
      });
      await prisma.analyticsAggregationSnapshot.upsert({
        where: {
          scopeKey_granularity_periodKey: {
            scopeKey: `CAFE:${cafe.id}`,
            granularity: BiSnapshotGranularity.DAY,
            periodKey: cafeWin.localStartDate,
          },
        },
        create: {
          scope: BiReportScope.CAFE,
          scopeKey: `CAFE:${cafe.id}`,
          cafeId: cafe.id,
          granularity: BiSnapshotGranularity.DAY,
          periodKey: cafeWin.localStartDate,
          timezone: tz,
          periodStart: cafeWin.start,
          periodEnd: cafeWin.end,
          metricsJson: {
            financialByCurrency: cafeFinancials,
            profileViews: cafeViews,
          } as unknown as Prisma.InputJsonValue,
        },
        update: {
          metricsJson: {
            financialByCurrency: cafeFinancials,
            profileViews: cafeViews,
          } as unknown as Prisma.InputJsonValue,
          generatedAt: new Date(),
        },
      });
      cafeCount++;
    }

    return { periodKey, platformSnapshotted: true, cafeSnapshotsGenerated: cafeCount };
  }
}

function endOr(d: Date): Date {
  return d;
}

export const biAnalyticsService = new BiAnalyticsService();
