import fs from 'fs';
import path from 'path';
import {
  AnnouncementScope,
  ChecklistStatus,
  ChecklistType,
  HandoverStatus,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  MaintenanceTaskStatus,
  OperationalTaskPriority,
  OperationalTaskStatus,
  OrganizationMemberStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { WORKFORCE_EVIDENCE_DIR } from '../config/upload.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { formatLocalYmd, getLocalDateParts } from '../utils/biDateUtils.js';
import { organizationAuthService } from './organizationAuthService.js';
import { organizationService, RequestMeta } from './organizationService.js';
import { notificationService } from './notificationService.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate } from './email/types.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';
const EVIDENCE_FILENAME_REGEX = /^wf-[0-9a-f-]+\.(jpg|jpeg|png|webp)$/i;

class BranchOperationsService {
  // =========================================================================
  // 1. CHECKLIST TEMPLATES & CHECKLIST EXECUTION
  // =========================================================================

  async listChecklistTemplates(organizationId: string, actorUserId: string, cafeId?: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const templates = await prisma.branchChecklistTemplate.findMany({
      where: {
        organizationId,
        isActive: true,
        ...(cafeId
          ? { OR: [{ cafeId }, { cafeId: null }] }
          : { OR: [{ cafeId: null }, { cafeId: { in: ctx.accessibleBranchIds } }] }),
      },
      include: {
        cafe: { select: { id: true, name: true } },
        items: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: [{ checklistType: 'asc' }, { title: 'asc' }],
    });

    return { templates, branches: ctx.accessibleBranches };
  }

  async createChecklistTemplate(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId?: string | null;
      title: string;
      description?: string;
      checklistType: ChecklistType;
      items: Array<{
        title: string;
        description?: string;
        requiresNote?: boolean;
        requiresPhoto?: boolean;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: input.cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    if (!input.items || input.items.length === 0) {
      throw new AppError('Checklist template must include at least one item', 400);
    }

    const template = await prisma.branchChecklistTemplate.create({
      data: {
        organizationId,
        cafeId: input.cafeId || null,
        title: sanitizePlain(input.title).trim(),
        description: input.description ? sanitizePlain(input.description).trim() : null,
        checklistType: input.checklistType,
        createdById: actorUserId,
        items: {
          create: input.items.map((item, idx) => ({
            title: sanitizePlain(item.title).trim(),
            description: item.description ? sanitizePlain(item.description).trim() : null,
            sortOrder: idx,
            requiresNote: Boolean(item.requiresNote),
            requiresPhoto: Boolean(item.requiresPhoto),
          })),
        },
      },
      include: { items: { orderBy: { sortOrder: 'asc' } } },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId || undefined,
      action: 'OPS_CHECKLIST_TEMPLATE_CREATED',
      entityType: 'BranchChecklistTemplate',
      entityId: template.id,
      description: `Created checklist template "${template.title}" (${template.checklistType})`,
      ...reqMeta,
    });

    return template;
  }

  async seedDefaultCafePresets(organizationId: string, actorUserId: string, cafeId?: string) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: cafeId || undefined,
      allowSuspendedOrgRead: false,
    });

    const presets = [
      {
        title: 'Standard Cafe Opening Checklist',
        checklistType: ChecklistType.OPENING,
        description: 'Essential espresso calibration, pastry case, and front-of-house readiness checks before opening.',
        items: [
          { title: 'Power on & preheat espresso machine and grinders', requiresNote: false, requiresPhoto: false },
          { title: 'Dial in house espresso shot & log extraction note', requiresNote: true, requiresPhoto: false },
          { title: 'Verify fridge & milk chiller temperatures (1°C–4°C)', requiresNote: true, requiresPhoto: false },
          { title: 'Inspect pastry display & POS cash drawer readiness', requiresNote: false, requiresPhoto: false },
        ],
      },
      {
        title: 'Standard Cafe Closing Checklist',
        checklistType: ChecklistType.CLOSING,
        description: 'End-of-day backflushing, sanitation, and security shutdown checks.',
        items: [
          { title: 'Chemical backflush espresso group heads & clean steam wands', requiresNote: false, requiresPhoto: true },
          { title: 'Empty grinder hoppers & wipe bar counters with food-safe sanitizer', requiresNote: false, requiresPhoto: false },
          { title: 'Record waste log & secure refrigerated dairy stock', requiresNote: true, requiresPhoto: false },
          { title: 'Confirm POS batch settlement & lock all entry points', requiresNote: false, requiresPhoto: false },
        ],
      },
      {
        title: 'Daily Food Safety & Sanitation Log',
        checklistType: ChecklistType.FOOD_SAFETY,
        description: 'Temperature and hygiene verification for beverage & food prep stations.',
        items: [
          { title: 'Sanitizer concentration check at bar & dish pit', requiresNote: true, requiresPhoto: false },
          { title: 'FIFO label audit on syrups, cold brew, and pastries', requiresNote: false, requiresPhoto: false },
        ],
      },
    ];

    const createdTemplates = [];
    for (const preset of presets) {
      const exists = await prisma.branchChecklistTemplate.findFirst({
        where: { organizationId, cafeId: cafeId || null, title: preset.title, isActive: true },
      });
      if (!exists) {
        const created = await prisma.branchChecklistTemplate.create({
          data: {
            organizationId,
            cafeId: cafeId || null,
            title: preset.title,
            description: preset.description,
            checklistType: preset.checklistType,
            createdById: actorUserId,
            items: {
              create: preset.items.map((it, idx) => ({ ...it, sortOrder: idx })),
            },
          },
          include: { items: { orderBy: { sortOrder: 'asc' } } },
        });
        createdTemplates.push(created);
      }
    }

    return createdTemplates;
  }

  async listOrgChecklists(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: ChecklistStatus; targetDateLocal?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;
    const checklists = await prisma.branchChecklist.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.targetDateLocal ? { targetDateLocal: filters.targetDateLocal } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true, timezone: true } },
        items: { orderBy: { sortOrder: 'asc' } },
        completedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ targetDateLocal: 'desc' }, { createdAt: 'desc' }],
      take: 100,
    });

    return {
      checklists,
      branches: ctx.accessibleBranches,
      canManageOperations: ctx.permissions.has('MANAGE_BRANCH_OPERATIONS'),
    };
  }

  async instantiateChecklist(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      templateId?: string;
      title?: string;
      checklistType?: ChecklistType;
      targetDateLocal?: string;
      items?: Array<{ title: string; description?: string; requiresNote?: boolean; requiresPhoto?: boolean }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const branch = ctx.accessibleBranches.find((b) => b.id === input.cafeId)!;
    const tz = branch.timezone || ctx.organization.defaultTimezone || 'Asia/Manila';
    const localParts = getLocalDateParts(new Date(), tz);
    const targetDateLocal = input.targetDateLocal || formatLocalYmd(localParts.year, localParts.month, localParts.day);

    let title = input.title ? sanitizePlain(input.title).trim() : '';
    let checklistType = input.checklistType ?? ChecklistType.CUSTOM;
    let itemsToCreate = input.items || [];

    if (input.templateId) {
      const template = await prisma.branchChecklistTemplate.findFirst({
        where: { id: input.templateId, organizationId, isActive: true },
        include: { items: { orderBy: { sortOrder: 'asc' } } },
      });
      if (!template) throw new AppError('Checklist template not found', 404);
      title = title || template.title;
      checklistType = template.checklistType;
      itemsToCreate = template.items.map((it) => ({
        title: it.title,
        description: it.description || undefined,
        requiresNote: it.requiresNote,
        requiresPhoto: it.requiresPhoto,
      }));
    }

    if (!title || itemsToCreate.length === 0) {
      throw new AppError('Checklist requires a title and at least one item', 400);
    }

    const checklist = await prisma.branchChecklist.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        templateId: input.templateId || null,
        title,
        checklistType,
        status: ChecklistStatus.OPEN,
        targetDateLocal,
        startedById: actorUserId,
        startedAt: new Date(),
        items: {
          create: itemsToCreate.map((it, idx) => ({
            title: sanitizePlain(it.title).trim(),
            description: it.description ? sanitizePlain(it.description).trim() : null,
            sortOrder: idx,
            requiresNote: Boolean(it.requiresNote),
            requiresPhoto: Boolean(it.requiresPhoto),
          })),
        },
      },
      include: { items: { orderBy: { sortOrder: 'asc' } }, cafe: { select: { id: true, name: true } } },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'OPS_CHECKLIST_CREATED',
      entityType: 'BranchChecklist',
      entityId: checklist.id,
      description: `Created branch checklist "${checklist.title}" for ${branch.name} (${targetDateLocal})`,
      ...reqMeta,
    });

    return checklist;
  }

  async deleteChecklist(organizationId: string, checklistId: string, actorUserId: string, reqMeta: RequestMeta = {}) {
    const existing = await prisma.branchChecklist.findFirst({
      where: { id: checklistId, organizationId },
    });
    if (!existing) throw new AppError('Checklist not found', 404);

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (existing.status === ChecklistStatus.COMPLETED || existing.status === ChecklistStatus.VERIFIED) {
      throw new AppError(
        'Completed or verified operational checklists cannot be deleted because they are audit records',
        409,
        'CHECKLIST_COMPLETED_IMMUTABLE'
      );
    }

    await prisma.branchChecklist.delete({ where: { id: existing.id } });
    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'OPS_CHECKLIST_DELETED',
      entityType: 'BranchChecklist',
      entityId: existing.id,
      description: `Deleted uncompleted checklist "${existing.title}"`,
      ...reqMeta,
    });

    return { deleted: true, id: existing.id };
  }

  async completeChecklistItem(
    actorUserId: string,
    checklistId: string,
    itemId: string,
    input: { isCompleted: boolean; completionNotes?: string; photoEvidenceUrl?: string },
    organizationId?: string,
    managerOrgId?: string
  ) {
    let resolvedOrgId: string;
    let accessibleIds: string[];

    if (managerOrgId) {
      const ctx = await organizationAuthService.resolveContext(managerOrgId, actorUserId, {
        requiredPermission: 'VIEW_ORG',
        allowSuspendedOrgRead: false,
      });
      resolvedOrgId = managerOrgId;
      accessibleIds = ctx.accessibleBranchIds;
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
      resolvedOrgId = ws.organization.id;
      accessibleIds = ws.accessibleBranchIds;
    }

    const checklist = await prisma.branchChecklist.findFirst({
      where: { id: checklistId, organizationId: resolvedOrgId },
      include: { items: true },
    });
    if (!checklist) throw new AppError('Checklist not found', 404);
    if (!accessibleIds.includes(checklist.cafeId)) {
      throw new AppError('You do not have access to this branch checklist', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }

    const item = checklist.items.find((it) => it.id === itemId);
    if (!item) throw new AppError('Checklist item not found', 404);

    const cleanNote = input.completionNotes !== undefined ? sanitizePlain(input.completionNotes).trim() : item.completionNotes;
    const cleanPhoto = input.photoEvidenceUrl !== undefined ? input.photoEvidenceUrl.trim() : item.photoEvidenceUrl;

    if (input.isCompleted) {
      if (item.requiresNote && !cleanNote) {
        throw new AppError('This checklist item requires a completion note', 400, 'CHECKLIST_NOTE_REQUIRED');
      }
      if (item.requiresPhoto && !cleanPhoto) {
        throw new AppError('This checklist item requires photo evidence', 400, 'CHECKLIST_PHOTO_REQUIRED');
      }
    }

    return prisma.$transaction(async (tx) => {
      await tx.branchChecklistItem.update({
        where: { id: item.id },
        data: {
          isCompleted: input.isCompleted,
          completedById: input.isCompleted ? actorUserId : null,
          completedAt: input.isCompleted ? new Date() : null,
          completionNotes: cleanNote || null,
          photoEvidenceUrl: cleanPhoto || null,
        },
      });

      const refreshedItems = await tx.branchChecklistItem.findMany({
        where: { checklistId: checklist.id },
        orderBy: { sortOrder: 'asc' },
      });

      const allDone = refreshedItems.length > 0 && refreshedItems.every((i) => i.isCompleted);
      const anyDone = refreshedItems.some((i) => i.isCompleted);

      const nextStatus = allDone
        ? ChecklistStatus.COMPLETED
        : anyDone
        ? ChecklistStatus.IN_PROGRESS
        : ChecklistStatus.OPEN;

      return tx.branchChecklist.update({
        where: { id: checklist.id },
        data: {
          status: nextStatus,
          startedById: checklist.startedById || actorUserId,
          startedAt: checklist.startedAt || new Date(),
          completedById: allDone ? actorUserId : null,
          completedAt: allDone ? new Date() : null,
        },
        include: {
          cafe: { select: { id: true, name: true } },
          items: { orderBy: { sortOrder: 'asc' } },
          completedBy: { select: { id: true, name: true } },
        },
      });
    });
  }

  async verifyChecklist(
    organizationId: string,
    checklistId: string,
    actorUserId: string,
    verifiedNotes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const existing = await prisma.branchChecklist.findFirst({
      where: { id: checklistId, organizationId },
    });
    if (!existing) throw new AppError('Checklist not found', 404);
    if (existing.status !== ChecklistStatus.COMPLETED) {
      throw new AppError('Checklist must be COMPLETED before verification', 400);
    }

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: existing.cafeId,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.branchChecklist.update({
      where: { id: existing.id },
      data: {
        status: ChecklistStatus.VERIFIED,
        verifiedNotes: verifiedNotes ? sanitizePlain(verifiedNotes).trim() : null,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'OPS_CHECKLIST_VERIFIED',
      entityType: 'BranchChecklist',
      entityId: existing.id,
      description: `Verified completed checklist "${existing.title}"`,
      ...reqMeta,
    });

    return updated;
  }

  // =========================================================================
  // 2. OPERATIONAL TASKS
  // =========================================================================

  async listOrgTasks(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: OperationalTaskStatus; assignedMemberId?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });
    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const tasks = await prisma.branchOperationalTask.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.assignedMemberId ? { assignedMemberId: filters.assignedMemberId } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        assignedMember: { include: { user: { select: { id: true, name: true } } } },
        completedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
      take: 120,
    });

    return {
      tasks,
      branches: ctx.accessibleBranches,
      canManageOperations: ctx.permissions.has('MANAGE_BRANCH_OPERATIONS'),
    };
  }

  async createTask(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      title: string;
      description?: string;
      priority?: OperationalTaskPriority;
      dueAt?: string | null;
      assignedMemberId?: string | null;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const task = await prisma.branchOperationalTask.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        title: sanitizePlain(input.title).trim(),
        description: input.description ? sanitizePlain(input.description).trim() : null,
        priority: input.priority ?? OperationalTaskPriority.MEDIUM,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        assignedMemberId: input.assignedMemberId || null,
        createdById: actorUserId,
      },
      include: {
        cafe: { select: { id: true, name: true } },
        assignedMember: { include: { user: { select: { id: true, name: true } } } },
      },
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: input.cafeId,
        action: 'OPS_TASK_CREATED',
        entityType: 'BranchOperationalTask',
        entityId: task.id,
        description: `Created operational task "${task.title}" (${task.priority})`,
        ...reqMeta,
      }),
      ...(task.assignedMember?.user?.id
        ? [
            notificationService.createNotification({
              userId: task.assignedMember.user.id,
              title: `New Task Assigned: ${task.cafe.name}`,
              message: `${task.title} (${task.priority})`,
              type: 'WORKFORCE_TASK',
            }),
          ]
        : []),
    ]);

    return task;
  }

  async updateTaskStatus(
    actorUserId: string,
    taskId: string,
    input: { status: OperationalTaskStatus; completionNotes?: string; evidenceUrl?: string },
    options?: { organizationId?: string; managerOrgId?: string }
  ) {
    let resolvedOrgId: string;
    let accessibleIds: string[];

    if (options?.managerOrgId) {
      const ctx = await organizationAuthService.resolveContext(options.managerOrgId, actorUserId, {
        requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
        allowSuspendedOrgRead: false,
      });
      resolvedOrgId = options.managerOrgId;
      accessibleIds = ctx.accessibleBranchIds;
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, options?.organizationId);
      resolvedOrgId = ws.organization.id;
      accessibleIds = ws.accessibleBranchIds;
    }

    const task = await prisma.branchOperationalTask.findFirst({
      where: { id: taskId, organizationId: resolvedOrgId },
    });
    if (!task) throw new AppError('Operational task not found', 404);
    if (!accessibleIds.includes(task.cafeId)) {
      throw new AppError('You do not have access to this branch task', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }

    const isCompleted = input.status === OperationalTaskStatus.COMPLETED;
    return prisma.branchOperationalTask.update({
      where: { id: task.id },
      data: {
        status: input.status,
        completedById: isCompleted ? actorUserId : null,
        completedAt: isCompleted ? new Date() : null,
        completionNotes: input.completionNotes ? sanitizePlain(input.completionNotes).trim() : task.completionNotes,
        evidenceUrl: input.evidenceUrl ? input.evidenceUrl.trim() : task.evidenceUrl,
      },
      include: {
        cafe: { select: { id: true, name: true } },
        completedBy: { select: { id: true, name: true } },
      },
    });
  }

  async listStaffTasksAndChecklists(actorUserId: string, organizationId?: string, cafeId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    if (cafeId && !ws.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('Branch not accessible', 403);
    }

    const branchScopeIds = cafeId ? [cafeId] : ws.accessibleBranchIds;
    const [checklists, tasks] = await Promise.all([
      prisma.branchChecklist.findMany({
        where: {
          organizationId: ws.organization.id,
          cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          items: { orderBy: { sortOrder: 'asc' } },
        },
        orderBy: [{ targetDateLocal: 'desc' }, { createdAt: 'desc' }],
        take: 40,
      }),
      prisma.branchOperationalTask.findMany({
        where: {
          organizationId: ws.organization.id,
          cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
          OR: [{ assignedMemberId: ws.member.id }, { assignedMemberId: null }],
        },
        include: {
          cafe: { select: { id: true, name: true } },
          assignedMember: { include: { user: { select: { id: true, name: true } } } },
        },
        orderBy: [{ status: 'asc' }, { priority: 'desc' }, { createdAt: 'desc' }],
        take: 60,
      }),
    ]);

    return {
      checklists,
      tasks,
      branches: ws.accessibleBranches,
      organizationId: ws.organization.id,
    };
  }

  // =========================================================================
  // 3. SHIFT HANDOVERS
  // =========================================================================

  async listHandovers(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: HandoverStatus }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });
    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const handovers = await prisma.shiftHandover.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        submittedBy: { select: { id: true, name: true } },
        acknowledgedBy: { select: { id: true, name: true } },
        items: true,
      },
      orderBy: [{ handoverDateLocal: 'desc' }, { createdAt: 'desc' }],
      take: 80,
    });

    return { handovers, branches: ctx.accessibleBranches };
  }

  async listStaffHandovers(actorUserId: string, organizationId?: string, cafeId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    if (cafeId && !ws.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('Branch not accessible', 403);
    }
    const branchScopeIds = cafeId ? [cafeId] : ws.accessibleBranchIds;

    const handovers = await prisma.shiftHandover.findMany({
      where: {
        organizationId: ws.organization.id,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
      },
      include: {
        cafe: { select: { id: true, name: true, timezone: true } },
        submittedBy: { select: { id: true, name: true } },
        acknowledgedBy: { select: { id: true, name: true } },
        items: true,
      },
      orderBy: [{ handoverDateLocal: 'desc' }, { createdAt: 'desc' }],
      take: 60,
    });

    return { handovers, branches: ws.accessibleBranches, organizationId: ws.organization.id };
  }

  async createHandover(
    actorUserId: string,
    input: {
      cafeId: string;
      shiftId?: string | null;
      handoverDateLocal?: string;
      shiftLabel: string;
      summary: string;
      inventoryIssues?: string;
      equipmentNotes?: string;
      customerFollowUps?: string;
      pendingTasksNote?: string;
      submitNow?: boolean;
      items?: Array<{ category?: string; note: string }>;
    },
    options?: { organizationId?: string; managerOrgId?: string }
  ) {
    let resolvedOrgId: string;
    let branchTimezone = 'Asia/Manila';

    if (options?.managerOrgId) {
      const ctx = await organizationAuthService.resolveContext(options.managerOrgId, actorUserId, {
        requiredPermission: 'VIEW_ORG',
        requestedCafeId: input.cafeId,
        allowSuspendedOrgRead: false,
      });
      resolvedOrgId = options.managerOrgId;
      branchTimezone = ctx.accessibleBranches.find((b) => b.id === input.cafeId)?.timezone || ctx.organization.defaultTimezone;
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, options?.organizationId);
      if (!ws.accessibleBranchIds.includes(input.cafeId)) {
        throw new AppError('Branch not accessible', 403);
      }
      resolvedOrgId = ws.organization.id;
      branchTimezone = ws.accessibleBranches.find((b) => b.id === input.cafeId)?.timezone || ws.organization.defaultTimezone;
    }

    const parts = getLocalDateParts(new Date(), branchTimezone);
    const handoverDateLocal = input.handoverDateLocal || formatLocalYmd(parts.year, parts.month, parts.day);
    const submitNow = input.submitNow !== false;

    return prisma.shiftHandover.create({
      data: {
        organizationId: resolvedOrgId,
        cafeId: input.cafeId,
        shiftId: input.shiftId || null,
        handoverDateLocal,
        shiftLabel: sanitizePlain(input.shiftLabel).trim(),
        status: submitNow ? HandoverStatus.SUBMITTED : HandoverStatus.DRAFT,
        summary: sanitizePlain(input.summary).trim(),
        inventoryIssues: input.inventoryIssues ? sanitizePlain(input.inventoryIssues).trim() : null,
        equipmentNotes: input.equipmentNotes ? sanitizePlain(input.equipmentNotes).trim() : null,
        customerFollowUps: input.customerFollowUps ? sanitizePlain(input.customerFollowUps).trim() : null,
        pendingTasksNote: input.pendingTasksNote ? sanitizePlain(input.pendingTasksNote).trim() : null,
        submittedById: actorUserId,
        submittedAt: submitNow ? new Date() : null,
        ...(input.items && input.items.length > 0
          ? {
              items: {
                create: input.items.map((it) => ({
                  category: sanitizePlain(it.category || 'GENERAL').trim().toUpperCase(),
                  note: sanitizePlain(it.note).trim(),
                })),
              },
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true } },
        submittedBy: { select: { id: true, name: true } },
        items: true,
      },
    });
  }

  async acknowledgeHandover(
    actorUserId: string,
    handoverId: string,
    acknowledgementNote?: string,
    options?: { organizationId?: string; managerOrgId?: string }
  ) {
    let resolvedOrgId: string;
    let accessibleIds: string[];

    if (options?.managerOrgId) {
      const ctx = await organizationAuthService.resolveContext(options.managerOrgId, actorUserId, {
        requiredPermission: 'VIEW_ORG',
        allowSuspendedOrgRead: false,
      });
      resolvedOrgId = options.managerOrgId;
      accessibleIds = ctx.accessibleBranchIds;
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, options?.organizationId);
      resolvedOrgId = ws.organization.id;
      accessibleIds = ws.accessibleBranchIds;
    }

    const handover = await prisma.shiftHandover.findFirst({
      where: { id: handoverId, organizationId: resolvedOrgId },
    });
    if (!handover) throw new AppError('Shift handover not found', 404);
    if (!accessibleIds.includes(handover.cafeId)) {
      throw new AppError('You do not have access to this branch handover', 403);
    }
    if (handover.status === HandoverStatus.ACKNOWLEDGED) {
      throw new AppError('Handover is already acknowledged', 400);
    }

    return prisma.shiftHandover.update({
      where: { id: handover.id },
      data: {
        status: HandoverStatus.ACKNOWLEDGED,
        acknowledgedById: actorUserId,
        acknowledgedAt: new Date(),
        acknowledgementNote: acknowledgementNote ? sanitizePlain(acknowledgementNote).trim() : null,
      },
      include: {
        cafe: { select: { id: true, name: true } },
        submittedBy: { select: { id: true, name: true } },
        acknowledgedBy: { select: { id: true, name: true } },
        items: true,
      },
    });
  }

  // =========================================================================
  // 4. INCIDENT REPORTS (Strict isSensitive Privacy + Private Evidence)
  // =========================================================================

  async listOrgIncidents(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: IncidentStatus; severity?: IncidentSeverity }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const canViewSensitive = ctx.permissions.has('VIEW_SENSITIVE_INCIDENTS');
    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const incidents = await prisma.branchIncidentReport.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
        ...(filters?.severity ? { severity: filters.severity } : {}),
        // Sensitive incident privacy: only privileged roles OR original reporter can view sensitive incidents
        ...(canViewSensitive ? {} : { OR: [{ isSensitive: false }, { reportedById: actorUserId }] }),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        reportedBy: { select: { id: true, name: true, email: true } },
        assignedTo: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { severity: 'desc' }, { occurredAt: 'desc' }],
      take: 100,
    });

    return {
      incidents,
      branches: ctx.accessibleBranches,
      canViewSensitive,
      canManageOperations: ctx.permissions.has('MANAGE_BRANCH_OPERATIONS'),
    };
  }

  async listStaffIncidents(actorUserId: string, organizationId?: string, cafeId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    if (cafeId && !ws.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('Branch not accessible', 403);
    }
    const branchScopeIds = cafeId ? [cafeId] : ws.accessibleBranchIds;
    const canViewSensitive = ws.permissions.has('VIEW_SENSITIVE_INCIDENTS');

    const incidents = await prisma.branchIncidentReport.findMany({
      where: {
        organizationId: ws.organization.id,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(canViewSensitive ? {} : { OR: [{ isSensitive: false }, { reportedById: actorUserId }] }),
      },
      include: {
        cafe: { select: { id: true, name: true } },
        reportedBy: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
      orderBy: { occurredAt: 'desc' },
      take: 60,
    });

    return { incidents, branches: ws.accessibleBranches, organizationId: ws.organization.id };
  }

  async createIncidentReport(
    actorUserId: string,
    input: {
      cafeId: string;
      category: IncidentCategory;
      severity?: IncidentSeverity;
      isSensitive?: boolean;
      title: string;
      description: string;
      evidenceUrls?: string[];
      occurredAt?: string;
    },
    options?: { organizationId?: string; managerOrgId?: string },
    reqMeta: RequestMeta = {}
  ) {
    let resolvedOrgId: string;
    let branchName = 'Branch';

    if (options?.managerOrgId) {
      const ctx = await organizationAuthService.resolveContext(options.managerOrgId, actorUserId, {
        requiredPermission: 'VIEW_ORG',
        requestedCafeId: input.cafeId,
        allowSuspendedOrgRead: false,
      });
      resolvedOrgId = options.managerOrgId;
      branchName = ctx.accessibleBranches.find((b) => b.id === input.cafeId)?.name || 'Branch';
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, options?.organizationId);
      if (!ws.accessibleBranchIds.includes(input.cafeId)) {
        throw new AppError('Branch not accessible', 403);
      }
      resolvedOrgId = ws.organization.id;
      branchName = ws.accessibleBranches.find((b) => b.id === input.cafeId)?.name || 'Branch';
    }

    const incident = await prisma.branchIncidentReport.create({
      data: {
        organizationId: resolvedOrgId,
        cafeId: input.cafeId,
        category: input.category,
        severity: input.severity ?? IncidentSeverity.MEDIUM,
        isSensitive: Boolean(input.isSensitive),
        title: sanitizePlain(input.title).trim(),
        description: sanitizePlain(input.description).trim(),
        evidenceUrls: (input.evidenceUrls || []).filter(Boolean),
        reportedById: actorUserId,
        occurredAt: input.occurredAt ? new Date(input.occurredAt) : new Date(),
      },
      include: {
        cafe: { select: { id: true, name: true } },
        reportedBy: { select: { id: true, name: true } },
      },
    });

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId: resolvedOrgId,
        actorUserId,
        cafeId: input.cafeId,
        action: 'OPS_INCIDENT_REPORTED',
        entityType: 'BranchIncidentReport',
        entityId: incident.id,
        description: `Reported ${incident.severity} ${incident.category} incident at ${branchName}${incident.isSensitive ? ' [SENSITIVE]' : ''}`,
        ...reqMeta,
      }),
      organizationService.notifyOrganizationManagers(
        resolvedOrgId,
        `[${incident.severity}] Branch Incident: ${branchName}`,
        incident.isSensitive
          ? `A confidential/sensitive incident was logged at ${branchName}. Review in the Operations Console.`
          : `${incident.title} (${incident.category}) reported at ${branchName}.`,
        'WORKFORCE_INCIDENT',
        actorUserId
      ),
    ]);

    return incident;
  }

  async updateIncidentStatus(
    organizationId: string,
    incidentId: string,
    actorUserId: string,
    input: { status: IncidentStatus; assignedToId?: string | null; resolutionNotes?: string },
    reqMeta: RequestMeta = {}
  ) {
    const incident = await prisma.branchIncidentReport.findFirst({
      where: { id: incidentId, organizationId },
    });
    if (!incident) throw new AppError('Incident report not found', 404);

    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: incident.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (incident.isSensitive && !ctx.permissions.has('VIEW_SENSITIVE_INCIDENTS') && incident.reportedById !== actorUserId) {
      throw new AppError('Forbidden: Sensitive incident access required', 403, 'FORBIDDEN_SENSITIVE_INCIDENT');
    }

    const isResolved = input.status === IncidentStatus.RESOLVED || input.status === IncidentStatus.CLOSED;

    const updated = await prisma.branchIncidentReport.update({
      where: { id: incident.id },
      data: {
        status: input.status,
        ...(input.assignedToId !== undefined ? { assignedToId: input.assignedToId || null } : {}),
        ...(input.resolutionNotes !== undefined
          ? { resolutionNotes: input.resolutionNotes ? sanitizePlain(input.resolutionNotes).trim() : null }
          : {}),
        ...(isResolved ? { resolvedById: actorUserId, resolvedAt: new Date() } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true } },
        reportedBy: { select: { id: true, name: true } },
        resolvedBy: { select: { id: true, name: true } },
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: incident.cafeId,
      action: 'OPS_INCIDENT_UPDATED',
      entityType: 'BranchIncidentReport',
      entityId: incident.id,
      description: `Updated incident "${incident.title}" to status ${input.status}`,
      ...reqMeta,
    });

    return updated;
  }

  /**
   * Validates path safety and branch/sensitive-incident access before serving private files
   * from WORKFORCE_EVIDENCE_DIR.
   */
  async resolvePrivateEvidenceFile(
    filename: string,
    actorUserId: string,
    mode: 'org' | 'staff',
    organizationId?: string
  ): Promise<{ fullPath: string; filename: string }> {
    const clean = path.basename(filename || '');
    if (!EVIDENCE_FILENAME_REGEX.test(clean)) {
      throw new AppError('Invalid evidence filename format', 400, 'INVALID_EVIDENCE_FILENAME');
    }

    const baseDir = path.resolve(WORKFORCE_EVIDENCE_DIR);
    const fullPath = path.resolve(baseDir, clean);
    if (!fullPath.startsWith(baseDir + path.sep)) {
      throw new AppError('Invalid evidence file path', 403, 'PATH_TRAVERSAL_BLOCKED');
    }

    const candidates = [
      clean,
      `/api/staff/me/evidence/${clean}`,
      `/api/organization/operations/evidence/${clean}`,
    ];

    // Verify access via referencing database records
    const [incident, checklistItem, opTask] = await Promise.all([
      prisma.branchIncidentReport.findFirst({
        where: { evidenceUrls: { hasSome: candidates } },
        select: { id: true, organizationId: true, cafeId: true, isSensitive: true, reportedById: true },
      }),
      prisma.branchChecklistItem.findFirst({
        where: { photoEvidenceUrl: { in: candidates } },
        include: { checklist: { select: { organizationId: true, cafeId: true } } },
      }),
      prisma.branchOperationalTask.findFirst({
        where: { evidenceUrl: { in: candidates } },
        select: { organizationId: true, cafeId: true },
      }),
    ]);

    const refOrgId =
      incident?.organizationId || checklistItem?.checklist.organizationId || opTask?.organizationId || organizationId;
    const refCafeId = incident?.cafeId || checklistItem?.checklist.cafeId || opTask?.cafeId;

    if (!refOrgId) {
      throw new AppError('Evidence attachment reference not found', 404, 'EVIDENCE_NOT_FOUND');
    }

    if (mode === 'org') {
      const ctx = await organizationAuthService.resolveContext(refOrgId, actorUserId, {
        requiredPermission: 'VIEW_ORG',
        requestedCafeId: refCafeId || undefined,
        allowSuspendedOrgRead: true,
      });
      if (
        incident?.isSensitive &&
        !ctx.permissions.has('VIEW_SENSITIVE_INCIDENTS') &&
        incident.reportedById !== actorUserId
      ) {
        throw new AppError('Forbidden: Sensitive incident evidence requires manager permission', 403, 'FORBIDDEN_SENSITIVE_INCIDENT');
      }
    } else {
      const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, refOrgId);
      if (refCafeId && !ws.accessibleBranchIds.includes(refCafeId)) {
        throw new AppError('Forbidden: Branch evidence outside your branch scope', 403, 'FORBIDDEN_BRANCH_ACCESS');
      }
      if (
        incident?.isSensitive &&
        !ws.permissions.has('VIEW_SENSITIVE_INCIDENTS') &&
        incident.reportedById !== actorUserId
      ) {
        throw new AppError('Forbidden: Sensitive incident evidence is restricted', 403, 'FORBIDDEN_SENSITIVE_INCIDENT');
      }
    }

    if (!fs.existsSync(fullPath)) {
      throw new AppError('Evidence file not found on storage', 404, 'EVIDENCE_FILE_MISSING');
    }

    return { fullPath, filename: clean };
  }

  // =========================================================================
  // 5. EQUIPMENT MAINTENANCE TASKS
  // =========================================================================

  async listMaintenanceTasks(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: MaintenanceTaskStatus }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: filters?.cafeId || undefined,
      allowSuspendedOrgRead: true,
    });
    const branchScopeIds = filters?.cafeId ? [filters.cafeId] : ctx.accessibleBranchIds;

    const tasks = await prisma.equipmentMaintenanceTask.findMany({
      where: {
        organizationId,
        cafeId: { in: branchScopeIds.length > 0 ? branchScopeIds : ['__none__'] },
        ...(filters?.status ? { status: filters.status } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        assignedTo: { select: { id: true, name: true } },
        completedBy: { select: { id: true, name: true } },
      },
      orderBy: [{ status: 'asc' }, { dueAt: 'asc' }],
      take: 100,
    });

    return {
      tasks,
      branches: ctx.accessibleBranches,
      canManageOperations: ctx.permissions.has('MANAGE_BRANCH_OPERATIONS'),
    };
  }

  async createMaintenanceTask(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      equipmentName: string;
      taskTitle: string;
      description?: string;
      frequencyLabel?: string;
      dueAt: string;
      assignedToId?: string | null;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const dueAt = new Date(input.dueAt);
    if (Number.isNaN(dueAt.getTime())) throw new AppError('Invalid maintenance dueAt timestamp', 400);

    const task = await prisma.equipmentMaintenanceTask.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        equipmentName: sanitizePlain(input.equipmentName).trim(),
        taskTitle: sanitizePlain(input.taskTitle).trim(),
        description: input.description ? sanitizePlain(input.description).trim() : null,
        frequencyLabel: input.frequencyLabel ? sanitizePlain(input.frequencyLabel).trim() : null,
        status: dueAt < new Date() ? MaintenanceTaskStatus.OVERDUE : MaintenanceTaskStatus.SCHEDULED,
        dueAt,
        assignedToId: input.assignedToId || null,
      },
      include: { cafe: { select: { id: true, name: true } } },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'OPS_MAINTENANCE_CREATED',
      entityType: 'EquipmentMaintenanceTask',
      entityId: task.id,
      description: `Scheduled equipment maintenance "${task.equipmentName}: ${task.taskTitle}"`,
      ...reqMeta,
    });

    return task;
  }

  async completeMaintenanceTask(
    organizationId: string,
    taskId: string,
    actorUserId: string,
    completionNotes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const task = await prisma.equipmentMaintenanceTask.findFirst({
      where: { id: taskId, organizationId },
    });
    if (!task) throw new AppError('Maintenance task not found', 404);

    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: task.cafeId,
      allowSuspendedOrgRead: false,
    });

    const updated = await prisma.equipmentMaintenanceTask.update({
      where: { id: task.id },
      data: {
        status: MaintenanceTaskStatus.COMPLETED,
        completedById: actorUserId,
        completedAt: new Date(),
        completionNotes: completionNotes ? sanitizePlain(completionNotes).trim() : null,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: task.cafeId,
      action: 'OPS_MAINTENANCE_COMPLETED',
      entityType: 'EquipmentMaintenanceTask',
      entityId: task.id,
      description: `Completed equipment maintenance "${task.equipmentName}: ${task.taskTitle}"`,
      ...reqMeta,
    });

    return updated;
  }

  // =========================================================================
  // 6. STAFF ANNOUNCEMENTS & ACKNOWLEDGEMENTS
  // =========================================================================

  async listOrgAnnouncements(organizationId: string, actorUserId: string, cafeId?: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      requestedCafeId: cafeId || undefined,
      allowSuspendedOrgRead: true,
    });

    const announcements = await prisma.staffAnnouncement.findMany({
      where: {
        organizationId,
        OR: [
          { scope: AnnouncementScope.ORGANIZATION },
          { cafeId: { in: cafeId ? [cafeId] : ctx.accessibleBranchIds } },
        ],
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        createdBy: { select: { id: true, name: true } },
        reads: {
          include: { user: { select: { id: true, name: true } } },
        },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 60,
    });

    return {
      announcements,
      branches: ctx.accessibleBranches,
      canManageOperations: ctx.permissions.has('MANAGE_BRANCH_OPERATIONS'),
    };
  }

  async createAnnouncement(
    organizationId: string,
    actorUserId: string,
    input: {
      scope: AnnouncementScope;
      cafeId?: string | null;
      title: string;
      content: string;
      isPinned?: boolean;
      requiresAck?: boolean;
      expiresAt?: string | null;
    },
    reqMeta: RequestMeta = {}
  ) {
    if (input.scope === AnnouncementScope.BRANCH && !input.cafeId) {
      throw new AppError('cafeId is required for BRANCH-scoped announcements', 400);
    }

    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_BRANCH_OPERATIONS',
      requestedCafeId: input.scope === AnnouncementScope.BRANCH ? input.cafeId! : undefined,
      allowSuspendedOrgRead: false,
    });

    const announcement = await prisma.staffAnnouncement.create({
      data: {
        organizationId,
        cafeId: input.scope === AnnouncementScope.BRANCH ? input.cafeId! : null,
        scope: input.scope,
        title: sanitizePlain(input.title).trim(),
        content: sanitizePlain(input.content).trim(),
        isPinned: Boolean(input.isPinned),
        requiresAck: Boolean(input.requiresAck),
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
        createdById: actorUserId,
      },
      include: {
        cafe: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
      },
    });

    // Determine target active members to notify
    const targetMembers = await prisma.organizationMember.findMany({
      where: {
        organizationId,
        status: OrganizationMemberStatus.ACTIVE,
        userId: { not: actorUserId },
        ...(input.scope === AnnouncementScope.BRANCH && input.cafeId
          ? {
              OR: [
                { allBranchesAccess: true },
                { branchAccess: { some: { cafeId: input.cafeId } } },
                { staffAssignments: { some: { cafeId: input.cafeId, isActive: true } } },
              ],
            }
          : {}),
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    const scopeLabel =
      input.scope === AnnouncementScope.BRANCH && announcement.cafe
        ? announcement.cafe.name
        : `${ctx.organization.name} (All Branches)`;

    await Promise.allSettled([
      organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: announcement.cafeId || undefined,
        action: 'OPS_ANNOUNCEMENT_CREATED',
        entityType: 'StaffAnnouncement',
        entityId: announcement.id,
        description: `Posted ${announcement.scope} announcement "${announcement.title}"`,
        ...reqMeta,
      }),
      ...targetMembers.flatMap((m) => [
        notificationService.createNotification({
          userId: m.user.id,
          title: `Team Announcement: ${announcement.title}`,
          message: `[${scopeLabel}] ${announcement.content.slice(0, 140)}`,
          type: 'WORKFORCE_ANNOUNCEMENT',
        }),
        emailService.queueEmail(
          EmailTemplate.WORKFORCE_ANNOUNCEMENT,
          m.user.email,
          {
            recipientName: m.user.name,
            organizationName: ctx.organization.name,
            scopeLabel,
            title: announcement.title,
            requiresAck: announcement.requiresAck,
            announcementsUrl: `${CLIENT_BASE}/staff/announcements`,
          },
          m.user.id
        ),
      ]),
    ]);

    return announcement;
  }

  async listMyAnnouncements(actorUserId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const now = new Date();

    const announcements = await prisma.staffAnnouncement.findMany({
      where: {
        organizationId: ws.organization.id,
        AND: [
          {
            OR: [
              { scope: AnnouncementScope.ORGANIZATION },
              { cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] } },
            ],
          },
          {
            OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
          },
        ],
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        createdBy: { select: { id: true, name: true } },
        reads: { where: { userId: actorUserId } },
      },
      orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
      take: 60,
    });

    return {
      announcements: announcements.map((a) => ({
        ...a,
        myRead: a.reads[0] || null,
      })),
      organizationId: ws.organization.id,
    };
  }

  async markAnnouncementRead(actorUserId: string, announcementId: string, acknowledge: boolean, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const announcement = await prisma.staffAnnouncement.findFirst({
      where: { id: announcementId, organizationId: ws.organization.id },
    });
    if (!announcement) throw new AppError('Announcement not found', 404);

    if (
      announcement.scope === AnnouncementScope.BRANCH &&
      announcement.cafeId &&
      !ws.accessibleBranchIds.includes(announcement.cafeId)
    ) {
      throw new AppError('Forbidden: Branch announcement outside your scope', 403);
    }

    const now = new Date();
    return prisma.staffAnnouncementRead.upsert({
      where: { announcementId_userId: { announcementId: announcement.id, userId: actorUserId } },
      update: {
        readAt: now,
        ...(acknowledge ? { acknowledgedAt: now } : {}),
      },
      create: {
        announcementId: announcement.id,
        userId: actorUserId,
        readAt: now,
        acknowledgedAt: acknowledge ? now : null,
      },
    });
  }

  // =========================================================================
  // 7. STAFF DASHBOARD SUMMARY
  // =========================================================================

  async getStaffDashboardSummary(actorUserId: string, organizationId?: string) {
    const ws = await organizationAuthService.resolveStaffWorkspace(actorUserId, organizationId);
    const now = new Date();

    const [
      upcomingShifts,
      activeAttendance,
      openTasksCount,
      unreadAnnouncements,
      pendingLeaveCount,
      pendingIncomingSwapsCount,
      recentHandovers,
    ] = await Promise.all([
      prisma.staffShift.findMany({
        where: {
          organizationId: ws.organization.id,
          memberId: ws.member.id,
          status: { in: ['PUBLISHED', 'IN_PROGRESS'] },
          endAtUtc: { gte: now },
        },
        include: { cafe: { select: { id: true, name: true, branchCode: true, timezone: true } } },
        orderBy: { startAtUtc: 'asc' },
        take: 5,
      }),
      prisma.staffAttendance.findFirst({
        where: {
          organizationId: ws.organization.id,
          memberId: ws.member.id,
          status: { in: ['CLOCKED_IN', 'ON_BREAK'] },
        },
        include: {
          cafe: { select: { id: true, name: true, timezone: true } },
          shift: true,
          breaks: { orderBy: { startedAt: 'asc' } },
        },
      }),
      prisma.branchOperationalTask.count({
        where: {
          organizationId: ws.organization.id,
          cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] },
          status: { in: ['TODO', 'IN_PROGRESS'] },
          OR: [{ assignedMemberId: ws.member.id }, { assignedMemberId: null }],
        },
      }),
      prisma.staffAnnouncement.findMany({
        where: {
          organizationId: ws.organization.id,
          AND: [
            {
              OR: [
                { scope: AnnouncementScope.ORGANIZATION },
                { cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] } },
              ],
            },
            { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
          ],
        },
        include: {
          reads: { where: { userId: actorUserId } },
          cafe: { select: { id: true, name: true } },
        },
        orderBy: [{ isPinned: 'desc' }, { createdAt: 'desc' }],
        take: 10,
      }),
      prisma.staffLeaveRequest.count({
        where: { organizationId: ws.organization.id, memberId: ws.member.id, status: 'PENDING' },
      }),
      prisma.shiftSwapRequest.count({
        where: { organizationId: ws.organization.id, toMemberId: ws.member.id, status: 'PENDING_PEER' },
      }),
      prisma.shiftHandover.findMany({
        where: {
          organizationId: ws.organization.id,
          cafeId: { in: ws.accessibleBranchIds.length > 0 ? ws.accessibleBranchIds : ['__none__'] },
        },
        include: {
          cafe: { select: { id: true, name: true } },
          submittedBy: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
      }),
    ]);

    const unacknowledgedAnnouncements = unreadAnnouncements.filter(
      (a) => a.reads.length === 0 || (a.requiresAck && !a.reads[0]?.acknowledgedAt)
    );

    return {
      actor: ws.actor,
      memberships: ws.memberships,
      organization: {
        id: ws.organization.id,
        name: ws.organization.name,
        slug: ws.organization.slug,
        defaultTimezone: ws.organization.defaultTimezone,
        policy: ws.organization.policy,
      },
      myRole: ws.member.role,
      myMemberId: ws.member.id,
      assignments: ws.assignments,
      accessibleBranches: ws.accessibleBranches,
      activeAttendance,
      upcomingShifts,
      openTasksCount,
      pendingLeaveCount,
      pendingIncomingSwapsCount,
      unacknowledgedAnnouncementsCount: unacknowledgedAnnouncements.length,
      recentAnnouncements: unreadAnnouncements.slice(0, 4).map((a) => ({
        ...a,
        myRead: a.reads[0] || null,
      })),
      recentHandovers,
    };
  }
}

export const branchOperationsService = new BranchOperationsService();
