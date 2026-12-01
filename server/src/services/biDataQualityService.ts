import {
  BiDataQualitySeverity,
  BiDataQualityStatus,
  BiSnapshotGranularity,
  CafeOrderStatus,
  Prisma,
  RedemptionStatus,
  RefundStatus,
  ReviewStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { auditService } from './auditService.js';
import { dataIntegrityService } from './dataIntegrityService.js';
import { biAnalyticsService } from './biAnalyticsService.js';
import { analyticsCacheService } from './analyticsCacheService.js';
import { DEFAULT_PLATFORM_TIMEZONE, resolveBiDateWindow } from '../utils/biDateUtils.js';

interface DetectedIssueInput {
  issueCode: string;
  severity: BiDataQualitySeverity;
  entityType: string;
  entityId: string;
  cafeId?: string | null;
  title: string;
  description: string;
  metadataJson?: Record<string, unknown>;
  recommendedAction?: string;
  fingerprint: string;
}

class BiDataQualityService {
  async runScan(actorUserId?: string) {
    const detected: DetectedIssueInput[] = [];

    // 1. Negative monetary values on orders or refunds
    const negativeOrders = await prisma.cafeOrder.findMany({
      where: {
        OR: [
          { totalAmount: { lt: 0 } },
          { subtotal: { lt: 0 } },
          { totalRefundedAmount: { lt: 0 } },
        ],
      },
      select: { id: true, orderNumber: true, cafeId: true, totalAmount: true, totalRefundedAmount: true },
      take: 100,
    });
    for (const o of negativeOrders) {
      detected.push({
        issueCode: 'NEGATIVE_ORDER_AMOUNT',
        severity: BiDataQualitySeverity.CRITICAL,
        entityType: 'CafeOrder',
        entityId: o.id,
        cafeId: o.cafeId,
        title: `Negative monetary value on Order ${o.orderNumber}`,
        description: `Order ${o.orderNumber} has negative totalAmount (${o.totalAmount}) or totalRefundedAmount (${o.totalRefundedAmount}). Requires manual financial audit.`,
        metadataJson: { orderNumber: o.orderNumber, totalAmount: Number(o.totalAmount) },
        recommendedAction: 'MANUAL_LEDGER_REVIEW',
        fingerprint: `NEGATIVE_ORDER_AMOUNT:${o.id}`,
      });
    }

    // 2. Refund exceeds order totalAmount
    const ordersWithRefunds = await prisma.cafeOrder.findMany({
      where: { totalRefundedAmount: { gt: 0 } },
      select: {
        id: true,
        orderNumber: true,
        cafeId: true,
        totalAmount: true,
        totalRefundedAmount: true,
        currency: true,
      },
      take: 250,
    });
    for (const o of ordersWithRefunds) {
      if (Number(o.totalRefundedAmount) > Number(o.totalAmount) + 0.01) {
        detected.push({
          issueCode: 'REFUND_EXCEEDS_ORDER_TOTAL',
          severity: BiDataQualitySeverity.HIGH,
          entityType: 'CafeOrder',
          entityId: o.id,
          cafeId: o.cafeId,
          title: `Refund exceeds order total on ${o.orderNumber}`,
          description: `Refunded ${o.totalRefundedAmount} ${o.currency} exceeds order total ${o.totalAmount} ${o.currency}.`,
          metadataJson: {
            orderNumber: o.orderNumber,
            totalAmount: Number(o.totalAmount),
            totalRefundedAmount: Number(o.totalRefundedAmount),
          },
          recommendedAction: 'MANUAL_LEDGER_REVIEW',
          fingerprint: `REFUND_EXCEEDS_ORDER_TOTAL:${o.id}`,
        });
      }
    }

    // 3. Currency mismatches between OrderItem & Order
    const itemMismatches = await prisma.$queryRaw<
      Array<{ itemId: string; orderId: string; cafeId: string; itemCur: string; orderCur: string }>
    >`
      SELECT oi.id AS "itemId", o.id AS "orderId", o."cafeId", oi.currency AS "itemCur", o.currency AS "orderCur"
      FROM "cafe_order_items" oi
      JOIN "cafe_orders" o ON o.id = oi."orderId"
      WHERE UPPER(oi.currency) <> UPPER(o.currency)
      LIMIT 100
    `;
    for (const m of itemMismatches) {
      detected.push({
        issueCode: 'CURRENCY_MISMATCH_ORDER_ITEM',
        severity: BiDataQualitySeverity.HIGH,
        entityType: 'CafeOrderItem',
        entityId: m.itemId,
        cafeId: m.cafeId,
        title: `Currency mismatch in order item (${m.itemCur} vs ${m.orderCur})`,
        description: `Order item ${m.itemId} currency (${m.itemCur}) does not match parent order currency (${m.orderCur}).`,
        metadataJson: m,
        recommendedAction: 'MANUAL_LEDGER_REVIEW',
        fingerprint: `CURRENCY_MISMATCH_ORDER_ITEM:${m.itemId}`,
      });
    }

    // 4. Inconsistent Promo Redemptions (REDEEMED on CANCELLED/FAILED order)
    const inconsistentRedemptions = await prisma.promotionalRedemption.findMany({
      where: {
        status: RedemptionStatus.REDEEMED,
        order: { status: { in: [CafeOrderStatus.CANCELLED, CafeOrderStatus.FAILED] } },
      },
      select: { id: true, orderId: true, cafeId: true, normalizedCode: true },
      take: 100,
    });
    for (const r of inconsistentRedemptions) {
      detected.push({
        issueCode: 'INCONSISTENT_PROMO_REDEMPTION',
        severity: BiDataQualitySeverity.MEDIUM,
        entityType: 'PromotionalRedemption',
        entityId: r.id,
        cafeId: r.cafeId,
        title: `Redeemed promotion tied to cancelled/failed order`,
        description: `PromotionalRedemption ${r.id} (code: ${r.normalizedCode || 'AUTO'}) remains marked REDEEMED despite cancelled/failed order ${r.orderId}.`,
        metadataJson: r,
        recommendedAction: 'MANUAL_LEDGER_REVIEW',
        fingerprint: `INCONSISTENT_PROMO_REDEMPTION:${r.id}`,
      });
    }

    // 5. Cafe rating / reviewCount cache drift vs APPROVED reviews
    const cafes = await prisma.cafe.findMany({
      select: {
        id: true,
        name: true,
        ratingAverage: true,
        reviewCount: true,
        reviews: {
          where: { status: ReviewStatus.APPROVED },
          select: { overallRating: true },
        },
      },
    });
    for (const c of cafes) {
      const actualCount = c.reviews.length;
      const actualAvg =
        actualCount > 0
          ? c.reviews.reduce((sum, r) => sum + r.overallRating, 0) / actualCount
          : 0;
      if (
        c.reviewCount !== actualCount ||
        Math.abs(Number(c.ratingAverage) - actualAvg) > 0.05
      ) {
        detected.push({
          issueCode: 'CAFE_RATING_CACHE_DRIFT',
          severity: BiDataQualitySeverity.MEDIUM,
          entityType: 'Cafe',
          entityId: c.id,
          cafeId: c.id,
          title: `Cafe rating cache out of sync for ${c.name}`,
          description: `Stored ratingAverage=${Number(c.ratingAverage).toFixed(2)} (${c.reviewCount} reviews) differs from approved reviews avg=${actualAvg.toFixed(2)} (${actualCount} reviews).`,
          metadataJson: {
            storedAvg: Number(c.ratingAverage),
            storedCount: c.reviewCount,
            actualAvg: Number(actualAvg.toFixed(2)),
            actualCount,
          },
          recommendedAction: 'RECOMPUTE_CAFE_RATINGS',
          fingerprint: `CAFE_RATING_CACHE_DRIFT:${c.id}`,
        });
      }
    }

    // 6. Duplicate CafeAnalyticsEvent PROFILE_VIEW rows for same visitorHash + cafeId within 1h
    const dupAnalytics = await prisma.$queryRaw<
      Array<{ cafeId: string; visitorHash: string; bucketHour: string; cnt: bigint }>
    >`
      SELECT "cafeId", "visitorHash", to_char(date_trunc('hour', "createdAt"), 'YYYY-MM-DD-HH24') AS "bucketHour", COUNT(*) AS cnt
      FROM "cafe_analytics_events"
      WHERE "eventType" = 'PROFILE_VIEW' AND "visitorHash" IS NOT NULL
      GROUP BY "cafeId", "visitorHash", date_trunc('hour', "createdAt")
      HAVING COUNT(*) > 1
      LIMIT 100
    `;
    for (const d of dupAnalytics) {
      detected.push({
        issueCode: 'DUPLICATE_ANALYTICS_VIEWS_SAME_HOUR',
        severity: BiDataQualitySeverity.LOW,
        entityType: 'CafeAnalyticsEvent',
        entityId: `${d.cafeId}:${d.bucketHour}`,
        cafeId: d.cafeId,
        title: `Duplicate hourly profile view events detected (${Number(d.cnt)}x)`,
        description: `Visitor hash ${d.visitorHash.slice(0, 12)}... recorded ${Number(d.cnt)} PROFILE_VIEW rows in hour ${d.bucketHour}.`,
        metadataJson: {
          cafeId: d.cafeId,
          visitorHash: d.visitorHash,
          bucketHour: d.bucketHour,
          count: Number(d.cnt),
        },
        recommendedAction: 'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
        fingerprint: `DUP_PROFILE_VIEW:${d.cafeId}:${d.visitorHash}:${d.bucketHour}`,
      });
    }

    // 7. Missing yesterday aggregation snapshot for __PLATFORM__
    const yesterday = resolveBiDateWindow({
      preset: 'yesterday',
      timezone: DEFAULT_PLATFORM_TIMEZONE,
      compareMode: 'none',
    });
    const ySnap = await prisma.analyticsAggregationSnapshot.findUnique({
      where: {
        scopeKey_granularity_periodKey: {
          scopeKey: '__PLATFORM__',
          granularity: BiSnapshotGranularity.DAY,
          periodKey: yesterday.localStartDate,
        },
      },
    });
    if (!ySnap) {
      detected.push({
        issueCode: 'MISSING_DAILY_SNAPSHOT',
        severity: BiDataQualitySeverity.LOW,
        entityType: 'AnalyticsAggregationSnapshot',
        entityId: yesterday.localStartDate,
        cafeId: null,
        title: `Missing daily aggregation snapshot for ${yesterday.localStartDate}`,
        description: `Platform daily BI snapshot for ${yesterday.localStartDate} (${DEFAULT_PLATFORM_TIMEZONE}) has not been generated yet.`,
        metadataJson: { periodKey: yesterday.localStartDate },
        recommendedAction: 'GENERATE_MISSING_SNAPSHOTS',
        fingerprint: `MISSING_DAILY_SNAPSHOT:__PLATFORM__:${yesterday.localStartDate}`,
      });
    }

    // Upsert detected issues idempotently
    const now = new Date();
    let createdOrUpdated = 0;
    for (const issue of detected) {
      await prisma.analyticsDataQualityIssue.upsert({
        where: { fingerprint: issue.fingerprint },
        create: {
          issueCode: issue.issueCode,
          severity: issue.severity,
          status: BiDataQualityStatus.OPEN,
          entityType: issue.entityType,
          entityId: issue.entityId,
          cafeId: issue.cafeId ?? null,
          title: issue.title,
          description: issue.description,
          metadataJson: (issue.metadataJson || {}) as Prisma.InputJsonValue,
          recommendedAction: issue.recommendedAction,
          fingerprint: issue.fingerprint,
          detectedAt: now,
          lastSeenAt: now,
        },
        update: {
          severity: issue.severity,
          title: issue.title,
          description: issue.description,
          metadataJson: (issue.metadataJson || {}) as Prisma.InputJsonValue,
          lastSeenAt: now,
        },
      });
      createdOrUpdated++;
    }

    if (actorUserId) {
      await auditService.log({
        actorUserId,
        action: 'BI_DATA_QUALITY_SCAN',
        entityType: 'AnalyticsDataQualityIssue',
        details: { detectedCount: createdOrUpdated },
      });
    }

    return {
      scannedAt: now.toISOString(),
      detectedCount: createdOrUpdated,
    };
  }

  async listIssues(filters: {
    status?: BiDataQualityStatus;
    severity?: BiDataQualitySeverity;
    issueCode?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(filters.page || 1));
    const limit = Math.min(100, Math.max(1, Number(filters.limit || 25)));
    const where: Prisma.AnalyticsDataQualityIssueWhereInput = {};
    if (filters.status) where.status = filters.status;
    if (filters.severity) where.severity = filters.severity;
    if (filters.issueCode) where.issueCode = filters.issueCode;

    const [issues, total, summaryGroups] = await Promise.all([
      prisma.analyticsDataQualityIssue.findMany({
        where,
        orderBy: [{ status: 'asc' }, { severity: 'desc' }, { lastSeenAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: {
          cafe: { select: { id: true, name: true } },
          resolvedBy: { select: { id: true, name: true } },
        },
      }),
      prisma.analyticsDataQualityIssue.count({ where }),
      prisma.analyticsDataQualityIssue.groupBy({
        by: ['status', 'severity'],
        _count: { id: true },
      }),
    ]);

    return {
      issues,
      summary: summaryGroups.map((g) => ({
        status: g.status,
        severity: g.severity,
        count: g._count.id,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async updateIssueStatus(
    issueId: string,
    actorUserId: string,
    status: BiDataQualityStatus,
    resolutionNotes?: string
  ) {
    const existing = await prisma.analyticsDataQualityIssue.findUnique({ where: { id: issueId } });
    if (!existing) {
      throw new AppError('Data quality issue not found', 404, 'QUALITY_ISSUE_NOT_FOUND');
    }
    const updated = await prisma.analyticsDataQualityIssue.update({
      where: { id: issueId },
      data: {
        status,
        resolvedById: actorUserId,
        resolvedAt: status === BiDataQualityStatus.RESOLVED || status === BiDataQualityStatus.DISMISSED ? new Date() : null,
        resolutionNotes: resolutionNotes || existing.resolutionNotes,
      },
    });
    await auditService.log({
      actorUserId,
      action: 'BI_DATA_QUALITY_ISSUE_UPDATED',
      entityType: 'AnalyticsDataQualityIssue',
      entityId: issueId,
      details: { fromStatus: existing.status, toStatus: status, resolutionNotes },
    });
    return updated;
  }

  async executeRepairAction(
    actionType: 'RECOMPUTE_CAFE_RATINGS' | 'GENERATE_MISSING_SNAPSHOTS' | 'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
    actorUserId: string,
    options?: { targetDate?: string }
  ) {
    let detail: Record<string, unknown> = {};

    if (actionType === 'RECOMPUTE_CAFE_RATINGS') {
      const res = await dataIntegrityService.recalculateAllCafeRatings();
      await prisma.analyticsDataQualityIssue.updateMany({
        where: {
          issueCode: 'CAFE_RATING_CACHE_DRIFT',
          status: { in: [BiDataQualityStatus.OPEN, BiDataQualityStatus.ACKNOWLEDGED] },
        },
        data: {
          status: BiDataQualityStatus.RESOLVED,
          resolvedById: actorUserId,
          resolvedAt: new Date(),
          resolutionNotes: `Resolved via audited RECOMPUTE_CAFE_RATINGS repair (${res.successCount} updated).`,
        },
      });
      analyticsCacheService.invalidateAll();
      detail = { ...res };
    } else if (actionType === 'GENERATE_MISSING_SNAPSHOTS') {
      const res = await biAnalyticsService.generateDailyAggregationSnapshots(options?.targetDate);
      await prisma.analyticsDataQualityIssue.updateMany({
        where: {
          issueCode: 'MISSING_DAILY_SNAPSHOT',
          status: { in: [BiDataQualityStatus.OPEN, BiDataQualityStatus.ACKNOWLEDGED] },
        },
        data: {
          status: BiDataQualityStatus.RESOLVED,
          resolvedById: actorUserId,
          resolvedAt: new Date(),
          resolutionNotes: `Resolved via audited GENERATE_MISSING_SNAPSHOTS (${res.periodKey}).`,
        },
      });
      detail = res;
    } else if (actionType === 'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS') {
      // Delete duplicate hourly PROFILE_VIEW events keeping the earliest id per (cafeId, visitorHash, hour)
      const deletedCount = await prisma.$executeRaw`
        DELETE FROM "cafe_analytics_events"
        WHERE id IN (
          SELECT id FROM (
            SELECT id,
              ROW_NUMBER() OVER (
                PARTITION BY "cafeId", "visitorHash", date_trunc('hour', "createdAt")
                ORDER BY "createdAt" ASC, id ASC
              ) AS rn
            FROM "cafe_analytics_events"
            WHERE "eventType" = 'PROFILE_VIEW' AND "visitorHash" IS NOT NULL
          ) ranked
          WHERE rn > 1
        )
      `;
      await prisma.analyticsDataQualityIssue.updateMany({
        where: {
          issueCode: 'DUPLICATE_ANALYTICS_VIEWS_SAME_HOUR',
          status: { in: [BiDataQualityStatus.OPEN, BiDataQualityStatus.ACKNOWLEDGED] },
        },
        data: {
          status: BiDataQualityStatus.RESOLVED,
          resolvedById: actorUserId,
          resolvedAt: new Date(),
          resolutionNotes: `Deduplicated ${Number(deletedCount)} redundant hourly PROFILE_VIEW events.`,
        },
      });
      analyticsCacheService.invalidateAll();
      detail = { deletedDuplicateEvents: Number(deletedCount) };
    } else {
      throw new AppError(`Unsupported repair action: ${actionType}`, 400, 'INVALID_REPAIR_ACTION');
    }

    await auditService.log({
      actorUserId,
      action: `BI_DATA_QUALITY_REPAIR_${actionType}`,
      entityType: 'AnalyticsDataQualityIssue',
      details: detail,
    });

    return { actionType, detail, executedAt: new Date().toISOString() };
  }
}

export const biDataQualityService = new BiDataQualityService();
