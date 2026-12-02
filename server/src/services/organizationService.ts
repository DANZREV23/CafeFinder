import crypto from 'crypto';
import {
  OrganizationInvitationStatus,
  OrganizationLoyaltyScope,
  OrganizationMemberStatus,
  OrganizationRole,
  OrganizationStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { generateSlug } from '../utils/slug.js';
import { auditService } from './auditService.js';
import { notificationService } from './notificationService.js';
import { emailService } from './email/email.service.js';
import { EmailTemplate } from './email/types.js';
import {
  organizationAuthService,
  ResolvedOrgContext,
  ROLE_RANK,
} from './organizationAuthService.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function validateCurrencyCode(code?: string): string {
  const clean = (code || 'PHP').trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(clean)) {
    throw new AppError('Currency must be a 3-letter ISO code (e.g., PHP, USD)', 400);
  }
  return clean;
}

function validateTimezone(tz?: string): string {
  const clean = (tz || 'Asia/Manila').trim();
  try {
    Intl.DateTimeFormat(undefined, { timeZone: clean });
    return clean;
  } catch {
    throw new AppError(`Invalid timezone "${clean}"`, 400);
  }
}

class OrganizationService {
  async recordOrgAudit(
    params: {
      organizationId: string;
      actorUserId?: string;
      cafeId?: string;
      action: string;
      entityType: string;
      entityId?: string;
      description?: string;
      details?: Record<string, any>;
    } & RequestMeta
  ) {
    try {
      await prisma.organizationAuditEvent.create({
        data: {
          organizationId: params.organizationId,
          actorUserId: params.actorUserId,
          cafeId: params.cafeId,
          action: params.action,
          entityType: params.entityType,
          entityId: params.entityId,
          description: params.description,
          detailsJson: params.details ? (params.details as Prisma.InputJsonValue) : undefined,
          ipAddress: params.ipAddress,
          userAgent: params.userAgent,
        },
      });
    } catch {
      // Do not fail primary flow on audit sink fallback
    }

    await auditService.log({
      actorUserId: params.actorUserId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId || params.organizationId,
      description: params.description,
      details: {
        organizationId: params.organizationId,
        cafeId: params.cafeId,
        ...(params.details || {}),
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    });
  }

  async notifyOrganizationManagers(
    organizationId: string,
    title: string,
    message: string,
    type = 'ORGANIZATION',
    excludeUserId?: string
  ) {
    const members = await prisma.organizationMember.findMany({
      where: {
        organizationId,
        status: OrganizationMemberStatus.ACTIVE,
        role: {
          in: [
            OrganizationRole.ORGANIZATION_OWNER,
            OrganizationRole.ORGANIZATION_ADMIN,
            OrganizationRole.OPERATIONS_MANAGER,
          ],
        },
      },
      select: { userId: true },
    });

    await Promise.allSettled(
      members
        .filter((m) => m.userId !== excludeUserId)
        .map((m) =>
          notificationService.createNotification({
            userId: m.userId,
            title,
            message,
            type,
          })
        )
    );
  }

  private async ensureUniqueOrgSlug(baseName: string): Promise<string> {
    const base = generateSlug(baseName) || 'cafe-organization';
    let candidate = base;
    let counter = 1;
    while (await prisma.businessOrganization.findUnique({ where: { slug: candidate }, select: { id: true } })) {
      candidate = `${base}-${counter++}`;
    }
    return candidate;
  }

  async createOrganization(
    actorUserId: string,
    input: {
      name: string;
      legalName?: string;
      description?: string;
      logoUrl?: string;
      email?: string;
      phone?: string;
      website?: string;
      address?: string;
      city?: string;
      country?: string;
      defaultCurrency?: string;
      defaultTimezone?: string;
      initialCafeIds?: string[];
      autoApprove?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true, email: true, role: true, status: true },
    });
    if (!actor || actor.status !== 'ACTIVE') {
      throw new AppError('Active user account required', 403);
    }

    const cleanName = sanitizePlain(input.name || '').trim();
    if (cleanName.length < 2) {
      throw new AppError('Organization name must be at least 2 characters', 400);
    }

    const defaultCurrency = validateCurrencyCode(input.defaultCurrency);
    const defaultTimezone = validateTimezone(input.defaultTimezone);
    const slug = await this.ensureUniqueOrgSlug(cleanName);

    const initialCafeIds = Array.from(new Set(input.initialCafeIds || [])).filter(Boolean);
    if (initialCafeIds.length > 0) {
      const cafes = await prisma.cafe.findMany({
        where: { id: { in: initialCafeIds } },
        select: { id: true, name: true, ownerId: true, organizationId: true },
      });
      if (cafes.length !== initialCafeIds.length) {
        throw new AppError('One or more selected cafes could not be found', 404);
      }
      for (const cafe of cafes) {
        if (actor.role !== Role.ADMIN && cafe.ownerId !== actorUserId) {
          throw new AppError(
            `Forbidden: You must own "${cafe.name}" to link it to a new organization`,
            403
          );
        }
        if (cafe.organizationId) {
          throw new AppError(
            `"${cafe.name}" is already linked to another organization`,
            409
          );
        }
      }
    }

    const shouldApproveNow = actor.role === Role.ADMIN && input.autoApprove !== false;

    const organization = await prisma.$transaction(async (tx) => {
      const created = await tx.businessOrganization.create({
        data: {
          name: cleanName,
          slug,
          legalName: input.legalName ? sanitizePlain(input.legalName).trim() : null,
          description: input.description ? sanitizePlain(input.description).trim() : null,
          logoUrl: input.logoUrl?.trim() || null,
          email: input.email?.trim() || actor.email,
          phone: input.phone ? sanitizePlain(input.phone).trim() : null,
          website: input.website?.trim() || null,
          address: input.address ? sanitizePlain(input.address).trim() : null,
          city: input.city ? sanitizePlain(input.city).trim() : null,
          country: input.country ? sanitizePlain(input.country).trim() : 'Philippines',
          defaultCurrency,
          defaultTimezone,
          status: shouldApproveNow ? OrganizationStatus.ACTIVE : OrganizationStatus.PENDING,
          approvedAt: shouldApproveNow ? new Date() : null,
          approvedById: shouldApproveNow ? actorUserId : null,
          ownerId: actorUserId,
          createdById: actorUserId,
        },
      });

      await tx.organizationPolicy.create({
        data: {
          organizationId: created.id,
          updatedById: actorUserId,
        },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: created.id,
          userId: actorUserId,
          role: OrganizationRole.ORGANIZATION_OWNER,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: true,
          invitedById: actorUserId,
        },
      });

      if (initialCafeIds.length > 0) {
        await tx.cafe.updateMany({
          where: { id: { in: initialCafeIds }, organizationId: null },
          data: { organizationId: created.id },
        });
      }

      return created;
    });

    await this.recordOrgAudit({
      organizationId: organization.id,
      actorUserId,
      action: 'ORG_CREATED',
      entityType: 'BusinessOrganization',
      entityId: organization.id,
      description: `Created business organization "${organization.name}" (${organization.status})`,
      details: { initialCafeIds, status: organization.status },
      ...reqMeta,
    });

    if (organization.status === OrganizationStatus.PENDING) {
      const admins = await prisma.user.findMany({
        where: { role: Role.ADMIN, status: 'ACTIVE' },
        select: { id: true },
        take: 10,
      });
      await Promise.allSettled(
        admins.map((a) =>
          notificationService.createNotification({
            userId: a.id,
            title: 'New Business Organization Pending Review',
            message: `${actor.name} registered "${organization.name}" and requested multi-branch organization approval.`,
            type: 'ORGANIZATION_REVIEW',
          })
        )
      );
    }

    return this.getOrganizationDetail(organization.id, actorUserId);
  }

  async listMyOrganizations(actorUserId: string) {
    const user = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, email: true, role: true },
    });
    if (!user) throw new AppError('User not found', 404);

    const memberships = await prisma.organizationMember.findMany({
      where: {
        userId: actorUserId,
        status: OrganizationMemberStatus.ACTIVE,
        organization: { status: { not: OrganizationStatus.ARCHIVED } },
      },
      include: {
        organization: {
          include: {
            policy: true,
            branches: {
              select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                status: true,
                branchCode: true,
                isFlagship: true,
                timezone: true,
              },
              orderBy: [{ isFlagship: 'desc' }, { name: 'asc' }],
            },
            _count: {
              select: {
                branches: true,
                members: { where: { status: OrganizationMemberStatus.ACTIVE } },
              },
            },
          },
        },
        branchAccess: true,
      },
      orderBy: { joinedAt: 'asc' },
    });

    // Also surface any pending unexpired invitations sent to this user's email
    const now = new Date();
    const pendingInvitations = await prisma.organizationInvitation.findMany({
      where: {
        email: { equals: user.email, mode: 'insensitive' },
        status: OrganizationInvitationStatus.PENDING,
        expiresAt: { gt: now },
      },
      include: {
        organization: { select: { id: true, name: true, slug: true, city: true, status: true } },
        invitedBy: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Also surface standalone cafes owned by the user that could be linked
    const standaloneOwnedCafes = await prisma.cafe.findMany({
      where: {
        ownerId: actorUserId,
        organizationId: null,
      },
      select: { id: true, name: true, slug: true, city: true, status: true },
      orderBy: { name: 'asc' },
    });

    const organizations = memberships.map((m) => {
      const allowedSet = new Set(m.branchAccess.map((b) => b.cafeId));
      const accessibleBranches = m.allBranchesAccess
        ? m.organization.branches
        : m.organization.branches.filter((b) => allowedSet.has(b.id));

      return {
        id: m.organization.id,
        name: m.organization.name,
        slug: m.organization.slug,
        logoUrl: m.organization.logoUrl,
        city: m.organization.city,
        country: m.organization.country,
        defaultCurrency: m.organization.defaultCurrency,
        defaultTimezone: m.organization.defaultTimezone,
        status: m.organization.status,
        suspensionReason: m.organization.suspensionReason,
        myRole: m.role,
        allBranchesAccess: m.allBranchesAccess,
        policy: m.organization.policy,
        branchCount: m.organization._count.branches,
        memberCount: m.organization._count.members,
        accessibleBranches,
        permissions: Array.from(
          organizationAuthService
            .resolveContext(m.organization.id, actorUserId)
            .then((c) => Array.from(c.permissions))
            .catch(() => []) as any
        ),
      };
    });

    // Resolve exact permissions synchronously using imported helper
    const resolvedOrgs = await Promise.all(
      memberships.map(async (m) => {
        const ctx = await organizationAuthService.resolveContext(m.organization.id, actorUserId, {
          allowSuspendedOrgRead: true,
        });
        return {
          id: m.organization.id,
          name: m.organization.name,
          slug: m.organization.slug,
          legalName: m.organization.legalName,
          description: m.organization.description,
          logoUrl: m.organization.logoUrl,
          email: m.organization.email,
          phone: m.organization.phone,
          website: m.organization.website,
          address: m.organization.address,
          city: m.organization.city,
          country: m.organization.country,
          defaultCurrency: m.organization.defaultCurrency,
          defaultTimezone: m.organization.defaultTimezone,
          status: m.organization.status,
          suspensionReason: m.organization.suspensionReason,
          ownerId: m.organization.ownerId,
          myRole: m.role,
          allBranchesAccess: m.allBranchesAccess,
          policy: m.organization.policy,
          branchCount: m.organization._count.branches,
          memberCount: m.organization._count.members,
          accessibleBranches: ctx.accessibleBranches,
          permissions: Array.from(ctx.permissions),
        };
      })
    );

    void organizations;

    return {
      organizations: resolvedOrgs,
      pendingInvitations: pendingInvitations.map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        organization: inv.organization,
        role: inv.role,
        allBranchesAccess: inv.allBranchesAccess,
        branchIds: inv.branchIds,
        invitedBy: inv.invitedBy,
        expiresAt: inv.expiresAt,
        createdAt: inv.createdAt,
      })),
      standaloneOwnedCafes,
    };
  }

  async getOrganizationDetail(organizationId: string, actorUserId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      allowSuspendedOrgRead: true,
      allowArchivedOrgAdminRead: true,
    });

    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      include: {
        policy: true,
        owner: { select: { id: true, name: true, email: true, avatarUrl: true } },
        _count: {
          select: {
            branches: true,
            members: { where: { status: OrganizationMemberStatus.ACTIVE } },
            invitations: { where: { status: OrganizationInvitationStatus.PENDING } },
            catalogProducts: { where: { isActive: true } },
          },
        },
      },
    });

    if (!org) throw new AppError('Organization not found', 404);

    return {
      ...org,
      myRole: ctx.effectiveRole,
      allBranchesAccess: ctx.isPlatformAdmin || Boolean(ctx.member?.allBranchesAccess),
      permissions: Array.from(ctx.permissions),
      accessibleBranches: ctx.accessibleBranches,
    };
  }

  async updateOrganizationProfile(
    organizationId: string,
    actorUserId: string,
    input: {
      name?: string;
      legalName?: string | null;
      description?: string | null;
      logoUrl?: string | null;
      email?: string | null;
      phone?: string | null;
      website?: string | null;
      address?: string | null;
      city?: string | null;
      country?: string;
      defaultCurrency?: string;
      defaultTimezone?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_ORG_PROFILE',
      allowSuspendedOrgRead: false,
    });

    const data: Prisma.BusinessOrganizationUpdateInput = {};
    if (input.name !== undefined) {
      const clean = sanitizePlain(input.name).trim();
      if (clean.length < 2) throw new AppError('Organization name must be at least 2 characters', 400);
      data.name = clean;
    }
    if (input.legalName !== undefined) data.legalName = input.legalName ? sanitizePlain(input.legalName).trim() : null;
    if (input.description !== undefined) data.description = input.description ? sanitizePlain(input.description).trim() : null;
    if (input.logoUrl !== undefined) data.logoUrl = input.logoUrl?.trim() || null;
    if (input.email !== undefined) data.email = input.email?.trim() || null;
    if (input.phone !== undefined) data.phone = input.phone ? sanitizePlain(input.phone).trim() : null;
    if (input.website !== undefined) data.website = input.website?.trim() || null;
    if (input.address !== undefined) data.address = input.address ? sanitizePlain(input.address).trim() : null;
    if (input.city !== undefined) data.city = input.city ? sanitizePlain(input.city).trim() : null;
    if (input.country !== undefined) data.country = sanitizePlain(input.country).trim() || 'Philippines';
    if (input.defaultCurrency !== undefined) data.defaultCurrency = validateCurrencyCode(input.defaultCurrency);
    if (input.defaultTimezone !== undefined) data.defaultTimezone = validateTimezone(input.defaultTimezone);

    const updated = await prisma.businessOrganization.update({
      where: { id: organizationId },
      data,
    });

    await this.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_PROFILE_UPDATED',
      entityType: 'BusinessOrganization',
      entityId: organizationId,
      description: `Updated organization profile settings`,
      details: { updatedFields: Object.keys(data) },
      ...reqMeta,
    });

    return updated;
  }

  async updateOrganizationPolicy(
    organizationId: string,
    actorUserId: string,
    input: {
      catalogSharingEnabled?: boolean;
      branchPriceOverrideAllowed?: boolean;
      consolidatedInventoryVisible?: boolean;
      crossBranchTransfersEnabled?: boolean;
      requireTransferApproval?: boolean;
      allowOrgWidePromotions?: boolean;
      loyaltyScope?: OrganizationLoyaltyScope;
      allowBranchManagersInvite?: boolean;
      allowBranchManagersExportAnalytics?: boolean;
      allowStaffViewInventory?: boolean;
      defaultLowStockThreshold?: number;
      allowUnscheduledAttendance?: boolean;
      lateArrivalGraceMinutes?: number;
      earlyDepartureGraceMinutes?: number;
      dailyOvertimeThresholdHours?: number;
      weeklyOvertimeThresholdHours?: number;
      geofencingEnabled?: boolean;
      requirePurchaseRequestApproval?: boolean;
      requirePurchaseOrderApproval?: boolean;
      preventSelfApproveProcurement?: boolean;
      allowBranchManagersApprovePo?: boolean;
      branchManagerPoApprovalLimit?: number | null;
      financeManagerPoApprovalLimit?: number | null;
      operationsManagerPoApprovalLimit?: number | null;
      procurementDefaultCurrency?: string;
      autoFlagOverDelivery?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_ORG_POLICIES',
      allowSuspendedOrgRead: false,
    });

    if (
      input.defaultLowStockThreshold !== undefined &&
      (!Number.isInteger(input.defaultLowStockThreshold) || input.defaultLowStockThreshold < 0)
    ) {
      throw new AppError('defaultLowStockThreshold must be a non-negative integer', 400);
    }
    if (
      input.lateArrivalGraceMinutes !== undefined &&
      (!Number.isInteger(input.lateArrivalGraceMinutes) || input.lateArrivalGraceMinutes < 0 || input.lateArrivalGraceMinutes > 240)
    ) {
      throw new AppError('lateArrivalGraceMinutes must be between 0 and 240', 400);
    }
    if (
      input.earlyDepartureGraceMinutes !== undefined &&
      (!Number.isInteger(input.earlyDepartureGraceMinutes) || input.earlyDepartureGraceMinutes < 0 || input.earlyDepartureGraceMinutes > 240)
    ) {
      throw new AppError('earlyDepartureGraceMinutes must be between 0 and 240', 400);
    }
    if (
      input.dailyOvertimeThresholdHours !== undefined &&
      (Number.isNaN(input.dailyOvertimeThresholdHours) || input.dailyOvertimeThresholdHours < 1 || input.dailyOvertimeThresholdHours > 24)
    ) {
      throw new AppError('dailyOvertimeThresholdHours must be between 1 and 24', 400);
    }
    if (
      input.weeklyOvertimeThresholdHours !== undefined &&
      (Number.isNaN(input.weeklyOvertimeThresholdHours) || input.weeklyOvertimeThresholdHours < 1 || input.weeklyOvertimeThresholdHours > 168)
    ) {
      throw new AppError('weeklyOvertimeThresholdHours must be between 1 and 168', 400);
    }
    for (const [label, limitVal] of [
      ['branchManagerPoApprovalLimit', input.branchManagerPoApprovalLimit],
      ['financeManagerPoApprovalLimit', input.financeManagerPoApprovalLimit],
      ['operationsManagerPoApprovalLimit', input.operationsManagerPoApprovalLimit],
    ] as Array<[string, number | null | undefined]>) {
      if (limitVal !== undefined && limitVal !== null && (Number.isNaN(limitVal) || limitVal < 0)) {
        throw new AppError(`${label} must be a non-negative monetary amount`, 400);
      }
    }
    const cleanProcurementCurrency =
      input.procurementDefaultCurrency !== undefined
        ? validateCurrencyCode(input.procurementDefaultCurrency)
        : undefined;

    const updated = await prisma.organizationPolicy.upsert({
      where: { organizationId },
      update: {
        ...(input.catalogSharingEnabled !== undefined ? { catalogSharingEnabled: input.catalogSharingEnabled } : {}),
        ...(input.branchPriceOverrideAllowed !== undefined ? { branchPriceOverrideAllowed: input.branchPriceOverrideAllowed } : {}),
        ...(input.consolidatedInventoryVisible !== undefined ? { consolidatedInventoryVisible: input.consolidatedInventoryVisible } : {}),
        ...(input.crossBranchTransfersEnabled !== undefined ? { crossBranchTransfersEnabled: input.crossBranchTransfersEnabled } : {}),
        ...(input.requireTransferApproval !== undefined ? { requireTransferApproval: input.requireTransferApproval } : {}),
        ...(input.allowOrgWidePromotions !== undefined ? { allowOrgWidePromotions: input.allowOrgWidePromotions } : {}),
        ...(input.loyaltyScope !== undefined ? { loyaltyScope: input.loyaltyScope } : {}),
        ...(input.allowBranchManagersInvite !== undefined ? { allowBranchManagersInvite: input.allowBranchManagersInvite } : {}),
        ...(input.allowBranchManagersExportAnalytics !== undefined
          ? { allowBranchManagersExportAnalytics: input.allowBranchManagersExportAnalytics }
          : {}),
        ...(input.allowStaffViewInventory !== undefined ? { allowStaffViewInventory: input.allowStaffViewInventory } : {}),
        ...(input.defaultLowStockThreshold !== undefined
          ? { defaultLowStockThreshold: input.defaultLowStockThreshold }
          : {}),
        ...(input.allowUnscheduledAttendance !== undefined
          ? { allowUnscheduledAttendance: input.allowUnscheduledAttendance }
          : {}),
        ...(input.lateArrivalGraceMinutes !== undefined
          ? { lateArrivalGraceMinutes: input.lateArrivalGraceMinutes }
          : {}),
        ...(input.earlyDepartureGraceMinutes !== undefined
          ? { earlyDepartureGraceMinutes: input.earlyDepartureGraceMinutes }
          : {}),
        ...(input.dailyOvertimeThresholdHours !== undefined
          ? { dailyOvertimeThresholdHours: input.dailyOvertimeThresholdHours }
          : {}),
        ...(input.weeklyOvertimeThresholdHours !== undefined
          ? { weeklyOvertimeThresholdHours: input.weeklyOvertimeThresholdHours }
          : {}),
        ...(input.geofencingEnabled !== undefined
          ? { geofencingEnabled: input.geofencingEnabled }
          : {}),
        ...(input.requirePurchaseRequestApproval !== undefined
          ? { requirePurchaseRequestApproval: input.requirePurchaseRequestApproval }
          : {}),
        ...(input.requirePurchaseOrderApproval !== undefined
          ? { requirePurchaseOrderApproval: input.requirePurchaseOrderApproval }
          : {}),
        ...(input.preventSelfApproveProcurement !== undefined
          ? { preventSelfApproveProcurement: input.preventSelfApproveProcurement }
          : {}),
        ...(input.allowBranchManagersApprovePo !== undefined
          ? { allowBranchManagersApprovePo: input.allowBranchManagersApprovePo }
          : {}),
        ...(input.branchManagerPoApprovalLimit !== undefined
          ? { branchManagerPoApprovalLimit: input.branchManagerPoApprovalLimit }
          : {}),
        ...(input.financeManagerPoApprovalLimit !== undefined
          ? { financeManagerPoApprovalLimit: input.financeManagerPoApprovalLimit }
          : {}),
        ...(input.operationsManagerPoApprovalLimit !== undefined
          ? { operationsManagerPoApprovalLimit: input.operationsManagerPoApprovalLimit }
          : {}),
        ...(cleanProcurementCurrency !== undefined
          ? { procurementDefaultCurrency: cleanProcurementCurrency }
          : {}),
        ...(input.autoFlagOverDelivery !== undefined
          ? { autoFlagOverDelivery: input.autoFlagOverDelivery }
          : {}),
        updatedById: actorUserId,
      },
      create: {
        organizationId,
        catalogSharingEnabled: input.catalogSharingEnabled ?? true,
        branchPriceOverrideAllowed: input.branchPriceOverrideAllowed ?? true,
        consolidatedInventoryVisible: input.consolidatedInventoryVisible ?? true,
        crossBranchTransfersEnabled: input.crossBranchTransfersEnabled ?? true,
        requireTransferApproval: input.requireTransferApproval ?? true,
        allowOrgWidePromotions: input.allowOrgWidePromotions ?? true,
        loyaltyScope: input.loyaltyScope ?? OrganizationLoyaltyScope.BRANCH_ONLY,
        allowBranchManagersInvite: input.allowBranchManagersInvite ?? false,
        allowBranchManagersExportAnalytics: input.allowBranchManagersExportAnalytics ?? false,
        allowStaffViewInventory: input.allowStaffViewInventory ?? true,
        defaultLowStockThreshold: input.defaultLowStockThreshold ?? 5,
        allowUnscheduledAttendance: input.allowUnscheduledAttendance ?? false,
        lateArrivalGraceMinutes: input.lateArrivalGraceMinutes ?? 10,
        earlyDepartureGraceMinutes: input.earlyDepartureGraceMinutes ?? 10,
        dailyOvertimeThresholdHours: input.dailyOvertimeThresholdHours ?? 8.0,
        weeklyOvertimeThresholdHours: input.weeklyOvertimeThresholdHours ?? 40.0,
        geofencingEnabled: input.geofencingEnabled ?? false,
        requirePurchaseRequestApproval: input.requirePurchaseRequestApproval ?? true,
        requirePurchaseOrderApproval: input.requirePurchaseOrderApproval ?? true,
        preventSelfApproveProcurement: input.preventSelfApproveProcurement ?? true,
        allowBranchManagersApprovePo: input.allowBranchManagersApprovePo ?? false,
        branchManagerPoApprovalLimit: input.branchManagerPoApprovalLimit ?? 15000,
        financeManagerPoApprovalLimit: input.financeManagerPoApprovalLimit ?? 100000,
        operationsManagerPoApprovalLimit: input.operationsManagerPoApprovalLimit ?? 100000,
        procurementDefaultCurrency: cleanProcurementCurrency ?? 'PHP',
        autoFlagOverDelivery: input.autoFlagOverDelivery ?? true,
        updatedById: actorUserId,
      },
    });

    await this.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_POLICY_UPDATED',
      entityType: 'OrganizationPolicy',
      entityId: updated.id,
      description: 'Updated organization operational policies',
      details: input as Record<string, any>,
      ...reqMeta,
    });

    return updated;
  }

  async listMembersAndInvitations(organizationId: string, actorUserId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_ORG',
      allowSuspendedOrgRead: true,
    });

    const [members, invitations] = await Promise.all([
      prisma.organizationMember.findMany({
        where: { organizationId },
        include: {
          user: { select: { id: true, name: true, email: true, avatarUrl: true, role: true } },
          invitedBy: { select: { id: true, name: true } },
          branchAccess: {
            include: {
              cafe: { select: { id: true, name: true, slug: true, city: true, branchCode: true } },
            },
          },
        },
        orderBy: [{ status: 'asc' }, { joinedAt: 'asc' }],
      }),
      prisma.organizationInvitation.findMany({
        where: { organizationId },
        include: {
          invitedBy: { select: { id: true, name: true, email: true } },
          acceptedBy: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    return {
      members,
      invitations: invitations.map((inv) => ({
        id: inv.id,
        organizationId: inv.organizationId,
        email: inv.email,
        role: inv.role,
        allBranchesAccess: inv.allBranchesAccess,
        branchIds: inv.branchIds,
        status: inv.status === OrganizationInvitationStatus.PENDING && inv.expiresAt < new Date()
          ? OrganizationInvitationStatus.EXPIRED
          : inv.status,
        expiresAt: inv.expiresAt,
        invitedBy: inv.invitedBy,
        acceptedBy: inv.acceptedBy,
        acceptedAt: inv.acceptedAt,
        revokedAt: inv.revokedAt,
        createdAt: inv.createdAt,
      })),
      canManageMembers: ctx.permissions.has('MANAGE_MEMBERS'),
      canInviteMembers: ctx.permissions.has('INVITE_MEMBERS'),
      canTransferOwnership: ctx.permissions.has('TRANSFER_OWNERSHIP'),
    };
  }

  async inviteMember(
    organizationId: string,
    actorUserId: string,
    input: {
      email: string;
      role: OrganizationRole;
      allBranchesAccess?: boolean;
      branchIds?: string[];
      expiresInHours?: number;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'INVITE_MEMBERS',
      allowSuspendedOrgRead: false,
    });

    const cleanEmail = (input.email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new AppError('A valid email address is required', 400);
    }

    organizationAuthService.assertCanManageRole(ctx, input.role);

    const orgBranchIds = new Set(ctx.allBranches.map((b) => b.id));
    const requestedBranchIds = Array.from(new Set(input.branchIds || [])).filter(Boolean);
    for (const bid of requestedBranchIds) {
      if (!orgBranchIds.has(bid)) {
        throw new AppError(`Branch "${bid}" does not belong to this organization`, 400);
      }
      if (!ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess && !ctx.accessibleBranchIds.includes(bid)) {
        throw new AppError('You cannot assign access to a branch you do not manage', 403);
      }
    }

    const allowAllBranches =
      Boolean(input.allBranchesAccess) &&
      (ctx.isPlatformAdmin || Boolean(ctx.member?.allBranchesAccess)) &&
      input.role !== OrganizationRole.STAFF;

    if (!allowAllBranches && requestedBranchIds.length === 0 && ctx.allBranches.length > 0) {
      throw new AppError('Select at least one branch or grant All Branches access', 400);
    }

    // Prevent inviting existing active member
    const existingUser = await prisma.user.findUnique({
      where: { email: cleanEmail },
      select: { id: true, name: true, email: true },
    });
    if (existingUser) {
      const existingMember = await prisma.organizationMember.findUnique({
        where: {
          organizationId_userId: {
            organizationId,
            userId: existingUser.id,
          },
        },
      });
      if (existingMember && existingMember.status === OrganizationMemberStatus.ACTIVE) {
        throw new AppError('This user is already an active member of the organization', 409);
      }
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashToken(rawToken);
    const ttlHours = Math.min(24 * 30, Math.max(1, Number(input.expiresInHours) || 24 * 7));
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000);

    // Revoke any prior pending invitations to the same email for this org to prevent stale tokens
    await prisma.organizationInvitation.updateMany({
      where: {
        organizationId,
        email: { equals: cleanEmail, mode: 'insensitive' },
        status: OrganizationInvitationStatus.PENDING,
      },
      data: {
        status: OrganizationInvitationStatus.REVOKED,
        revokedAt: new Date(),
      },
    });

    const invitation = await prisma.organizationInvitation.create({
      data: {
        organizationId,
        email: cleanEmail,
        role: input.role,
        allBranchesAccess: allowAllBranches,
        branchIds: allowAllBranches ? [] : requestedBranchIds,
        tokenHash,
        invitedById: actorUserId,
        status: OrganizationInvitationStatus.PENDING,
        expiresAt,
      },
    });

    const inviter = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { name: true },
    });

    const acceptUrl = `${CLIENT_BASE}/organization?inviteToken=${rawToken}`;
    const branchSummary = allowAllBranches
      ? 'All organization branches'
      : `${requestedBranchIds.length} assigned branch(es)`;

    await Promise.allSettled([
      emailService.queueEmail(
        EmailTemplate.ORG_MEMBER_INVITED,
        cleanEmail,
        {
          recipientEmail: cleanEmail,
          organizationName: ctx.organization.name,
          inviterName: inviter?.name || 'Organization Team',
          roleLabel: input.role.replace(/_/g, ' '),
          branchSummary,
          expiresAtText: expiresAt.toISOString(),
          acceptUrl,
        },
        existingUser?.id
      ),
      ...(existingUser
        ? [
            notificationService.createNotification({
              userId: existingUser.id,
              title: `Organization Invitation: ${ctx.organization.name}`,
              message: `${inviter?.name || 'An administrator'} invited you as ${input.role.replace(/_/g, ' ')} (${branchSummary}).`,
              type: 'ORGANIZATION_INVITE',
            }),
          ]
        : []),
    ]);

    await this.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_MEMBER_INVITED',
      entityType: 'OrganizationInvitation',
      entityId: invitation.id,
      description: `Invited ${cleanEmail} as ${input.role}`,
      details: {
        email: cleanEmail,
        role: input.role,
        allBranchesAccess: allowAllBranches,
        branchIds: requestedBranchIds,
        expiresAt: expiresAt.toISOString(),
      },
      ...reqMeta,
    });

    return {
      invitation: {
        id: invitation.id,
        organizationId: invitation.organizationId,
        email: invitation.email,
        role: invitation.role,
        allBranchesAccess: invitation.allBranchesAccess,
        branchIds: invitation.branchIds,
        status: invitation.status,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
      },
      inviteToken: rawToken,
      acceptUrl,
    };
  }

  async acceptInvitation(rawToken: string, actorUserId: string, reqMeta: RequestMeta = {}) {
    const cleanToken = (rawToken || '').trim();
    if (!cleanToken) throw new AppError('Invitation token is required', 400);

    const tokenHash = hashToken(cleanToken);
    const invitation = await prisma.organizationInvitation.findUnique({
      where: { tokenHash },
      include: {
        organization: { select: { id: true, name: true, status: true } },
      },
    });

    if (!invitation) {
      throw new AppError('Invitation token is invalid or not found', 404, 'INVITE_NOT_FOUND');
    }
    if (invitation.status !== OrganizationInvitationStatus.PENDING) {
      throw new AppError(
        `This invitation has already been ${invitation.status.toLowerCase()}`,
        400,
        'INVITE_NOT_PENDING'
      );
    }
    if (invitation.expiresAt <= new Date()) {
      await prisma.organizationInvitation.update({
        where: { id: invitation.id },
        data: { status: OrganizationInvitationStatus.EXPIRED },
      });
      throw new AppError('This invitation has expired. Please request a new invitation.', 400, 'INVITE_EXPIRED');
    }

    if (invitation.organization.status === OrganizationStatus.ARCHIVED) {
      throw new AppError('This organization is no longer active', 400);
    }

    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true, email: true, status: true },
    });
    if (!actor || actor.status !== 'ACTIVE') {
      throw new AppError('Active account required', 403);
    }
    if (actor.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new AppError(
        `This invitation was issued to ${invitation.email}. Please sign in with that account to accept.`,
        403,
        'INVITE_EMAIL_MISMATCH'
      );
    }

    const member = await prisma.$transaction(async (tx) => {
      const upserted = await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId: actorUserId,
          },
        },
        update: {
          role: invitation.role,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: invitation.allBranchesAccess,
          invitedById: invitation.invitedById,
          revokedAt: null,
        },
        create: {
          organizationId: invitation.organizationId,
          userId: actorUserId,
          role: invitation.role,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: invitation.allBranchesAccess,
          invitedById: invitation.invitedById,
        },
      });

      await tx.organizationMemberBranchAccess.deleteMany({
        where: { memberId: upserted.id },
      });

      if (!invitation.allBranchesAccess && invitation.branchIds.length > 0) {
        const validBranches = await tx.cafe.findMany({
          where: {
            id: { in: invitation.branchIds },
            organizationId: invitation.organizationId,
          },
          select: { id: true },
        });
        const isStaff = invitation.role === OrganizationRole.STAFF;
        for (const b of validBranches) {
          await tx.organizationMemberBranchAccess.create({
            data: {
              memberId: upserted.id,
              cafeId: b.id,
              canManageBranch: !isStaff,
              canManageProducts: !isStaff,
              canManageInventory: true,
              canManageOrders: true,
              canManageReservations: true,
              canManageEvents: !isStaff,
              canManageMarketing: !isStaff,
              canViewAnalytics: !isStaff,
            },
          });
        }
      }

      await tx.organizationInvitation.update({
        where: { id: invitation.id },
        data: {
          status: OrganizationInvitationStatus.ACCEPTED,
          acceptedById: actorUserId,
          acceptedAt: new Date(),
        },
      });

      return upserted;
    });

    await this.recordOrgAudit({
      organizationId: invitation.organizationId,
      actorUserId,
      action: 'ORG_INVITATION_ACCEPTED',
      entityType: 'OrganizationMember',
      entityId: member.id,
      description: `${actor.email} accepted invitation as ${invitation.role}`,
      details: { invitationId: invitation.id, role: invitation.role },
      ...reqMeta,
    });

    await this.notifyOrganizationManagers(
      invitation.organizationId,
      'Organization Member Joined',
      `${actor.name} (${actor.email}) accepted their invitation to ${invitation.organization.name}.`,
      'ORGANIZATION_MEMBER',
      actorUserId
    );

    return { member, organization: invitation.organization };
  }

  async acceptInvitationById(invitationId: string, actorUserId: string, reqMeta: RequestMeta = {}) {
    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true, email: true, status: true },
    });
    if (!actor || actor.status !== 'ACTIVE') throw new AppError('Active user required', 403);

    const invitation = await prisma.organizationInvitation.findUnique({
      where: { id: invitationId },
      include: { organization: { select: { id: true, name: true, status: true } } },
    });
    if (!invitation) throw new AppError('Invitation not found', 404);
    if (invitation.email.toLowerCase() !== actor.email.toLowerCase()) {
      throw new AppError('Forbidden: This invitation belongs to another email address', 403);
    }
    if (invitation.status !== OrganizationInvitationStatus.PENDING) {
      throw new AppError(`Invitation is already ${invitation.status.toLowerCase()}`, 400);
    }
    if (invitation.expiresAt <= new Date()) {
      await prisma.organizationInvitation.update({
        where: { id: invitation.id },
        data: { status: OrganizationInvitationStatus.EXPIRED },
      });
      throw new AppError('This invitation has expired', 400);
    }

    const member = await prisma.$transaction(async (tx) => {
      const upserted = await tx.organizationMember.upsert({
        where: {
          organizationId_userId: {
            organizationId: invitation.organizationId,
            userId: actorUserId,
          },
        },
        update: {
          role: invitation.role,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: invitation.allBranchesAccess,
          revokedAt: null,
        },
        create: {
          organizationId: invitation.organizationId,
          userId: actorUserId,
          role: invitation.role,
          status: OrganizationMemberStatus.ACTIVE,
          allBranchesAccess: invitation.allBranchesAccess,
          invitedById: invitation.invitedById,
        },
      });
      await tx.organizationMemberBranchAccess.deleteMany({ where: { memberId: upserted.id } });
      if (!invitation.allBranchesAccess && invitation.branchIds.length > 0) {
        const validBranches = await tx.cafe.findMany({
          where: { id: { in: invitation.branchIds }, organizationId: invitation.organizationId },
          select: { id: true },
        });
        const isStaff = invitation.role === OrganizationRole.STAFF;
        for (const b of validBranches) {
          await tx.organizationMemberBranchAccess.create({
            data: {
              memberId: upserted.id,
              cafeId: b.id,
              canManageBranch: !isStaff,
              canManageProducts: !isStaff,
              canManageInventory: true,
              canManageOrders: true,
              canManageReservations: true,
              canManageEvents: !isStaff,
              canManageMarketing: !isStaff,
              canViewAnalytics: !isStaff,
            },
          });
        }
      }
      await tx.organizationInvitation.update({
        where: { id: invitation.id },
        data: {
          status: OrganizationInvitationStatus.ACCEPTED,
          acceptedById: actorUserId,
          acceptedAt: new Date(),
        },
      });
      return upserted;
    });

    await this.recordOrgAudit({
      organizationId: invitation.organizationId,
      actorUserId,
      action: 'ORG_INVITATION_ACCEPTED',
      entityType: 'OrganizationMember',
      entityId: member.id,
      description: `${actor.email} accepted invitation as ${invitation.role}`,
      ...reqMeta,
    });

    return { member, organization: invitation.organization };
  }

  async revokeInvitation(
    organizationId: string,
    invitationId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'INVITE_MEMBERS',
      allowSuspendedOrgRead: true,
    });

    const inv = await prisma.organizationInvitation.findFirst({
      where: { id: invitationId, organizationId },
    });
    if (!inv) throw new AppError('Invitation not found', 404);
    if (inv.status !== OrganizationInvitationStatus.PENDING) {
      throw new AppError(`Cannot revoke invitation in status ${inv.status}`, 400);
    }

    const updated = await prisma.organizationInvitation.update({
      where: { id: inv.id },
      data: { status: OrganizationInvitationStatus.REVOKED, revokedAt: new Date() },
    });

    await this.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'ORG_INVITATION_REVOKED',
      entityType: 'OrganizationInvitation',
      entityId: inv.id,
      description: `Revoked invitation for ${inv.email}`,
      ...reqMeta,
    });

    return updated;
  }

  async updateMemberRoleAndAccess(
    organizationId: string,
    memberId: string,
    actorUserId: string,
    input: {
      role?: OrganizationRole;
      status?: OrganizationMemberStatus;
      allBranchesAccess?: boolean;
      branchAccess?: Array<{
        cafeId: string;
        canManageBranch?: boolean;
        canManageProducts?: boolean;
        canManageInventory?: boolean;
        canManageOrders?: boolean;
        canManageReservations?: boolean;
        canManageEvents?: boolean;
        canManageMarketing?: boolean;
        canViewAnalytics?: boolean;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_MEMBERS',
      allowSuspendedOrgRead: true,
    });

    const target = await prisma.organizationMember.findFirst({
      where: { id: memberId, organizationId },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
    if (!target) throw new AppError('Organization member not found', 404);

    if (target.role === OrganizationRole.ORGANIZATION_OWNER) {
      throw new AppError(
        'Cannot modify Organization Owner directly; use Transfer Ownership instead',
        403,
        'OWNER_PROTECTED'
      );
    }

    const nextRole = input.role ?? target.role;
    organizationAuthService.assertCanManageRole(ctx, nextRole, target);

    const orgBranchIds = new Set(ctx.allBranches.map((b) => b.id));
    if (input.branchAccess) {
      for (const ba of input.branchAccess) {
        if (!orgBranchIds.has(ba.cafeId)) {
          throw new AppError(`Branch "${ba.cafeId}" does not belong to this organization`, 400);
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const m = await tx.organizationMember.update({
        where: { id: target.id },
        data: {
          role: nextRole,
          status: input.status ?? target.status,
          allBranchesAccess:
            input.allBranchesAccess !== undefined ? input.allBranchesAccess : target.allBranchesAccess,
          revokedAt: input.status === OrganizationMemberStatus.REVOKED ? new Date() : target.revokedAt,
        },
      });

      if (input.branchAccess !== undefined) {
        await tx.organizationMemberBranchAccess.deleteMany({
          where: { memberId: target.id },
        });
        if (!m.allBranchesAccess && input.branchAccess.length > 0) {
          for (const ba of input.branchAccess) {
            await tx.organizationMemberBranchAccess.create({
              data: {
                memberId: target.id,
                cafeId: ba.cafeId,
                canManageBranch: ba.canManageBranch ?? true,
                canManageProducts: ba.canManageProducts ?? true,
                canManageInventory: ba.canManageInventory ?? true,
                canManageOrders: ba.canManageOrders ?? true,
                canManageReservations: ba.canManageReservations ?? true,
                canManageEvents: ba.canManageEvents ?? true,
                canManageMarketing: ba.canManageMarketing ?? false,
                canViewAnalytics: ba.canViewAnalytics ?? true,
              },
            });
          }
        }
      }

      return tx.organizationMember.findUnique({
        where: { id: target.id },
        include: {
          user: { select: { id: true, name: true, email: true } },
          branchAccess: {
            include: { cafe: { select: { id: true, name: true, slug: true } } },
          },
        },
      });
    });

    await Promise.allSettled([
      this.recordOrgAudit({
        organizationId,
        actorUserId,
        action: 'ORG_MEMBER_UPDATED',
        entityType: 'OrganizationMember',
        entityId: target.id,
        description: `Updated member ${target.user.email}: role=${nextRole}, rank=${ROLE_RANK[nextRole]}`,
        details: {
          targetUserId: target.userId,
          previousRole: target.role,
          nextRole,
          status: updated?.status,
          allBranchesAccess: updated?.allBranchesAccess,
        },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: target.userId,
        title: `Organization Role Updated: ${ctx.organization.name}`,
        message: `Your organization role is now ${nextRole.replace(/_/g, ' ')} (${updated?.status}).`,
        type: 'ORGANIZATION_ROLE',
      }),
    ]);

    return updated;
  }

  async revokeMember(
    organizationId: string,
    memberId: string,
    actorUserId: string,
    reqMeta: RequestMeta = {}
  ) {
    return this.updateMemberRoleAndAccess(
      organizationId,
      memberId,
      actorUserId,
      { status: OrganizationMemberStatus.REVOKED },
      reqMeta
    );
  }

  async transferOwnership(
    organizationId: string,
    actorUserId: string,
    targetMemberId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'TRANSFER_OWNERSHIP',
      allowSuspendedOrgRead: true,
    });

    const target = await prisma.organizationMember.findFirst({
      where: {
        id: targetMemberId,
        organizationId,
        status: OrganizationMemberStatus.ACTIVE,
      },
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    if (!target) {
      throw new AppError('Target active organization member not found', 404);
    }
    if (target.userId === ctx.organization.ownerId) {
      throw new AppError('Selected member is already the organization owner', 400);
    }

    const previousOwnerId = ctx.organization.ownerId;

    await prisma.$transaction(async (tx) => {
      await tx.businessOrganization.update({
        where: { id: organizationId },
        data: { ownerId: target.userId },
      });

      await tx.organizationMember.updateMany({
        where: {
          organizationId,
          userId: previousOwnerId,
        },
        data: {
          role: OrganizationRole.ORGANIZATION_ADMIN,
          allBranchesAccess: true,
        },
      });

      await tx.organizationMember.update({
        where: { id: target.id },
        data: {
          role: OrganizationRole.ORGANIZATION_OWNER,
          allBranchesAccess: true,
        },
      });
    });

    await Promise.allSettled([
      this.recordOrgAudit({
        organizationId,
        actorUserId,
        action: 'ORG_OWNERSHIP_TRANSFERRED',
        entityType: 'BusinessOrganization',
        entityId: organizationId,
        description: `Transferred organization ownership from ${previousOwnerId} to ${target.user.email}`,
        details: { previousOwnerId, newOwnerId: target.userId, targetMemberId: target.id },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: target.userId,
        title: `Ownership Transferred: ${ctx.organization.name}`,
        message: `You are now the Organization Owner of ${ctx.organization.name}.`,
        type: 'ORGANIZATION_OWNERSHIP',
      }),
      notificationService.createNotification({
        userId: previousOwnerId,
        title: `Ownership Transferred: ${ctx.organization.name}`,
        message: `Ownership of ${ctx.organization.name} has been transferred to ${target.user.name}. Your role is now Organization Admin.`,
        type: 'ORGANIZATION_OWNERSHIP',
      }),
    ]);

    return this.getOrganizationDetail(organizationId, actorUserId);
  }

  async listAuditEvents(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; action?: string; limit?: number }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_AUDIT_LOG',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
      allowArchivedOrgAdminRead: true,
    });

    const events = await prisma.organizationAuditEvent.findMany({
      where: {
        organizationId,
        ...(filters?.cafeId
          ? { cafeId: filters.cafeId }
          : !ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess
          ? { OR: [{ cafeId: null }, { cafeId: { in: ctx.accessibleBranchIds } }] }
          : {}),
        ...(filters?.action ? { action: filters.action } : {}),
      },
      include: {
        actor: { select: { id: true, name: true, email: true } },
        cafe: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(200, Math.max(1, filters?.limit || 80)),
    });

    return events;
  }

  // =========================================================================
  // ADMIN PLATFORM ORGANIZATION GOVERNANCE
  // =========================================================================

  async adminListOrganizations(filters?: { status?: OrganizationStatus; search?: string }) {
    const where: Prisma.BusinessOrganizationWhereInput = {
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.search
        ? {
            OR: [
              { name: { contains: filters.search, mode: 'insensitive' } },
              { slug: { contains: filters.search, mode: 'insensitive' } },
              { legalName: { contains: filters.search, mode: 'insensitive' } },
              { email: { contains: filters.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orgs = await prisma.businessOrganization.findMany({
      where,
      include: {
        owner: { select: { id: true, name: true, email: true } },
        policy: true,
        _count: {
          select: {
            branches: true,
            members: { where: { status: OrganizationMemberStatus.ACTIVE } },
            inventoryTransfers: true,
            promotionalCampaigns: true,
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });

    return orgs;
  }

  async adminGetOrganizationDetail(organizationId: string) {
    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      include: {
        owner: { select: { id: true, name: true, email: true, role: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        suspendedBy: { select: { id: true, name: true, email: true } },
        policy: true,
        branches: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            status: true,
            branchCode: true,
            isFlagship: true,
            ownerId: true,
            owner: { select: { id: true, name: true, email: true } },
            createdAt: true,
          },
          orderBy: [{ isFlagship: 'desc' }, { name: 'asc' }],
        },
        members: {
          include: {
            user: { select: { id: true, name: true, email: true, role: true } },
            branchAccess: {
              include: { cafe: { select: { id: true, name: true, slug: true } } },
            },
          },
          orderBy: { joinedAt: 'asc' },
        },
        auditEvents: {
          include: {
            actor: { select: { id: true, name: true, email: true } },
            cafe: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
      },
    });
    if (!org) throw new AppError('Business organization not found', 404);
    return org;
  }

  async adminApproveOrganization(
    organizationId: string,
    adminUserId: string,
    notes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    if (!org) throw new AppError('Organization not found', 404);
    if (org.status === OrganizationStatus.ARCHIVED) {
      throw new AppError('Archived organizations cannot be approved directly', 400);
    }

    const updated = await prisma.businessOrganization.update({
      where: { id: organizationId },
      data: {
        status: OrganizationStatus.ACTIVE,
        approvedAt: new Date(),
        approvedById: adminUserId,
        suspensionReason: null,
        suspendedAt: null,
      },
    });

    await Promise.allSettled([
      this.recordOrgAudit({
        organizationId,
        actorUserId: adminUserId,
        action: 'ADMIN_ORG_APPROVED',
        entityType: 'BusinessOrganization',
        entityId: organizationId,
        description: notes ? `Approved organization: ${sanitizePlain(notes)}` : 'Organization approved by administrator',
        details: { previousStatus: org.status, notes },
        ...reqMeta,
      }),
      notificationService.createNotification({
        userId: org.ownerId,
        title: `Organization Approved: ${org.name}`,
        message: `Your multi-branch organization "${org.name}" has been approved and is now ACTIVE.`,
        type: 'ORGANIZATION_STATUS',
      }),
      emailService.queueEmail(
        EmailTemplate.ORG_STATUS_UPDATED,
        org.owner.email,
        {
          recipientName: org.owner.name,
          organizationName: org.name,
          statusLabel: 'ACTIVE',
          reason: notes,
          manageUrl: `${CLIENT_BASE}/organization`,
        },
        org.ownerId
      ),
    ]);

    return updated;
  }

  async adminSuspendOrganization(
    organizationId: string,
    adminUserId: string,
    reason: string,
    publicRestrictionsNotes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const cleanReason = sanitizePlain(reason || '').trim();
    if (cleanReason.length < 5) {
      throw new AppError('Suspension reason must be at least 5 characters', 400);
    }

    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    if (!org) throw new AppError('Organization not found', 404);

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.businessOrganization.update({
        where: { id: organizationId },
        data: {
          status: OrganizationStatus.SUSPENDED,
          suspensionReason: cleanReason,
          suspendedAt: new Date(),
          suspendedById: adminUserId,
        },
      });
      await tx.organizationPolicy.upsert({
        where: { organizationId },
        update: {
          publicRestrictionsNotes: publicRestrictionsNotes
            ? sanitizePlain(publicRestrictionsNotes).trim()
            : 'Public branch storefronts and organization promotional campaigns are paused while this organization is suspended.',
          updatedById: adminUserId,
        },
        create: {
          organizationId,
          publicRestrictionsNotes: publicRestrictionsNotes
            ? sanitizePlain(publicRestrictionsNotes).trim()
            : 'Public branch storefronts and organization promotional campaigns are paused while this organization is suspended.',
          updatedById: adminUserId,
        },
      });
      return next;
    });

    await Promise.allSettled([
      this.recordOrgAudit({
        organizationId,
        actorUserId: adminUserId,
        action: 'ADMIN_ORG_SUSPENDED',
        entityType: 'BusinessOrganization',
        entityId: organizationId,
        description: `Suspended organization: ${cleanReason}`,
        details: { reason: cleanReason, publicRestrictionsNotes },
        ...reqMeta,
      }),
      this.notifyOrganizationManagers(
        organizationId,
        `Organization Suspended: ${org.name}`,
        `Platform administration suspended "${org.name}". Reason: ${cleanReason}. Public visibility is restricted while historical orders remain preserved.`,
        'ORGANIZATION_STATUS'
      ),
      emailService.queueEmail(
        EmailTemplate.ORG_STATUS_UPDATED,
        org.owner.email,
        {
          recipientName: org.owner.name,
          organizationName: org.name,
          statusLabel: 'SUSPENDED',
          reason: cleanReason,
          manageUrl: `${CLIENT_BASE}/organization`,
        },
        org.ownerId
      ),
    ]);

    return updated;
  }

  async adminRestoreOrganization(
    organizationId: string,
    adminUserId: string,
    notes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      include: { owner: { select: { id: true, name: true, email: true } } },
    });
    if (!org) throw new AppError('Organization not found', 404);

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.businessOrganization.update({
        where: { id: organizationId },
        data: {
          status: OrganizationStatus.ACTIVE,
          suspensionReason: null,
          suspendedAt: null,
          archivedAt: null,
          approvedAt: org.approvedAt || new Date(),
          approvedById: org.approvedById || adminUserId,
        },
      });
      await tx.organizationPolicy.updateMany({
        where: { organizationId },
        data: { publicRestrictionsNotes: null, updatedById: adminUserId },
      });
      return next;
    });

    await Promise.allSettled([
      this.recordOrgAudit({
        organizationId,
        actorUserId: adminUserId,
        action: 'ADMIN_ORG_RESTORED',
        entityType: 'BusinessOrganization',
        entityId: organizationId,
        description: notes ? `Restored organization: ${sanitizePlain(notes)}` : 'Organization restored to ACTIVE',
        details: { previousStatus: org.status, notes },
        ...reqMeta,
      }),
      this.notifyOrganizationManagers(
        organizationId,
        `Organization Restored: ${org.name}`,
        `Platform administration restored "${org.name}" to ACTIVE status.`,
        'ORGANIZATION_STATUS'
      ),
    ]);

    return updated;
  }
}

export const organizationService = new OrganizationService();
export default organizationService;
