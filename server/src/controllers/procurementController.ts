import fs from 'fs';
import path from 'path';
import { Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  GoodsReceiptStatus,
  OrganizationMemberStatus,
  PurchaseOrderAllocationMode,
  PurchaseOrderApprovalDecision,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  SupplierCommunicationChannel,
  SupplierStatus,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { PROCUREMENT_DOCS_DIR } from '../config/upload.js';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { AppError } from '../utils/AppError.js';
import { organizationAuthService } from '../services/organizationAuthService.js';
import { procurementSupplierService } from '../services/procurement/procurementSupplierService.js';
import { procurementWorkflowService } from '../services/procurement/procurementWorkflowService.js';
import { procurementReceivingService } from '../services/procurement/procurementReceivingService.js';
import { procurementPlanningService } from '../services/procurement/procurementPlanningService.js';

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

  if (memberships.length === 1) return memberships[0].organizationId;
  if (memberships.length === 0) {
    throw new AppError('No active organization membership found', 403, 'NOT_ORG_MEMBER');
  }
  throw new AppError(
    'Multiple organizations found; specify x-organization-id header or organizationId query parameter',
    400,
    'ORG_ID_REQUIRED'
  );
}

const createSupplierSchema = z.object({
  supplierCode: z.string().min(2).max(48).optional(),
  companyName: z.string().min(2).max(180),
  contactPerson: z.string().max(120).optional(),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().max(48).optional(),
  website: z.string().max(500).optional(),
  address: z.string().max(250).optional(),
  city: z.string().max(100).optional(),
  region: z.string().max(100).optional(),
  country: z.string().max(80).optional(),
  taxIdentificationNumber: z.string().max(80).optional(),
  paymentTerms: z.string().max(80).optional(),
  currency: z.string().length(3).optional(),
  notes: z.string().max(3000).optional(),
});

const updateSupplierSchema = createSupplierSchema.partial();

const createSupplierProductSchema = z.object({
  supplierId: z.string().min(1),
  cafeProductId: z.string().nullable().optional(),
  orgCatalogProductId: z.string().nullable().optional(),
  supplierProductCode: z.string().min(1).max(64),
  supplierProductName: z.string().min(2).max(180),
  description: z.string().max(2000).optional(),
  unitOfMeasure: z.string().max(40).optional(),
  purchaseUnitPrice: z.number().min(0),
  currency: z.string().length(3).optional(),
  minimumOrderQuantity: z.number().int().positive().optional(),
  leadTimeDays: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const updateSupplierProductSchema = createSupplierProductSchema
  .omit({ supplierId: true })
  .partial()
  .extend({ priceChangeReason: z.string().max(255).optional() });

const prItemSchema = z.object({
  cafeProductId: z.string().nullable().optional(),
  supplierProductId: z.string().nullable().optional(),
  suggestedSupplierId: z.string().nullable().optional(),
  productName: z.string().max(180).optional(),
  requestedQuantity: z.number().int().positive(),
  unitOfMeasure: z.string().max(40).optional(),
  estimatedUnitPrice: z.number().min(0).optional(),
  notes: z.string().max(1000).optional(),
});

const createPrSchema = z.object({
  cafeId: z.string().min(1),
  requiredDate: z.string().nullable().optional(),
  reason: z.string().min(3).max(2000),
  notes: z.string().max(2000).optional(),
  submitImmediately: z.boolean().optional(),
  items: z.array(prItemSchema).min(1),
});

const updatePrSchema = z.object({
  requiredDate: z.string().nullable().optional(),
  reason: z.string().min(3).max(2000).optional(),
  notes: z.string().max(2000).nullable().optional(),
  items: z.array(prItemSchema).min(1).optional(),
});

const poItemSchema = z.object({
  supplierProductId: z.string().nullable().optional(),
  cafeProductId: z.string().nullable().optional(),
  orgCatalogProductId: z.string().nullable().optional(),
  supplierProductCode: z.string().max(64).optional(),
  supplierProductName: z.string().max(180).optional(),
  description: z.string().max(2000).optional(),
  unitOfMeasure: z.string().max(40).optional(),
  unitPrice: z.number().min(0).optional(),
  orderedQuantity: z.number().int().positive(),
  notes: z.string().max(1000).optional(),
  branchAllocations: z
    .array(
      z.object({
        cafeId: z.string().min(1),
        cafeProductId: z.string().min(1),
        allocatedQuantity: z.number().int().positive(),
      })
    )
    .optional(),
});

const createPoSchema = z.object({
  supplierId: z.string().min(1),
  allocationMode: z.nativeEnum(PurchaseOrderAllocationMode).optional(),
  destinationCafeId: z.string().nullable().optional(),
  expectedDeliveryDate: z.string().nullable().optional(),
  currency: z.string().length(3).optional(),
  paymentTerms: z.string().max(80).optional(),
  discountAmount: z.number().min(0).optional(),
  taxRatePercent: z.number().min(0).max(100).optional(),
  shippingCost: z.number().min(0).optional(),
  notes: z.string().max(3000).optional(),
  items: z.array(poItemSchema).min(1),
});

const updatePoSchema = createPoSchema.partial();

const receiptLineSchema = z.object({
  purchaseOrderItemId: z.string().min(1),
  branchAllocationId: z.string().nullable().optional(),
  receivedQuantity: z.number().int().min(0),
  damagedQuantity: z.number().int().min(0).optional(),
  rejectedQuantity: z.number().int().min(0).optional(),
  missingQuantity: z.number().int().min(0).optional(),
  batchNumber: z.string().max(80).nullable().optional(),
  expirationDate: z.string().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

const createReceiptSchema = z.object({
  purchaseOrderId: z.string().min(1),
  cafeId: z.string().min(1),
  supplierDeliveryRef: z.string().max(120).nullable().optional(),
  deliveryDate: z.string().nullable().optional(),
  notes: z.string().max(3000).nullable().optional(),
  documentUrls: z.array(z.string().max(1000)).optional(),
  idempotencyKey: z.string().max(128).optional(),
  confirmImmediately: z.boolean().optional(),
  items: z.array(receiptLineSchema).min(1),
});

const updateReceiptSchema = z.object({
  supplierDeliveryRef: z.string().max(120).nullable().optional(),
  deliveryDate: z.string().nullable().optional(),
  notes: z.string().max(3000).nullable().optional(),
  documentUrls: z.array(z.string().max(1000)).optional(),
  items: z.array(receiptLineSchema).min(1).optional(),
});

const upsertReorderConfigSchema = z.object({
  cafeId: z.string().min(1),
  cafeProductId: z.string().min(1),
  minimumStockLevel: z.number().int().min(0),
  reorderPoint: z.number().int().min(0),
  targetStockLevel: z.number().int().min(1),
  preferredSupplierId: z.string().nullable().optional(),
  preferredSupplierProductId: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
});

class ProcurementController {
  async getDashboard(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementPlanningService.getProcurementDashboard(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Suppliers ----
  async listSuppliers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementSupplierService.listSuppliers(orgId, req.user!.id, {
        search: req.query.search as string | undefined,
        status: req.query.status as SupplierStatus | 'ALL' | undefined,
        includeArchived: req.query.includeArchived === 'true',
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async checkDuplicateSuppliers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          companyName: z.string().optional(),
          email: z.string().optional(),
          phone: z.string().optional(),
          excludeSupplierId: z.string().optional(),
        }),
        req.body
      );
      const data = await procurementSupplierService.checkDuplicateSuppliers(orgId, req.user!.id, body);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getSupplierDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementSupplierService.getSupplierDetail(orgId, req.user!.id, req.params.supplierId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createSupplier(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createSupplierSchema, req.body);
      const data = await procurementSupplierService.createSupplier(
        orgId,
        req.user!.id,
        { ...body, email: body.email || undefined },
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateSupplier(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateSupplierSchema, req.body);
      const data = await procurementSupplierService.updateSupplier(
        orgId,
        req.user!.id,
        req.params.supplierId,
        { ...body, email: body.email === '' ? null : body.email },
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateSupplierStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const { status } = parseOrThrow(z.object({ status: z.nativeEnum(SupplierStatus) }), req.body);
      const data = await procurementSupplierService.updateSupplierStatus(
        orgId,
        req.user!.id,
        req.params.supplierId,
        status,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async logSupplierCommunication(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          purchaseOrderId: z.string().optional(),
          channel: z.nativeEnum(SupplierCommunicationChannel).optional(),
          recipientEmail: z.string().email().optional(),
          subject: z.string().min(2).max(200),
          notes: z.string().max(3000).optional(),
        }),
        req.body
      );
      const data = await procurementSupplierService.logSupplierCommunication(
        orgId,
        req.user!.id,
        req.params.supplierId,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Supplier Product Catalog ----
  async listSupplierProducts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementSupplierService.listSupplierProducts(orgId, req.user!.id, {
        supplierId: req.query.supplierId as string | undefined,
        cafeProductId: req.query.cafeProductId as string | undefined,
        orgCatalogProductId: req.query.orgCatalogProductId as string | undefined,
        activeOnly: req.query.activeOnly === 'true',
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async compareSupplierPrices(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementSupplierService.compareSupplierPrices(orgId, req.user!.id, {
        cafeProductId: req.query.cafeProductId as string | undefined,
        orgCatalogProductId: req.query.orgCatalogProductId as string | undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createSupplierProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createSupplierProductSchema, req.body);
      const data = await procurementSupplierService.createSupplierProduct(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateSupplierProduct(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateSupplierProductSchema, req.body);
      const data = await procurementSupplierService.updateSupplierProduct(
        orgId,
        req.user!.id,
        req.params.supplierProductId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Purchase Requests ----
  async listPurchaseRequests(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.listPurchaseRequests(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        status: req.query.status as PurchaseRequestStatus | 'ALL' | undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getPurchaseRequestDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.getPurchaseRequestDetail(
        orgId,
        req.user!.id,
        req.params.requestId
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createPurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createPrSchema, req.body);
      const data = await procurementWorkflowService.createPurchaseRequest(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updatePurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updatePrSchema, req.body);
      const data = await procurementWorkflowService.updatePurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async submitPurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.submitPurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async reviewPurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.reviewPurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async approvePurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.approvePurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        req.body?.notes,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async rejectPurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const { reason } = parseOrThrow(z.object({ reason: z.string().min(3).max(2000) }), req.body);
      const data = await procurementWorkflowService.rejectPurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelPurchaseRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.cancelPurchaseRequest(
        orgId,
        req.user!.id,
        req.params.requestId,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async convertPurchaseRequestToPo(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          supplierId: z.string().min(1),
          expectedDeliveryDate: z.string().nullable().optional(),
          paymentTerms: z.string().max(80).optional(),
          discountAmount: z.number().min(0).optional(),
          taxRatePercent: z.number().min(0).max(100).optional(),
          shippingCost: z.number().min(0).optional(),
          notes: z.string().max(3000).optional(),
          itemOverrides: z
            .array(
              z.object({
                purchaseRequestItemId: z.string().min(1),
                supplierProductId: z.string().optional(),
                orderedQuantity: z.number().int().positive().optional(),
                unitPrice: z.number().min(0).optional(),
              })
            )
            .optional(),
        }),
        req.body
      );
      const data = await procurementWorkflowService.convertPurchaseRequestToPo(
        orgId,
        req.user!.id,
        req.params.requestId,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Purchase Orders & Approvals ----
  async listPurchaseOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.listPurchaseOrders(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        supplierId: req.query.supplierId as string | undefined,
        status: req.query.status as PurchaseOrderStatus | 'ALL' | undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getPurchaseOrderDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.getPurchaseOrderDetail(orgId, req.user!.id, req.params.poId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async downloadPurchaseOrderPdf(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const file = await procurementWorkflowService.generatePurchaseOrderPdf(orgId, req.user!.id, req.params.poId);
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.send(file.buffer);
    } catch (err) {
      next(err);
    }
  }

  async createPurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createPoSchema, req.body);
      const data = await procurementWorkflowService.createPurchaseOrder(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateDraftPurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updatePoSchema, req.body);
      const data = await procurementWorkflowService.updateDraftPurchaseOrder(
        orgId,
        req.user!.id,
        req.params.poId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async submitPurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.submitPurchaseOrder(
        orgId,
        req.user!.id,
        req.params.poId,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async approvePurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.decidePurchaseOrderApproval(
        orgId,
        req.user!.id,
        req.params.poId,
        { decision: PurchaseOrderApprovalDecision.APPROVED, reason: req.body?.reason },
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async rejectPurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const { reason } = parseOrThrow(z.object({ reason: z.string().min(3).max(2000) }), req.body);
      const data = await procurementWorkflowService.decidePurchaseOrderApproval(
        orgId,
        req.user!.id,
        req.params.poId,
        { decision: PurchaseOrderApprovalDecision.REJECTED, reason },
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async decidePoApproval(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          decision: z.nativeEnum(PurchaseOrderApprovalDecision),
          reason: z.string().max(2000).optional(),
        }),
        req.body
      );
      const data = await procurementWorkflowService.decidePurchaseOrderApproval(
        orgId,
        req.user!.id,
        req.params.poId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listPendingApprovals(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const [orders, requests] = await Promise.all([
        procurementWorkflowService.listPurchaseOrders(orgId, req.user!.id, {
          status: PurchaseOrderStatus.PENDING_APPROVAL,
        }),
        procurementWorkflowService.listPurchaseRequests(orgId, req.user!.id, {
          status: PurchaseRequestStatus.SUBMITTED,
        }),
      ]);
      res.json({ success: true, data: { pendingPurchaseOrders: orders, pendingPurchaseRequests: requests } });
    } catch (err) {
      next(err);
    }
  }

  async markPurchaseOrderSent(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          sendEmail: z.boolean().optional(),
          recipientEmail: z.string().email().optional().or(z.literal('')),
          message: z.string().max(3000).optional(),
        }),
        req.body || {}
      );
      const data = await procurementWorkflowService.markPurchaseOrderSent(
        orgId,
        req.user!.id,
        req.params.poId,
        { ...body, recipientEmail: body.recipientEmail || undefined },
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelPurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.cancelPurchaseOrder(
        orgId,
        req.user!.id,
        req.params.poId,
        req.body?.reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async closePurchaseOrder(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementWorkflowService.closePurchaseOrder(
        orgId,
        req.user!.id,
        req.params.poId,
        req.body?.reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Goods Receiving & Documents ----
  async getEligibleOrdersForReceiving(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementReceivingService.getEligibleOrdersForReceiving(
        orgId,
        req.user!.id,
        req.query.cafeId as string | undefined
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async listGoodsReceipts(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementReceivingService.listGoodsReceipts(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        purchaseOrderId: req.query.purchaseOrderId as string | undefined,
        status: req.query.status as GoodsReceiptStatus | 'ALL' | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async getGoodsReceiptDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementReceivingService.getGoodsReceiptDetail(
        orgId,
        req.user!.id,
        req.params.receiptId
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async createReceivingSession(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(createReceiptSchema, req.body);
      const data = await procurementReceivingService.createReceivingSession(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async updateDraftGoodsReceipt(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(updateReceiptSchema, req.body);
      const data = await procurementReceivingService.updateDraftGoodsReceipt(
        orgId,
        req.user!.id,
        req.params.receiptId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async confirmGoodsReceipt(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(z.object({ idempotencyKey: z.string().max(128).optional() }), req.body || {});
      const data = await procurementReceivingService.confirmGoodsReceipt(
        orgId,
        req.user!.id,
        req.params.receiptId,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async cancelGoodsReceipt(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementReceivingService.cancelGoodsReceipt(
        orgId,
        req.user!.id,
        req.params.receiptId,
        req.body?.reason,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async uploadDeliveryDocument(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      await organizationAuthService.resolveContext(orgId, req.user!.id, {
        requiredPermission: 'RECEIVE_GOODS',
        allowSuspendedOrgRead: false,
      });
      if (!req.file) {
        throw new AppError('No delivery document file uploaded', 400);
      }
      const filename = path.basename(req.file.filename);
      res.status(201).json({
        success: true,
        data: {
          filename,
          url: `/api/organization/procurement/receiving/documents/${filename}`,
          originalName: req.file.originalname,
          mimeType: req.file.mimetype,
          size: req.file.size,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  async downloadDeliveryDocument(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      await organizationAuthService.resolveContext(orgId, req.user!.id, {
        requiredPermission: 'VIEW_PROCUREMENT',
        allowSuspendedOrgRead: true,
      });

      const safeName = path.basename(String(req.params.filename || ''));
      if (!safeName || safeName !== req.params.filename) {
        throw new AppError('Invalid filename', 400);
      }

      const resolvedRoot = path.resolve(PROCUREMENT_DOCS_DIR);
      const resolvedPath = path.resolve(resolvedRoot, safeName);
      if (!resolvedPath.startsWith(resolvedRoot + path.sep)) {
        throw new AppError('Access denied', 403);
      }
      if (!fs.existsSync(resolvedPath)) {
        throw new AppError('Document not found', 404);
      }

      res.sendFile(resolvedPath);
    } catch (err) {
      next(err);
    }
  }

  // ---- Reorder Planning & Explicit Conversion ----
  async listReorderPlanning(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementPlanningService.listReorderPlanning(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        onlyNeedsReorder: req.query.onlyNeedsReorder === 'true',
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async upsertReorderConfig(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(upsertReorderConfigSchema, req.body);
      const data = await procurementPlanningService.upsertReorderConfig(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async convertReorderToRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          cafeId: z.string().min(1),
          requiredDate: z.string().nullable().optional(),
          reason: z.string().max(2000).optional(),
          submitImmediately: z.boolean().optional(),
          items: z
            .array(
              z.object({
                cafeProductId: z.string().min(1),
                quantity: z.number().int().positive(),
                supplierProductId: z.string().nullable().optional(),
              })
            )
            .min(1),
        }),
        req.body
      );
      const data = await procurementPlanningService.convertSuggestionsToPurchaseRequest(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async convertReorderToOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const body = parseOrThrow(
        z.object({
          notes: z.string().max(2000).optional(),
          items: z
            .array(
              z.object({
                cafeId: z.string().min(1),
                cafeProductId: z.string().min(1),
                supplierId: z.string().min(1),
                supplierProductId: z.string().nullable().optional(),
                quantity: z.number().int().positive(),
              })
            )
            .min(1),
        }),
        req.body
      );
      const data = await procurementPlanningService.convertSuggestionsToPurchaseOrders(
        orgId,
        req.user!.id,
        body,
        getReqMeta(req)
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  // ---- Reports & Exports ----
  async getReports(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const data = await procurementPlanningService.getProcurementReports(orgId, req.user!.id, {
        cafeId: req.query.cafeId as string | undefined,
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  async exportReportCsv(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const orgId = await resolveOrgIdFromReq(req);
      const rawType = String(req.query.reportType || 'orders').toLowerCase();
      const reportType: 'orders' | 'suppliers' | 'discrepancies' =
        rawType === 'suppliers'
          ? 'suppliers'
          : rawType === 'discrepancies'
          ? 'discrepancies'
          : 'orders';

      const file = await procurementPlanningService.exportProcurementCsv(
        orgId,
        req.user!.id,
        reportType,
        {
          cafeId: req.query.cafeId as string | undefined,
          from: req.query.from as string | undefined,
          to: req.query.to as string | undefined,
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
}

export const procurementController = new ProcurementController();
export default procurementController;
