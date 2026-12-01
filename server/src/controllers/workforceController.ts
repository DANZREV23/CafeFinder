import { Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  AnnouncementScope,
  AttendanceStatus,
  ChecklistStatus,
  ChecklistType,
  HandoverStatus,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  LeaveRequestStatus,
  LeaveRequestType,
  MaintenanceTaskStatus,
  OperationalTaskPriority,
  OperationalTaskStatus,
  OrganizationMemberStatus,
  ShiftStatus,
  ShiftSwapStatus,
  StaffJobTitle,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { AppError } from '../utils/AppError.js';
import { organizationAuthService } from '../services/organizationAuthService.js';
import { workforceService } from '../services/workforceService.js';
import { attendanceService } from '../services/attendanceService.js';
import { branchOperationsService } from '../services/branchOperationsService.js';

function getReqMeta(req: AuthRequest) {
  return {
    ipAddress: req.ip || (req.headers['x-forwarded-for'] as string | undefined),
    userAgent: req.headers['user-agent'],
  };
}

function parseOrThrow<T>(schema: z.ZodSchema<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      parsed.error.issues[0]?.message || 'Validation failed',
      400,
      'VALIDATION_ERROR',
      parsed.error.issues
    );
  }
  return parsed.data;
}

async function resolveOrgIdFromReq(req: AuthRequest): Promise<string> {
  const explicit =
    (req.headers['x-organization-id'] as string | undefined) ||
    (req.query.organizationId as string | undefined) ||
    (req.body?.organizationId as string | undefined);

  if (explicit && explicit.trim()) {
    return explicit.trim();
  }

  const memberships = await prisma.organizationMember.findMany({
    where: { userId: req.user!.id, status: OrganizationMemberStatus.ACTIVE },
    select: { organizationId: true },
    take: 2,
  });

  if (memberships.length === 1) {
    return memberships[0].organizationId;
  }
  if (memberships.length === 0) {
    throw new AppError('No active organization membership found', 403, 'NOT_ORG_MEMBER');
  }
  throw new AppError('Multiple organizations found; specify x-organization-id header or organizationId query parameter', 400, 'ORG_ID_REQUIRED');
}

function getOptionalOrgId(req: AuthRequest): string | undefined {
  const explicit =
    (req.headers['x-organization-id'] as string | undefined) ||
    (req.query.organizationId as string | undefined) ||
    (req.body?.organizationId as string | undefined);
  return explicit && explicit.trim() ? explicit.trim() : undefined;
}

// ============================================================================
// ZOD SCHEMAS
// ============================================================================

const assignStaffSchema = z.object({
  memberId: z.string().min(1),
  cafeId: z.string().min(1),
  jobTitle: z.nativeEnum(StaffJobTitle),
  customTitle: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
});

const transferStaffSchema = z.object({
  memberId: z.string().min(1),
  fromCafeId: z.string().min(1),
  toCafeId: z.string().min(1),
  jobTitle: z.nativeEnum(StaffJobTitle).optional(),
  customTitle: z.string().max(80).optional(),
  isPrimary: z.boolean().optional(),
  revokeOldBranchAccess: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
});

const updateAssignmentSchema = z.object({
  jobTitle: z.nativeEnum(StaffJobTitle).optional(),
  customTitle: z.string().max(80).nullable().optional(),
  isPrimary: z.boolean().optional(),
  notes: z.string().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

const availabilitySlotSchema = z.object({
  cafeId: z.string().nullable().optional(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  endTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  isAvailable: z.boolean().optional(),
  notes: z.string().max(300).optional(),
});

const replaceAvailabilitySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(50),
});

const createLeaveSchema = z.object({
  cafeId: z.string().nullable().optional(),
  leaveType: z.nativeEnum(LeaveRequestType),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  reason: z.string().max(2000).optional(),
});

const reviewLeaveSchema = z.object({
  approve: z.boolean(),
  reviewerNotes: z.string().max(1000).optional(),
});

const createShiftTemplateSchema = z.object({
  cafeId: z.string().nullable().optional(),
  name: z.string().min(2).max(120),
  defaultJobTitle: z.nativeEnum(StaffJobTitle).optional(),
  startTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  endTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  defaultBreakMinutes: z.number().int().min(0).max(240).optional(),
  requiredHeadcount: z.number().int().min(1).max(100).optional(),
  notes: z.string().max(1000).optional(),
});

const createShiftSchema = z.object({
  cafeId: z.string().min(1),
  memberId: z.string().min(1),
  templateId: z.string().nullable().optional(),
  jobTitle: z.nativeEnum(StaffJobTitle).optional(),
  shiftDateLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  endTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  scheduledBreakMins: z.number().int().min(0).max(240).optional(),
  notes: z.string().max(1000).optional(),
  publishImmediately: z.boolean().optional(),
  allowConflictOverride: z.boolean().optional(),
  conflictOverrideNote: z.string().max(500).optional(),
  breaks: z
    .array(
      z.object({
        label: z.string().min(1).max(80),
        durationMinutes: z.number().int().min(5).max(180),
        isPaid: z.boolean().optional(),
      })
    )
    .optional(),
});

const updateShiftSchema = z.object({
  memberId: z.string().min(1).optional(),
  jobTitle: z.nativeEnum(StaffJobTitle).optional(),
  shiftDateLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  endTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/).optional(),
  scheduledBreakMins: z.number().int().min(0).max(240).optional(),
  notes: z.string().max(1000).nullable().optional(),
  allowConflictOverride: z.boolean().optional(),
  conflictOverrideNote: z.string().max(500).optional(),
});

const publishShiftsSchema = z.object({
  shiftIds: z.array(z.string()).optional(),
  cafeId: z.string().optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
});

const recurringShiftsSchema = z.object({
  cafeId: z.string().min(1),
  memberIds: z.array(z.string().min(1)).min(1).max(30),
  templateId: z.string().nullable().optional(),
  jobTitle: z.nativeEnum(StaffJobTitle).optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  startTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  endTimeLocal: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  scheduledBreakMins: z.number().int().min(0).max(240).optional(),
  notes: z.string().max(1000).optional(),
  publishImmediately: z.boolean().optional(),
  allowConflictOverride: z.boolean().optional(),
  conflictOverrideNote: z.string().max(500).optional(),
});

const duplicateScheduleSchema = z.object({
  cafeId: z.string().min(1),
  sourceFromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sourceToDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetFromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const createSwapSchema = z.object({
  shiftId: z.string().min(1),
  toMemberId: z.string().min(1),
  reason: z.string().max(1000).optional(),
});

const peerRespondSwapSchema = z.object({
  accept: z.boolean(),
  note: z.string().max(1000).optional(),
});

const managerReviewSwapSchema = z.object({
  approve: z.boolean(),
  managerNote: z.string().max(1000).optional(),
});

const clockInSchema = z.object({
  cafeId: z.string().min(1),
  shiftId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  deviceInfo: z.string().max(250).optional(),
});

const startBreakSchema = z.object({
  attendanceId: z.string().optional(),
  breakType: z.string().max(40).optional(),
  notes: z.string().max(300).optional(),
});

const endBreakSchema = z.object({
  attendanceId: z.string().optional(),
});

const clockOutSchema = z.object({
  attendanceId: z.string().optional(),
  notes: z.string().max(1000).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

const requestCorrectionSchema = z.object({
  proposedClockInAt: z.string().min(4),
  proposedClockOutAt: z.string().nullable().optional(),
  reason: z.string().min(3).max(1000),
});

const reviewCorrectionSchema = z.object({
  approve: z.boolean(),
  reviewerNotes: z.string().max(1000).optional(),
});

const createChecklistTemplateSchema = z.object({
  cafeId: z.string().nullable().optional(),
  title: z.string().min(2).max(150),
  description: z.string().max(2000).optional(),
  checklistType: z.nativeEnum(ChecklistType),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().max(500).optional(),
        requiresNote: z.boolean().optional(),
        requiresPhoto: z.boolean().optional(),
      })
    )
    .min(1),
});

const instantiateChecklistSchema = z.object({
  cafeId: z.string().min(1),
  templateId: z.string().optional(),
  title: z.string().min(2).max(150).optional(),
  checklistType: z.nativeEnum(ChecklistType).optional(),
  targetDateLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  items: z
    .array(
      z.object({
        title: z.string().min(1).max(200),
        description: z.string().max(500).optional(),
        requiresNote: z.boolean().optional(),
        requiresPhoto: z.boolean().optional(),
      })
    )
    .optional(),
});

const completeChecklistItemSchema = z.object({
  isCompleted: z.boolean(),
  completionNotes: z.string().max(1000).optional(),
  photoEvidenceUrl: z.string().max(500).optional(),
});

const createTaskSchema = z.object({
  cafeId: z.string().min(1),
  title: z.string().min(2).max(180),
  description: z.string().max(2000).optional(),
  priority: z.nativeEnum(OperationalTaskPriority).optional(),
  dueAt: z.string().nullable().optional(),
  assignedMemberId: z.string().nullable().optional(),
});

const updateTaskStatusSchema = z.object({
  status: z.nativeEnum(OperationalTaskStatus),
  completionNotes: z.string().max(1000).optional(),
  evidenceUrl: z.string().max(500).optional(),
});

const createHandoverSchema = z.object({
  cafeId: z.string().min(1),
  shiftId: z.string().nullable().optional(),
  handoverDateLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  shiftLabel: z.string().min(2).max(80),
  summary: z.string().min(2).max(4000),
  inventoryIssues: z.string().max(2000).optional(),
  equipmentNotes: z.string().max(2000).optional(),
  customerFollowUps: z.string().max(2000).optional(),
  pendingTasksNote: z.string().max(2000).optional(),
  submitNow: z.boolean().optional(),
  items: z
    .array(
      z.object({
        category: z.string().max(40).optional(),
        note: z.string().min(1).max(1000),
      })
    )
    .optional(),
});

const createIncidentSchema = z.object({
  cafeId: z.string().min(1),
  category: z.nativeEnum(IncidentCategory),
  severity: z.nativeEnum(IncidentSeverity).optional(),
  isSensitive: z.boolean().optional(),
  title: z.string().min(2).max(180),
  description: z.string().min(2).max(4000),
  evidenceUrls: z.array(z.string().max(500)).max(10).optional(),
  occurredAt: z.string().optional(),
});

const updateIncidentStatusSchema = z.object({
  status: z.nativeEnum(IncidentStatus),
  assignedToId: z.string().nullable().optional(),
  resolutionNotes: z.string().max(2000).optional(),
});

const createMaintenanceTaskSchema = z.object({
  cafeId: z.string().min(1),
  equipmentName: z.string().min(2).max(150),
  taskTitle: z.string().min(2).max(180),
  description: z.string().max(2000).optional(),
  frequencyLabel: z.string().max(60).optional(),
  dueAt: z.string().min(4),
  assignedToId: z.string().nullable().optional(),
});

const createAnnouncementSchema = z.object({
  scope: z.nativeEnum(AnnouncementScope),
  cafeId: z.string().nullable().optional(),
  title: z.string().min(2).max(180),
  content: z.string().min(2).max(5000),
  isPinned: z.boolean().optional(),
  requiresAck: z.boolean().optional(),
  expiresAt: z.string().nullable().optional(),
});

// ============================================================================
// CONTROLLER
// ============================================================================

class WorkforceController {
  // ---- Organization Staff Assignments & Transfers ----
  async listStaffAssignments(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.listStaffAssignments(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        includeInactive: req.query.includeInactive === 'true',
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async assignStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(assignStaffSchema, req.body);
      const data = await workforceService.assignStaffToBranch(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async transferStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(transferStaffSchema, req.body);
      const data = await workforceService.transferStaffBranch(orgId, req.user!.id, body, getReqMeta(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async endStaffAssignment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.deactivateAssignment(
        orgId,
        String(req.params.assignmentId),
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateStaffAssignment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateAssignmentSchema, req.body);
      const data = await workforceService.updateStaffAssignment(
        orgId,
        String(req.params.assignmentId),
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Organization Availability & Leave ----
  async listOrgAvailability(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.listOrgAvailability(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        memberId: req.query.memberId as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgLeaveRequests(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const status = req.query.status as LeaveRequestStatus | undefined;
      const data = await workforceService.listOrgLeaveRequests(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async reviewLeaveRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(reviewLeaveSchema, req.body);
      const data = await workforceService.reviewLeaveRequest(
        orgId,
        String(req.params.leaveId),
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Organization Shift Templates & Scheduling ----
  async listShiftTemplates(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.listShiftTemplates(orgId, req.user!.id, req.query.cafeId as string | undefined);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createShiftTemplate(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createShiftTemplateSchema, req.body);
      const data = await workforceService.createShiftTemplate(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async deleteShiftTemplate(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.deleteShiftTemplate(orgId, String(req.params.templateId), req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgShifts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.listOrgShifts(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        memberId: req.query.memberId as string | undefined,
        fromDate: req.query.fromDate as string | undefined,
        toDate: req.query.toDate as string | undefined,
        status: req.query.status as ShiftStatus | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createShift(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createShiftSchema, req.body);
      const data = await workforceService.createShift(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateShift(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateShiftSchema, req.body);
      const data = await workforceService.updateShift(orgId, String(req.params.shiftId), req.user!.id, body, getReqMeta(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async publishShifts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(publishShiftsSchema, req.body);
      const data = await workforceService.publishShifts(orgId, req.user!.id, body, getReqMeta(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelShift(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const data = await workforceService.cancelShift(orgId, String(req.params.shiftId), req.user!.id, reason, getReqMeta(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createRecurringShifts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(recurringShiftsSchema, req.body);
      const data = await workforceService.createRecurringShifts(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async duplicateSchedule(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(duplicateScheduleSchema, req.body);
      const data = await workforceService.duplicateSchedule(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgSwaps(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await workforceService.listOrgShiftSwaps(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as ShiftSwapStatus | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async reviewShiftSwapManager(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(managerReviewSwapSchema, req.body);
      const data = await workforceService.reviewShiftSwapManager(
        orgId,
        String(req.params.swapId),
        req.user!.id,
        body.approve,
        body.managerNote,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Organization Attendance, Corrections, Analytics & Export ----
  async listOrgAttendance(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await attendanceService.listOrgAttendance(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        memberId: req.query.memberId as string | undefined,
        status: req.query.status as AttendanceStatus | undefined,
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async reviewAttendanceCorrection(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(reviewCorrectionSchema, req.body);
      const data = await attendanceService.reviewCorrection(
        orgId,
        String(req.params.correctionId),
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async flagMissingCheckouts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await attendanceService.flagMissingCheckouts(
        orgId,
        req.user!.id,
        req.body?.cafeId as string | undefined,
        Number(req.body?.staleHours) || 16
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getWorkforceAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await attendanceService.getWorkforceAnalytics(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async exportAttendanceCsv(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const result = await attendanceService.exportAttendanceCsv(
        orgId,
        req.user!.id,
        {
          cafeId: req.query.cafeId as string | undefined,
          from: req.query.from as string | undefined,
          to: req.query.to as string | undefined,
        },
        getReqMeta(req)
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.send(result.csv);
    } catch (err) {
      next(err);
    }
  }

  // ---- Organization Branch Operations (Checklists, Tasks, Handovers, Incidents, Maintenance, Announcements) ----
  async listChecklistTemplates(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listChecklistTemplates(orgId, req.user!.id, req.query.cafeId as string | undefined);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createChecklistTemplate(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createChecklistTemplateSchema, req.body);
      const data = await branchOperationsService.createChecklistTemplate(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async seedChecklistPresets(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.seedDefaultCafePresets(orgId, req.user!.id, req.body?.cafeId as string | undefined);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgChecklists(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listOrgChecklists(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as ChecklistStatus | undefined,
        targetDateLocal: req.query.targetDateLocal as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async instantiateChecklist(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(instantiateChecklistSchema, req.body);
      const data = await branchOperationsService.instantiateChecklist(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async deleteChecklist(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.deleteChecklist(
        orgId,
        String(req.params.checklistId),
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async completeChecklistItemOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(completeChecklistItemSchema, req.body);
      const data = await branchOperationsService.completeChecklistItem(
        req.user!.id,
        String(req.params.checklistId),
        String(req.params.itemId),
        body,
        undefined,
        orgId
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async verifyChecklist(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const verifiedNotes = typeof req.body?.verifiedNotes === 'string' ? req.body.verifiedNotes : undefined;
      const data = await branchOperationsService.verifyChecklist(
        orgId,
        String(req.params.checklistId),
        req.user!.id,
        verifiedNotes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgTasks(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listOrgTasks(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as OperationalTaskStatus | undefined,
        assignedMemberId: req.query.assignedMemberId as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createTask(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createTaskSchema, req.body);
      const data = await branchOperationsService.createTask(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateTaskStatusOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateTaskStatusSchema, req.body);
      const data = await branchOperationsService.updateTaskStatus(req.user!.id, String(req.params.taskId), body, {
        managerOrgId: orgId,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgHandovers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listHandovers(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as HandoverStatus | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createHandoverOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createHandoverSchema, req.body);
      const data = await branchOperationsService.createHandover(req.user!.id, body, { managerOrgId: orgId });
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async acknowledgeHandoverOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const note = typeof req.body?.acknowledgementNote === 'string' ? req.body.acknowledgementNote : undefined;
      const data = await branchOperationsService.acknowledgeHandover(
        req.user!.id,
        String(req.params.handoverId),
        note,
        { managerOrgId: orgId }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgIncidents(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listOrgIncidents(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as IncidentStatus | undefined,
        severity: req.query.severity as IncidentSeverity | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createIncidentOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createIncidentSchema, req.body);
      const data = await branchOperationsService.createIncidentReport(
        req.user!.id,
        body,
        { managerOrgId: orgId },
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateIncidentOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateIncidentStatusSchema, req.body);
      const data = await branchOperationsService.updateIncidentStatus(
        orgId,
        String(req.params.incidentId),
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMaintenanceTasks(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listMaintenanceTasks(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as MaintenanceTaskStatus | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createMaintenanceTask(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createMaintenanceTaskSchema, req.body);
      const data = await branchOperationsService.createMaintenanceTask(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async completeMaintenanceTask(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const notes = typeof req.body?.completionNotes === 'string' ? req.body.completionNotes : undefined;
      const data = await branchOperationsService.completeMaintenanceTask(
        orgId,
        String(req.params.taskId),
        req.user!.id,
        notes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listOrgAnnouncements(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await branchOperationsService.listOrgAnnouncements(
        orgId,
        req.user!.id,
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createOrgAnnouncement(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createAnnouncementSchema, req.body);
      const data = await branchOperationsService.createAnnouncement(orgId, req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async uploadEvidenceOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      await organizationAuthService.resolveContext(orgId, req.user!.id, {
        requiredPermission: 'VIEW_ORG',
        allowSuspendedOrgRead: false,
      });
      if (!req.file) {
        throw new AppError('No image file uploaded', 400, 'FILE_REQUIRED');
      }
      res.status(201).json({
        success: true,
        data: {
          filename: req.file.filename,
          url: `/api/organization/operations/evidence/${req.file.filename}`,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  async downloadEvidenceOrg(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = getOptionalOrgId(req);
      const resolved = await branchOperationsService.resolvePrivateEvidenceFile(
        String(req.params.filename),
        req.user!.id,
        'org',
        orgId
      );
      res.sendFile(resolved.fullPath);
    } catch (err) {
      next(err);
    }
  }

  // =========================================================================
  // STAFF SELF-SERVICE ENDPOINTS (/api/staff/me/*)
  // =========================================================================

  async getMySummary(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await branchOperationsService.getStaffDashboardSummary(req.user!.id, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMySchedule(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.listMySchedule(req.user!.id, getOptionalOrgId(req), {
        cafeId: req.query.cafeId as string | undefined,
        fromDate: req.query.fromDate as string | undefined,
        toDate: req.query.toDate as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getMyAvailability(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.getMyAvailability(req.user!.id, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async replaceMyAvailability(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(replaceAvailabilitySchema, req.body);
      const data = await workforceService.replaceMyAvailability(req.user!.id, getOptionalOrgId(req), body.slots);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyLeaveRequests(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.listMyLeaveRequests(req.user!.id, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createMyLeaveRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createLeaveSchema, req.body);
      const data = await workforceService.createMyLeaveRequest(req.user!.id, getOptionalOrgId(req), body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelMyLeaveRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.cancelMyLeaveRequest(
        req.user!.id,
        String(req.params.leaveId),
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyShiftSwaps(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.listMyShiftSwaps(req.user!.id, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createMyShiftSwap(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createSwapSchema, req.body);
      const data = await workforceService.createMyShiftSwap(req.user!.id, getOptionalOrgId(req), body);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async respondPeerShiftSwap(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(peerRespondSwapSchema, req.body);
      const data = await workforceService.respondPeerShiftSwap(
        req.user!.id,
        String(req.params.swapId),
        body.accept,
        body.note,
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelMyShiftSwap(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await workforceService.cancelMyShiftSwap(
        req.user!.id,
        String(req.params.swapId),
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyAttendance(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await attendanceService.listMyAttendance(
        req.user!.id,
        getOptionalOrgId(req),
        Number(req.query.limit) || 50
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async clockIn(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(clockInSchema, req.body);
      const data = await attendanceService.clockIn(req.user!.id, getOptionalOrgId(req), body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async startBreak(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(startBreakSchema, req.body || {});
      const data = await attendanceService.startBreak(
        req.user!.id,
        body.attendanceId,
        { breakType: body.breakType, notes: body.notes },
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async endBreak(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(endBreakSchema, req.body || {});
      const data = await attendanceService.endBreak(req.user!.id, body.attendanceId, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async clockOut(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(clockOutSchema, req.body || {});
      const data = await attendanceService.clockOut(
        req.user!.id,
        body.attendanceId,
        getOptionalOrgId(req),
        { notes: body.notes, latitude: body.latitude, longitude: body.longitude },
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async requestAttendanceCorrection(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(requestCorrectionSchema, req.body);
      const data = await attendanceService.requestCorrection(
        req.user!.id,
        String(req.params.attendanceId),
        getOptionalOrgId(req),
        body
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyTasksAndChecklists(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await branchOperationsService.listStaffTasksAndChecklists(
        req.user!.id,
        getOptionalOrgId(req),
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async completeChecklistItemStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(completeChecklistItemSchema, req.body);
      const data = await branchOperationsService.completeChecklistItem(
        req.user!.id,
        String(req.params.checklistId),
        String(req.params.itemId),
        body,
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateTaskStatusStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(updateTaskStatusSchema, req.body);
      const data = await branchOperationsService.updateTaskStatus(req.user!.id, String(req.params.taskId), body, {
        organizationId: getOptionalOrgId(req),
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyHandovers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await branchOperationsService.listStaffHandovers(
        req.user!.id,
        getOptionalOrgId(req),
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createHandoverStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createHandoverSchema, req.body);
      const data = await branchOperationsService.createHandover(req.user!.id, body, {
        organizationId: getOptionalOrgId(req),
      });
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async acknowledgeHandoverStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const note = typeof req.body?.acknowledgementNote === 'string' ? req.body.acknowledgementNote : undefined;
      const data = await branchOperationsService.acknowledgeHandover(
        req.user!.id,
        String(req.params.handoverId),
        note,
        { organizationId: getOptionalOrgId(req) }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listMyIncidents(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await branchOperationsService.listStaffIncidents(
        req.user!.id,
        getOptionalOrgId(req),
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createIncidentStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createIncidentSchema, req.body);
      const data = await branchOperationsService.createIncidentReport(
        req.user!.id,
        body,
        { organizationId: getOptionalOrgId(req) },
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async uploadEvidenceStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      await organizationAuthService.resolveStaffWorkspace(req.user!.id, getOptionalOrgId(req));
      if (!req.file) {
        throw new AppError('No image file uploaded', 400, 'FILE_REQUIRED');
      }
      res.status(201).json({
        success: true,
        data: {
          filename: req.file.filename,
          url: `/api/staff/me/evidence/${req.file.filename}`,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  async downloadEvidenceStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const resolved = await branchOperationsService.resolvePrivateEvidenceFile(
        String(req.params.filename),
        req.user!.id,
        'staff',
        getOptionalOrgId(req)
      );
      res.sendFile(resolved.fullPath);
    } catch (err) {
      next(err);
    }
  }

  async listMyAnnouncements(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await branchOperationsService.listMyAnnouncements(req.user!.id, getOptionalOrgId(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async markAnnouncementReadStaff(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const acknowledge = Boolean(req.body?.acknowledge);
      const data = await branchOperationsService.markAnnouncementRead(
        req.user!.id,
        String(req.params.announcementId),
        acknowledge,
        getOptionalOrgId(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
}

export const workforceController = new WorkforceController();
