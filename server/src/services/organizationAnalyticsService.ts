import fs from 'fs';
import path from 'path';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  AdEventType,
  BiExportFormat,
  CafeAnalyticsEventType,
  CafeOrderStatus,
  InquiryCategory,
  InquiryStatus,
  LoyaltyAccountStatus,
  LoyaltyTransactionType,
  OrderPaymentStatus,
  Prisma,
  RedemptionStatus,
  RefundStatus,
  ReviewStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import {
  DEFAULT_PLATFORM_TIMEZONE,
  generateBucketKeys,
  getBucketKeyForDate,
  resolveBiDateWindow,
} from '../utils/biDateUtils.js';
import { escapeCsvField, sanitizeSpreadsheetCell } from './biExportService.js';
import { organizationAuthService } from './organizationAuthService.js';
import { organizationService, RequestMeta } from './organizationService.js';

const Decimal = Prisma.Decimal;
type Decimal = Prisma.Decimal;

function toDec(val: Decimal | number | string | null | undefined): Decimal {
  if (val === null || val === undefined) return new Decimal(0);
  return val instanceof Decimal ? val : new Decimal(val);
}

function decToNum(d: Decimal): number {
  return Number(d.toFixed(2));
}

export interface OrgCurrencySummary {
  currency: string;
  grossOrderCount: number;
  grossOrderValue: number;
  unpaidOrderCount: number;
  unpaidOrderValue: number;
  paidOrderCount: number;
  paidOrderValue: number;
  confirmedRefundsCount: number;
  confirmedRefundsAmount: number;
  netSalesAmount: number;
  averageOrderValuePaid: number;
  promotionalDiscountsAmount: number;
}

class OrganizationAnalyticsService {
  private createCurrencyAcc(currency: string) {
    return {
      currency,
      grossOrderCount: 0,
      grossOrderValue: new Decimal(0),
      unpaidOrderCount: 0,
      unpaidOrderValue: new Decimal(0),
      paidOrderCount: 0,
      paidOrderValue: new Decimal(0),
      confirmedRefundsCount: 0,
      confirmedRefundsAmount: new Decimal(0),
      promotionalDiscountsAmount: new Decimal(0),
    };
  }

  private finalizeCurrencyAcc(acc: Map<string, ReturnType<OrganizationAnalyticsService['createCurrencyAcc']>>): OrgCurrencySummary[] {
    return Array.from(acc.values())
      .map((b) => {
        const netSales = b.paidOrderValue.minus(b.confirmedRefundsAmount);
        const aov = b.paidOrderCount > 0 ? b.paidOrderValue.div(b.paidOrderCount) : new Decimal(0);
        return {
          currency: b.currency,
          grossOrderCount: b.grossOrderCount,
          grossOrderValue: decToNum(b.grossOrderValue),
          unpaidOrderCount: b.unpaidOrderCount,
          unpaidOrderValue: decToNum(b.unpaidOrderValue),
          paidOrderCount: b.paidOrderCount,
          paidOrderValue: decToNum(b.paidOrderValue),
          confirmedRefundsCount: b.confirmedRefundsCount,
          confirmedRefundsAmount: decToNum(b.confirmedRefundsAmount),
          netSalesAmount: decToNum(netSales),
          averageOrderValuePaid: decToNum(aov),
          promotionalDiscountsAmount: decToNum(b.promotionalDiscountsAmount),
        };
      })
      .sort((a, b) => b.paidOrderValue - a.paidOrderValue);
  }

  async getOrganizationOverviewAnalytics(
    organizationId: string,
    actorUserId: string,
    query: {
      cafeId?: string;
      preset?: string;
      from?: string;
      to?: string;
      timezone?: string;
      granularity?: string;
    } = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ANALYTICS',
      requestedCafeId: query.cafeId || null,
      branchCapability: 'canViewAnalytics',
      allowSuspendedOrgRead: true,
      allowArchivedOrgAdminRead: true,
    });

    const targetBranchIds = query.cafeId ? [query.cafeId] : ctx.accessibleBranchIds;
    const cafeFilter = { in: targetBranchIds.length > 0 ? targetBranchIds : ['__none__'] };

    const win = resolveBiDateWindow({
      preset: query.preset || 'last_30_days',
      from: query.from,
      to: query.to,
      timezone: query.timezone || ctx.organization.defaultTimezone || DEFAULT_PLATFORM_TIMEZONE,
      granularity: query.granularity,
    });

    const [
      orders,
      refunds,
      promoRedemptions,
      inquiries,
      reviews,
      loyaltyTxs,
      loyaltyEnrollments,
      organicViews,
      adEvents,
      products,
    ] = await Promise.all([
      prisma.cafeOrder.findMany({
        where: {
          cafeId: cafeFilter,
          createdAt: { gte: win.start, lte: win.end },
          status: { notIn: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] },
        },
        select: {
          id: true,
          cafeId: true,
          currency: true,
          totalAmount: true,
          paymentStatus: true,
          createdAt: true,
        },
      }),
      prisma.cafeOrderRefund.findMany({
        where: {
          cafeId: cafeFilter,
          status: { in: [RefundStatus.CONFIRMED, RefundStatus.MANUAL_VERIFIED] },
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { cafeId: true, currency: true, amount: true, createdAt: true },
      }),
      prisma.promotionalRedemption.findMany({
        where: {
          cafeId: cafeFilter,
          status: RedemptionStatus.REDEEMED,
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { cafeId: true, currency: true, totalDiscountAmount: true },
      }),
      prisma.cafeInquiry.findMany({
        where: {
          cafeId: cafeFilter,
          category: { in: [InquiryCategory.RESERVATION, InquiryCategory.PRIVATE_EVENT] },
          status: { not: InquiryStatus.SPAM },
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { id: true, cafeId: true, status: true },
      }),
      prisma.cafeReview.findMany({
        where: {
          cafeId: cafeFilter,
          status: ReviewStatus.APPROVED,
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { cafeId: true, overallRating: true },
      }),
      prisma.cafeLoyaltyTransaction.findMany({
        where: {
          account: {
            program: {
              OR: [{ organizationId }, { cafeId: cafeFilter }],
            },
          },
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { type: true, points: true, branchCafeId: true, account: { select: { program: { select: { cafeId: true } } } } },
      }),
      prisma.cafeLoyaltyAccount.count({
        where: {
          status: LoyaltyAccountStatus.ACTIVE,
          program: { OR: [{ organizationId }, { cafeId: cafeFilter }] },
        },
      }),
      prisma.cafeAnalyticsEvent.count({
        where: {
          cafeId: cafeFilter,
          eventType: CafeAnalyticsEventType.PROFILE_VIEW,
          createdAt: { gte: win.start, lte: win.end },
        },
      }),
      prisma.advertisingEvent.findMany({
        where: {
          cafeId: cafeFilter,
          isValid: true,
          isDuplicate: false,
          isSuspicious: false,
          createdAt: { gte: win.start, lte: win.end },
        },
        select: { cafeId: true, eventType: true },
      }),
      prisma.cafeProduct.findMany({
        where: { cafeId: cafeFilter },
        select: {
          id: true,
          cafeId: true,
          trackInventory: true,
          stockQuantity: true,
          reservedQuantity: true,
          lowStockThreshold: true,
        },
      }),
    ]);

    const orgCurrencyMap = new Map<string, ReturnType<OrganizationAnalyticsService['createCurrencyAcc']>>();
    const branchCurrencyMaps = new Map<string, Map<string, ReturnType<OrganizationAnalyticsService['createCurrencyAcc']>>>();

    const getOrgBucket = (currency?: string | null) => {
      const c = (currency || 'PHP').toUpperCase();
      let b = orgCurrencyMap.get(c);
      if (!b) {
        b = this.createCurrencyAcc(c);
        orgCurrencyMap.set(c, b);
      }
      return b;
    };

    const getBranchBucket = (cafeId: string, currency?: string | null) => {
      const c = (currency || 'PHP').toUpperCase();
      let m = branchCurrencyMaps.get(cafeId);
      if (!m) {
        m = new Map();
        branchCurrencyMaps.set(cafeId, m);
      }
      let b = m.get(c);
      if (!b) {
        b = this.createCurrencyAcc(c);
        m.set(c, b);
      }
      return b;
    };

    const bucketKeys = generateBucketKeys(win.localStartDate, win.localEndDate, win.granularity);
    const seriesMap = new Map<
      string,
      { bucket: string; orderCount: number; paidByCurrency: Record<string, number> }
    >();
    for (const key of bucketKeys) {
      seriesMap.set(key, { bucket: key, orderCount: 0, paidByCurrency: {} });
    }

    for (const o of orders) {
      const amt = toDec(o.totalAmount);
      const cur = (o.currency || 'PHP').toUpperCase();
      const orgB = getOrgBucket(cur);
      const brB = getBranchBucket(o.cafeId, cur);

      orgB.grossOrderCount++;
      orgB.grossOrderValue = orgB.grossOrderValue.plus(amt);
      brB.grossOrderCount++;
      brB.grossOrderValue = brB.grossOrderValue.plus(amt);

      const isPaid =
        o.paymentStatus === OrderPaymentStatus.PAID ||
        o.paymentStatus === OrderPaymentStatus.REFUNDED;

      const bk = getBucketKeyForDate(o.createdAt, win.granularity, win.timezone);
      const pt = seriesMap.get(bk);
      if (pt) {
        pt.orderCount++;
      }

      if (isPaid) {
        orgB.paidOrderCount++;
        orgB.paidOrderValue = orgB.paidOrderValue.plus(amt);
        brB.paidOrderCount++;
        brB.paidOrderValue = brB.paidOrderValue.plus(amt);
        if (pt) {
          pt.paidByCurrency[cur] = Number(((pt.paidByCurrency[cur] || 0) + decToNum(amt)).toFixed(2));
        }
      } else if (
        o.paymentStatus === OrderPaymentStatus.PENDING ||
        o.paymentStatus === OrderPaymentStatus.PROCESSING
      ) {
        orgB.unpaidOrderCount++;
        orgB.unpaidOrderValue = orgB.unpaidOrderValue.plus(amt);
        brB.unpaidOrderCount++;
        brB.unpaidOrderValue = brB.unpaidOrderValue.plus(amt);
      }
    }

    for (const rf of refunds) {
      const amt = toDec(rf.amount);
      const cur = (rf.currency || 'PHP').toUpperCase();
      const orgB = getOrgBucket(cur);
      const brB = getBranchBucket(rf.cafeId, cur);
      orgB.confirmedRefundsCount++;
      orgB.confirmedRefundsAmount = orgB.confirmedRefundsAmount.plus(amt);
      brB.confirmedRefundsCount++;
      brB.confirmedRefundsAmount = brB.confirmedRefundsAmount.plus(amt);
    }

    for (const pr of promoRedemptions) {
      const amt = toDec(pr.totalDiscountAmount);
      const cur = (pr.currency || 'PHP').toUpperCase();
      const orgB = getOrgBucket(cur);
      const brB = getBranchBucket(pr.cafeId, cur);
      orgB.promotionalDiscountsAmount = orgB.promotionalDiscountsAmount.plus(amt);
      brB.promotionalDiscountsAmount = brB.promotionalDiscountsAmount.plus(amt);
    }

    const branchComparison = ctx.accessibleBranches
      .filter((b) => !query.cafeId || b.id === query.cafeId)
      .map((branch) => {
        const bFinancial = this.finalizeCurrencyAcc(branchCurrencyMaps.get(branch.id) || new Map());
        const bReservations = inquiries.filter((iq) => iq.cafeId === branch.id);
        const bReviews = reviews.filter((rv) => rv.cafeId === branch.id);
        const avgRating =
          bReviews.length > 0
            ? Number((bReviews.reduce((s, r) => s + r.overallRating, 0) / bReviews.length).toFixed(2))
            : null;
        const bProds = products.filter((p) => p.cafeId === branch.id);
        const lowStockCount = bProds.filter(
          (p) => p.trackInventory && p.stockQuantity - p.reservedQuantity <= p.lowStockThreshold
        ).length;
        const bAdImpr = adEvents.filter(
          (e) => e.cafeId === branch.id && e.eventType === AdEventType.IMPRESSION
        ).length;
        const bAdClicks = adEvents.filter(
          (e) => e.cafeId === branch.id && e.eventType === AdEventType.CLICK
        ).length;

        return {
          cafeId: branch.id,
          name: branch.name,
          slug: branch.slug,
          city: branch.city,
          branchCode: branch.branchCode,
          isFlagship: branch.isFlagship,
          status: branch.status,
          financialByCurrency: bFinancial,
          reservationCount: bReservations.length,
          approvedReviewsInPeriod: bReviews.length,
          periodAverageRating: avgRating,
          skuCount: bProds.length,
          lowStockCount,
          adImpressions: bAdImpr,
          adClicks: bAdClicks,
        };
      });

    const pointsIssued = loyaltyTxs
      .filter((tx) => tx.type === LoyaltyTransactionType.EARN || (tx.type === LoyaltyTransactionType.ADJUSTMENT && tx.points > 0))
      .reduce((sum, tx) => sum + tx.points, 0);

    const pointsRedeemed = loyaltyTxs
      .filter((tx) => tx.type === LoyaltyTransactionType.REDEEM)
      .reduce((sum, tx) => sum + Math.abs(tx.points), 0);

    const validAdImpressions = adEvents.filter((e) => e.eventType === AdEventType.IMPRESSION).length;
    const validAdClicks = adEvents.filter((e) => e.eventType === AdEventType.CLICK).length;

    return {
      organization: {
        id: ctx.organization.id,
        name: ctx.organization.name,
        defaultCurrency: ctx.organization.defaultCurrency,
        status: ctx.organization.status,
      },
      window: {
        preset: win.preset,
        timezone: win.timezone,
        localStartDate: win.localStartDate,
        localEndDate: win.localEndDate,
        granularity: win.granularity,
      },
      scope: query.cafeId ? 'BRANCH' : 'ORGANIZATION',
      selectedBranchId: query.cafeId || null,
      accessibleBranchCount: ctx.accessibleBranchIds.length,
      financialByCurrency: this.finalizeCurrencyAcc(orgCurrencyMap),
      operations: {
        reservationInquiriesCount: inquiries.length,
        openReservationsCount: inquiries.filter(
          (i) => i.status === InquiryStatus.NEW || i.status === InquiryStatus.READ
        ).length,
        approvedReviewsCount: reviews.length,
        averageReviewRating:
          reviews.length > 0
            ? Number((reviews.reduce((s, r) => s + r.overallRating, 0) / reviews.length).toFixed(2))
            : null,
        organicProfileViews: organicViews,
        validAdImpressions,
        validAdClicks,
        loyaltyActiveAccounts: loyaltyEnrollments,
        loyaltyPointsIssued: pointsIssued,
        loyaltyPointsRedeemed: pointsRedeemed,
        lowStockSkuCount: products.filter(
          (p) => p.trackInventory && p.stockQuantity - p.reservedQuantity <= p.lowStockThreshold
        ).length,
      },
      branchComparison,
      timeSeries: Array.from(seriesMap.values()),
    };
  }

  async exportOrganizationAnalytics(
    organizationId: string,
    actorUserId: string,
    format: BiExportFormat,
    query: { cafeId?: string; preset?: string; from?: string; to?: string; timezone?: string },
    reqMeta: RequestMeta = {}
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string }> {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'EXPORT_ANALYTICS',
      requestedCafeId: query.cafeId || null,
      branchCapability: 'canViewAnalytics',
      allowSuspendedOrgRead: true,
    });

    const data = await this.getOrganizationOverviewAnalytics(organizationId, actorUserId, query);
    const headers = [
      'Section',
      'Branch',
      'Metric',
      'Value',
      'Currency / Unit',
    ];
    const rows: Array<Array<string | number>> = [];

    for (const f of data.financialByCurrency) {
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Gross Order Value', f.grossOrderValue, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Paid Order Revenue', f.paidOrderValue, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Unpaid Pending Value', f.unpaidOrderValue, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Confirmed Refunds', f.confirmedRefundsAmount, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Net Merchandise Sales', f.netSalesAmount, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Average Paid Order Value', f.averageOrderValuePaid, f.currency]);
      rows.push([`Consolidated (${f.currency})`, 'All Accessible Branches', 'Promotional Discounts', f.promotionalDiscountsAmount, f.currency]);
    }

    for (const b of data.branchComparison) {
      rows.push(['Branch Operations', b.name, 'Reservation Inquiries', b.reservationCount, 'Count']);
      rows.push(['Branch Operations', b.name, 'Low-Stock SKUs', b.lowStockCount, 'Count']);
      rows.push(['Branch Operations', b.name, 'Verified Ad Impressions', b.adImpressions, 'Count']);
      rows.push(['Branch Operations', b.name, 'Verified Ad Clicks', b.adClicks, 'Count']);
      for (const bf of b.financialByCurrency) {
        rows.push([`Branch Sales (${bf.currency})`, b.name, 'Paid Order Revenue', bf.paidOrderValue, bf.currency]);
        rows.push([`Branch Sales (${bf.currency})`, b.name, 'Confirmed Refunds', bf.confirmedRefundsAmount, bf.currency]);
        rows.push([`Branch Sales (${bf.currency})`, b.name, 'Net Sales', bf.netSalesAmount, bf.currency]);
      }
    }

    const baseName = `${ctx.organization.slug}-bi-${data.window.localStartDate}-to-${data.window.localEndDate}`;
    let buffer: Buffer;
    let mimeType = 'text/csv; charset=utf-8';
    let ext = 'csv';

    if (format === BiExportFormat.CSV) {
      const lines = [
        headers.map(escapeCsvField).join(','),
        ...rows.map((r) => r.map(escapeCsvField).join(',')),
      ];
      buffer = Buffer.from(lines.join('\r\n'), 'utf8');
    } else if (format === BiExportFormat.XLSX) {
      const wb = new ExcelJS.Workbook();
      const ws = wb.addWorksheet('Organization BI');
      ws.addRow([sanitizeSpreadsheetCell(`${ctx.organization.name} — Multi-Branch Analytics`)]);
      ws.addRow([sanitizeSpreadsheetCell(`Window: ${data.window.localStartDate} to ${data.window.localEndDate} (${data.window.timezone})`)]);
      ws.addRow([]);
      ws.addRow(headers.map(sanitizeSpreadsheetCell));
      for (const r of rows) {
        ws.addRow(r.map((cell) => (typeof cell === 'number' ? cell : sanitizeSpreadsheetCell(cell))));
      }
      const raw = await wb.xlsx.writeBuffer();
      buffer = Buffer.from(raw);
      mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      ext = 'xlsx';
    } else {
      buffer = await new Promise<Buffer>((resolve, reject) => {
        const doc = new PDFDocument({ margin: 40, size: 'A4' });
        const chunks: Buffer[] = [];
        doc.on('data', (c: Buffer) => chunks.push(c));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        doc.fontSize(16).text(`${ctx.organization.name} — Multi-Branch BI Report`);
        doc.fontSize(10).text(`Period: ${data.window.localStartDate} to ${data.window.localEndDate} (${data.window.timezone})`);
        doc.moveDown(1);

        for (const r of rows.slice(0, 120)) {
          doc.fontSize(9).text(`${r[0]} | ${r[1]} | ${r[2]}: ${r[3]} ${r[4]}`);
        }
        doc.end();
      });
      mimeType = 'application/pdf';
      ext = 'pdf';
    }

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: query.cafeId,
      action: 'ORG_ANALYTICS_EXPORTED',
      entityType: 'OrganizationAnalytics',
      entityId: organizationId,
      description: `Exported multi-branch analytics report in ${format} format (${rows.length} rows)`,
      details: { format, preset: data.window.preset, cafeId: query.cafeId || null },
      ...reqMeta,
    });

    return {
      buffer,
      mimeType,
      filename: `${baseName}.${ext}`,
    };
  }
}

export const organizationAnalyticsService = new OrganizationAnalyticsService();
export default organizationAnalyticsService;
