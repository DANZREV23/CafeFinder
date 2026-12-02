import {
  BusinessOrganization,
  OrganizationMember,
  OrganizationMemberBranchAccess,
  OrganizationMemberStatus,
  OrganizationPolicy,
  OrganizationRole,
  OrganizationStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';

export type OrganizationPermission =
  | 'VIEW_ORG'
  | 'MANAGE_ORG_PROFILE'
  | 'MANAGE_ORG_POLICIES'
  | 'MANAGE_MEMBERS'
  | 'INVITE_MEMBERS'
  | 'TRANSFER_OWNERSHIP'
  | 'MANAGE_BRANCHES'
  | 'MANAGE_CATALOG'
  | 'MANAGE_BRANCH_PRODUCTS'
  | 'VIEW_INVENTORY'
  | 'MANAGE_INVENTORY'
  | 'APPROVE_INVENTORY_TRANSFERS'
  | 'VIEW_ORDERS'
  | 'MANAGE_ORDERS'
  | 'VIEW_RESERVATIONS_EVENTS'
  | 'MANAGE_RESERVATIONS_EVENTS'
  | 'VIEW_MARKETING'
  | 'MANAGE_MARKETING'
  | 'MANAGE_LOYALTY'
  | 'VIEW_ANALYTICS'
  | 'EXPORT_ANALYTICS'
  | 'VIEW_AUDIT_LOG'
  | 'VIEW_STAFF'
  | 'MANAGE_STAFF_ASSIGNMENTS'
  | 'VIEW_SCHEDULES'
  | 'MANAGE_SCHEDULES'
  | 'PUBLISH_SCHEDULES'
  | 'APPROVE_LEAVE'
  | 'APPROVE_SHIFT_SWAPS'
  | 'VIEW_ATTENDANCE'
  | 'APPROVE_ATTENDANCE_CORRECTIONS'
  | 'EXPORT_ATTENDANCE'
  | 'MANAGE_BRANCH_OPERATIONS'
  | 'VIEW_SENSITIVE_INCIDENTS'
  | 'VIEW_PROCUREMENT'
  | 'MANAGE_SUPPLIERS'
  | 'MANAGE_SUPPLIER_CATALOG'
  | 'CREATE_PURCHASE_REQUESTS'
  | 'APPROVE_PURCHASE_REQUESTS'
  | 'MANAGE_PURCHASE_ORDERS'
  | 'APPROVE_PURCHASE_ORDERS'
  | 'RECEIVE_GOODS'
  | 'MANAGE_REORDER_PLANNING'
  | 'EXPORT_PROCUREMENT';

export const ROLE_RANK: Record<OrganizationRole, number> = {
  ORGANIZATION_OWNER: 100,
  ORGANIZATION_ADMIN: 80,
  OPERATIONS_MANAGER: 60,
  FINANCE_MANAGER: 60,
  MARKETING_MANAGER: 60,
  BRANCH_MANAGER: 40,
  STAFF: 20,
};

const ROLE_PERMISSIONS: Record<OrganizationRole, Set<OrganizationPermission>> = {
  ORGANIZATION_OWNER: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'MANAGE_ORG_PROFILE',
    'MANAGE_ORG_POLICIES',
    'MANAGE_MEMBERS',
    'INVITE_MEMBERS',
    'TRANSFER_OWNERSHIP',
    'MANAGE_BRANCHES',
    'MANAGE_CATALOG',
    'MANAGE_BRANCH_PRODUCTS',
    'VIEW_INVENTORY',
    'MANAGE_INVENTORY',
    'APPROVE_INVENTORY_TRANSFERS',
    'VIEW_ORDERS',
    'MANAGE_ORDERS',
    'VIEW_RESERVATIONS_EVENTS',
    'MANAGE_RESERVATIONS_EVENTS',
    'VIEW_MARKETING',
    'MANAGE_MARKETING',
    'MANAGE_LOYALTY',
    'VIEW_ANALYTICS',
    'EXPORT_ANALYTICS',
    'VIEW_AUDIT_LOG',
    'VIEW_STAFF',
    'MANAGE_STAFF_ASSIGNMENTS',
    'VIEW_SCHEDULES',
    'MANAGE_SCHEDULES',
    'PUBLISH_SCHEDULES',
    'APPROVE_LEAVE',
    'APPROVE_SHIFT_SWAPS',
    'VIEW_ATTENDANCE',
    'APPROVE_ATTENDANCE_CORRECTIONS',
    'EXPORT_ATTENDANCE',
    'MANAGE_BRANCH_OPERATIONS',
    'VIEW_SENSITIVE_INCIDENTS',
    'VIEW_PROCUREMENT',
    'MANAGE_SUPPLIERS',
    'MANAGE_SUPPLIER_CATALOG',
    'CREATE_PURCHASE_REQUESTS',
    'APPROVE_PURCHASE_REQUESTS',
    'MANAGE_PURCHASE_ORDERS',
    'APPROVE_PURCHASE_ORDERS',
    'RECEIVE_GOODS',
    'MANAGE_REORDER_PLANNING',
    'EXPORT_PROCUREMENT',
  ]),
  ORGANIZATION_ADMIN: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'MANAGE_ORG_PROFILE',
    'MANAGE_ORG_POLICIES',
    'MANAGE_MEMBERS',
    'INVITE_MEMBERS',
    'MANAGE_BRANCHES',
    'MANAGE_CATALOG',
    'MANAGE_BRANCH_PRODUCTS',
    'VIEW_INVENTORY',
    'MANAGE_INVENTORY',
    'APPROVE_INVENTORY_TRANSFERS',
    'VIEW_ORDERS',
    'MANAGE_ORDERS',
    'VIEW_RESERVATIONS_EVENTS',
    'MANAGE_RESERVATIONS_EVENTS',
    'VIEW_MARKETING',
    'MANAGE_MARKETING',
    'MANAGE_LOYALTY',
    'VIEW_ANALYTICS',
    'EXPORT_ANALYTICS',
    'VIEW_AUDIT_LOG',
    'VIEW_STAFF',
    'MANAGE_STAFF_ASSIGNMENTS',
    'VIEW_SCHEDULES',
    'MANAGE_SCHEDULES',
    'PUBLISH_SCHEDULES',
    'APPROVE_LEAVE',
    'APPROVE_SHIFT_SWAPS',
    'VIEW_ATTENDANCE',
    'APPROVE_ATTENDANCE_CORRECTIONS',
    'EXPORT_ATTENDANCE',
    'MANAGE_BRANCH_OPERATIONS',
    'VIEW_SENSITIVE_INCIDENTS',
    'VIEW_PROCUREMENT',
    'MANAGE_SUPPLIERS',
    'MANAGE_SUPPLIER_CATALOG',
    'CREATE_PURCHASE_REQUESTS',
    'APPROVE_PURCHASE_REQUESTS',
    'MANAGE_PURCHASE_ORDERS',
    'APPROVE_PURCHASE_ORDERS',
    'RECEIVE_GOODS',
    'MANAGE_REORDER_PLANNING',
    'EXPORT_PROCUREMENT',
  ]),
  OPERATIONS_MANAGER: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'MANAGE_BRANCHES',
    'MANAGE_CATALOG',
    'MANAGE_BRANCH_PRODUCTS',
    'VIEW_INVENTORY',
    'MANAGE_INVENTORY',
    'APPROVE_INVENTORY_TRANSFERS',
    'VIEW_ORDERS',
    'MANAGE_ORDERS',
    'VIEW_RESERVATIONS_EVENTS',
    'MANAGE_RESERVATIONS_EVENTS',
    'VIEW_ANALYTICS',
    'EXPORT_ANALYTICS',
    'VIEW_STAFF',
    'MANAGE_STAFF_ASSIGNMENTS',
    'VIEW_SCHEDULES',
    'MANAGE_SCHEDULES',
    'PUBLISH_SCHEDULES',
    'APPROVE_LEAVE',
    'APPROVE_SHIFT_SWAPS',
    'VIEW_ATTENDANCE',
    'APPROVE_ATTENDANCE_CORRECTIONS',
    'EXPORT_ATTENDANCE',
    'MANAGE_BRANCH_OPERATIONS',
    'VIEW_SENSITIVE_INCIDENTS',
    'VIEW_PROCUREMENT',
    'MANAGE_SUPPLIERS',
    'MANAGE_SUPPLIER_CATALOG',
    'CREATE_PURCHASE_REQUESTS',
    'APPROVE_PURCHASE_REQUESTS',
    'MANAGE_PURCHASE_ORDERS',
    'APPROVE_PURCHASE_ORDERS',
    'RECEIVE_GOODS',
    'MANAGE_REORDER_PLANNING',
    'EXPORT_PROCUREMENT',
  ]),
  FINANCE_MANAGER: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'VIEW_INVENTORY',
    'VIEW_ORDERS',
    'VIEW_MARKETING',
    'VIEW_ANALYTICS',
    'EXPORT_ANALYTICS',
    'VIEW_AUDIT_LOG',
    'VIEW_STAFF',
    'VIEW_SCHEDULES',
    'VIEW_ATTENDANCE',
    'EXPORT_ATTENDANCE',
    'VIEW_PROCUREMENT',
    'APPROVE_PURCHASE_REQUESTS',
    'APPROVE_PURCHASE_ORDERS',
    'EXPORT_PROCUREMENT',
  ]),
  MARKETING_MANAGER: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'VIEW_MARKETING',
    'MANAGE_MARKETING',
    'MANAGE_LOYALTY',
    'VIEW_ANALYTICS',
  ]),
  BRANCH_MANAGER: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'MANAGE_BRANCH_PRODUCTS',
    'VIEW_INVENTORY',
    'MANAGE_INVENTORY',
    'VIEW_ORDERS',
    'MANAGE_ORDERS',
    'VIEW_RESERVATIONS_EVENTS',
    'MANAGE_RESERVATIONS_EVENTS',
    'VIEW_MARKETING',
    'MANAGE_LOYALTY',
    'VIEW_ANALYTICS',
    'VIEW_STAFF',
    'MANAGE_STAFF_ASSIGNMENTS',
    'VIEW_SCHEDULES',
    'MANAGE_SCHEDULES',
    'PUBLISH_SCHEDULES',
    'APPROVE_LEAVE',
    'APPROVE_SHIFT_SWAPS',
    'VIEW_ATTENDANCE',
    'APPROVE_ATTENDANCE_CORRECTIONS',
    'MANAGE_BRANCH_OPERATIONS',
    'VIEW_SENSITIVE_INCIDENTS',
    'VIEW_PROCUREMENT',
    'CREATE_PURCHASE_REQUESTS',
    'APPROVE_PURCHASE_REQUESTS',
    'MANAGE_PURCHASE_ORDERS',
    'RECEIVE_GOODS',
    'MANAGE_REORDER_PLANNING',
  ]),
  STAFF: new Set<OrganizationPermission>([
    'VIEW_ORG',
    'VIEW_INVENTORY',
    'VIEW_ORDERS',
    'MANAGE_ORDERS',
    'VIEW_RESERVATIONS_EVENTS',
    'MANAGE_RESERVATIONS_EVENTS',
    'VIEW_PROCUREMENT',
    'CREATE_PURCHASE_REQUESTS',
    'RECEIVE_GOODS',
  ]),
};

export interface OrgBranchSummary {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: string;
  branchCode: string | null;
  isFlagship: boolean;
  ownerId: string | null;
  timezone: string;
}

export interface ResolvedOrgContext {
  organization: BusinessOrganization & { policy: OrganizationPolicy | null };
  member: (OrganizationMember & { branchAccess: OrganizationMemberBranchAccess[] }) | null;
  isPlatformAdmin: boolean;
  effectiveRole: OrganizationRole | 'PLATFORM_ADMIN';
  permissions: Set<OrganizationPermission>;
  allBranches: OrgBranchSummary[];
  accessibleBranchIds: string[];
  accessibleBranches: OrgBranchSummary[];
  branchAccessByCafeId: Map<string, OrganizationMemberBranchAccess>;
}

export function getPermissionsForOrgRole(
  role: OrganizationRole,
  policy?: OrganizationPolicy | null
): Set<OrganizationPermission> {
  const perms = new Set(ROLE_PERMISSIONS[role] || []);

  if (role === OrganizationRole.BRANCH_MANAGER && policy) {
    if (policy.allowBranchManagersInvite) {
      perms.add('INVITE_MEMBERS');
    }
    if (policy.allowBranchManagersExportAnalytics) {
      perms.add('EXPORT_ANALYTICS');
      perms.add('EXPORT_ATTENDANCE');
      perms.add('EXPORT_PROCUREMENT');
    }
    if (policy.allowBranchManagersApprovePo) {
      perms.add('APPROVE_PURCHASE_ORDERS');
    }
  }

  if (role === OrganizationRole.STAFF && policy && !policy.allowStaffViewInventory) {
    perms.delete('VIEW_INVENTORY');
  }

  return perms;
}

class OrganizationAuthService {
  async resolveContext(
    organizationId: string,
    actorUserId: string,
    options?: {
      requiredPermission?: OrganizationPermission;
      requestedCafeId?: string | null;
      allowPendingOrg?: boolean;
      allowSuspendedOrgRead?: boolean;
      allowArchivedOrgAdminRead?: boolean;
      requireActiveOrg?: boolean;
      branchCapability?: keyof Pick<
        OrganizationMemberBranchAccess,
        | 'canManageBranch'
        | 'canManageProducts'
        | 'canManageInventory'
        | 'canManageOrders'
        | 'canManageReservations'
        | 'canManageEvents'
        | 'canManageMarketing'
        | 'canViewAnalytics'
      >;
    }
  ): Promise<ResolvedOrgContext> {
    if (!organizationId || !actorUserId) {
      throw new AppError('Organization context and authentication are required', 401, 'UNAUTHORIZED');
    }

    const [actor, organization] = await Promise.all([
      prisma.user.findUnique({
        where: { id: actorUserId },
        select: { id: true, role: true, status: true },
      }),
      prisma.businessOrganization.findUnique({
        where: { id: organizationId },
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
              ownerId: true,
              timezone: true,
            },
            orderBy: [{ isFlagship: 'desc' }, { name: 'asc' }],
          },
        },
      }),
    ]);

    if (!actor || actor.status !== 'ACTIVE') {
      throw new AppError('Your account is not active', 403, 'USER_INACTIVE');
    }

    if (!organization) {
      throw new AppError('Business organization not found', 404, 'ORG_NOT_FOUND');
    }

    const isPlatformAdmin = actor.role === Role.ADMIN;

    const member = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId: actorUserId,
        },
      },
      include: {
        branchAccess: true,
      },
    });

    if (!isPlatformAdmin) {
      if (!member) {
        throw new AppError('You are not a member of this business organization', 403, 'NOT_ORG_MEMBER');
      }
      if (member.status !== OrganizationMemberStatus.ACTIVE) {
        throw new AppError(
          `Your organization membership is ${member.status.toLowerCase()}`,
          403,
          'ORG_MEMBERSHIP_INACTIVE'
        );
      }
    }

    if (organization.status === OrganizationStatus.ARCHIVED) {
      if (!(isPlatformAdmin && options?.allowArchivedOrgAdminRead)) {
        throw new AppError('This organization has been archived', 403, 'ORG_ARCHIVED');
      }
    }

    if (options?.requireActiveOrg && organization.status !== OrganizationStatus.ACTIVE) {
      if (organization.status === OrganizationStatus.SUSPENDED) {
        throw new AppError(
          `This organization is suspended${organization.suspensionReason ? `: ${organization.suspensionReason}` : ''}`,
          403,
          'ORG_SUSPENDED'
        );
      }
      if (organization.status === OrganizationStatus.PENDING) {
        throw new AppError(
          'This organization is pending administrator approval before performing live operations',
          403,
          'ORG_PENDING_APPROVAL'
        );
      }
      throw new AppError('Organization is not active', 403, 'ORG_NOT_ACTIVE');
    }

    if (
      organization.status === OrganizationStatus.SUSPENDED &&
      options?.allowSuspendedOrgRead === false &&
      !isPlatformAdmin
    ) {
      throw new AppError(
        `This organization is currently suspended${organization.suspensionReason ? `: ${organization.suspensionReason}` : ''}`,
        403,
        'ORG_SUSPENDED'
      );
    }

    const effectiveRole: OrganizationRole | 'PLATFORM_ADMIN' = isPlatformAdmin
      ? 'PLATFORM_ADMIN'
      : member!.role;

    const permissions = isPlatformAdmin
      ? new Set<OrganizationPermission>(ROLE_PERMISSIONS.ORGANIZATION_OWNER)
      : getPermissionsForOrgRole(member!.role, organization.policy);

    if (options?.requiredPermission && !permissions.has(options.requiredPermission)) {
      throw new AppError(
        `Insufficient organization permissions for this action (${options.requiredPermission})`,
        403,
        'FORBIDDEN_ORG_PERMISSION'
      );
    }

    const branchAccessByCafeId = new Map<string, OrganizationMemberBranchAccess>();
    if (member) {
      for (const ba of member.branchAccess) {
        branchAccessByCafeId.set(ba.cafeId, ba);
      }
    }

    const allBranches = organization.branches;
    let accessibleBranches: OrgBranchSummary[];

    if (isPlatformAdmin || member?.allBranchesAccess) {
      accessibleBranches = allBranches;
    } else {
      accessibleBranches = allBranches.filter((b) => {
        const ba = branchAccessByCafeId.get(b.id);
        if (!ba) return false;
        if (options?.branchCapability && !ba[options.branchCapability]) {
          return false;
        }
        return true;
      });
    }

    const accessibleBranchIds = accessibleBranches.map((b) => b.id);

    if (options?.requestedCafeId) {
      const requestedInOrg = allBranches.some((b) => b.id === options.requestedCafeId);
      if (!requestedInOrg) {
        throw new AppError(
          'The selected branch does not belong to this organization',
          403,
          'BRANCH_NOT_IN_ORG'
        );
      }
      if (!accessibleBranchIds.includes(options.requestedCafeId)) {
        throw new AppError(
          'You do not have permission to access this branch',
          403,
          'FORBIDDEN_BRANCH_ACCESS'
        );
      }
    }

    return {
      organization,
      member: member || null,
      isPlatformAdmin,
      effectiveRole,
      permissions,
      allBranches,
      accessibleBranchIds,
      accessibleBranches,
      branchAccessByCafeId,
    };
  }

  assertCanManageRole(
    actorContext: ResolvedOrgContext,
    targetRole: OrganizationRole,
    existingTargetMember?: OrganizationMember | null
  ) {
    if (actorContext.isPlatformAdmin) return;

    const actorRole = actorContext.member?.role;
    if (!actorRole) {
      throw new AppError('Organization membership required', 403);
    }

    if (existingTargetMember && existingTargetMember.userId === actorContext.member?.userId) {
      throw new AppError('You cannot modify your own role or revoke your own membership directly', 400);
    }

    if (targetRole === OrganizationRole.ORGANIZATION_OWNER) {
      throw new AppError(
        'Organization ownership can only be changed via the dedicated Transfer Ownership workflow',
        403,
        'ROLE_ESCALATION_BLOCKED'
      );
    }

    if (existingTargetMember?.role === OrganizationRole.ORGANIZATION_OWNER) {
      throw new AppError('Cannot modify the Organization Owner role directly', 403, 'OWNER_PROTECTED');
    }

    if (actorRole === OrganizationRole.BRANCH_MANAGER) {
      if (!actorContext.organization.policy?.allowBranchManagersInvite) {
        throw new AppError('Organization policy does not allow Branch Managers to invite staff', 403);
      }
      if (targetRole !== OrganizationRole.STAFF) {
        throw new AppError('Branch Managers may only invite or assign STAFF roles', 403, 'ROLE_ESCALATION_BLOCKED');
      }
      return;
    }

    if (actorRole === OrganizationRole.ORGANIZATION_ADMIN) {
      if (targetRole === OrganizationRole.ORGANIZATION_ADMIN) {
        throw new AppError('Only the Organization Owner can assign Organization Admin roles', 403, 'ROLE_ESCALATION_BLOCKED');
      }
      if (existingTargetMember?.role === OrganizationRole.ORGANIZATION_ADMIN) {
        throw new AppError('Organization Admins cannot modify other Organization Admins', 403, 'ROLE_ESCALATION_BLOCKED');
      }
    } else if (actorRole !== OrganizationRole.ORGANIZATION_OWNER) {
      throw new AppError('You do not have permission to manage organization roles', 403);
    }
  }

  async canAccessCafeViaOrg(
    userId: string,
    cafeId: string,
    capability?: keyof Pick<
      OrganizationMemberBranchAccess,
      | 'canManageBranch'
      | 'canManageProducts'
      | 'canManageInventory'
      | 'canManageOrders'
      | 'canManageReservations'
      | 'canManageEvents'
      | 'canManageMarketing'
      | 'canViewAnalytics'
    >
  ): Promise<boolean> {
    const cafe = await prisma.cafe.findUnique({
      where: { id: cafeId },
      select: { ownerId: true, organizationId: true },
    });
    if (!cafe) return false;
    if (cafe.ownerId === userId) return true;
    if (!cafe.organizationId) return false;

    const member = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: cafe.organizationId,
          userId,
        },
      },
      include: { branchAccess: true },
    });
    if (!member || member.status !== OrganizationMemberStatus.ACTIVE) return false;
    if (member.allBranchesAccess) return true;

    const branchAccess = member.branchAccess.find((b) => b.cafeId === cafeId);
    if (!branchAccess) return false;
    if (capability) return Boolean(branchAccess[capability]);
    return true;
  }

  /**
   * Resolves a user's active staff workspace across organizations/branches.
   * NOTE: Operational StaffJobTitle on StaffBranchAssignment NEVER escalates
   * OrganizationRole or OrganizationPermission.
   */
  async resolveStaffWorkspace(actorUserId: string, requestedOrganizationId?: string | null) {
    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true, email: true, role: true, status: true },
    });
    if (!actor || actor.status !== 'ACTIVE') {
      throw new AppError('Active user account required', 403, 'USER_INACTIVE');
    }

    const memberships = await prisma.organizationMember.findMany({
      where: {
        userId: actorUserId,
        status: OrganizationMemberStatus.ACTIVE,
        organization: { status: { in: [OrganizationStatus.ACTIVE, OrganizationStatus.PENDING, OrganizationStatus.SUSPENDED] } },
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
                latitude: true,
                longitude: true,
              },
              orderBy: [{ isFlagship: 'desc' }, { name: 'asc' }],
            },
          },
        },
        branchAccess: true,
        staffAssignments: {
          where: { isActive: true },
          include: {
            cafe: {
              select: {
                id: true,
                name: true,
                slug: true,
                city: true,
                status: true,
                branchCode: true,
                isFlagship: true,
                timezone: true,
                latitude: true,
                longitude: true,
              },
            },
          },
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
        },
      },
      orderBy: { joinedAt: 'asc' },
    });

    if (memberships.length === 0) {
      throw new AppError('You are not an active staff member of any business organization', 403, 'NOT_STAFF_MEMBER');
    }

    const activeMembership = requestedOrganizationId
      ? memberships.find((m) => m.organizationId === requestedOrganizationId)
      : memberships[0];

    if (!activeMembership) {
      throw new AppError('You do not belong to the requested organization', 403, 'NOT_ORG_MEMBER');
    }

    const allowedAccessSet = new Set(activeMembership.branchAccess.map((b) => b.cafeId));
    const assignmentBranchIds = new Set(activeMembership.staffAssignments.map((a) => a.cafeId));

    const branchMap = new Map<string, (typeof activeMembership.organization.branches)[number]>();
    for (const branch of activeMembership.organization.branches) {
      if (
        activeMembership.allBranchesAccess ||
        allowedAccessSet.has(branch.id) ||
        assignmentBranchIds.has(branch.id)
      ) {
        branchMap.set(branch.id, branch);
      }
    }

    const permissions = getPermissionsForOrgRole(activeMembership.role, activeMembership.organization.policy);

    return {
      actor,
      memberships: memberships.map((m) => ({
        memberId: m.id,
        organizationId: m.organizationId,
        organizationName: m.organization.name,
        organizationSlug: m.organization.slug,
        organizationStatus: m.organization.status,
        role: m.role,
        defaultTimezone: m.organization.defaultTimezone,
        branchCount: m.staffAssignments.length > 0 ? m.staffAssignments.length : m.organization.branches.length,
      })),
      activeMembership,
      organization: activeMembership.organization,
      member: activeMembership,
      assignments: activeMembership.staffAssignments,
      accessibleBranches: Array.from(branchMap.values()),
      accessibleBranchIds: Array.from(branchMap.keys()),
      permissions,
    };
  }
}

export const organizationAuthService = new OrganizationAuthService();
export default organizationAuthService;
