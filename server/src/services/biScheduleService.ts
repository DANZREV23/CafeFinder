import {
  BiExportFormat,
  BiReportCategory,
  BiReportScope,
  BiScheduleFrequency,
  BiScheduleStatus,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { auditService } from './auditService.js';
import { biAnalyticsService } from './biAnalyticsService.js';
import { biExportService } from './biExportService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import {
  DEFAULT_PLATFORM_TIMEZONE,
  getLocalDateParts,
  validateTimezone,
} from '../utils/biDateUtils.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

export interface CreateScheduleInput {
  scope: BiReportScope;
  category: BiReportCategory;
  format: BiExportFormat;
  frequency: BiScheduleFrequency;
  cafeId?: string | null;
  name: string;
  timezone?: string;
  recipientUserIds?: string[];
  respectPreferences?: boolean;
  includeComparison?: boolean;
}

class BiScheduleService {
  computeNextRunAt(frequency: BiScheduleFrequency, fromDate = new Date()): Date {
    const next = new Date(fromDate.getTime());
    if (frequency === BiScheduleFrequency.DAILY) {
      next.setUTCDate(next.getUTCDate() + 1);
    } else if (frequency === BiScheduleFrequency.WEEKLY) {
      next.setUTCDate(next.getUTCDate() + 7);
    } else {
      next.setUTCMonth(next.getUTCMonth() + 1);
    }
    return next;
  }

  getPeriodKey(frequency: BiScheduleFrequency, timezone: string, now = new Date()): string {
    const parts = getLocalDateParts(now, timezone);
    const yyyy = String(parts.year).padStart(4, '0');
    const mm = String(parts.month).padStart(2, '0');
    const dd = String(parts.day).padStart(2, '0');
    if (frequency === BiScheduleFrequency.DAILY) {
      return `DAILY:${yyyy}-${mm}-${dd}`;
    }
    if (frequency === BiScheduleFrequency.MONTHLY) {
      return `MONTHLY:${yyyy}-${mm}`;
    }
    // ISO week bucket anchored to Monday
    const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    const day = d.getUTCDay();
    const diffToMon = day === 0 ? -6 : 1 - day;
    d.setUTCDate(d.getUTCDate() + diffToMon);
    return `WEEKLY:${d.toISOString().slice(0, 10)}`;
  }

  private getPresetForFrequency(frequency: BiScheduleFrequency): string {
    if (frequency === BiScheduleFrequency.DAILY) return 'yesterday';
    if (frequency === BiScheduleFrequency.WEEKLY) return 'last_7_days';
    return 'previous_month';
  }

  async createSchedule(
    actorUserId: string,
    actorRole: string,
    input: CreateScheduleInput
  ) {
    if (input.scope === BiReportScope.PLATFORM && actorRole !== 'ADMIN') {
      throw new AppError('Only admins can schedule platform-wide reports.', 403, 'FORBIDDEN_SCHEDULE');
    }

    let resolvedTimezone = input.timezone
      ? validateTimezone(input.timezone)
      : DEFAULT_PLATFORM_TIMEZONE;

    if (input.scope === BiReportScope.CAFE) {
      if (!input.cafeId) {
        throw new AppError('cafeId is required for cafe report schedules.', 400, 'CAFE_ID_REQUIRED');
      }
      const cafeCtx = await biAnalyticsService.resolveCafeContext(
        input.cafeId,
        actorUserId,
        actorRole
      );
      if (!input.timezone) resolvedTimezone = cafeCtx.timezone;
    }

    const recipients =
      input.recipientUserIds && input.recipientUserIds.length > 0
        ? Array.from(new Set(input.recipientUserIds))
        : [actorUserId];

    const schedule = await prisma.analyticsReportSchedule.create({
      data: {
        scope: input.scope,
        category: input.category,
        format: input.format,
        frequency: input.frequency,
        status: BiScheduleStatus.ACTIVE,
        cafeId: input.scope === BiReportScope.CAFE ? input.cafeId || null : null,
        ownerUserId: actorUserId,
        name: input.name.trim().slice(0, 150),
        timezone: resolvedTimezone,
        recipientUserIds: recipients,
        respectPreferences: input.respectPreferences ?? true,
        includeComparison: input.includeComparison ?? true,
        nextRunAt: this.computeNextRunAt(input.frequency),
      },
    });

    await auditService.log({
      actorUserId,
      action: 'BI_SCHEDULE_CREATED',
      entityType: 'AnalyticsReportSchedule',
      entityId: schedule.id,
      details: {
        scope: schedule.scope,
        category: schedule.category,
        frequency: schedule.frequency,
        format: schedule.format,
        cafeId: schedule.cafeId,
      },
    });

    return schedule;
  }

  async listSchedules(actorUserId: string, actorRole: string, cafeId?: string) {
    const where: Prisma.AnalyticsReportScheduleWhereInput = {};
    if (actorRole === 'ADMIN') {
      if (cafeId) where.cafeId = cafeId;
    } else {
      where.scope = BiReportScope.CAFE;
      where.cafe = { ownerId: actorUserId };
      if (cafeId) {
        await biAnalyticsService.resolveCafeContext(cafeId, actorUserId, actorRole);
        where.cafeId = cafeId;
      }
    }

    return prisma.analyticsReportSchedule.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        cafe: { select: { id: true, name: true } },
        runs: { orderBy: { executedAt: 'desc' }, take: 5 },
      },
    });
  }

  async updateScheduleStatus(
    scheduleId: string,
    actorUserId: string,
    actorRole: string,
    status: BiScheduleStatus
  ) {
    const schedule = await prisma.analyticsReportSchedule.findUnique({
      where: { id: scheduleId },
      include: { cafe: { select: { ownerId: true } } },
    });
    if (!schedule) {
      throw new AppError('Report schedule not found', 404, 'SCHEDULE_NOT_FOUND');
    }
    if (actorRole !== 'ADMIN') {
      if (schedule.scope !== BiReportScope.CAFE || schedule.cafe?.ownerId !== actorUserId) {
        throw new AppError('Forbidden: You do not own this schedule', 403, 'FORBIDDEN_SCHEDULE');
      }
    }

    const updated = await prisma.analyticsReportSchedule.update({
      where: { id: scheduleId },
      data: {
        status,
        ...(status === BiScheduleStatus.ACTIVE && schedule.nextRunAt < new Date()
          ? { nextRunAt: this.computeNextRunAt(schedule.frequency) }
          : {}),
      },
    });

    await auditService.log({
      actorUserId,
      action: 'BI_SCHEDULE_STATUS_UPDATED',
      entityType: 'AnalyticsReportSchedule',
      entityId: scheduleId,
      details: { fromStatus: schedule.status, toStatus: status },
    });

    return updated;
  }

  async deleteSchedule(scheduleId: string, actorUserId: string, actorRole: string) {
    const schedule = await prisma.analyticsReportSchedule.findUnique({
      where: { id: scheduleId },
      include: { cafe: { select: { ownerId: true } } },
    });
    if (!schedule) {
      throw new AppError('Report schedule not found', 404, 'SCHEDULE_NOT_FOUND');
    }
    if (actorRole !== 'ADMIN') {
      if (schedule.scope !== BiReportScope.CAFE || schedule.cafe?.ownerId !== actorUserId) {
        throw new AppError('Forbidden: You do not own this schedule', 403, 'FORBIDDEN_SCHEDULE');
      }
    }

    await prisma.analyticsReportSchedule.delete({ where: { id: scheduleId } });
    await auditService.log({
      actorUserId,
      action: 'BI_SCHEDULE_DELETED',
      entityType: 'AnalyticsReportSchedule',
      entityId: scheduleId,
    });
    return { deleted: true };
  }

  async executeScheduleNow(
    scheduleId: string,
    options?: { forceNow?: Date; ignoreDueCheck?: boolean }
  ) {
    const schedule = await prisma.analyticsReportSchedule.findUnique({
      where: { id: scheduleId },
      include: {
        cafe: { select: { id: true, name: true, ownerId: true } },
        ownerUser: { select: { id: true, role: true, status: true } },
      },
    });
    if (!schedule || schedule.status !== BiScheduleStatus.ACTIVE) {
      return { executed: false, reason: 'INACTIVE_OR_MISSING' };
    }

    const now = options?.forceNow || new Date();
    const periodKey = this.getPeriodKey(schedule.frequency, schedule.timezone, now);

    // Deduplicate: skip if this schedule already completed for this periodKey
    const existingRun = await prisma.analyticsReportRun.findUnique({
      where: {
        scheduleId_periodKey: { scheduleId: schedule.id, periodKey },
      },
    });
    if (existingRun && existingRun.status === 'COMPLETED') {
      return { executed: false, reason: 'ALREADY_SENT_FOR_PERIOD', periodKey };
    }

    // Re-verify owner authorization if CAFE scoped
    if (schedule.scope === BiReportScope.CAFE) {
      if (!schedule.cafeId || !schedule.cafe) {
        return { executed: false, reason: 'CAFE_MISSING' };
      }
      if (
        schedule.ownerUser.role !== 'ADMIN' &&
        schedule.cafe.ownerId !== schedule.ownerUserId
      ) {
        await prisma.analyticsReportSchedule.update({
          where: { id: schedule.id },
          data: {
            status: BiScheduleStatus.DISABLED,
            lastError: 'Owner no longer owns target cafe.',
          },
        });
        return { executed: false, reason: 'ACCESS_REVOKED' };
      }
    }

    const preset = this.getPresetForFrequency(schedule.frequency);
    const { record } = await biExportService.generateAndStoreExport({
      scope: schedule.scope,
      category: schedule.category,
      format: schedule.format,
      cafeId: schedule.cafeId,
      actorUserId: schedule.ownerUserId,
      actorRole: schedule.ownerUser.role,
      scheduleId: schedule.id,
      query: {
        preset,
        timezone: schedule.timezone,
        compareMode: schedule.includeComparison ? 'previous_period' : 'none',
      },
    });

    const recipientIds =
      schedule.recipientUserIds.length > 0 ? schedule.recipientUserIds : [schedule.ownerUserId];
    const recipients = await prisma.user.findMany({
      where: { id: { in: recipientIds } },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        marketingPreference: {
          select: { campaignAnnouncementsEnabled: true, unsubscribedAt: true },
        },
      },
    });

    let notified = 0;
    let skipped = 0;
    for (const user of recipients) {
      if (user.status !== 'ACTIVE') {
        skipped++;
        continue;
      }
      if (schedule.scope === BiReportScope.PLATFORM && user.role !== 'ADMIN') {
        skipped++;
        continue;
      }
      if (
        schedule.scope === BiReportScope.CAFE &&
        user.role !== 'ADMIN' &&
        schedule.cafe?.ownerId !== user.id
      ) {
        skipped++;
        continue;
      }
      // Respect explicit unsubscription if marketingPreference exists and unsubscribedAt is set
      if (schedule.respectPreferences && user.marketingPreference?.unsubscribedAt) {
        skipped++;
        continue;
      }

      const dashboardPath =
        schedule.scope === BiReportScope.PLATFORM
          ? '/admin/analytics/executive'
          : '/owner/analytics';

      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `bi-schedule:${schedule.id}:${periodKey}:${user.id}`,
        userId: user.id,
        email: user.email,
        title: `Scheduled Report: ${schedule.name}`,
        message: `${schedule.format} report for ${periodKey} (${record.rowCount} rows) is ready to download.`,
        notificationType: 'ANALYTICS_SCHEDULED_REPORT',
        link: dashboardPath,
        template: EmailTemplate.ANALYTICS_SCHEDULED_REPORT,
        payload: {
          recipientName: user.name,
          scheduleName: schedule.name,
          scopeLabel:
            schedule.scope === BiReportScope.PLATFORM
              ? 'Platform Executive'
              : schedule.cafe?.name || 'Cafe',
          periodLabel: `${record.periodStart.toISOString().slice(0, 10)} – ${record.periodEnd.toISOString().slice(0, 10)} (${schedule.timezone})`,
          format: schedule.format,
          summaryLine: `Generated ${record.rowCount} summary rows (${record.fileSizeBytes} bytes).`,
          downloadUrl: `${CLIENT_BASE}${dashboardPath}`,
        },
      });
      notified++;
    }

    await prisma.analyticsReportRun.upsert({
      where: {
        scheduleId_periodKey: { scheduleId: schedule.id, periodKey },
      },
      create: {
        scheduleId: schedule.id,
        periodKey,
        status: 'COMPLETED',
        reportId: record.id,
        recipientsNotified: notified,
        recipientsSkipped: skipped,
        summaryJson: {
          rowCount: record.rowCount,
          fileSizeBytes: record.fileSizeBytes,
        } as Prisma.InputJsonValue,
      },
      update: {
        status: 'COMPLETED',
        reportId: record.id,
        recipientsNotified: notified,
        recipientsSkipped: skipped,
        executedAt: now,
      },
    });

    await prisma.analyticsReportSchedule.update({
      where: { id: schedule.id },
      data: {
        lastRunAt: now,
        nextRunAt: this.computeNextRunAt(schedule.frequency, now),
        lastError: null,
      },
    });

    return {
      executed: true,
      periodKey,
      reportId: record.id,
      recipientsNotified: notified,
      recipientsSkipped: skipped,
    };
  }

  async runDueScheduledReports(now = new Date()) {
    const dueSchedules = await prisma.analyticsReportSchedule.findMany({
      where: {
        status: BiScheduleStatus.ACTIVE,
        nextRunAt: { lte: now },
      },
      select: { id: true },
      take: 50,
    });

    let executedCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const s of dueSchedules) {
      try {
        const res = await this.executeScheduleNow(s.id, { forceNow: now });
        if (res.executed) executedCount++;
        else skippedCount++;
      } catch (err: any) {
        failedCount++;
        await prisma.analyticsReportSchedule.update({
          where: { id: s.id },
          data: { lastError: err?.message || 'Execution failed' },
        });
      }
    }

    return {
      dueCount: dueSchedules.length,
      executedCount,
      skippedCount,
      failedCount,
    };
  }
}

export const biScheduleService = new BiScheduleService();
