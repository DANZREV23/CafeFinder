import { Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  BiExportFormat,
  CafeStatus,
  CampaignType,
  DiscountValueType,
  EventType,
  InventoryTransactionType,
  InventoryTransferStatus,
  OrganizationLoyaltyScope,
  OrganizationMemberStatus,
  OrganizationRole,
  OrganizationStatus,
} from '@prisma/client';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { AppError } from '../utils/AppError.js';
import { organizationService } from '../services/organizationService.js';
import { organizationOperationsService } from '../services/organizationOperationsService.js';
import { organizationAnalyticsService } from '../services/organizationAnalyticsService.js';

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

const createOrgSchema = z.object({
  name: z.string().min(2).max(150),
  legalName: z.string().max(180).optional(),
  description: z.string().max(2000).optional(),
  logoUrl: z.string().max(1000).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(48).optional(),
  website: z.string().max(500).optional(),
  address: z.string().max(250).optional(),
  city: z.string().max(100).optional(),
  country: z.string().max(80).optional(),
  defaultCurrency: z.string().length(3).optional(),
  defaultTimezone: z.string().max(64).optional(),
  initialCafeIds: z.array(z.string()).optional(),
});

const updateOrgSchema = createOrgSchema.partial();

const updatePolicySchema = z.object({
  catalogSharingEnabled: z.boolean().optional(),
  branchPriceOverrideAllowed: z.boolean().optional(),
  consolidatedInventoryVisible: z.boolean().optional(),
  crossBranchTransfersEnabled: z.boolean().optional(),
  requireTransferApproval: z.boolean().optional(),
  allowOrgWidePromotions: z.boolean().optional(),
  loyaltyScope: z.nativeEnum(OrganizationLoyaltyScope).optional(),
  allowBranchManagersInvite: z.boolean().optional(),
  allowBranchManagersExportAnalytics: z.boolean().optional(),
  allowStaffViewInventory: z.boolean().optional(),
  defaultLowStockThreshold: z.number().int().min(0).max(10000).optional(),
  allowUnscheduledAttendance: z.boolean().optional(),
  lateArrivalGraceMinutes: z.number().int().min(0).max(240).optional(),
  earlyDepartureGraceMinutes: z.number().int().min(0).max(240).optional(),
  dailyOvertimeThresholdHours: z.number().min(1).max(24).optional(),
  weeklyOvertimeThresholdHours: z.number().min(1).max(168).optional(),
  geofencingEnabled: z.boolean().optional(),
  requirePurchaseRequestApproval: z.boolean().optional(),
  requirePurchaseOrderApproval: z.boolean().optional(),
  preventSelfApproveProcurement: z.boolean().optional(),
  allowBranchManagersApprovePo: z.boolean().optional(),
  branchManagerPoApprovalLimit: z.number().min(0).nullable().optional(),
  financeManagerPoApprovalLimit: z.number().min(0).nullable().optional(),
  operationsManagerPoApprovalLimit: z.number().min(0).nullable().optional(),
  procurementDefaultCurrency: z.string().length(3).optional(),
  autoFlagOverDelivery: z.boolean().optional(),
});

const inviteMemberSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(OrganizationRole),
  allBranchesAccess: z.boolean().optional(),
  branchIds: z.array(z.string()).optional(),
  expiresInHours: z.number().int().min(1).max(720).optional(),
});

const updateMemberSchema = z.object({
  role: z.nativeEnum(OrganizationRole).optional(),
  status: z.nativeEnum(OrganizationMemberStatus).optional(),
  allBranchesAccess: z.boolean().optional(),
  branchAccess: z
    .array(
      z.object({
        cafeId: z.string(),
        canManageBranch: z.boolean().optional(),
        canManageProducts: z.boolean().optional(),
        canManageInventory: z.boolean().optional(),
        canManageOrders: z.boolean().optional(),
        canManageReservations: z.boolean().optional(),
        canManageEvents: z.boolean().optional(),
        canManageMarketing: z.boolean().optional(),
        canViewAnalytics: z.boolean().optional(),
      })
    )
    .optional(),
});

const createBranchSchema = z.object({
  name: z.string().min(2).max(150),
  branchCode: z.string().max(40).optional(),
  isFlagship: z.boolean().optional(),
  shortDescription: z.string().max(500).optional(),
  description: z.string().max(3000).optional(),
  address: z.string().min(2).max(250),
  city: z.string().min(2).max(100),
  state: z.string().max(100).optional(),
  country: z.string().max(80).optional(),
  postalCode: z.string().max(30).optional(),
  phone: z.string().max(48).optional(),
  email: z.string().email().optional(),
  website: z.string().max(500).optional(),
  priceRange: z.number().int().min(1).max(4).optional(),
  isOpen247: z.boolean().optional(),
  publishImmediately: z.boolean().optional(),
  pickupTimezone: z.string().max(64).optional(),
  timezone: z.string().max(64).optional(),
});

const linkBranchSchema = z.object({
  cafeId: z.string().min(1),
  branchCode: z.string().max(40).optional(),
  isFlagship: z.boolean().optional(),
});

const updateBranchSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  branchCode: z.string().max(40).nullable().optional(),
  isFlagship: z.boolean().optional(),
  status: z.nativeEnum(CafeStatus).optional(),
  branchStatusNotes: z.string().max(500).nullable().optional(),
  address: z.string().min(2).max(250).optional(),
  city: z.string().min(2).max(100).optional(),
  phone: z.string().max(48).nullable().optional(),
  email: z.string().email().nullable().optional(),
  storeEnabled: z.boolean().optional(),
  allowPickup: z.boolean().optional(),
  allowLocalDelivery: z.boolean().optional(),
  allowShipping: z.boolean().optional(),
  pickupTimezone: z.string().max(64).optional(),
  timezone: z.string().max(64).optional(),
});

const catalogProductSchema = z.object({
  name: z.string().min(2).max(150),
  shortDescription: z.string().max(500).optional(),
  description: z.string().max(3000).optional(),
  categoryName: z.string().max(100).optional(),
  baseSku: z.string().max(60).optional(),
  defaultPrice: z.number().min(0),
  defaultCompareAtPrice: z.number().min(0).nullable().optional(),
  defaultCurrency: z.string().length(3).optional(),
  defaultRequiresShipping: z.boolean().optional(),
  defaultAvailableForPickup: z.boolean().optional(),
  defaultTrackInventory: z.boolean().optional(),
  defaultLowStockThreshold: z.number().int().min(0).optional(),
  coverImageUrl: z.string().max(1000).optional(),
  assignToBranchIds: z.array(z.string()).optional(),
});

const branchOverrideSchema = z.object({
  isAvailable: z.boolean().optional(),
  useCustomPrice: z.boolean().optional(),
  overridePrice: z.number().min(0).nullable().optional(),
  useCustomSku: z.boolean().optional(),
  overrideSku: z.string().max(60).nullable().optional(),
  overrideRequiresShipping: z.boolean().nullable().optional(),
  overrideAvailableForPickup: z.boolean().nullable().optional(),
  overrideLowStockThreshold: z.number().int().min(0).nullable().optional(),
  lockFromCatalogSync: z.boolean().optional(),
});

const adjustInventorySchema = z.object({
  deltaQuantity: z.number().int().refine((n) => n !== 0, 'deltaQuantity must be non-zero'),
  type: z.nativeEnum(InventoryTransactionType).optional(),
  reason: z.string().max(500).optional(),
});

const createTransferSchema = z.object({
  sourceCafeId: z.string().min(1),
  destinationCafeId: z.string().min(1),
  notes: z.string().max(1000).optional(),
  idempotencyKey: z.string().max(128).optional(),
  items: z
    .array(
      z.object({
        sourceProductId: z.string().min(1),
        destinationProductId: z.string().optional(),
        requestedQuantity: z.number().int().positive(),
        notes: z.string().max(300).optional(),
      })
    )
    .min(1),
});

const createOrgPromoSchema = z.object({
  name: z.string().min(2).max(150),
  description: z.string().min(2).max(2000),
  campaignType: z.nativeEnum(CampaignType).optional(),
  discountValueType: z.nativeEnum(DiscountValueType).optional(),
  discountValue: z.number().min(0),
  maxDiscountAmount: z.number().min(0).nullable().optional(),
  minOrderAmount: z.number().min(0).nullable().optional(),
  startAt: z.string(),
  endAt: z.string(),
  eligibleBranchIds: z.array(z.string()).min(1),
  couponCode: z.string().min(3).max(64).optional(),
  activateImmediately: z.boolean().optional(),
  usageLimitTotal: z.number().int().positive().nullable().optional(),
  usageLimitPerCustomer: z.number().int().positive().nullable().optional(),
});

const configureLoyaltySchema = z.object({
  primaryCafeId: z.string().min(1),
  name: z.string().min(2).max(120),
  description: z.string().max(1000).optional(),
  pointsPerVisit: z.number().int().min(1).max(1000).optional(),
  minimumRedemptionPoints: z.number().int().min(1).max(100000).optional(),
  loyaltyScope: z.nativeEnum(OrganizationLoyaltyScope),
  participatingBranchIds: z.array(z.string()),
  activateProgram: z.boolean().optional(),
});

const createEventSchema = z.object({
  cafeId: z.string().min(1),
  title: z.string().min(2).max(150),
  description: z.string().min(2).max(3000),
  eventType: z.nativeEnum(EventType).optional(),
  startAt: z.string(),
  endAt: z.string(),
  location: z.string().max(250).optional(),
  capacity: z.number().int().positive().optional(),
  price: z.number().min(0).optional(),
  currency: z.string().length(3).optional(),
});

class OrganizationController {
  // ---- Organization Lifecycle & Discovery ----
  async listMyOrganizations(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.listMyOrganizations(req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createOrganization(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createOrgSchema, req.body);
      const data = await organizationService.createOrganization(req.user!.id, body, getReqMeta(req));
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getOrganizationDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.getOrganizationDetail(req.params.orgId, req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateOrganizationProfile(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(updateOrgSchema, req.body);
      const data = await organizationService.updateOrganizationProfile(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateOrganizationPolicy(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(updatePolicySchema, req.body);
      const data = await organizationService.updateOrganizationPolicy(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Members, Invitations & Ownership Transfer ----
  async listMembers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.listMembersAndInvitations(req.params.orgId, req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async inviteMember(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(inviteMemberSchema, req.body);
      const data = await organizationService.inviteMember(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async acceptInvitationByToken(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const token = z.string().min(10).parse(req.body?.token);
      const data = await organizationService.acceptInvitation(token, req.user!.id, getReqMeta(req));
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async acceptInvitationById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.acceptInvitationById(
        req.params.invitationId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async revokeInvitation(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.revokeInvitation(
        req.params.orgId,
        req.params.invitationId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateMember(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(updateMemberSchema, req.body);
      const data = await organizationService.updateMemberRoleAndAccess(
        req.params.orgId,
        req.params.memberId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async revokeMember(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.revokeMember(
        req.params.orgId,
        req.params.memberId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async transferOwnership(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const targetMemberId = z.string().min(1).parse(req.body?.targetMemberId);
      const data = await organizationService.transferOwnership(
        req.params.orgId,
        req.user!.id,
        targetMemberId,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listAuditEvents(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.listAuditEvents(req.params.orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        action: req.query.action as string | undefined,
        limit: req.query.limit ? Number(req.query.limit) : undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Branches ----
  async listBranches(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listBranches(req.params.orgId, req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createBranch(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createBranchSchema, req.body);
      const data = await organizationOperationsService.createBranch(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async linkBranch(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(linkBranchSchema, req.body);
      const data = await organizationOperationsService.linkExistingCafeAsBranch(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async unlinkBranch(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.unlinkBranch(
        req.params.orgId,
        req.params.cafeId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateBranch(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(updateBranchSchema, req.body);
      const data = await organizationOperationsService.updateBranchSettings(
        req.params.orgId,
        req.params.cafeId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Shared Catalog & Branch Overrides ----
  async listCatalog(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listCatalogProducts(req.params.orgId, req.user!.id);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createCatalogProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(catalogProductSchema, req.body);
      const data = await organizationOperationsService.createCatalogProduct(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateCatalogProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(
        catalogProductSchema.partial().extend({
          isActive: z.boolean().optional(),
          syncToBranches: z.boolean().optional(),
        }),
        req.body
      );
      const data = await organizationOperationsService.updateCatalogProduct(
        req.params.orgId,
        req.params.catalogProductId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async assignCatalogToBranches(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const branchIds = z.array(z.string().min(1)).min(1).parse(req.body?.branchIds);
      const data = await organizationOperationsService.assignCatalogProductToBranches(
        req.params.orgId,
        req.params.catalogProductId,
        req.user!.id,
        branchIds,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateBranchProductOverride(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(branchOverrideSchema, req.body);
      const data = await organizationOperationsService.updateBranchProductOverride(
        req.params.orgId,
        req.params.cafeId,
        req.params.productId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Inventory & Stock Transfers ----
  async getInventory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.getConsolidatedInventory(
        req.params.orgId,
        req.user!.id,
        {
          cafeId: req.query.cafeId as string | undefined,
          lowStockOnly: req.query.lowStockOnly === 'true',
          search: req.query.search as string | undefined,
        }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async adjustInventory(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(adjustInventorySchema, req.body);
      const data = await organizationOperationsService.adjustBranchInventory(
        req.params.orgId,
        req.params.cafeId,
        req.params.productId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listTransfers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listInventoryTransfers(
        req.params.orgId,
        req.user!.id,
        {
          cafeId: req.query.cafeId as string | undefined,
          status: req.query.status as InventoryTransferStatus | undefined,
        }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createTransferSchema, req.body);
      const data = await organizationOperationsService.createInventoryTransfer(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async approveTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.approveInventoryTransfer(
        req.params.orgId,
        req.params.transferId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async rejectTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const reason = String(req.body?.reason || 'Transfer rejected');
      const data = await organizationOperationsService.rejectInventoryTransfer(
        req.params.orgId,
        req.params.transferId,
        req.user!.id,
        reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async dispatchTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.dispatchInventoryTransfer(
        req.params.orgId,
        req.params.transferId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async receiveTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.receiveInventoryTransfer(
        req.params.orgId,
        req.params.transferId,
        req.user!.id,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelTransfer(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.cancelInventoryTransfer(
        req.params.orgId,
        req.params.transferId,
        req.user!.id,
        req.body?.reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Orders, Reservations & Events ----
  async listOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listOrganizationOrders(
        req.params.orgId,
        req.user!.id,
        {
          cafeId: req.query.cafeId as string | undefined,
          status: req.query.status as string | undefined,
          paymentStatus: req.query.paymentStatus as string | undefined,
          fulfillmentMethod: req.query.fulfillmentMethod as string | undefined,
          search: req.query.search as string | undefined,
          from: req.query.from as string | undefined,
          to: req.query.to as string | undefined,
          page: req.query.page ? Number(req.query.page) : undefined,
          limit: req.query.limit ? Number(req.query.limit) : undefined,
        }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listReservationsAndEvents(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listOrganizationReservationsAndEvents(
        req.params.orgId,
        req.user!.id,
        { cafeId: req.query.cafeId as string | undefined }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createBranchEvent(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createEventSchema, req.body);
      const data = await organizationOperationsService.createBranchEvent(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Marketing, Ads & Loyalty ----
  async listMarketing(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationOperationsService.listOrganizationMarketing(
        req.params.orgId,
        req.user!.id,
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createPromotionalCampaign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(createOrgPromoSchema, req.body);
      const data = await organizationOperationsService.createOrganizationPromotionalCampaign(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async configureLoyalty(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = parseOrThrow(configureLoyaltySchema, req.body);
      const data = await organizationOperationsService.configureOrganizationLoyalty(
        req.params.orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Analytics & Exports ----
  async getAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationAnalyticsService.getOrganizationOverviewAnalytics(
        req.params.orgId,
        req.user!.id,
        {
          cafeId: req.query.cafeId as string | undefined,
          preset: req.query.preset as string | undefined,
          from: req.query.from as string | undefined,
          to: req.query.to as string | undefined,
          timezone: req.query.timezone as string | undefined,
          granularity: req.query.granularity as string | undefined,
        }
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async exportAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const formatRaw = String(req.query.format || req.body?.format || 'CSV').toUpperCase();
      const format =
        formatRaw === 'XLSX'
          ? BiExportFormat.XLSX
          : formatRaw === 'PDF'
          ? BiExportFormat.PDF
          : BiExportFormat.CSV;

      const file = await organizationAnalyticsService.exportOrganizationAnalytics(
        req.params.orgId,
        req.user!.id,
        format,
        {
          cafeId: (req.query.cafeId || req.body?.cafeId) as string | undefined,
          preset: (req.query.preset || req.body?.preset) as string | undefined,
          from: (req.query.from || req.body?.from) as string | undefined,
          to: (req.query.to || req.body?.to) as string | undefined,
          timezone: (req.query.timezone || req.body?.timezone) as string | undefined,
        },
        getReqMeta(req)
      );

      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.send(file.buffer);
    } catch (err) {
      next(err);
    }
  }

  // ---- Admin Governance Endpoints ----
  async adminListOrganizations(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.adminListOrganizations({
        status: req.query.status as OrganizationStatus | undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async adminGetOrganizationDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.adminGetOrganizationDetail(req.params.orgId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async adminApproveOrganization(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.adminApproveOrganization(
        req.params.orgId,
        req.user!.id,
        req.body?.notes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async adminSuspendOrganization(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const reason = z.string().min(5).parse(req.body?.reason);
      const data = await organizationService.adminSuspendOrganization(
        req.params.orgId,
        req.user!.id,
        reason,
        req.body?.publicRestrictionsNotes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async adminRestoreOrganization(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await organizationService.adminRestoreOrganization(
        req.params.orgId,
        req.user!.id,
        req.body?.notes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
}

export const organizationController = new OrganizationController();
export default organizationController;
