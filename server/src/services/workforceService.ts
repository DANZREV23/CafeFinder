import {
  LeaveRequestStatus,
  LeaveRequestType,
  OrganizationMemberStatus,
  OrganizationRole,
  OrganizationStatus,
  Prisma,
  ShiftStatus,
  ShiftSwapStatus,
  StaffJobTitle,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlain } from '../utils/sanitization.js';
import {
  addCalendarDays,
  formatLocalYmd,
  getLocalDateParts,
  parseYmdStrict,
  validateTimezone,
  zonedWallTimeToUtc,
} from '../utils/biDateUtils.js';
import { organizationAuthService } from './organizationAuthService.js';
import { organizationService, RequestMeta } from './organizationService.js';
import { notificationService } from './notificationService.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate } from './email/types.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

export function parseHmStrict(hm: string): { hour: number; minute: number; totalMinutes: number } {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((hm || '').trim());
  if (!match) {
    throw new AppError(`Invalid time "${hm}". Expected HH:mm in 24-hour format.`, 400, 'INVALID_TIME_FORMAT');
  }
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return { hour, minute, totalMinutes: hour * 60 + minute };
}

/**
 * Converts a local YYYY-MM-DD + HH:mm..HH:mm window into UTC Date instants using the branch's IANA timezone.
 * If endTime <= startTime, the shift automatically spans across midnight onto the next calendar date.
 */
export function computeShiftUtcWindow(
  shiftDateLocal: string,
  startTimeLocal: string,
  endTimeLocal: string,
  timezone: string
): {
  shiftDateLocal: string;
  startAtUtc: Date;
  endAtUtc: Date;
  timezone: string;
  crossesMidnight: boolean;
  startTotalMinutes: number;
  endTotalMinutes: number;
} {
  const tz = validateTimezone(timezone);
  const cal = parseYmdStrict(shiftDateLocal);
  const startHm = parseHmStrict(startTimeLocal);
  const endHm = parseHmStrict(endTimeLocal);

  if (startHm.totalMinutes === endHm.totalMinutes) {
    throw new AppError('Shift start time and end time cannot be identical', 400, 'INVALID_SHIFT_DURATION');
  }

  const crossesMidnight = endHm.totalMinutes < startHm.totalMinutes;
  const endCal = crossesMidnight ? addCalendarDays(cal.year, cal.month, cal.day, 1) : cal;

  const startAtUtc = zonedWallTimeToUtc(cal.year, cal.month, cal.day, startHm.hour, startHm.minute, 0, 0, tz);
  const endAtUtc = zonedWallTimeToUtc(endCal.year, endCal.month, endCal.day, endHm.hour, endHm.minute, 0, 0, tz);

  if (endAtUtc.getTime() <= startAtUtc.getTime()) {
    throw new AppError('Computed shift end timestamp must be after start timestamp', 400, 'INVALID_SHIFT_WINDOW');
  }

  return {
    shiftDateLocal: formatLocalYmd(cal.year, cal.month, cal.day),
    startAtUtc,
    endAtUtc,
    timezone: tz,
    crossesMidnight,
    startTotalMinutes: startHm.totalMinutes,
    endTotalMinutes: endHm.totalMinutes,
  };
}

class WorkforceService {
  // =========================================================================
  // 1. STAFF ASSIGNMENTS & TRANSFERS (Preserving Assignment History)
  // =========================================================================

  async listStaffAssignments(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; includeInactive?: boolean }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_STAFF',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const [assignments, members] = await Promise.all([
      prisma.staffBranchAssignment.findMany({
        where: {
          organizationId,
          cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
          ...(filters?.includeInactive ? {} : { isActive: true }),
        },
        include: {
          member: {
            include: {
              user: { select: { id: true, name: true, email: true, avatarUrl: true } },
            },
          },
          cafe: { select: { id: true, name: true, branchCode: true, city: true, timezone: true } },
          assignedBy: { select: { id: true, name: true } },
        },
        orderBy: [{ isActive: 'desc' }, { isPrimary: 'desc' }, { effectiveFrom: 'desc' }],
      }),
      prisma.organizationMember.findMany({
        where: {
          organizationId,
          status: OrganizationMemberStatus.ACTIVE,
        },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true } },
          branchAccess: { select: { cafeId: true } },
          staffAssignments: {
            where: { isActive: true },
            include: {
              cafe: { select: { id: true, name: true, branchCode: true, timezone: true } },
            },
          },
        },
        orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      }),
    ]);

    return {
      assignments,
      members,
      branches: ctx.accessibleBranches,
      canManageAssignments: ctx.permissions.has('MANAGE_STAFF_ASSIGNMENTS'),
    };
  }

  async assignStaffToBranch(
    organizationId: string,
    actorUserId: string,
    input: {
      memberId: string;
      cafeId: string;
      jobTitle: StaffJobTitle;
      customTitle?: string;
      isPrimary?: boolean;
      notes?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_STAFF_ASSIGNMENTS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const member = await prisma.organizationMember.findFirst({
      where: {
        id: input.memberId,
        organizationId,
        status: OrganizationMemberStatus.ACTIVE,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        branchAccess: { select: { cafeId: true } },
      },
    });
    if (!member) {
      throw new AppError('Active organization member not found', 404, 'MEMBER_NOT_FOUND');
    }

    const branch = ctx.accessibleBranches.find((b) => b.id === input.cafeId);
    if (!branch) {
      throw new AppError('Branch not found or inaccessible', 404);
    }

    const assignment = await prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.staffBranchAssignment.updateMany({
          where: { memberId: member.id, organizationId, isActive: true, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      // Check if already actively assigned to this exact branch -> update metadata rather than duplicating active row
      const existingActive = await tx.staffBranchAssignment.findFirst({
        where: { memberId: member.id, cafeId: input.cafeId, isActive: true },
      });

      const saved = existingActive
        ? await tx.staffBranchAssignment.update({
            where: { id: existingActive.id },
            data: {
              jobTitle: input.jobTitle,
              customTitle: input.customTitle ? sanitizePlain(input.customTitle).trim() : null,
              isPrimary: input.isPrimary !== undefined ? input.isPrimary : existingActive.isPrimary,
              notes: input.notes ? sanitizePlain(input.notes).trim() : existingActive.notes,
              assignedById: actorUserId,
            },
          })
        : await tx.staffBranchAssignment.create({
            data: {
              organizationId,
              memberId: member.id,
              cafeId: input.cafeId,
              jobTitle: input.jobTitle,
              customTitle: input.customTitle ? sanitizePlain(input.customTitle).trim() : null,
              isPrimary: Boolean(input.isPrimary),
              isActive: true,
              notes: input.notes ? sanitizePlain(input.notes).trim() : null,
              assignedById: actorUserId,
            },
          });

      // Ensure member has scoped branch visibility without escalating org role or manager flags
      if (!member.allBranchesAccess && !member.branchAccess.some((b) => b.cafeId === input.cafeId)) {
        const isManagerRole = member.role !== OrganizationRole.STAFF;
        await tx.organizationMemberBranchAccess.create({
          data: {
            memberId: member.id,
            cafeId: input.cafeId,
            canManageBranch: isManagerRole,
            canManageProducts: isManagerRole,
            canManageInventory: true,
            canManageOrders: true,
            canManageReservations: true,
            canManageEvents: isManagerRole,
            canManageMarketing: false,
            canViewAnalytics: isManagerRole,
          },
        });
      }

      return saved;
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: input.cafeId,
        action: 'ORG_STAFF_ASSIGNED',
        entityType: 'StaffBranchAssignment',
        entityId: assignment.id,
        description: `Assigned ${member.user.name} to ${branch.name} as ${input.jobTitle}`,
        details: { memberId: member.id, jobTitle: input.jobTitle, isPrimary: assignment.isPrimary },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: member.user.id,
        title: `Branch Assignment Updated: ${branch.name}`,
        message: `You were assigned to ${branch.name} (${input.jobTitle.replace(/_/g, ' ')}).`,
        type: 'WORKFORCE_ASSIGNMENT',
      }),
    ]);

    return assignment;
  }

  async transferStaffBranch(
    organizationId: string,
    actorUserId: string,
    input: {
      memberId: string;
      fromCafeId: string;
      toCafeId: string;
      jobTitle?: StaffJobTitle;
      customTitle?: string;
      isPrimary?: boolean;
      revokeOldBranchAccess?: boolean;
      notes?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    if (input.fromCafeId === input.toCafeId) {
      throw new AppError('Source and destination branches must be different for a staff transfer', 400);
    }

    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_STAFF_ASSIGNMENTS',
      allowSuspendedOrgRead: false,
    });

    if (!ctx.accessibleBranchIds.includes(input.fromCafeId) || !ctx.accessibleBranchIds.includes(input.toCafeId)) {
      throw new AppError('You do not have permission to transfer staff between these branches', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }

    const member = await prisma.organizationMember.findFirst({
      where: { id: input.memberId, organizationId, status: OrganizationMemberStatus.ACTIVE },
      include: {
        user: { select: { id: true, name: true, email: true } },
        branchAccess: { select: { cafeId: true } },
      },
    });
    if (!member) throw new AppError('Active organization member not found', 404);

    const fromBranch = ctx.accessibleBranches.find((b) => b.id === input.fromCafeId)!;
    const toBranch = ctx.accessibleBranches.find((b) => b.id === input.toCafeId)!;

    const result = await prisma.$transaction(async (tx) => {
      const currentAssignment = await tx.staffBranchAssignment.findFirst({
        where: { memberId: member.id, organizationId, cafeId: input.fromCafeId, isActive: true },
      });
      if (!currentAssignment) {
        throw new AppError(`Member does not have an active assignment at ${fromBranch.name}`, 404, 'ASSIGNMENT_NOT_FOUND');
      }

      const now = new Date();
      // Preserve historical record: deactivate with effectiveTo instead of deleting
      const deactivated = await tx.staffBranchAssignment.update({
        where: { id: currentAssignment.id },
        data: {
          isActive: false,
          isPrimary: false,
          effectiveTo: now,
          notes: input.notes
            ? `${currentAssignment.notes ? currentAssignment.notes + ' | ' : ''}Transferred to ${toBranch.name}: ${sanitizePlain(input.notes).trim()}`
            : currentAssignment.notes,
        },
      });

      const makePrimary = input.isPrimary !== undefined ? input.isPrimary : currentAssignment.isPrimary;
      if (makePrimary) {
        await tx.staffBranchAssignment.updateMany({
          where: { memberId: member.id, organizationId, isActive: true, isPrimary: true },
          data: { isPrimary: false },
        });
      }

      const nextJobTitle = input.jobTitle ?? currentAssignment.jobTitle;
      const existingAtDest = await tx.staffBranchAssignment.findFirst({
        where: { memberId: member.id, organizationId, cafeId: input.toCafeId, isActive: true },
      });

      const created = existingAtDest
        ? await tx.staffBranchAssignment.update({
            where: { id: existingAtDest.id },
            data: {
              jobTitle: nextJobTitle,
              customTitle: input.customTitle ? sanitizePlain(input.customTitle).trim() : existingAtDest.customTitle,
              isPrimary: makePrimary,
              notes: input.notes ? sanitizePlain(input.notes).trim() : existingAtDest.notes,
              assignedById: actorUserId,
            },
          })
        : await tx.staffBranchAssignment.create({
            data: {
              organizationId,
              memberId: member.id,
              cafeId: input.toCafeId,
              jobTitle: nextJobTitle,
              customTitle: input.customTitle ? sanitizePlain(input.customTitle).trim() : null,
              isPrimary: makePrimary,
              isActive: true,
              effectiveFrom: now,
              notes: input.notes ? sanitizePlain(input.notes).trim() : null,
              assignedById: actorUserId,
            },
          });

      if (!member.allBranchesAccess) {
        if (input.revokeOldBranchAccess) {
          await tx.organizationMemberBranchAccess.deleteMany({
            where: { memberId: member.id, cafeId: input.fromCafeId },
          });
        }
        if (!member.branchAccess.some((b) => b.cafeId === input.toCafeId)) {
          const isManagerRole = member.role !== OrganizationRole.STAFF;
          await tx.organizationMemberBranchAccess.create({
            data: {
              memberId: member.id,
              cafeId: input.toCafeId,
              canManageBranch: isManagerRole,
              canManageProducts: isManagerRole,
              canManageInventory: true,
              canManageOrders: true,
              canManageReservations: true,
              canManageEvents: isManagerRole,
              canManageMarketing: false,
              canViewAnalytics: isManagerRole,
            },
          });
        }
      }

      return { previousAssignment: deactivated, newAssignment: created };
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: input.toCafeId,
        action: 'ORG_STAFF_TRANSFERRED',
        entityType: 'StaffBranchAssignment',
        entityId: result.newAssignment.id,
        description: `Transferred ${member.user.name} from ${fromBranch.name} to ${toBranch.name}`,
        details: {
          memberId: member.id,
          fromCafeId: input.fromCafeId,
          toCafeId: input.toCafeId,
          previousAssignmentId: result.previousAssignment.id,
          newAssignmentId: result.newAssignment.id,
        },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: member.user.id,
        title: `Branch Transfer: ${toBranch.name}`,
        message: `You have been transferred from ${fromBranch.name} to ${toBranch.name}.`,
        type: 'WORKFORCE_ASSIGNMENT',
      }),
    ]);

    return result;
  }

  async deactivateAssignment(
    organizationId: string,
    assignmentId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    const existing = await prisma.staffBranchAssignment.findFirst({
      where: { id: assignmentId, organizationId },
      include: { cafe: { select: { name: true } }, member: { include: { user: { select: { name: true } } } } },
    });
    if (!existing) throw new AppError('Staff assignment not found', 404);

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_STAFF_ASSIGNMENTS',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.staffBranchAssignment.update({
      where: { id: existing.id },
      data: {
        isActive: false,
        isPrimary: false,
        effectiveTo: new Date(),
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'ORG_STAFF_ASSIGNMENT_ENDED',
      entityType: 'StaffBranchAssignment',
      entityId: existing.id,
      description: `Ended assignment for ${existing.member.user.name} at ${existing.cafe.name}`,
      ...reqMeta,
    });

    return updated;
  }

  async updateStaffAssignment(
    organizationId: string,
    assignmentId: string,
    actorUserId: string,
    input: {
      jobTitle?: StaffJobTitle;
      customTitle?: string | null;
      isPrimary?: boolean;
      notes?: string | null;
      isActive?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    const existing = await prisma.staffBranchAssignment.findFirst({
      where: { id: assignmentId, organizationId },
      include: { cafe: { select: { id: true, name: true } }, member: { include: { user: { select: { name: true } } } } },
    });
    if (!existing) throw new AppError('Staff assignment not found', 404, 'ASSIGNMENT_NOT_FOUND');

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_STAFF_ASSIGNMENTS',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.$transaction(async (tx) => {
      if (input.isPrimary) {
        await tx.staffBranchAssignment.updateMany({
          where: { memberId: existing.memberId, organizationId, isActive: true, isPrimary: true, id: { not: existing.id } },
          data: { isPrimary: false },
        });
      }
      return tx.staffBranchAssignment.update({
        where: { id: existing.id },
        data: {
          ...(input.jobTitle !== undefined ? { jobTitle: input.jobTitle } : {}),
          ...(input.customTitle !== undefined
            ? { customTitle: input.customTitle ? sanitizePlain(input.customTitle).trim() : null }
            : {}),
          ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
          ...(input.notes !== undefined ? { notes: input.notes ? sanitizePlain(input.notes).trim() : null } : {}),
          ...(input.isActive !== undefined
            ? { isActive: input.isActive, effectiveTo: input.isActive ? null : new Date() }
            : {}),
        },
        include: {
          member: { include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } } },
          cafe: { select: { id: true, name: true, branchCode: true, city: true, timezone: true } },
          assignedBy: { select: { id: true, name: true } },
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'ORG_STAFF_ASSIGNMENT_UPDATED',
      entityType: 'StaffBranchAssignment',
      entityId: existing.id,
      description: `Updated assignment for ${existing.member.user.name} at ${existing.cafe.name}`,
      ...reqMeta,
    });

    return updated;
  }

  // =========================================================================
  // 2. AVAILABILITY & LEAVE REQUESTS
  // =========================================================================

  async getMyAvailability(actorUserId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const items = await prisma.staffAvailability.findMany({
      where: { organizationId: ws.organization.id, memberId: ws.member.id },
      include: { cafe: { select: { id: true, name: true, branchCode: true } } },
      orderBy: [{ dayOfWeek: 'asc' }, { startTimeLocal: 'asc' }],
    });
    return {
      organizationId: ws.organization.id,
      memberId: ws.member.id,
      availability: items,
      branches: ws.accessibleBranches,
    };
  }

  async replaceMyAvailability(
    actorUserId: string,
    organizationId: string | undefined,
    slots: Array<{
      cafeId?: string | null;
      dayOfWeek: number;
      startTimeLocal: string;
      endTimeLocal: string;
      isAvailable?: boolean;
      notes?: string;
    }>
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);

    for (const slot of slots) {
      if (!Number.isInteger(slot.dayOfWeek) || slot.dayOfWeek < 0 || slot.dayOfWeek > 6) {
        throw new AppError('dayOfWeek must be between 0 (Sunday) and 6 (Saturday)', 400);
      }
      const s = parseHmStrict(slot.startTimeLocal);
      const e = parseHmStrict(slot.endTimeLocal);
      if (e.totalMinutes <= s.totalMinutes) {
        throw new AppError('Availability endTimeLocal must be after startTimeLocal', 400);
      }
      if (slot.cafeId && !ws.accessibleBranchIds.includes(slot.cafeId)) {
        throw new AppError('Selected branch is outside your assigned branches', 403);
      }
    }

    const saved = await prisma.$transaction(async (tx) => {
      await tx.staffAvailability.deleteMany({
        where: { organizationId: ws.organization.id, memberId: ws.member.id },
      });

      if (slots.length === 0) return [];

      await tx.staffAvailability.createMany({
        data: slots.map((s) => ({
          organizationId: ws.organization.id,
          memberId: ws.member.id,
          cafeId: s.cafeId || null,
          dayOfWeek: s.dayOfWeek,
          startTimeLocal: s.startTimeLocal.trim(),
          endTimeLocal: s.endTimeLocal.trim(),
          isAvailable: s.isAvailable ?? true,
          notes: s.notes ? sanitizePlain(s.notes).trim() : null,
        })),
      });

      return tx.staffAvailability.findMany({
        where: { organizationId: ws.organization.id, memberId: ws.member.id },
        include: { cafe: { select: { id: true, name: true } } },
        orderBy: [{ dayOfWeek: 'asc' }, { startTimeLocal: 'asc' }],
      });
    });

    return saved;
  }

  async listOrgAvailability(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; memberId?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_SCHEDULES',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const assignedMembers = await prisma.staffBranchAssignment.findMany({
      where: {
        organizationId,
        isActive: true,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.memberId ? { memberId: filters.memberId } : {}),
      },
      select: { memberId: true },
    });
    const scopedMemberIds = Array.from(new Set(assignedMembers.map((a) => a.memberId)));

    const availabilities = await prisma.staffAvailability.findMany({
      where: {
        organizationId,
        ...(filters?.memberId
          ? { memberId: filters.memberId }
          : scopedMemberIds.length > 0
          ? { memberId: { in: scopedMemberIds } }
          : {}),
        OR: [{ cafeId: null }, { cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] } }],
      },
      include: {
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        cafe: { select: { id: true, name: true, branchCode: true } },
      },
      orderBy: [{ memberId: 'asc' }, { dayOfWeek: 'asc' }, { startTimeLocal: 'asc' }],
    });

    return { availabilities, branches: ctx.accessibleBranches };
  }

  async listMyLeaveRequests(actorUserId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const requests = await prisma.staffLeaveRequest.findMany({
      where: { organizationId: ws.organization.id, memberId: ws.member.id },
      include: {
        cafe: { select: { id: true, name: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { requests, organizationId: ws.organization.id, branches: ws.accessibleBranches };
  }

  async createMyLeaveRequest(
    actorUserId: string,
    organizationId: string | undefined,
    input: {
      cafeId?: string | null;
      leaveType: LeaveRequestType;
      startDate: string;
      endDate: string;
      reason?: string;
    }
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    if (input.cafeId && !ws.accessibleBranchIds.includes(input.cafeId)) {
      throw new AppError('Selected branch is outside your accessible branches', 403);
    }

    const startDate = new Date(input.startDate);
    const endDate = new Date(input.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      throw new AppError('Invalid leave startDate or endDate', 400);
    }
    if (endDate < startDate) {
      throw new AppError('Leave end date cannot be before start date', 400);
    }

    const targetCafeId = input.cafeId || ws.assignments.find((a) => a.isPrimary)?.cafeId || ws.accessibleBranchIds[0] || null;

    const created = await prisma.staffLeaveRequest.create({
      data: {
        organizationId: ws.organization.id,
        memberId: ws.member.id,
        cafeId: targetCafeId,
        leaveType: input.leaveType,
        startDate,
        endDate,
        reason: input.reason ? sanitizePlain(input.reason).trim() : null,
        status: LeaveRequestStatus.PENDING,
      },
      include: {
        cafe: { select: { id: true, name: true } },
      },
    });

    await organizationService.notifyOrganizationManagers(
      ws.organization.id,
      `New Leave Request: ${ws.actor.name}`,
      `${ws.actor.name} requested ${input.leaveType} leave (${startDate.toISOString().slice(0, 10)} to ${endDate.toISOString().slice(0, 10)}).`,
      'WORKFORCE_LEAVE',
      actorUserId
    );

    return created;
  }

  async cancelMyLeaveRequest(actorUserId: string, leaveId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const reqRecord = await prisma.staffLeaveRequest.findFirst({
      where: { id: leaveId, organizationId: ws.organization.id, memberId: ws.member.id },
    });
    if (!reqRecord) throw new AppError('Leave request not found', 404);
    if (reqRecord.status !== LeaveRequestStatus.PENDING) {
      throw new AppError(`Cannot cancel leave request in status ${reqRecord.status}`, 400);
    }

    return prisma.staffLeaveRequest.update({
      where: { id: reqRecord.id },
      data: { status: LeaveRequestStatus.CANCELLED },
    });
  }

  async listOrgLeaveRequests(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: LeaveRequestStatus }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_SCHEDULES',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const requests = await prisma.staffLeaveRequest.findMany({
      where: {
        organizationId,
        ...(filters?.status ? { status: filters.status } : {}),
        OR: [
          { cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] } },
          ...(ctx.isPlatformAdmin || ctx.member?.allBranchesAccess
            ? [{ cafeId: null }]
            : [
                {
                  cafeId: null,
                  member: {
                    staffAssignments: {
                      some: { isActive: true, cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] } },
                    },
                  },
                },
              ]),
        ],
      },
      include: {
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        cafe: { select: { id: true, name: true, branchCode: true } },
        reviewedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return {
      requests,
      canApproveLeave: ctx.permissions.has('APPROVE_LEAVE'),
      branches: ctx.accessibleBranches,
    };
  }

  async reviewLeaveRequest(
    organizationId: string,
    leaveId: string,
    actorUserId: string,
    input: { approve: boolean; reviewerNotes?: string },
    reqMeta: RequestMeta = {}
  ) {
    const leaveReq = await prisma.staffLeaveRequest.findFirst({
      where: { id: leaveId, organizationId },
      include: {
        member: {
          include: {
            user: { select: { id: true, name: true, email: true } },
            staffAssignments: { where: { isActive: true }, select: { cafeId: true } },
          },
        },
        cafe: { select: { id: true, name: true } },
      },
    });
    if (!leaveReq) throw new AppError('Leave request not found', 404);

    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_LEAVE',
      requestedCafeId: leaveReq.cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    if (!leaveReq.cafeId && !ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess) {
      const sharesBranch = leaveReq.member.staffAssignments.some((a) => ctx.accessibleBranchIds.includes(a.cafeId));
      if (!sharesBranch) {
        throw new AppError('You do not have permission to review leave for this staff member', 403, 'FORBIDDEN_BRANCH_ACCESS');
      }
    }

    if (leaveReq.status !== LeaveRequestStatus.PENDING) {
      throw new AppError(`Leave request has already been ${leaveReq.status.toLowerCase()}`, 400);
    }

    const nextStatus = input.approve ? LeaveRequestStatus.APPROVED : LeaveRequestStatus.REJECTED;
    const updated = await prisma.staffLeaveRequest.update({
      where: { id: leaveReq.id },
      data: {
        status: nextStatus,
        reviewedById: actorUserId,
        reviewedAt: new Date(),
        reviewerNotes: input.reviewerNotes ? sanitizePlain(input.reviewerNotes).trim() : null,
      },
      include: {
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        cafe: { select: { id: true, name: true } },
      },
    });

    const periodText = `${leaveReq.startDate.toISOString().slice(0, 10)} to ${leaveReq.endDate.toISOString().slice(0, 10)}`;

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: leaveReq.cafeId || undefined,
        action: input.approve ? 'WORKFORCE_LEAVE_APPROVED' : 'WORKFORCE_LEAVE_REJECTED',
        entityType: 'StaffLeaveRequest',
        entityId: leaveReq.id,
        description: `${nextStatus} ${leaveReq.leaveType} leave for ${leaveReq.member.user.name} (${periodText})`,
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: leaveReq.member.user.id,
        title: `Leave Request ${nextStatus}`,
        message: `Your ${leaveReq.leaveType} leave request (${periodText}) was ${nextStatus.toLowerCase()}.`,
        type: 'WORKFORCE_LEAVE',
      }),
      emailService.queueEmail(
        EmailTemplate.WORKFORCE_LEAVE_UPDATED,
        leaveReq.member.user.email,
        {
          recipientName: leaveReq.member.user.name,
          organizationName: ctx.organization.name,
          leaveType: leaveReq.leaveType,
          statusLabel: nextStatus,
          periodText,
          reviewerNotes: updated.reviewerNotes || undefined,
          leaveUrl: `${CLIENT_BASE}/staff/leave`,
        },
        leaveReq.member.user.id
      ),
    ]);

    return updated;
  }

  // =========================================================================
  // 3. SHIFT TEMPLATES & SCHEDULING (Timezone / DST / Overnight / Conflicts)
  // =========================================================================

  async listShiftTemplates(organizationId: string, actorUserId: string, cafeId?: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_SCHEDULES',
      requestedCafeId: cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const templates = await prisma.shiftTemplate.findMany({
      where: {
        organizationId,
        isActive: true,
        ...(cafeId
          ? { OR: [{ cafeId }, { cafeId: null }] }
          : { OR: [{ cafeId: null }, { cafeId: { in: ctx.accessibleBranchIds } }] }),
      },
      include: { cafe: { select: { id: true, name: true, branchCode: true } } },
      orderBy: [{ cafeId: 'asc' }, { name: 'asc' }],
    });

    return { templates, branches: ctx.accessibleBranches };
  }

  async createShiftTemplate(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId?: string | null;
      name: string;
      defaultJobTitle?: StaffJobTitle;
      startTimeLocal: string;
      endTimeLocal: string;
      defaultBreakMinutes?: number;
      requiredHeadcount?: number;
      notes?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: input.cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    const startHm = parseHmStrict(input.startTimeLocal);
    const endHm = parseHmStrict(input.endTimeLocal);
    if (startHm.totalMinutes === endHm.totalMinutes) {
      throw new AppError('Template start and end times cannot be identical', 400);
    }

    const template = await prisma.shiftTemplate.create({
      data: {
        organizationId,
        cafeId: input.cafeId || null,
        name: sanitizePlain(input.name).trim(),
        defaultJobTitle: input.defaultJobTitle ?? StaffJobTitle.BARISTA,
        startTimeLocal: input.startTimeLocal.trim(),
        endTimeLocal: input.endTimeLocal.trim(),
        crossesMidnight: endHm.totalMinutes < startHm.totalMinutes,
        defaultBreakMinutes: input.defaultBreakMinutes ?? 30,
        requiredHeadcount: input.requiredHeadcount ?? 1,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        createdById: actorUserId,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId || undefined,
      action: 'WORKFORCE_SHIFT_TEMPLATE_CREATED',
      entityType: 'ShiftTemplate',
      entityId: template.id,
      description: `Created shift template "${template.name}" (${template.startTimeLocal}–${template.endTimeLocal})`,
      ...reqMeta,
    });

    return template;
  }

  async deleteShiftTemplate(organizationId: string, templateId: string, actorUserId: string) {
    const existing = await prisma.shiftTemplate.findFirst({
      where: { id: templateId, organizationId },
    });
    if (!existing) throw new AppError('Shift template not found', 404);

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: existing.cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    return prisma.shiftTemplate.update({
      where: { id: existing.id },
      data: { isActive: false },
    });
  }

  private async evaluateShiftConflicts(params: {
    organizationId: string;
    cafeId: string;
    memberId: string;
    startAtUtc: Date;
    endAtUtc: Date;
    shiftDateLocal: string;
    timezone: string;
    excludeShiftId?: string;
    allowConflictOverride?: boolean;
    conflictOverrideNote?: string;
  }) {
    const warnings: string[] = [];

    // 1. Hard block: overlapping non-cancelled shift for the same member across ANY branch in org
    const overlap = await prisma.staffShift.findFirst({
      where: {
        organizationId: params.organizationId,
        memberId: params.memberId,
        status: { not: ShiftStatus.CANCELLED },
        ...(params.excludeShiftId ? { id: { not: params.excludeShiftId } } : {}),
        startAtUtc: { lt: params.endAtUtc },
        endAtUtc: { gt: params.startAtUtc },
      },
      include: {
        cafe: { select: { id: true, name: true } },
      },
    });

    if (overlap) {
      throw new AppError(
        `Double-booking blocked: Staff member already has an overlapping shift at "${overlap.cafe.name}" on ${overlap.shiftDateLocal} (${overlap.startAtUtc.toISOString()} – ${overlap.endAtUtc.toISOString()}).`,
        409,
        'SHIFT_OVERLAP'
      );
    }

    // 2. Approved leave conflict check (blocks unless manager explicitly overrides)
    const overlappingLeave = await prisma.staffLeaveRequest.findFirst({
      where: {
        organizationId: params.organizationId,
        memberId: params.memberId,
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: params.endAtUtc },
        endDate: { gte: params.startAtUtc },
      },
    });

    if (overlappingLeave) {
      const msg = `Staff member has APPROVED ${overlappingLeave.leaveType} leave overlapping ${params.shiftDateLocal}.`;
      if (!params.allowConflictOverride) {
        throw new AppError(msg, 409, 'SHIFT_LEAVE_CONFLICT');
      }
      warnings.push(`${msg} Overridden: ${params.conflictOverrideNote || 'Manager override'}`);
    }

    // 3. Advisory availability mismatch check
    const localStart = getLocalDateParts(params.startAtUtc, params.timezone);
    const localDayOfWeek = new Date(Date.UTC(localStart.year, localStart.month - 1, localStart.day)).getUTCDay();
    const startMins = localStart.hour * 60 + localStart.minute;

    const availabilitySlots = await prisma.staffAvailability.findMany({
      where: {
        organizationId: params.organizationId,
        memberId: params.memberId,
        dayOfWeek: localDayOfWeek,
        isAvailable: true,
        OR: [{ cafeId: null }, { cafeId: params.cafeId }],
      },
    });

    if (availabilitySlots.length > 0) {
      const fitsAny = availabilitySlots.some((slot) => {
        const s = parseHmStrict(slot.startTimeLocal).totalMinutes;
        const e = parseHmStrict(slot.endTimeLocal).totalMinutes;
        return startMins >= s && startMins < e;
      });
      if (!fitsAny) {
        warnings.push(`Shift start time falls outside staff member's preferred availability on weekday ${localDayOfWeek}.`);
      }
    } else {
      const unavailableSlots = await prisma.staffAvailability.findMany({
        where: {
          organizationId: params.organizationId,
          memberId: params.memberId,
          dayOfWeek: localDayOfWeek,
          isAvailable: false,
        },
      });
      if (unavailableSlots.length > 0) {
        warnings.push(`Staff member marked unavailable for weekday ${localDayOfWeek}.`);
      }
    }

    return warnings;
  }

  async listOrgShifts(
    organizationId: string,
    actorUserId: string,
    filters?: {
      cafeId?: string;
      memberId?: string;
      fromDate?: string;
      toDate?: string;
      status?: ShiftStatus;
    }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_SCHEDULES',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const shifts = await prisma.staffShift.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.memberId ? { memberId: filters.memberId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.fromDate || filters?.toDate
          ? {
              shiftDateLocal: {
                ...(filters.fromDate ? { gte: filters.fromDate } : {}),
                ...(filters.toDate ? { lte: filters.toDate } : {}),
              },
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true, avatarUrl: true } } } },
        template: { select: { id: true, name: true, requiredHeadcount: true } },
        breaks: true,
      },
      orderBy: [{ startAtUtc: 'asc' }],
    });

    // Compute staffing shortfalls by branch + shiftDateLocal + templateId
    const templates = await prisma.shiftTemplate.findMany({
      where: {
        organizationId,
        isActive: true,
        requiredHeadcount: { gt: 1 },
        OR: [{ cafeId: null }, { cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] } }],
      },
    });

    const staffingAlerts: Array<{
      cafeId: string;
      cafeName: string;
      shiftDateLocal: string;
      templateId: string;
      templateName: string;
      requiredHeadcount: number;
      scheduledHeadcount: number;
      shortfall: number;
    }> = [];

    if (templates.length > 0 && shifts.length > 0) {
      const datesInScope = Array.from(new Set(shifts.map((s) => s.shiftDateLocal)));
      for (const dateStr of datesInScope) {
        for (const branch of ctx.accessibleBranches.filter((b) => branchScopeIds.includes(b.id))) {
          for (const tmpl of templates) {
            if (tmpl.cafeId && tmpl.cafeId !== branch.id) continue;
            const matchingCount = shifts.filter(
              (s) =>
                s.cafeId === branch.id &&
                s.shiftDateLocal === dateStr &&
                s.templateId === tmpl.id &&
                s.status !== ShiftStatus.CANCELLED
            ).length;
            if (matchingCount > 0 && matchingCount < tmpl.requiredHeadcount) {
              staffingAlerts.push({
                cafeId: branch.id,
                cafeName: branch.name,
                shiftDateLocal: dateStr,
                templateId: tmpl.id,
                templateName: tmpl.name,
                requiredHeadcount: tmpl.requiredHeadcount,
                scheduledHeadcount: matchingCount,
                shortfall: tmpl.requiredHeadcount - matchingCount,
              });
            }
          }
        }
      }
    }

    return {
      shifts,
      staffingAlerts,
      branches: ctx.accessibleBranches,
      canManageSchedules: ctx.permissions.has('MANAGE_SCHEDULES'),
      canPublishSchedules: ctx.permissions.has('PUBLISH_SCHEDULES'),
    };
  }

  async createShift(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      memberId: string;
      templateId?: string | null;
      jobTitle?: StaffJobTitle;
      shiftDateLocal: string;
      startTimeLocal: string;
      endTimeLocal: string;
      scheduledBreakMins?: number;
      notes?: string;
      publishImmediately?: boolean;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
      breaks?: Array<{ label: string; durationMinutes: number; isPaid?: boolean }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (input.publishImmediately && !ctx.permissions.has('PUBLISH_SCHEDULES')) {
      throw new AppError('Insufficient permission to publish shifts immediately', 403, 'FORBIDDEN_PUBLISH_SHIFT');
    }

    const member = await prisma.organizationMember.findFirst({
      where: { id: input.memberId, organizationId, status: OrganizationMemberStatus.ACTIVE },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!member) throw new AppError('Active organization member not found', 404, 'MEMBER_NOT_FOUND');

    const branch = ctx.accessibleBranches.find((b) => b.id === input.cafeId);
    if (!branch) throw new AppError('Branch not found', 404);

    const branchTz = branch.timezone || ctx.organization.defaultTimezone || 'Asia/Manila';
    const win = computeShiftUtcWindow(input.shiftDateLocal, input.startTimeLocal, input.endTimeLocal, branchTz);

    const warnings = await this.evaluateShiftConflicts({
      organizationId,
      cafeId: input.cafeId,
      memberId: member.id,
      startAtUtc: win.startAtUtc,
      endAtUtc: win.endAtUtc,
      shiftDateLocal: win.shiftDateLocal,
      timezone: branchTz,
      allowConflictOverride: input.allowConflictOverride,
      conflictOverrideNote: input.conflictOverrideNote,
    });

    const initialStatus = input.publishImmediately ? ShiftStatus.PUBLISHED : ShiftStatus.DRAFT;

    const created = await prisma.staffShift.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        memberId: member.id,
        templateId: input.templateId || null,
        jobTitle: input.jobTitle ?? StaffJobTitle.BARISTA,
        status: initialStatus,
        shiftDateLocal: win.shiftDateLocal,
        startAtUtc: win.startAtUtc,
        endAtUtc: win.endAtUtc,
        timezone: win.timezone,
        scheduledBreakMins: input.scheduledBreakMins ?? 30,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        publishedAt: input.publishImmediately ? new Date() : null,
        publishedById: input.publishImmediately ? actorUserId : null,
        conflictOverrideNote: input.allowConflictOverride
          ? sanitizePlain(input.conflictOverrideNote || 'Manager approved conflict override').trim()
          : null,
        createdById: actorUserId,
        ...(input.breaks && input.breaks.length > 0
          ? {
              breaks: {
                create: input.breaks.map((b) => ({
                  label: sanitizePlain(b.label).trim(),
                  durationMinutes: b.durationMinutes,
                  isPaid: Boolean(b.isPaid),
                })),
              },
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        breaks: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: input.publishImmediately ? 'WORKFORCE_SHIFT_PUBLISHED' : 'WORKFORCE_SHIFT_CREATED',
      entityType: 'StaffShift',
      entityId: created.id,
      description: `Scheduled ${member.user.name} at ${branch.name} on ${win.shiftDateLocal} (${input.startTimeLocal}–${input.endTimeLocal} ${win.timezone})`,
      details: { status: created.status, warnings },
      ...reqMeta,
    });

    if (initialStatus === ShiftStatus.PUBLISHED) {
      await Promise.allSettled([
        notificationService.createNotification({
          userId: member.user.id,
          title: `New Shift Published: ${branch.name}`,
          message: `You are scheduled at ${branch.name} on ${win.shiftDateLocal} (${input.startTimeLocal}–${input.endTimeLocal}).`,
          type: 'WORKFORCE_SHIFT',
        }),
        emailService.queueEmail(
          EmailTemplate.WORKFORCE_SHIFT_PUBLISHED,
          member.user.email,
          {
            recipientName: member.user.name,
            cafeName: branch.name,
            shiftDateText: win.shiftDateLocal,
            timeWindowText: `${input.startTimeLocal}–${input.endTimeLocal} (${win.timezone})`,
            jobTitleLabel: created.jobTitle.replace(/_/g, ' '),
            scheduleUrl: `${CLIENT_BASE}/staff/schedule`,
          },
          member.user.id
        ),
      ]);
    }

    return { shift: created, warnings };
  }

  async updateShift(
    organizationId: string,
    shiftId: string,
    actorUserId: string,
    input: {
      memberId?: string;
      jobTitle?: StaffJobTitle;
      shiftDateLocal?: string;
      startTimeLocal?: string;
      endTimeLocal?: string;
      scheduledBreakMins?: number;
      notes?: string | null;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const existing = await prisma.staffShift.findFirst({
      where: { id: shiftId, organizationId },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!existing) throw new AppError('Shift not found', 404);
    if (existing.status === ShiftStatus.COMPLETED || existing.status === ShiftStatus.CANCELLED) {
      throw new AppError(`Cannot modify shift in status ${existing.status}`, 400);
    }

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    const nextMemberId = input.memberId ?? existing.memberId;
    const tz = existing.cafe.timezone || existing.timezone || 'Asia/Manila';

    let nextShiftDateLocal = input.shiftDateLocal ?? existing.shiftDateLocal;
    let nextStartUtc = existing.startAtUtc;
    let nextEndUtc = existing.endAtUtc;

    if (input.shiftDateLocal || input.startTimeLocal || input.endTimeLocal) {
      const sParts = getLocalDateParts(existing.startAtUtc, tz);
      const eParts = getLocalDateParts(existing.endAtUtc, tz);
      const startHmStr =
        input.startTimeLocal ?? `${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}`;
      const endHmStr =
        input.endTimeLocal ?? `${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')}`;
      const win = computeShiftUtcWindow(nextShiftDateLocal, startHmStr, endHmStr, tz);
      nextShiftDateLocal = win.shiftDateLocal;
      nextStartUtc = win.startAtUtc;
      nextEndUtc = win.endAtUtc;
    }

    const warnings = await this.evaluateShiftConflicts({
      organizationId,
      cafeId: existing.cafeId,
      memberId: nextMemberId,
      startAtUtc: nextStartUtc,
      endAtUtc: nextEndUtc,
      shiftDateLocal: nextShiftDateLocal,
      timezone: tz,
      excludeShiftId: existing.id,
      allowConflictOverride: input.allowConflictOverride,
      conflictOverrideNote: input.conflictOverrideNote,
    });

    const updated = await prisma.staffShift.update({
      where: { id: existing.id },
      data: {
        memberId: nextMemberId,
        jobTitle: input.jobTitle ?? existing.jobTitle,
        shiftDateLocal: nextShiftDateLocal,
        startAtUtc: nextStartUtc,
        endAtUtc: nextEndUtc,
        ...(input.scheduledBreakMins !== undefined ? { scheduledBreakMins: input.scheduledBreakMins } : {}),
        ...(input.notes !== undefined ? { notes: input.notes ? sanitizePlain(input.notes).trim() : null } : {}),
        ...(input.allowConflictOverride
          ? { conflictOverrideNote: sanitizePlain(input.conflictOverrideNote || 'Manager override').trim() }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        breaks: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'WORKFORCE_SHIFT_UPDATED',
      entityType: 'StaffShift',
      entityId: updated.id,
      description: `Updated shift for ${updated.member.user.name} on ${updated.shiftDateLocal}`,
      ...reqMeta,
    });

    if (updated.status === ShiftStatus.PUBLISHED || updated.status === ShiftStatus.IN_PROGRESS) {
      const sParts = getLocalDateParts(updated.startAtUtc, tz);
      const eParts = getLocalDateParts(updated.endAtUtc, tz);
      const timeWindowText = `${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}–${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')} (${tz})`;

      await Promise.allSettled([
        notificationService.createNotification({
          userId: updated.member.user.id,
          title: `Shift Updated: ${updated.cafe.name}`,
          message: `Your shift on ${updated.shiftDateLocal} (${timeWindowText}) was updated.`,
          type: 'WORKFORCE_SHIFT',
        }),
        emailService.queueEmail(
          EmailTemplate.WORKFORCE_SHIFT_UPDATED,
          updated.member.user.email,
          {
            recipientName: updated.member.user.name,
            cafeName: updated.cafe.name,
            actionLabel: 'Updated',
            shiftDateText: updated.shiftDateLocal,
            timeWindowText,
            reason: updated.notes || undefined,
            scheduleUrl: `${CLIENT_BASE}/staff/schedule`,
          },
          updated.member.user.id
        ),
      ]);
    }

    return { shift: updated, warnings };
  }

  async publishShifts(
    organizationId: string,
    actorUserId: string,
    input: { shiftIds?: string[]; cafeId?: string; fromDate?: string; toDate?: string },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'PUBLISH_SCHEDULES',
      requestedCafeId: input.cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    const where: Prisma.StaffShiftWhereInput = {
      organizationId,
      status: ShiftStatus.DRAFT,
      cafeId: { in: input.cafeId ? [input.cafeId] : ctx.accessibleBranchIds },
      ...(input.shiftIds && input.shiftIds.length > 0 ? { id: { in: input.shiftIds } } : {}),
      ...(input.fromDate || input.toDate
        ? {
            shiftDateLocal: {
              ...(input.fromDate ? { gte: input.fromDate } : {}),
              ...(input.toDate ? { lte: input.toDate } : {}),
            },
          }
        : {}),
    };

    const drafts = await prisma.staffShift.findMany({
      where,
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });

    if (drafts.length === 0) {
      return { publishedCount: 0, shifts: [] };
    }

    const now = new Date();
    await prisma.staffShift.updateMany({
      where: { id: { in: drafts.map((d) => d.id) }, organizationId, status: ShiftStatus.DRAFT },
      data: {
        status: ShiftStatus.PUBLISHED,
        publishedAt: now,
        publishedById: actorUserId,
      },
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: input.cafeId || undefined,
        action: 'WORKFORCE_SHIFTS_PUBLISHED',
        entityType: 'StaffShift',
        description: `Published ${drafts.length} draft shift(s)`,
        details: { shiftIds: drafts.map((d) => d.id) },
        ...reqMeta,
      }),
      ...drafts.flatMap((d) => {
        const tz = d.cafe.timezone || d.timezone || 'Asia/Manila';
        const sParts = getLocalDateParts(d.startAtUtc, tz);
        const eParts = getLocalDateParts(d.endAtUtc, tz);
        const timeWindowText = `${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}–${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')} (${tz})`;
        return [
          notificationService.createNotification({
            userId: d.member.user.id,
            title: `Shift Published: ${d.cafe.name}`,
            message: `You are scheduled on ${d.shiftDateLocal} (${timeWindowText}).`,
            type: 'WORKFORCE_SHIFT',
          }),
          emailService.queueEmail(
            EmailTemplate.WORKFORCE_SHIFT_PUBLISHED,
            d.member.user.email,
            {
              recipientName: d.member.user.name,
              cafeName: d.cafe.name,
              shiftDateText: d.shiftDateLocal,
              timeWindowText,
              jobTitleLabel: d.jobTitle.replace(/_/g, ' '),
              scheduleUrl: `${CLIENT_BASE}/staff/schedule`,
            },
            d.member.user.id
          ),
        ];
      }),
    ]);

    return { publishedCount: drafts.length, shiftIds: drafts.map((d) => d.id) };
  }

  async cancelShift(
    organizationId: string,
    shiftId: string,
    actorUserId: string,
    reason?: string,
    reqMeta: RequestMeta = {}
  ) {
    const existing = await prisma.staffShift.findFirst({
      where: { id: shiftId, organizationId },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!existing) throw new AppError('Shift not found', 404);
    if (existing.status === ShiftStatus.COMPLETED || existing.status === ShiftStatus.CANCELLED) {
      throw new AppError(`Cannot cancel shift in status ${existing.status}`, 400);
    }

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    const cleanReason = reason ? sanitizePlain(reason).trim() : null;
    const updated = await prisma.staffShift.update({
      where: { id: existing.id },
      data: { status: ShiftStatus.CANCELLED, cancelledReason: cleanReason },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'WORKFORCE_SHIFT_CANCELLED',
      entityType: 'StaffShift',
      entityId: existing.id,
      description: `Cancelled shift for ${existing.member.user.name} on ${existing.shiftDateLocal}`,
      details: { reason: cleanReason },
      ...reqMeta,
    });

    if (existing.status === ShiftStatus.PUBLISHED) {
      const tz = existing.cafe.timezone || existing.timezone;
      const sParts = getLocalDateParts(existing.startAtUtc, tz);
      const eParts = getLocalDateParts(existing.endAtUtc, tz);
      const timeWindowText = `${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}–${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')} (${tz})`;
      await Promise.allSettled([
        notificationService.createNotification({
          userId: existing.member.user.id,
          title: `Shift Cancelled: ${existing.cafe.name}`,
          message: `Your shift on ${existing.shiftDateLocal} (${timeWindowText}) was cancelled.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
          type: 'WORKFORCE_SHIFT',
        }),
        emailService.queueEmail(
          EmailTemplate.WORKFORCE_SHIFT_UPDATED,
          existing.member.user.email,
          {
            recipientName: existing.member.user.name,
            cafeName: existing.cafe.name,
            actionLabel: 'Cancelled',
            shiftDateText: existing.shiftDateLocal,
            timeWindowText,
            reason: cleanReason || undefined,
            scheduleUrl: `${CLIENT_BASE}/staff/schedule`,
          },
          existing.member.user.id
        ),
      ]);
    }

    return updated;
  }

  async createRecurringShifts(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      memberIds: string[];
      templateId?: string | null;
      jobTitle?: StaffJobTitle;
      startDate: string;
      endDate: string;
      daysOfWeek: number[];
      startTimeLocal: string;
      endTimeLocal: string;
      scheduledBreakMins?: number;
      notes?: string;
      publishImmediately?: boolean;
      allowConflictOverride?: boolean;
      conflictOverrideNote?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const startCal = parseYmdStrict(input.startDate);
    const endCal = parseYmdStrict(input.endDate);
    const startKey = formatLocalYmd(startCal.year, startCal.month, startCal.day);
    const endKey = formatLocalYmd(endCal.year, endCal.month, endCal.day);
    if (endKey < startKey) {
      throw new AppError('endDate cannot be before startDate', 400);
    }

    const dates: string[] = [];
    let cursor = startCal;
    for (let i = 0; i < 90; i++) {
      const ymd = formatLocalYmd(cursor.year, cursor.month, cursor.day);
      if (ymd > endKey) break;
      const dow = new Date(Date.UTC(cursor.year, cursor.month - 1, cursor.day)).getUTCDay();
      if (input.daysOfWeek.includes(dow)) {
        dates.push(ymd);
      }
      cursor = addCalendarDays(cursor.year, cursor.month, cursor.day, 1);
    }

    const createdShifts: any[] = [];
    const skipped: Array<{ memberId: string; shiftDateLocal: string; reason: string }> = [];
    const warnings: string[] = [];

    for (const shiftDateLocal of dates) {
      for (const memberId of input.memberIds) {
        try {
          const res = await this.createShift(
            organizationId,
            actorUserId,
            {
              cafeId: input.cafeId,
              memberId,
              templateId: input.templateId,
              jobTitle: input.jobTitle,
              shiftDateLocal,
              startTimeLocal: input.startTimeLocal,
              endTimeLocal: input.endTimeLocal,
              scheduledBreakMins: input.scheduledBreakMins,
              notes: input.notes,
              publishImmediately: input.publishImmediately,
              allowConflictOverride: input.allowConflictOverride,
              conflictOverrideNote: input.conflictOverrideNote,
            },
            reqMeta
          );
          createdShifts.push(res.shift);
          if (res.warnings.length > 0) warnings.push(...res.warnings);
        } catch (err: any) {
          skipped.push({
            memberId,
            shiftDateLocal,
            reason: err?.message || 'Skipped due to conflict or validation error',
          });
        }
      }
    }

    return {
      createdCount: createdShifts.length,
      skippedCount: skipped.length,
      shifts: createdShifts,
      skipped,
      warnings: Array.from(new Set(warnings)),
    };
  }

  async duplicateSchedule(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      sourceFromDate: string;
      sourceToDate: string;
      targetFromDate: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SCHEDULES',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const srcStart = parseYmdStrict(input.sourceFromDate);
    const srcEnd = parseYmdStrict(input.sourceToDate);
    const tgtStart = parseYmdStrict(input.targetFromDate);

    const srcStartUtc = Date.UTC(srcStart.year, srcStart.month - 1, srcStart.day);
    const srcEndUtc = Date.UTC(srcEnd.year, srcEnd.month - 1, srcEnd.day);
    if (srcEndUtc < srcStartUtc) {
      throw new AppError('sourceToDate cannot be before sourceFromDate', 400);
    }

    const dayDiff = Math.round(
      (Date.UTC(tgtStart.year, tgtStart.month - 1, tgtStart.day) - srcStartUtc) / (24 * 60 * 60 * 1000)
    );

    const sourceShifts = await prisma.staffShift.findMany({
      where: {
        organizationId,
        cafeId: input.cafeId,
        status: { not: ShiftStatus.CANCELLED },
        shiftDateLocal: {
          gte: formatLocalYmd(srcStart.year, srcStart.month, srcStart.day),
          lte: formatLocalYmd(srcEnd.year, srcEnd.month, srcEnd.day),
        },
      },
      include: { cafe: { select: { timezone: true } } },
      orderBy: { startAtUtc: 'asc' },
    });

    const createdShifts: any[] = [];
    const skipped: Array<{ shiftId: string; shiftDateLocal: string; reason: string }> = [];

    for (const s of sourceShifts) {
      const tz = s.cafe.timezone || s.timezone || ctx.organization.defaultTimezone || 'Asia/Manila';
      const origCal = parseYmdStrict(s.shiftDateLocal);
      const targetCal = addCalendarDays(origCal.year, origCal.month, origCal.day, dayDiff);
      const targetDateLocal = formatLocalYmd(targetCal.year, targetCal.month, targetCal.day);

      const sParts = getLocalDateParts(s.startAtUtc, tz);
      const eParts = getLocalDateParts(s.endAtUtc, tz);
      const startTimeLocal = `${String(sParts.hour).padStart(2, '0')}:${String(sParts.minute).padStart(2, '0')}`;
      const endTimeLocal = `${String(eParts.hour).padStart(2, '0')}:${String(eParts.minute).padStart(2, '0')}`;

      try {
        const res = await this.createShift(
          organizationId,
          actorUserId,
          {
            cafeId: s.cafeId,
            memberId: s.memberId,
            templateId: s.templateId,
            jobTitle: s.jobTitle,
            shiftDateLocal: targetDateLocal,
            startTimeLocal,
            endTimeLocal,
            scheduledBreakMins: s.scheduledBreakMins,
            notes: s.notes || undefined,
            publishImmediately: false,
          },
          reqMeta
        );
        createdShifts.push(res.shift);
      } catch (err: any) {
        skipped.push({
          shiftId: s.id,
          shiftDateLocal: targetDateLocal,
          reason: err?.message || 'Conflict while duplicating shift',
        });
      }
    }

    return {
      createdCount: createdShifts.length,
      skippedCount: skipped.length,
      shifts: createdShifts,
      skipped,
    };
  }

  /**
   * Staff view: STRICTLY hides DRAFT shifts! Only returns PUBLISHED, IN_PROGRESS, or COMPLETED shifts.
   */
  async listMySchedule(
    actorUserId: string,
    organizationId?: string,
    filters?: { cafeId?: string; fromDate?: string; toDate?: string }
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    if (filters?.cafeId && !ws.accessibleBranchIds.includes(filters.cafeId)) {
      throw new AppError('Branch not accessible', 403);
    }

    const shifts = await prisma.staffShift.findMany({
      where: {
        organizationId: ws.organization.id,
        memberId: ws.member.id,
        status: { in: [ShiftStatus.PUBLISHED, ShiftStatus.IN_PROGRESS, ShiftStatus.COMPLETED] },
        ...(filters?.cafeId ? { cafeId: filters.cafeId } : {}),
        ...(filters?.fromDate || filters?.toDate
          ? {
              shiftDateLocal: {
                ...(filters.fromDate ? { gte: filters.fromDate } : {}),
                ...(filters.toDate ? { lte: filters.toDate } : {}),
              },
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true, city: true, timezone: true } },
        breaks: true,
        swapRequests: {
          where: { status: { in: [ShiftSwapStatus.PENDING_PEER, ShiftSwapStatus.PENDING_MANAGER] } },
          select: { id: true, status: true, toMemberId: true },
        },
      },
      orderBy: { startAtUtc: 'asc' },
    });

    // Peers in accessible branches for shift swap selection
    const peers = await prisma.staffBranchAssignment.findMany({
      where: {
        organizationId: ws.organization.id,
        isActive: true,
        memberId: { not: ws.member.id },
        cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] },
      },
      include: {
        member: { include: { user: { select: { id: true, name: true, email: true } } } },
        cafe: { select: { id: true, name: true } },
      },
    });

    return {
      shifts,
      peers,
      branches: ws.accessibleBranches,
      organizationId: ws.organization.id,
    };
  }

  // =========================================================================
  // 4. TWO-STEP SHIFT SWAP WORKFLOW (Peer -> Manager)
  // =========================================================================

  async listMyShiftSwaps(actorUserId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const [swaps, peers] = await Promise.all([
      prisma.shiftSwapRequest.findMany({
        where: {
          organizationId: ws.organization.id,
          OR: [{ fromMemberId: ws.member.id }, { toMemberId: ws.member.id }],
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: true,
          fromMember: { include: { user: { select: { id: true, name: true, email: true } } } },
          toMember: { include: { user: { select: { id: true, name: true, email: true } } } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.staffBranchAssignment.findMany({
        where: {
          organizationId: ws.organization.id,
          isActive: true,
          memberId: { not: ws.member.id },
          cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] },
        },
        include: {
          member: { include: { user: { select: { id: true, name: true, email: true } } } },
          cafe: { select: { id: true, name: true } },
        },
      }),
    ]);

    return { swaps, peers, myMemberId: ws.member.id, organizationId: ws.organization.id };
  }

  async createMyShiftSwap(
    actorUserId: string,
    organizationId: string | undefined,
    input: { shiftId: string; toMemberId: string; reason?: string }
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);

    const shift = await prisma.staffShift.findFirst({
      where: { id: input.shiftId, organizationId: ws.organization.id, memberId: ws.member.id },
      include: { cafe: { select: { id: true, name: true, timezone: true } } },
    });
    if (!shift) throw new AppError('Shift not found in your schedule', 404);
    if (shift.status !== ShiftStatus.PUBLISHED) {
      throw new AppError('Only published upcoming shifts can be swapped', 400);
    }
    if (input.toMemberId === ws.member.id) {
      throw new AppError('You cannot swap a shift with yourself', 400);
    }

    // Target peer must belong to the same organization AND have access/assignment at the shift's branch
    const targetMember = await prisma.organizationMember.findFirst({
      where: {
        id: input.toMemberId,
        organizationId: ws.organization.id,
        status: OrganizationMemberStatus.ACTIVE,
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
        branchAccess: { where: { cafeId: shift.cafeId } },
        staffAssignments: { where: { cafeId: shift.cafeId, isActive: true } },
      },
    });
    if (!targetMember) {
      throw new AppError('Target coworker is not an active member of this organization', 404, 'SWAP_TARGET_NOT_IN_ORG');
    }

    const canWorkBranch =
      targetMember.allBranchesAccess ||
      targetMember.branchAccess.length > 0 ||
      targetMember.staffAssignments.length > 0;
    if (!canWorkBranch) {
      throw new AppError(`Target coworker is not assigned to ${shift.cafe.name}`, 403, 'SWAP_TARGET_NOT_AT_BRANCH');
    }

    // Check overlap or approved leave for target peer
    const targetOverlap = await prisma.staffShift.findFirst({
      where: {
        organizationId: ws.organization.id,
        memberId: targetMember.id,
        status: { not: ShiftStatus.CANCELLED },
        startAtUtc: { lt: shift.endAtUtc },
        endAtUtc: { gt: shift.startAtUtc },
      },
    });
    if (targetOverlap) {
      throw new AppError('Target coworker already has an overlapping shift during this window', 409, 'SWAP_TARGET_OVERLAP');
    }

    const targetLeave = await prisma.staffLeaveRequest.findFirst({
      where: {
        organizationId: ws.organization.id,
        memberId: targetMember.id,
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: shift.endAtUtc },
        endDate: { gte: shift.startAtUtc },
      },
    });
    if (targetLeave) {
      throw new AppError('Target coworker has approved leave overlapping this shift', 409, 'SWAP_TARGET_LEAVE_CONFLICT');
    }

    const existingOpenSwap = await prisma.shiftSwapRequest.findFirst({
      where: {
        shiftId: shift.id,
        toMemberId: targetMember.id,
        status: { in: [ShiftSwapStatus.PENDING_PEER, ShiftSwapStatus.PENDING_MANAGER] },
      },
    });
    if (existingOpenSwap) {
      throw new AppError('A swap request for this shift with the selected coworker is already pending', 409);
    }

    const created = await prisma.shiftSwapRequest.create({
      data: {
        organizationId: ws.organization.id,
        cafeId: shift.cafeId,
        shiftId: shift.id,
        fromMemberId: ws.member.id,
        toMemberId: targetMember.id,
        status: ShiftSwapStatus.PENDING_PEER,
        reason: input.reason ? sanitizePlain(input.reason).trim() : null,
        requestedById: actorUserId,
      },
      include: {
        cafe: { select: { id: true, name: true } },
        shift: true,
        fromMember: { include: { user: { select: { id: true, name: true } } } },
        toMember: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });

    await Promise.allSettled([
      notificationService.createNotification({
        userId: targetMember.user.id,
        title: `Shift Swap Request at ${shift.cafe.name}`,
        message: `${ws.actor.name} requested to swap their shift on ${shift.shiftDateLocal} with you.`,
        type: 'WORKFORCE_SWAP',
      }),
      emailService.queueEmail(
        EmailTemplate.WORKFORCE_SWAP_UPDATED,
        targetMember.user.email,
        {
          recipientName: targetMember.user.name,
          cafeName: shift.cafe.name,
          statusLabel: 'Pending Your Acceptance',
          shiftSummary: `${shift.shiftDateLocal} (${shift.jobTitle})`,
          actorName: ws.actor.name,
          note: created.reason || undefined,
          swapsUrl: `${CLIENT_BASE}/staff/swaps`,
        },
        targetMember.user.id
      ),
    ]);

    return created;
  }

  async respondPeerShiftSwap(
    actorUserId: string,
    swapId: string,
    accept: boolean,
    note?: string,
    organizationId?: string
  ) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const swap = await prisma.shiftSwapRequest.findFirst({
      where: { id: swapId, organizationId: ws.organization.id },
      include: {
        cafe: { select: { id: true, name: true } },
        shift: true,
        fromMember: { include: { user: { select: { id: true, name: true, email: true } } } },
        toMember: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!swap) throw new AppError('Shift swap request not found', 404);
    if (swap.toMemberId !== ws.member.id) {
      throw new AppError('Only the target coworker can respond to this peer swap request', 403);
    }
    if (swap.status !== ShiftSwapStatus.PENDING_PEER) {
      throw new AppError(`Cannot respond to swap in status ${swap.status}`, 400);
    }

    if (accept) {
      const overlap = await prisma.staffShift.findFirst({
        where: {
          organizationId: ws.organization.id,
          memberId: ws.member.id,
          status: { not: ShiftStatus.CANCELLED },
          startAtUtc: { lt: swap.shift.endAtUtc },
          endAtUtc: { gt: swap.shift.startAtUtc },
        },
      });
      if (overlap) {
        throw new AppError('You now have an overlapping shift during this window and cannot accept', 409, 'SWAP_TARGET_OVERLAP');
      }
    }

    const nextStatus = accept ? ShiftSwapStatus.PENDING_MANAGER : ShiftSwapStatus.REJECTED;
    const updated = await prisma.shiftSwapRequest.update({
      where: { id: swap.id },
      data: {
        status: nextStatus,
        peerRespondedById: actorUserId,
        peerRespondedAt: new Date(),
        peerNote: note ? sanitizePlain(note).trim() : null,
      },
    });

    await Promise.allSettled([
      notificationService.createNotification({
        userId: swap.fromMember.user.id,
        title: `Shift Swap ${accept ? 'Accepted by Coworker' : 'Declined by Coworker'}`,
        message: accept
          ? `${ws.actor.name} accepted your shift swap on ${swap.shift.shiftDateLocal}. Awaiting manager approval.`
          : `${ws.actor.name} declined your shift swap on ${swap.shift.shiftDateLocal}.`,
        type: 'WORKFORCE_SWAP',
      }),
      ...(accept
        ? [
            organizationService.notifyOrganizationManagers(
              ws.organization.id,
              `Shift Swap Awaiting Approval: ${swap.cafe.name}`,
              `${swap.fromMember.user.name} -> ${swap.toMember.user.name} (${swap.shift.shiftDateLocal}) needs manager review.`,
              'WORKFORCE_SWAP',
              actorUserId
            ),
          ]
        : []),
    ]);

    return updated;
  }

  async cancelMyShiftSwap(actorUserId: string, swapId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const swap = await prisma.shiftSwapRequest.findFirst({
      where: { id: swapId, organizationId: ws.organization.id, fromMemberId: ws.member.id },
    });
    if (!swap) throw new AppError('Shift swap request not found', 404);
    if (swap.status !== ShiftSwapStatus.PENDING_PEER && swap.status !== ShiftSwapStatus.PENDING_MANAGER) {
      throw new AppError(`Cannot cancel swap in status ${swap.status}`, 400);
    }

    return prisma.shiftSwapRequest.update({
      where: { id: swap.id },
      data: { status: ShiftSwapStatus.CANCELLED },
    });
  }

  async listOrgShiftSwaps(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: ShiftSwapStatus }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_SCHEDULES',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;
    const swaps = await prisma.shiftSwapRequest.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        shift: true,
        fromMember: { include: { user: { select: { id: true, name: true, email: true } } } },
        toMember: { include: { user: { select: { id: true, name: true, email: true } } } },
        managerReviewedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });

    return {
      swaps,
      canApproveSwaps: ctx.permissions.has('APPROVE_SHIFT_SWAPS'),
      branches: ctx.accessibleBranches,
    };
  }

  async reviewShiftSwapManager(
    organizationId: string,
    swapId: string,
    actorUserId: string,
    approve: boolean,
    managerNote?: string,
    reqMeta: RequestMeta = {}
  ) {
    const swap = await prisma.shiftSwapRequest.findFirst({
      where: { id: swapId, organizationId },
      include: {
        cafe: { select: { id: true, name: true } },
        shift: true,
        fromMember: { include: { user: { select: { id: true, name: true, email: true } } } },
        toMember: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    if (!swap) throw new AppError('Shift swap request not found', 404);

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_SHIFT_SWAPS',
      requestedCafeId: swap.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (swap.status !== ShiftSwapStatus.PENDING_MANAGER) {
      throw new AppError(
        `Shift swap must be in PENDING_MANAGER status before manager review (current: ${swap.status})`,
        400,
        'INVALID_SWAP_STATE'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (approve) {
        if (swap.shift.status !== ShiftStatus.PUBLISHED) {
          throw new AppError('Shift is no longer in PUBLISHED status', 400);
        }

        const overlap = await tx.staffShift.findFirst({
          where: {
            organizationId,
            memberId: swap.toMemberId,
            id: { not: swap.shiftId },
            status: { not: ShiftStatus.CANCELLED },
            startAtUtc: { lt: swap.shift.endAtUtc },
            endAtUtc: { gt: swap.shift.startAtUtc },
          },
        });
        if (overlap) {
          throw new AppError('Target coworker now has an overlapping shift; cannot approve swap', 409, 'SWAP_TARGET_OVERLAP');
        }

        const leaveConflict = await tx.staffLeaveRequest.findFirst({
          where: {
            organizationId,
            memberId: swap.toMemberId,
            status: LeaveRequestStatus.APPROVED,
            startDate: { lte: swap.shift.endAtUtc },
            endDate: { gte: swap.shift.startAtUtc },
          },
        });
        if (leaveConflict) {
          throw new AppError('Target coworker has approved leave during this shift', 409, 'SWAP_TARGET_LEAVE_CONFLICT');
        }

        await tx.staffShift.update({
          where: { id: swap.shiftId },
          data: { memberId: swap.toMemberId },
        });

        await tx.shiftSwapRequest.updateMany({
          where: {
            shiftId: swap.shiftId,
            id: { not: swap.id },
            status: { in: [ShiftSwapStatus.PENDING_PEER, ShiftSwapStatus.PENDING_MANAGER] },
          },
          data: {
            status: ShiftSwapStatus.REJECTED,
            managerNote: 'Auto-closed because another swap for this shift was approved',
            managerReviewedById: actorUserId,
            managerReviewedAt: new Date(),
          },
        });
      }

      return tx.shiftSwapRequest.update({
        where: { id: swap.id },
        data: {
          status: approve ? ShiftSwapStatus.APPROVED : ShiftSwapStatus.REJECTED,
          managerReviewedById: actorUserId,
          managerReviewedAt: new Date(),
          managerNote: managerNote ? sanitizePlain(managerNote).trim() : null,
        },
      });
    });

    const statusLabel = approve ? 'APPROVED' : 'REJECTED';
    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: swap.cafeId,
        action: approve ? 'WORKFORCE_SWAP_APPROVED' : 'WORKFORCE_SWAP_REJECTED',
        entityType: 'ShiftSwapRequest',
        entityId: swap.id,
        description: `${statusLabel} shift swap on ${swap.shift.shiftDateLocal} (${swap.fromMember.user.name} -> ${swap.toMember.user.name})`,
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: swap.fromMember.user.id,
        title: `Shift Swap ${statusLabel}`,
        message: `Your swap request with ${swap.toMember.user.name} on ${swap.shift.shiftDateLocal} was ${statusLabel.toLowerCase()}.`,
        type: 'WORKFORCE_SWAP',
      }),
      notificationService.createNotification({
        userId: swap.toMember.user.id,
        title: `Shift Swap ${statusLabel}`,
        message: `The shift swap with ${swap.fromMember.user.name} on ${swap.shift.shiftDateLocal} was ${statusLabel.toLowerCase()}.`,
        type: 'WORKFORCE_SWAP',
      }),
      emailService.queueEmail(
        EmailTemplate.WORKFORCE_SWAP_UPDATED,
        swap.fromMember.user.email,
        {
          recipientName: swap.fromMember.user.name,
          cafeName: swap.cafe.name,
          statusLabel,
          shiftSummary: `${swap.shift.shiftDateLocal} (${swap.shift.jobTitle})`,
          actorName: 'Branch Management',
          note: updated.managerNote || undefined,
          swapsUrl: `${CLIENT_BASE}/staff/swaps`,
        },
        swap.fromMember.user.id
      ),
      emailService.queueEmail(
        EmailTemplate.WORKFORCE_SWAP_UPDATED,
        swap.toMember.user.email,
        {
          recipientName: swap.toMember.user.name,
          cafeName: swap.cafe.name,
          statusLabel,
          shiftSummary: `${swap.shift.shiftDateLocal} (${swap.shift.jobTitle})`,
          actorName: 'Branch Management',
          note: updated.managerNote || undefined,
          swapsUrl: `${CLIENT_BASE}/staff/swaps`,
        },
        swap.toMember.user.id
      ),
    ]);

    return updated;
  }
}

export const workforceService = new WorkforceService();
