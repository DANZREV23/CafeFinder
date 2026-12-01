import {
  AttendanceCorrectionStatus,
  AttendanceStatus,
  ChecklistStatus,
  IncidentStatus,
  MaintenanceTaskStatus,
  Prisma,
  ShiftStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { organizationAuthService } from './organizationAuthService.js';
import { organizationService, RequestMeta } from './organizationService.js';
import { notificationService } from './notificationService.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate } from './email/types.js';
import { escapeCsvField } from './biExportService.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

class AttendanceService {
  private computeLateAndOvertimeMetrics(params: {
    clockInAt: Date;
    clockOutAt: Date | null;
    totalBreakMinutes: number;
    scheduledStartAt?: Date | null;
    scheduledEndAt?: Date | null;
    lateGraceMinutes: number;
    earlyGraceMinutes: number;
    dailyOvertimeThresholdHours: number;
  }) {
    let lateMinutes = 0;
    if (params.scheduledStartAt) {
      const diffMins = Math.floor((params.clockInAt.getTime() - params.scheduledStartAt.getTime()) / 60000);
      if (diffMins > params.lateGraceMinutes) {
        lateMinutes = diffMins;
      }
    }

    let earlyLeaveMinutes = 0;
    let workedMinutes = 0;
    let overtimeMinutes = 0;

    if (params.clockOutAt) {
      const grossMinutes = Math.max(0, Math.floor((params.clockOutAt.getTime() - params.clockInAt.getTime()) / 60000));
      workedMinutes = Math.max(0, grossMinutes - params.totalBreakMinutes);

      if (params.scheduledEndAt) {
        const earlyDiff = Math.floor((params.scheduledEndAt.getTime() - params.clockOutAt.getTime()) / 60000);
        if (earlyDiff > params.earlyGraceMinutes) {
          earlyLeaveMinutes = earlyDiff;
        }
      }

      const dailyThresholdMins = Math.round(params.dailyOvertimeThresholdHours * 60);
      if (workedMinutes > dailyThresholdMins) {
        overtimeMinutes = workedMinutes - dailyThresholdMins;
      }
    }

    return { lateMinutes, earlyLeaveMinutes, workedMinutes, overtimeMinutes };
  }

  // =========================================================================
  // 1. STAFF CHECK-IN / BREAKS / CHECK-OUT (Transactional Row-Locked)
  // =========================================================================

  async clockIn(
    actorUserId: string,
    organizationId: string | undefined,
    input: {
      cafeId: string;
      shiftId?: string;
      notes?: string;
      latitude?: number;
      longitude?: number;
      deviceInfo?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);

    if (!ws.accessibleBranchIds.includes(input.cafeId)) {
      throw new AppError('You are not assigned or authorized to clock in at this branch', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }

    const policy = ws.organization.policy;
    const now = new Date();

    const attendance = await prisma.$transaction(async (tx) => {
      // Lock the OrganizationMember row so concurrent double check-ins serialize strictly
      await tx.$queryRaw`SELECT "id" FROM "organization_members" WHERE "id" = ${ws.member.id} FOR UPDATE`;

      const existingOpen = await tx.staffAttendance.findFirst({
        where: {
          memberId: ws.member.id,
          status: { in: [AttendanceStatus.CLOCKED_IN, AttendanceStatus.ON_BREAK] },
        },
        include: { cafe: { select: { name: true } } },
      });

      if (existingOpen) {
        throw new AppError(
          `Already clocked in at "${existingOpen.cafe.name}". Please clock out before starting a new session.`,
          409,
          'ALREADY_CLOCKED_IN'
        );
      }

      let matchedShift = null;
      if (input.shiftId) {
        matchedShift = await tx.staffShift.findFirst({
          where: {
            id: input.shiftId,
            organizationId: ws.organization.id,
            memberId: ws.member.id,
            cafeId: input.cafeId,
            status: { in: [ShiftStatus.PUBLISHED, ShiftStatus.IN_PROGRESS] },
          },
        });
        if (!matchedShift) {
          throw new AppError('Referenced shift is not valid for clock-in at this branch', 404, 'SHIFT_NOT_FOUND');
        }
      } else {
        // Auto-match a published shift centered around current time (-4h to +12h window)
        const windowStart = new Date(now.getTime() - 12 * 3600 * 1000);
        const windowEnd = new Date(now.getTime() + 4 * 3600 * 1000);
        matchedShift = await tx.staffShift.findFirst({
          where: {
            organizationId: ws.organization.id,
            memberId: ws.member.id,
            cafeId: input.cafeId,
            status: { in: [ShiftStatus.PUBLISHED, ShiftStatus.IN_PROGRESS] },
            startAtUtc: { lte: windowEnd },
            endAtUtc: { gte: windowStart },
          },
          orderBy: { startAtUtc: 'asc' },
        });
      }

      const isUnscheduled = !matchedShift;
      if (isUnscheduled && !policy?.allowUnscheduledAttendance) {
        throw new AppError(
          'Unscheduled check-in is disabled by organization policy. Please clock in during a published shift.',
          403,
          'UNSCHEDULED_ATTENDANCE_DISABLED'
        );
      }

      const lateGraceMinutes = policy?.lateArrivalGraceMinutes ?? 10;
      const metrics = this.computeLateAndOvertimeMetrics({
        clockInAt: now,
        clockOutAt: null,
        totalBreakMinutes: 0,
        scheduledStartAt: matchedShift?.startAtUtc ?? null,
        scheduledEndAt: matchedShift?.endAtUtc ?? null,
        lateGraceMinutes,
        earlyGraceMinutes: policy?.earlyDepartureGraceMinutes ?? 10,
        dailyOvertimeThresholdHours: Number(policy?.dailyOvertimeThresholdHours ?? 8.0),
      });

      const created = await tx.staffAttendance.create({
        data: {
          organizationId: ws.organization.id,
          cafeId: input.cafeId,
          memberId: ws.member.id,
          shiftId: matchedShift?.id ?? null,
          status: AttendanceStatus.CLOCKED_IN,
          clockInAt: now,
          isUnscheduled,
          scheduledStartAt: matchedShift?.startAtUtc ?? null,
          scheduledEndAt: matchedShift?.endAtUtc ?? null,
          lateMinutes: metrics.lateMinutes,
          clockInNotes: input.notes ? sanitizePlain(input.notes).trim() : null,
          clockInLatitude: input.latitude !== undefined ? new Prisma.Decimal(input.latitude) : null,
          clockInLongitude: input.longitude !== undefined ? new Prisma.Decimal(input.longitude) : null,
          ipAddress: reqMeta.ipAddress || null,
          deviceInfo: input.deviceInfo ? sanitizePlain(input.deviceInfo).slice(0, 250) : reqMeta.userAgent?.slice(0, 250) || null,
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: true,
          breaks: true,
        },
      });

      if (matchedShift && matchedShift.status === ShiftStatus.PUBLISHED) {
        await tx.staffShift.update({
          where: { id: matchedShift.id },
          data: { status: ShiftStatus.IN_PROGRESS },
        });
      }

      return created;
    });

    await organizationService.recordOrgAudit({
      organizationId: ws.organization.id,
      actorUserId,
      cafeId: input.cafeId,
      action: 'WORKFORCE_CLOCK_IN',
      entityType: 'StaffAttendance',
      entityId: attendance.id,
      description: `${ws.actor.name} clocked in at ${attendance.cafe.name}${attendance.isUnscheduled ? ' (unscheduled)' : ''}`,
      details: { lateMinutes: attendance.lateMinutes, shiftId: attendance.shiftId },
      ...reqMeta,
    });

    return attendance;
  }

  async startBreak(
    actorUserId: string,
    attendanceId: string | undefined,
    input: { breakType?: string; notes?: string },
    organizationId?: string
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const target = attendanceId
        ? await tx.staffAttendance.findFirst({
            where: { id: attendanceId, memberId: ws.member.id, organizationId: ws.organization.id },
          })
        : await tx.staffAttendance.findFirst({
            where: {
              memberId: ws.member.id,
              organizationId: ws.organization.id,
              status: AttendanceStatus.CLOCKED_IN,
            },
            orderBy: { clockInAt: 'desc' },
          });

      if (!target) throw new AppError('Active clock-in session not found', 404, 'ATTENDANCE_NOT_FOUND');

      await tx.$queryRaw`SELECT "id" FROM "staff_attendances" WHERE "id" = ${target.id} FOR UPDATE`;
      const locked = await tx.staffAttendance.findUnique({ where: { id: target.id } });
      if (!locked || locked.status !== AttendanceStatus.CLOCKED_IN) {
        throw new AppError(`Cannot start break while attendance status is ${locked?.status}`, 409, 'INVALID_ATTENDANCE_STATE');
      }

      const openBreak = await tx.attendanceBreak.findFirst({
        where: { attendanceId: locked.id, endedAt: null },
      });
      if (openBreak) {
        throw new AppError('A break is already in progress', 409, 'BREAK_ALREADY_OPEN');
      }

      const brk = await tx.attendanceBreak.create({
        data: {
          attendanceId: locked.id,
          startedAt: now,
          breakType: sanitizePlain(input.breakType || 'REST').trim().slice(0, 40),
          notes: input.notes ? sanitizePlain(input.notes).trim().slice(0, 300) : null,
        },
      });

      const updatedAttendance = await tx.staffAttendance.update({
        where: { id: locked.id },
        data: { status: AttendanceStatus.ON_BREAK },
        include: { cafe: { select: { id: true, name: true, timezone: true } }, breaks: true },
      });

      return { attendance: updatedAttendance, activeBreak: brk };
    });
  }

  async endBreak(actorUserId: string, attendanceId: string | undefined, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const now = new Date();

    return prisma.$transaction(async (tx) => {
      const target = attendanceId
        ? await tx.staffAttendance.findFirst({
            where: { id: attendanceId, memberId: ws.member.id, organizationId: ws.organization.id },
          })
        : await tx.staffAttendance.findFirst({
            where: {
              memberId: ws.member.id,
              organizationId: ws.organization.id,
              status: AttendanceStatus.ON_BREAK,
            },
            orderBy: { clockInAt: 'desc' },
          });

      if (!target) throw new AppError('Active break session not found', 404, 'ATTENDANCE_NOT_FOUND');

      await tx.$queryRaw`SELECT "id" FROM "staff_attendances" WHERE "id" = ${target.id} FOR UPDATE`;
      const locked = await tx.staffAttendance.findUnique({ where: { id: target.id } });
      if (!locked || locked.status !== AttendanceStatus.ON_BREAK) {
        throw new AppError(`Cannot end break while attendance status is ${locked?.status}`, 409, 'INVALID_ATTENDANCE_STATE');
      }

      const openBreak = await tx.attendanceBreak.findFirst({
        where: { attendanceId: locked.id, endedAt: null },
        orderBy: { startedAt: 'desc' },
      });
      if (!openBreak) {
        throw new AppError('No open break found', 409, 'NO_OPEN_BREAK');
      }

      const breakMins = Math.max(0, Math.round((now.getTime() - openBreak.startedAt.getTime()) / 60000));
      await tx.attendanceBreak.update({
        where: { id: openBreak.id },
        data: { endedAt: now, durationMinutes: breakMins },
      });

      const allBreaks = await tx.attendanceBreak.findMany({ where: { attendanceId: locked.id } });
      const totalBreakMinutes = allBreaks.reduce((acc, b) => acc + b.durationMinutes, 0);

      const updated = await tx.staffAttendance.update({
        where: { id: locked.id },
        data: {
          status: AttendanceStatus.CLOCKED_IN,
          totalBreakMinutes,
        },
        include: { cafe: { select: { id: true, name: true, timezone: true } }, breaks: true },
      });

      return updated;
    });
  }

  async clockOut(
    actorUserId: string,
    attendanceId: string | undefined,
    organizationId: string | undefined,
    input: { notes?: string; latitude?: number; longitude?: number },
    reqMeta: RequestMeta = {}
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const policy = ws.organization.policy;
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      const target = attendanceId
        ? await tx.staffAttendance.findFirst({
            where: { id: attendanceId, memberId: ws.member.id, organizationId: ws.organization.id },
          })
        : await tx.staffAttendance.findFirst({
            where: {
              memberId: ws.member.id,
              organizationId: ws.organization.id,
              status: { in: [AttendanceStatus.CLOCKED_IN, AttendanceStatus.ON_BREAK] },
            },
            orderBy: { clockInAt: 'desc' },
          });

      if (!target) throw new AppError('Active attendance session not found', 404, 'ATTENDANCE_NOT_FOUND');

      await tx.$queryRaw`SELECT "id" FROM "staff_attendances" WHERE "id" = ${target.id} FOR UPDATE`;
      const locked = await tx.staffAttendance.findUnique({ where: { id: target.id } });
      if (
        !locked ||
        (locked.status !== AttendanceStatus.CLOCKED_IN && locked.status !== AttendanceStatus.ON_BREAK)
      ) {
        throw new AppError(`Cannot clock out from status ${locked?.status}`, 409, 'INVALID_ATTENDANCE_STATE');
      }

      // Close any still-open break automatically at clock-out
      const openBreaks = await tx.attendanceBreak.findMany({
        where: { attendanceId: locked.id, endedAt: null },
      });
      for (const ob of openBreaks) {
        const mins = Math.max(0, Math.round((now.getTime() - ob.startedAt.getTime()) / 60000));
        await tx.attendanceBreak.update({
          where: { id: ob.id },
          data: { endedAt: now, durationMinutes: mins },
        });
      }

      const allBreaks = await tx.attendanceBreak.findMany({ where: { attendanceId: locked.id } });
      const totalBreakMinutes = allBreaks.reduce((acc, b) => acc + b.durationMinutes, 0);

      const metrics = this.computeLateAndOvertimeMetrics({
        clockInAt: locked.clockInAt,
        clockOutAt: now,
        totalBreakMinutes,
        scheduledStartAt: locked.scheduledStartAt,
        scheduledEndAt: locked.scheduledEndAt,
        lateGraceMinutes: policy?.lateArrivalGraceMinutes ?? 10,
        earlyGraceMinutes: policy?.earlyDepartureGraceMinutes ?? 10,
        dailyOvertimeThresholdHours: Number(policy?.dailyOvertimeThresholdHours ?? 8.0),
      });

      const saved = await tx.staffAttendance.update({
        where: { id: locked.id },
        data: {
          status: AttendanceStatus.CLOCKED_OUT,
          clockOutAt: now,
          totalBreakMinutes,
          workedMinutes: metrics.workedMinutes,
          overtimeMinutes: metrics.overtimeMinutes,
          earlyLeaveMinutes: metrics.earlyLeaveMinutes,
          clockOutNotes: input.notes ? sanitizePlain(input.notes).trim() : null,
          clockOutLatitude: input.latitude !== undefined ? new Prisma.Decimal(input.latitude) : null,
          clockOutLongitude: input.longitude !== undefined ? new Prisma.Decimal(input.longitude) : null,
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: true,
          breaks: true,
        },
      });

      if (locked.shiftId) {
        await tx.staffShift.updateMany({
          where: { id: locked.shiftId, status: ShiftStatus.IN_PROGRESS },
          data: { status: ShiftStatus.COMPLETED },
        });
      }

      return saved;
    });

    await organizationService.recordOrgAudit({
      organizationId: ws.organization.id,
      actorUserId,
      cafeId: updated.cafeId,
      action: 'WORKFORCE_CLOCK_OUT',
      entityType: 'StaffAttendance',
      entityId: updated.id,
      description: `${ws.actor.name} clocked out at ${updated.cafe.name} (${updated.workedMinutes} worked mins)`,
      details: {
        workedMinutes: updated.workedMinutes,
        overtimeMinutes: updated.overtimeMinutes,
        earlyLeaveMinutes: updated.earlyLeaveMinutes,
      },
      ...reqMeta,
    });

    return updated;
  }

  async listMyAttendance(actorUserId: string, organizationId?: string, limit = 50) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);

    const [activeSession, records, corrections] = await Promise.all([
      prisma.staffAttendance.findFirst({
        where: {
          memberId: ws.member.id,
          organizationId: ws.organization.id,
          status: { in: [AttendanceStatus.CLOCKED_IN, AttendanceStatus.ON_BREAK] },
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: true,
          breaks: { orderBy: { startedAt: 'asc' } },
        },
      }),
      prisma.staffAttendance.findMany({
        where: {
          memberId: ws.member.id,
          organizationId: ws.organization.id,
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: { select: { id: true, shiftDateLocal: true, jobTitle: true } },
          breaks: true,
          corrections: { orderBy: { createdAt: 'desc' }, take: 3 },
        },
        orderBy: { clockInAt: 'desc' },
        take: Math.min(100, Math.max(1, limit)),
      }),
      prisma.attendanceCorrection.findMany({
        where: { memberId: ws.member.id, organizationId: ws.organization.id },
        include: {
          attendance: { include: { cafe: { select: { id: true, name: true } } } },
          reviewedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    return {
      activeSession,
      records,
      corrections,
      branches: ws.accessibleBranches,
      policy: ws.organization.policy,
      organizationId: ws.organization.id,
    };
  }

  // =========================================================================
  // 2. ATTENDANCE CORRECTIONS & MANAGER OVERSIGHT
  // =========================================================================

  async requestCorrection(
    actorUserId: string,
    attendanceId: string,
    organizationId: string | undefined,
    input: {
      proposedClockInAt: string;
      proposedClockOutAt?: string | null;
      reason: string;
    }
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const attendance = await prisma.staffAttendance.findFirst({
      where: { id: attendanceId, memberId: ws.member.id, organizationId: ws.organization.id },
      include: { cafe: { select: { id: true, name: true } } },
    });
    if (!attendance) throw new AppError('Attendance record not found', 404);

    const proposedClockInAt = new Date(input.proposedClockInAt);
    const proposedClockOutAt = input.proposedClockOutAt ? new Date(input.proposedClockOutAt) : null;

    if (Number.isNaN(proposedClockInAt.getTime())) {
      throw new AppError('Invalid proposedClockInAt timestamp', 400);
    }
    if (proposedClockOutAt && (Number.isNaN(proposedClockOutAt.getTime()) || proposedClockOutAt <= proposedClockInAt)) {
      throw new AppError('proposedClockOutAt must be after proposedClockInAt', 400);
    }

    const cleanReason = sanitizePlain(input.reason || '').trim();
    if (cleanReason.length < 3) {
      throw new AppError('A correction reason is required', 400);
    }

    const correction = await prisma.attendanceCorrection.create({
      data: {
        organizationId: ws.organization.id,
        attendanceId: attendance.id,
        memberId: ws.member.id,
        requestedById: actorUserId,
        status: AttendanceCorrectionStatus.PENDING,
        // Preserve original immutable timestamps
        originalClockInAt: attendance.clockInAt,
        originalClockOutAt: attendance.clockOutAt,
        proposedClockInAt,
        proposedClockOutAt,
        reason: cleanReason,
      },
    });

    await organizationService.notifyOrganizationManagers(
      ws.organization.id,
      `Attendance Correction Requested: ${attendance.cafe.name}`,
      `${ws.actor.name} requested an attendance time correction: ${cleanReason}`,
      'WORKFORCE_ATTENDANCE',
      actorUserId
    );

    return correction;
  }

  async listOrgAttendance(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; memberId?: string; status?: AttendanceStatus; from?: string; to?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ATTENDANCE',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const [records, corrections] = await Promise.all([
      prisma.staffAttendance.findMany({
        where: {
          organizationId,
          cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
          ...(filters?.memberId ? { memberId: filters.memberId } : {}),
          ...(filters?.status ? { status: filters.status } : {}),
          ...(filters?.from || filters?.to
            ? {
                clockInAt: {
                  ...(filters.from ? { gte: new Date(filters.from) } : {}),
                  ...(filters.to ? { lte: new Date(filters.to) } : {}),
                },
              }
            : {}),
        },
        include: {
          cafe: { select: { id: true, name: true, branchCode: true, timezone: true } },
          member: { include: { user: { select: { id: true, name: true, email: true } } } },
          shift: { select: { id: true, shiftDateLocal: true, jobTitle: true } },
          breaks: true,
          corrections: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { clockInAt: 'desc' },
        take: 200,
      }),
      prisma.attendanceCorrection.findMany({
        where: {
          organizationId,
          attendance: {
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
          },
        },
        include: {
          attendance: { include: { cafe: { select: { id: true, name: true, timezone: true } } } },
          member: { include: { user: { select: { id: true, name: true, email: true } } } },
          reviewedBy: { select: { id: true, name: true } },
        },
        orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
        take: 100,
      }),
    ]);

    return {
      records,
      corrections,
      branches: ctx.accessibleBranches,
      canApproveCorrections: ctx.permissions.has('APPROVE_ATTENDANCE_CORRECTIONS'),
      canExportAttendance: ctx.permissions.has('EXPORT_ATTENDANCE'),
    };
  }

  async reviewCorrection(
    organizationId: string,
    correctionId: string,
    actorUserId: string,
    input: { approve: boolean; reviewerNotes?: string },
    reqMeta: RequestMeta = {}
  ) {
    const correction = await prisma.attendanceCorrection.findFirst({
      where: { id: correctionId, organizationId },
      include: {
        attendance: { include: { cafe: { select: { id: true, name: true } } } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!correction) throw new AppError('Attendance correction request not found', 404);

    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_ATTENDANCE_CORRECTIONS',
      requestedCafeId: correction.attendance.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (correction.status !== AttendanceCorrectionStatus.PENDING) {
      throw new AppError(`Correction has already been ${correction.status.toLowerCase()}`, 400);
    }

    const policy = ctx.organization.policy;
    const nextStatus = input.approve ? AttendanceCorrectionStatus.APPROVED : AttendanceCorrectionStatus.REJECTED;

    const updated = await prisma.$transaction(async (tx) => {
      const savedCorrection = await tx.attendanceCorrection.update({
        where: { id: correction.id },
        data: {
          status: nextStatus,
          reviewedById: actorUserId,
          reviewedAt: new Date(),
          reviewerNotes: input.reviewerNotes ? sanitizePlain(input.reviewerNotes).trim() : null,
        },
      });

      if (input.approve) {
        const metrics = this.computeLateAndOvertimeMetrics({
          clockInAt: correction.proposedClockInAt,
          clockOutAt: correction.proposedClockOutAt,
          totalBreakMinutes: correction.attendance.totalBreakMinutes,
          scheduledStartAt: correction.attendance.scheduledStartAt,
          scheduledEndAt: correction.attendance.scheduledEndAt,
          lateGraceMinutes: policy?.lateArrivalGraceMinutes ?? 10,
          earlyGraceMinutes: policy?.earlyDepartureGraceMinutes ?? 10,
          dailyOvertimeThresholdHours: Number(policy?.dailyOvertimeThresholdHours ?? 8.0),
        });

        await tx.staffAttendance.update({
          where: { id: correction.attendanceId },
          data: {
            clockInAt: correction.proposedClockInAt,
            clockOutAt: correction.proposedClockOutAt,
            status: correction.proposedClockOutAt ? AttendanceStatus.CORRECTED : AttendanceStatus.CLOCKED_IN,
            lateMinutes: metrics.lateMinutes,
            earlyLeaveMinutes: metrics.earlyLeaveMinutes,
            workedMinutes: metrics.workedMinutes,
            overtimeMinutes: metrics.overtimeMinutes,
          },
        });
      }

      return savedCorrection;
    });

    const periodText = `${correction.proposedClockInAt.toISOString()} -> ${correction.proposedClockOutAt ? correction.proposedClockOutAt.toISOString() : 'Still active'}`;

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: correction.attendance.cafeId,
        action: input.approve ? 'WORKFORCE_CORRECTION_APPROVED' : 'WORKFORCE_CORRECTION_REJECTED',
        entityType: 'AttendanceCorrection',
        entityId: correction.id,
        description: `${nextStatus} attendance correction for ${correction.member.user.name}`,
        details: {
          originalClockInAt: correction.originalClockInAt.toISOString(),
          originalClockOutAt: correction.originalClockOutAt?.toISOString() || null,
          proposedClockInAt: correction.proposedClockInAt.toISOString(),
          proposedClockOutAt: correction.proposedClockOutAt?.toISOString() || null,
        },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: correction.member.user.id,
        title: `Attendance Correction ${nextStatus}`,
        message: `Your attendance correction at ${correction.attendance.cafe.name} was ${nextStatus.toLowerCase()}.`,
        type: 'WORKFORCE_ATTENDANCE',
      }),
      emailService.queueEmail(
        EmailTemplate.WORKFORCE_ATTENDANCE_CORRECTION_UPDATED,
        correction.member.user.email,
        {
          recipientName: correction.member.user.name,
          cafeName: correction.attendance.cafe.name,
          statusLabel: nextStatus,
          correctionPeriodText: periodText,
          reviewerNotes: updated.reviewerNotes || undefined,
          attendanceUrl: `${CLIENT_BASE}/staff/attendance`,
        },
        correction.member.user.id
      ),
    ]);

    return updated;
  }

  async flagMissingCheckouts(organizationId: string, actorUserId: string, cafeId?: string, staleHours = 16) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_ATTENDANCE_CORRECTIONS',
      requestedCafeId: cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    const cutoff = new Date(Date.now() - Math.max(4, staleHours) * 3600 * 1000);
    const branchScopeIds = cafeId ? [cafeId] : ctx.accessibleBranchIds;

    const result = await prisma.staffAttendance.updateMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        status: { in: [AttendanceStatus.CLOCKED_IN, AttendanceStatus.ON_BREAK] },
        clockOutAt: null,
        OR: [
          { scheduledEndAt: { lt: cutoff } },
          { scheduledEndAt: null, clockInAt: { lt: cutoff } },
        ],
      },
      data: {
        status: AttendanceStatus.MISSING_CHECKOUT,
      },
    });

    return { flaggedCount: result.count };
  }

  // =========================================================================
  // 3. WORKFORCE ANALYTICS & CSV EXPORT
  // =========================================================================

  async getWorkforceAnalytics(
    organizationId: string,
    actorUserId: string,
    query?: { cafeId?: string; from?: string; to?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ATTENDANCE',
      requestedCafeId: query?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = query?.cafeId ? [query.cafeId] : ctx.accessibleBranchIds;
    const now = new Date();
    const fromDate = query?.from ? new Date(query.from) : new Date(now.getTime() - 30 * 86400000);
    const toDate = query?.to ? new Date(query.to) : new Date(now.getTime() + 7 * 86400000);

    const [shifts, attendances, checklists, incidents, maintenanceTasks, leaveRequests, pendingSwaps] =
      await Promise.all([
        prisma.staffShift.findMany({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
            status: { not: ShiftStatus.CANCELLED },
            startAtUtc: { gte: fromDate, lte: toDate },
          },
          select: {
            id: true,
            cafeId: true,
            status: true,
            startAtUtc: true,
            endAtUtc: true,
            scheduledBreakMins: true,
          },
        }),
        prisma.staffAttendance.findMany({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
            clockInAt: { gte: fromDate, lte: toDate },
          },
          select: {
            id: true,
            cafeId: true,
            status: true,
            workedMinutes: true,
            overtimeMinutes: true,
            lateMinutes: true,
            earlyLeaveMinutes: true,
          },
        }),
        prisma.branchChecklist.findMany({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
            createdAt: { gte: fromDate, lte: toDate },
          },
          select: { id: true, cafeId: true, status: true },
        }),
        prisma.branchIncidentReport.findMany({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
            ...(ctx.permissions.has('VIEW_SENSITIVE_INCIDENTS') ? {} : { isSensitive: false }),
          },
          select: { id: true, cafeId: true, status: true, severity: true },
        }),
        prisma.equipmentMaintenanceTask.findMany({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
          },
          select: { id: true, cafeId: true, status: true, dueAt: true },
        }),
        prisma.staffLeaveRequest.count({
          where: { organizationId, status: 'PENDING' },
        }),
        prisma.shiftSwapRequest.count({
          where: {
            organizationId,
            cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
            status: 'PENDING_MANAGER',
          },
        }),
      ]);

    const scheduledMinutesTotal = shifts.reduce((acc, s) => {
      const span = Math.max(0, Math.round((s.endAtUtc.getTime() - s.startAtUtc.getTime()) / 60000));
      return acc + Math.max(0, span - s.scheduledBreakMins);
    }, 0);

    const workedMinutesTotal = attendances.reduce((acc, a) => acc + a.workedMinutes, 0);
    const overtimeMinutesTotal = attendances.reduce((acc, a) => acc + a.overtimeMinutes, 0);
    const lateArrivalsCount = attendances.filter((a) => a.lateMinutes > 0).length;
    const missingCheckoutsCount = attendances.filter((a) => a.status === AttendanceStatus.MISSING_CHECKOUT).length;

    const completedChecklists = checklists.filter(
      (c) => c.status === ChecklistStatus.COMPLETED || c.status === ChecklistStatus.VERIFIED
    ).length;

    const openIncidents = incidents.filter(
      (i) => i.status === IncidentStatus.OPEN || i.status === IncidentStatus.INVESTIGATING
    ).length;

    const overdueMaintenance = maintenanceTasks.filter(
      (m) =>
        m.status === MaintenanceTaskStatus.OVERDUE ||
        (m.status === MaintenanceTaskStatus.SCHEDULED && m.dueAt < now)
    ).length;

    const byBranch = ctx.accessibleBranches
      .filter((b) => branchScopeIds.includes(b.id))
      .map((branch) => {
        const bShifts = shifts.filter((s) => s.cafeId === branch.id);
        const bAtt = attendances.filter((a) => a.cafeId === branch.id);
        const bCheck = checklists.filter((c) => c.cafeId === branch.id);
        const bCheckDone = bCheck.filter(
          (c) => c.status === ChecklistStatus.COMPLETED || c.status === ChecklistStatus.VERIFIED
        ).length;
        const bOpenInc = incidents.filter(
          (i) =>
            i.cafeId === branch.id &&
            (i.status === IncidentStatus.OPEN || i.status === IncidentStatus.INVESTIGATING)
        ).length;

        return {
          cafeId: branch.id,
          cafeName: branch.name,
          branchCode: branch.branchCode,
          timezone: branch.timezone,
          scheduledShiftsCount: bShifts.length,
          scheduledHours: Number(
            (
              bShifts.reduce(
                (acc, s) => acc + Math.max(0, Math.round((s.endAtUtc.getTime() - s.startAtUtc.getTime()) / 60000) - s.scheduledBreakMins),
                0
              ) / 60
            ).toFixed(2)
          ),
          attendanceCount: bAtt.length,
          workedHours: Number((bAtt.reduce((acc, a) => acc + a.workedMinutes, 0) / 60).toFixed(2)),
          overtimeHours: Number((bAtt.reduce((acc, a) => acc + a.overtimeMinutes, 0) / 60).toFixed(2)),
          lateArrivalsCount: bAtt.filter((a) => a.lateMinutes > 0).length,
          checklistCompletionPercent: bCheck.length > 0 ? Math.round((bCheckDone / bCheck.length) * 100) : 0,
          openIncidentsCount: bOpenInc,
        };
      });

    return {
      period: { from: fromDate.toISOString(), to: toDate.toISOString() },
      totals: {
        scheduledShiftsCount: shifts.length,
        scheduledHours: Number((scheduledMinutesTotal / 60).toFixed(2)),
        attendanceRecordsCount: attendances.length,
        workedHours: Number((workedMinutesTotal / 60).toFixed(2)),
        overtimeHours: Number((overtimeMinutesTotal / 60).toFixed(2)),
        lateArrivalsCount,
        missingCheckoutsCount,
        checklistCompletionPercent: checklists.length > 0 ? Math.round((completedChecklists / checklists.length) * 100) : 0,
        openIncidentsCount: openIncidents,
        overdueMaintenanceCount: overdueMaintenance,
        pendingLeaveRequestsCount: leaveRequests,
        pendingManagerSwapsCount: pendingSwaps,
      },
      byBranch,
    };
  }

  async exportAttendanceCsv(
    organizationId: string,
    actorUserId: string,
    query?: { cafeId?: string; from?: string; to?: string },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'EXPORT_ATTENDANCE',
      requestedCafeId: query?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = query?.cafeId ? [query.cafeId] : ctx.accessibleBranchIds;
    const records = await prisma.staffAttendance.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(query?.from || query?.to
          ? {
              clockInAt: {
                ...(query.from ? { gte: new Date(query.from) } : {}),
                ...(query.to ? { lte: new Date(query.to) } : {}),
              },
            }
          : {}),
      },
      include: {
        cafe: { select: { name: true, branchCode: true, timezone: true } },
        member: { include: { user: { select: { name: true, email: true } } } },
        shift: { select: { shiftDateLocal: true, jobTitle: true } },
      },
      orderBy: { clockInAt: 'desc' },
      take: 5000,
    });

    const headers = [
      'Attendance ID',
      'Staff Name',
      'Staff Email',
      'Branch',
      'Branch Timezone',
      'Shift Date',
      'Job Title',
      'Status',
      'Unscheduled',
      'Clock In (UTC)',
      'Clock Out (UTC)',
      'Break Minutes',
      'Worked Minutes',
      'Overtime Minutes',
      'Late Minutes',
      'Early Leave Minutes',
      'Clock-In Notes',
      'Clock-Out Notes',
    ];

    const lines = [headers.map(escapeCsvField).join(',')];
    for (const r of records) {
      lines.push(
        [
          r.id,
          r.member.user.name,
          r.member.user.email,
          r.cafe.name,
          r.cafe.timezone,
          r.shift?.shiftDateLocal || '',
          r.shift?.jobTitle || '',
          r.status,
          r.isUnscheduled ? 'YES' : 'NO',
          r.clockInAt.toISOString(),
          r.clockOutAt ? r.clockOutAt.toISOString() : '',
          r.totalBreakMinutes,
          r.workedMinutes,
          r.overtimeMinutes,
          r.lateMinutes,
          r.earlyLeaveMinutes,
          r.clockInNotes || '',
          r.clockOutNotes || '',
        ]
          .map(escapeCsvField)
          .join(',')
      );
    }

    const csv = '\uFEFF' + lines.join('\r\n');
    const filename = `attendance-${ctx.organization.slug}-${new Date().toISOString().slice(0, 10)}.csv`;

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: query?.cafeId || undefined,
      action: 'ORG_ATTENDANCE_EXPORTED',
      entityType: 'StaffAttendance',
      description: `Exported ${records.length} attendance log(s) to CSV`,
      details: { rowCount: records.length, cafeId: query?.cafeId || 'ALL' },
      ...reqMeta,
    });

    return { csv, filename, rowCount: records.length };
  }
}

export const attendanceService = new AttendanceService();
