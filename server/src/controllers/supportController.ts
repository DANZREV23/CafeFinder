import { Response } from 'express';
import { z } from 'zod';
import {
  SupportCategory,
  SupportCaseStatus,
  SupportPriority,
  SupportMessageVisibility,
  SupportResolutionOutcome,
} from '@prisma/client';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { supportService } from '../services/supportService.js';

const createCustomerCaseSchema = z.object({
  category: z.nativeEnum(SupportCategory),
  subject: z.string().trim().min(4).max(200),
  description: z.string().trim().min(10).max(5000),
  priority: z.nativeEnum(SupportPriority).optional(),
  cafeId: z.string().trim().min(1).optional().nullable(),
  orderId: z.string().trim().min(1).optional().nullable(),
  returnRequestId: z.string().trim().min(1).optional().nullable(),
  refundId: z.string().trim().min(1).optional().nullable(),
  inquiryId: z.string().trim().min(1).optional().nullable(),
  referenceType: z.string().trim().max(50).optional().nullable(),
  referenceId: z.string().trim().max(100).optional().nullable(),
});

const messageSchema = z.object({
  body: z.string().trim().min(2).max(5000),
});

const customerTransitionSchema = z.object({
  action: z.enum(['REOPEN', 'CLOSE', 'CANCEL']),
  reason: z.string().trim().max(1000).optional(),
});

const ownerMessageSchema = z.object({
  body: z.string().trim().min(2).max(5000),
  isInternalNote: z.boolean().optional().default(false),
});

const ownerStatusSchema = z.object({
  status: z.enum(['IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'ESCALATED']),
  reason: z.string().trim().max(1000).optional(),
});

const adminAssignSchema = z.object({
  assignedAdminId: z.string().trim().optional().nullable(),
  assignedOwnerId: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(1000).optional(),
});

const adminMessageSchema = z.object({
  body: z.string().trim().min(2).max(5000),
  mode: z.enum(['PUBLIC_REPLY', 'INTERNAL_OWNER_ADMIN', 'INTERNAL_ADMIN_ONLY']).default('PUBLIC_REPLY'),
});

const adminUpdateCaseSchema = z.object({
  status: z.nativeEnum(SupportCaseStatus).optional(),
  priority: z.nativeEnum(SupportPriority).optional(),
  cafeId: z.string().trim().optional().nullable(),
  orderId: z.string().trim().optional().nullable(),
  returnRequestId: z.string().trim().optional().nullable(),
  refundId: z.string().trim().optional().nullable(),
  escalationReason: z.string().trim().max(1000).optional(),
  statusReason: z.string().trim().max(1000).optional(),
});

const adminResolutionSchema = z.object({
  outcome: z.nativeEnum(SupportResolutionOutcome),
  summary: z.string().trim().min(5).max(3000),
  investigationNotes: z.string().trim().max(5000).optional(),
  customerVisibleNotes: z.string().trim().max(3000).optional(),
  recommendedRefundAmount: z.number().min(0).optional().nullable(),
  approvedRefundAmount: z.number().min(0).optional().nullable(),
  linkedOrderId: z.string().trim().optional().nullable(),
  linkedReturnId: z.string().trim().optional().nullable(),
  linkedRefundId: z.string().trim().optional().nullable(),
  markResolved: z.boolean().optional().default(true),
});

const adminSlaUpdateSchema = z.object({
  firstResponseTargetMinutes: z.number().int().min(1).max(43200),
  resolutionTargetMinutes: z.number().int().min(1).max(129600),
  isBusinessHoursTarget: z.boolean().optional(),
  businessHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  businessHoursEnd: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  businessTimezone: z.string().trim().min(2).max(64).optional(),
});

function handleError(res: Response, err: any) {
  if (err?.name === 'ZodError') {
    const firstIssue = err.issues?.[0];
    return res.status(400).json({
      success: false,
      error: {
        message: firstIssue ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}` : 'Invalid request payload',
        details: err.issues,
      },
    });
  }
  const status = err?.status || 500;
  return res.status(status).json({
    success: false,
    error: { message: err?.message || 'Unexpected error handling support request' },
  });
}

export class SupportController {
  // ---- CUSTOMER ROUTES ----

  getCustomerLinkableRecords = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.getCustomerLinkableRecords(req.user!.id);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  createCustomerCase = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = createCustomerCaseSchema.parse(req.body);
      const data = await supportService.createCustomerCase(req.user!.id, parsed);
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  listCustomerCases = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.listCustomerCases(req.user!.id, {
        status: req.query.status as string | undefined,
        category: req.query.category as string | undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getCustomerCaseById = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.getCustomerCaseById(req.user!.id, req.params.caseId);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  addCustomerMessage = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = messageSchema.parse(req.body);
      const data = await supportService.addCustomerMessage(req.user!.id, req.params.caseId, parsed.body);
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  customerTransitionCase = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = customerTransitionSchema.parse(req.body);
      const data = await supportService.customerTransitionCase(
        req.user!.id,
        req.params.caseId,
        parsed.action,
        parsed.reason
      );
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  // ---- ATTACHMENTS (PARTICIPANT-SCOPED) ----

  uploadAttachment = async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        return res.status(400).json({ success: false, error: { message: 'Image file is required' } });
      }
      const visibilityParam = req.body?.visibilityScope as SupportMessageVisibility | undefined;
      const messageId = typeof req.body?.messageId === 'string' && req.body.messageId ? req.body.messageId : undefined;
      const data = await supportService.uploadCaseAttachment(
        req.user!.id,
        req.user!.role,
        req.params.caseId,
        req.file,
        {
          messageId,
          visibilityScope:
            visibilityParam && Object.values(SupportMessageVisibility).includes(visibilityParam)
              ? visibilityParam
              : undefined,
        }
      );
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  downloadAttachment = async (req: AuthRequest, res: Response) => {
    try {
      const info = await supportService.getAuthorizedAttachmentForDownload(
        req.user!.id,
        req.user!.role,
        req.params.attachmentId
      );
      res.setHeader('Content-Type', info.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Disposition',
        `inline; filename="${encodeURIComponent(info.originalFilename)}"`
      );
      res.setHeader('Cache-Control', 'private, no-store');
      return res.sendFile(info.filePath);
    } catch (err) {
      return handleError(res, err);
    }
  };

  deleteAttachment = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.deleteAttachment(
        req.user!.id,
        req.user!.role,
        req.params.attachmentId
      );
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  // ---- OWNER PORTAL ----

  listOwnerCases = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.listOwnerCases(req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as string | undefined,
        category: req.query.category as string | undefined,
        priority: req.query.priority as string | undefined,
        search: req.query.search as string | undefined,
        dateFrom: req.query.dateFrom as string | undefined,
        dateTo: req.query.dateTo as string | undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getOwnerCaseById = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.getOwnerCaseById(req.user!.id, req.params.caseId);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  addOwnerMessage = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = ownerMessageSchema.parse(req.body);
      const data = await supportService.addOwnerMessage(
        req.user!.id,
        req.params.caseId,
        parsed.body,
        parsed.isInternalNote
      );
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  ownerUpdateCaseStatus = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = ownerStatusSchema.parse(req.body);
      const data = await supportService.ownerUpdateCaseStatus(
        req.user!.id,
        req.params.caseId,
        parsed.status as SupportCaseStatus,
        parsed.reason
      );
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getOwnerSupportAnalytics = async (req: AuthRequest, res: Response) => {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      // Scope strictly to a cafe owned by the caller unless ADMIN
      const ownerData = await supportService.listOwnerCases(req.user!.id, { cafeId, page: 1, limit: 1 });
      const targetCafeId = cafeId || ownerData.cafes[0]?.id;
      const analytics = targetCafeId
        ? await supportService.getSupportAnalytics(targetCafeId)
        : {
            totalCases: 0,
            openCount: 0,
            unassignedCount: 0,
            urgentCount: 0,
            awaitingCustomerCount: 0,
            awaitingCafeCount: 0,
            escalatedCount: 0,
            recentlyResolvedCount: 0,
            overdueCasesCount: 0,
            avgFirstResponseMinutes: null,
            avgResolutionMinutes: null,
            resolvedSampleCount: 0,
            firstResponseSampleCount: 0,
            byCategory: {},
          };
      return res.json({ success: true, data: analytics });
    } catch (err) {
      return handleError(res, err);
    }
  };

  // ---- ADMIN SUPPORT OPERATIONS ----

  listAdminCases = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.listAdminCases({
        search: req.query.search as string | undefined,
        status: req.query.status as string | undefined,
        category: req.query.category as string | undefined,
        priority: req.query.priority as string | undefined,
        assignedAdminId: req.query.assignedAdminId as string | undefined,
        cafeId: req.query.cafeId as string | undefined,
        overdueOnly: req.query.overdueOnly === 'true',
        dateFrom: req.query.dateFrom as string | undefined,
        dateTo: req.query.dateTo as string | undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 20,
      });
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getAdminAnalytics = async (req: AuthRequest, res: Response) => {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      const data = await supportService.getSupportAnalytics(cafeId);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getAdminCaseById = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.getAdminCaseById(req.params.caseId);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  assignAdminCase = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = adminAssignSchema.parse(req.body);
      const data = await supportService.assignAdminCase(req.user!.id, req.params.caseId, parsed);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  addAdminMessage = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = adminMessageSchema.parse(req.body);
      const data = await supportService.addAdminMessage(
        req.user!.id,
        req.params.caseId,
        parsed.body,
        parsed.mode
      );
      return res.status(201).json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  adminUpdateCase = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = adminUpdateCaseSchema.parse(req.body);
      const data = await supportService.adminUpdateCase(req.user!.id, req.params.caseId, parsed);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  recordResolution = async (req: AuthRequest, res: Response) => {
    try {
      const parsed = adminResolutionSchema.parse(req.body);
      const data = await supportService.recordResolution(req.user!.id, req.params.caseId, parsed);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  deleteSupportCase = async (req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.deleteSupportCase(req.user!.id, req.params.caseId);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  getSlaConfigurations = async (_req: AuthRequest, res: Response) => {
    try {
      const data = await supportService.getSlaConfigurations();
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };

  updateSlaConfiguration = async (req: AuthRequest, res: Response) => {
    try {
      const priority = z.nativeEnum(SupportPriority).parse(req.params.priority);
      const parsed = adminSlaUpdateSchema.parse(req.body);
      const data = await supportService.updateSlaConfiguration(req.user!.id, priority, parsed);
      return res.json({ success: true, data });
    } catch (err) {
      return handleError(res, err);
    }
  };
}

export const supportController = new SupportController();
export default supportController;
