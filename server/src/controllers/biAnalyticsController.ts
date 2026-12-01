import { NextFunction, Response } from 'express';
import {
  BiDataQualitySeverity,
  BiDataQualityStatus,
  BiExportFormat,
  BiReportCategory,
  BiReportScope,
  BiScheduleFrequency,
  BiScheduleStatus,
} from '@prisma/client';
import { z } from 'zod';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { biAnalyticsService } from '../services/biAnalyticsService.js';
import { biExportService } from '../services/biExportService.js';
import { biDataQualityService } from '../services/biDataQualityService.js';
import { biScheduleService } from '../services/biScheduleService.js';

const biQuerySchema = z.object({
  preset: z
    .enum([
      'today',
      'yesterday',
      'last_7_days',
      'last_30_days',
      'last_90_days',
      'this_month',
      'previous_month',
      'this_year',
      'previous_year',
      'custom',
    ])
    .optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  timezone: z.string().max(64).optional(),
  compareMode: z.enum(['none', 'previous_period', 'previous_month', 'previous_year']).optional(),
  granularity: z.enum(['day', 'week', 'month', 'year']).optional(),
  cafeId: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().max(100).optional(),
  sortBy: z.string().max(40).optional(),
});

const exportSchema = z.object({
  scope: z.nativeEnum(BiReportScope),
  category: z.nativeEnum(BiReportCategory),
  format: z.nativeEnum(BiExportFormat),
  cafeId: z.string().optional().nullable(),
  preset: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  timezone: z.string().max(64).optional(),
  compareMode: z.enum(['none', 'previous_period', 'previous_month', 'previous_year']).optional(),
});

const createScheduleSchema = z.object({
  scope: z.nativeEnum(BiReportScope),
  category: z.nativeEnum(BiReportCategory),
  format: z.nativeEnum(BiExportFormat).default(BiExportFormat.CSV),
  frequency: z.nativeEnum(BiScheduleFrequency).default(BiScheduleFrequency.WEEKLY),
  cafeId: z.string().optional().nullable(),
  name: z.string().min(2).max(150),
  timezone: z.string().max(64).optional(),
  recipientUserIds: z.array(z.string()).max(20).optional(),
  respectPreferences: z.boolean().optional(),
  includeComparison: z.boolean().optional(),
});

const updateScheduleStatusSchema = z.object({
  status: z.nativeEnum(BiScheduleStatus),
});

const updateQualityIssueSchema = z.object({
  status: z.nativeEnum(BiDataQualityStatus),
  resolutionNotes: z.string().max(1000).optional(),
});

const repairQualitySchema = z.object({
  actionType: z.enum([
    'RECOMPUTE_CAFE_RATINGS',
    'GENERATE_MISSING_SNAPSHOTS',
    'ARCHIVE_DUPLICATE_ANALYTICS_EVENTS',
  ]),
  targetDate: z.string().optional(),
});

class BiAnalyticsController {
  private getRequiredCafeId(req: AuthRequest): string {
    const cafeId = req.params.cafeId || (req.query.cafeId as string);
    if (!cafeId) {
      throw Object.assign(new Error('cafeId query or path parameter is required'), { statusCode: 400 });
    }
    return cafeId;
  }

  getOwnerCafes = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const cafes = await biAnalyticsService.getOwnerCafes(req.user!.id, req.user!.role);
      res.json({ success: true, data: cafes });
    } catch (err) {
      next(err);
    }
  };

  getOwnerOverview = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerOverview(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerSales = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerSalesAnalytics(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerProducts = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerProductAnalytics(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerCustomers = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerCustomerAnalytics(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerDiscovery = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerDiscoveryAndTraffic(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerReviews = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerReviewsAnalytics(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerReservations = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerReservationsAndEvents(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerMarketing = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerMarketingAndAds(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getOwnerLoyaltyAndSupport = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const cafeId = q.cafeId || this.getRequiredCafeId(req);
      const data = await biAnalyticsService.getOwnerLoyaltyAndSupport(cafeId, req.user!.id, req.user!.role, q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  // --- ADMIN ENDPOINTS ---
  getAdminExecutive = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const data = await biAnalyticsService.getAdminExecutiveReport(q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  getAdminPlatformOperations = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = biQuerySchema.parse(req.query);
      const data = await biAnalyticsService.getAdminPlatformOperationsReport(q);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  generateSnapshots = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const targetDate = typeof req.body?.targetDate === 'string' ? req.body.targetDate : undefined;
      const result = await biAnalyticsService.generateDailyAggregationSnapshots(targetDate);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  };

  getDataQualityDiagnostics = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status as BiDataQualityStatus | undefined;
      const severity = req.query.severity as BiDataQualitySeverity | undefined;
      const issueCode = req.query.issueCode as string | undefined;
      const page = req.query.page ? Number(req.query.page) : 1;
      const limit = req.query.limit ? Number(req.query.limit) : 25;
      const data = await biDataQualityService.listIssues({ status, severity, issueCode, page, limit });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  };

  runDataQualityScan = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const result = await biDataQualityService.runScan(req.user!.id);
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  };

  updateDataQualityIssue = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = updateQualityIssueSchema.parse(req.body);
      const updated = await biDataQualityService.updateIssueStatus(
        req.params.issueId,
        req.user!.id,
        body.status,
        body.resolutionNotes
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  };

  executeDataQualityRepair = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = repairQualitySchema.parse(req.body);
      const result = await biDataQualityService.executeRepairAction(
        body.actionType,
        req.user!.id,
        { targetDate: body.targetDate }
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  };

  // --- EXPORTS & SCHEDULES ---
  exportReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = exportSchema.parse(req.body);
      const { record, buffer } = await biExportService.generateAndStoreExport({
        scope: body.scope,
        category: body.category,
        format: body.format,
        cafeId: body.cafeId,
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        query: {
          preset: body.preset,
          from: body.from,
          to: body.to,
          timezone: body.timezone,
          compareMode: body.compareMode,
        },
      });

      if (req.query.download === 'true') {
        res.setHeader('Content-Type', record.mimeType);
        res.setHeader('Content-Disposition', `attachment; filename="${record.filename}"`);
        res.setHeader('X-Content-Type-Options', 'nosniff');
        return res.send(buffer);
      }

      res.status(201).json({
        success: true,
        data: {
          ...record,
          downloadUrl: `/api/analytics/reports/${record.id}/download`,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  listReports = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const cafeId = typeof req.query.cafeId === 'string' ? req.query.cafeId : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 30;
      const reports = await biExportService.listReports(req.user!.id, req.user!.role, cafeId, limit);
      res.json({ success: true, data: reports });
    } catch (err) {
      next(err);
    }
  };

  downloadReport = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const { report, buffer } = await biExportService.getDownloadableReport(
        req.params.reportId,
        req.user!.id,
        req.user!.role
      );
      res.setHeader('Content-Type', report.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(buffer);
    } catch (err) {
      next(err);
    }
  };

  createSchedule = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = createScheduleSchema.parse(req.body);
      const schedule = await biScheduleService.createSchedule(req.user!.id, req.user!.role, body);
      res.status(201).json({ success: true, data: schedule });
    } catch (err) {
      next(err);
    }
  };

  listSchedules = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const cafeId = typeof req.query.cafeId === 'string' ? req.query.cafeId : undefined;
      const schedules = await biScheduleService.listSchedules(req.user!.id, req.user!.role, cafeId);
      res.json({ success: true, data: schedules });
    } catch (err) {
      next(err);
    }
  };

  updateScheduleStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const body = updateScheduleStatusSchema.parse(req.body);
      const updated = await biScheduleService.updateScheduleStatus(
        req.params.scheduleId,
        req.user!.id,
        req.user!.role,
        body.status
      );
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  };

  deleteSchedule = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      const result = await biScheduleService.deleteSchedule(
        req.params.scheduleId,
        req.user!.id,
        req.user!.role
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  };

  triggerScheduleNow = async (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      // Ensure caller has access by checking schedule ownership via list/verify
      const schedules = await biScheduleService.listSchedules(req.user!.id, req.user!.role);
      const allowed = schedules.some((s) => s.id === req.params.scheduleId);
      if (!allowed && req.user!.role !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          error: { message: 'Forbidden: You do not own this schedule' },
        });
      }
      const result = await biScheduleService.executeScheduleNow(req.params.scheduleId, {
        ignoreDueCheck: true,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  };
}

export const biAnalyticsController = new BiAnalyticsController();
