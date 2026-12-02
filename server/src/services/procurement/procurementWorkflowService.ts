import PDFDocument from 'pdfkit';
import {
  OrganizationMemberStatus,
  OrganizationRole,
  Prisma,
  PurchaseOrderAllocationMode,
  PurchaseOrderApprovalDecision,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  SupplierCommunicationChannel,
  SupplierStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { sanitizePlain } from '../../utils/sanitization.js';
import { organizationAuthService, ResolvedOrgContext } from '../organizationAuthService.js';
import { organizationService, RequestMeta } from '../organizationService.js';
import { notificationService } from '../notificationService.js';
import { emailService } from '../email/email.service.js';
import { EmailTemplate } from '../email/types.js';
import {
  computePoTotals,
  decimalToNumber,
  generateProcurementCode,
  toCents,
  validateIsoCurrency,
} from './procurementUtils.js';

const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

export interface CreatePurchaseRequestItemInput {
  cafeProductId?: string | null;
  supplierProductId?: string | null;
  suggestedSupplierId?: string | null;
  productName?: string;
  requestedQuantity: number;
  unitOfMeasure?: string;
  estimatedUnitPrice?: number;
  notes?: string;
}

export interface CreatePurchaseOrderItemInput {
  supplierProductId?: string | null;
  cafeProductId?: string | null;
  orgCatalogProductId?: string | null;
  supplierProductCode?: string;
  supplierProductName?: string;
  description?: string;
  unitOfMeasure?: string;
  unitPrice?: number;
  orderedQuantity: number;
  notes?: string;
  branchAllocations?: Array<{
    cafeId: string;
    cafeProductId: string;
    allocatedQuantity: number;
  }>;
}

function serializePurchaseRequest(pr: any) {
  return {
    ...pr,
    items: (pr.items || []).map((item: any) => ({
      ...item,
      estimatedUnitPrice: decimalToNumber(item.estimatedUnitPrice),
      cafeProduct: item.cafeProduct
        ? { ...item.cafeProduct, price: decimalToNumber(item.cafeProduct.price) }
        : null,
      supplierProduct: item.supplierProduct
        ? { ...item.supplierProduct, purchaseUnitPrice: decimalToNumber(item.supplierProduct.purchaseUnitPrice) }
        : null,
    })),
    convertedPurchaseOrder: pr.convertedPurchaseOrder
      ? {
          ...pr.convertedPurchaseOrder,
          grandTotal: decimalToNumber(pr.convertedPurchaseOrder.grandTotal),
        }
      : null,
  };
}

function serializePurchaseOrder(po: any) {
  return {
    ...po,
    subtotal: decimalToNumber(po.subtotal),
    discountAmount: decimalToNumber(po.discountAmount),
    taxRatePercent: decimalToNumber(po.taxRatePercent),
    taxAmount: decimalToNumber(po.taxAmount),
    shippingCost: decimalToNumber(po.shippingCost),
    grandTotal: decimalToNumber(po.grandTotal),
    items: (po.items || []).map((item: any) => ({
      ...item,
      unitPrice: decimalToNumber(item.unitPrice),
      lineTotal: decimalToNumber(item.lineTotal),
      branchAllocations: item.branchAllocations || [],
    })),
    approvals: (po.approvals || []).map((a: any) => ({
      ...a,
      approvalLimitSnapshot: a.approvalLimitSnapshot !== null ? decimalToNumber(a.approvalLimitSnapshot) : null,
      poTotalSnapshot: decimalToNumber(a.poTotalSnapshot),
    })),
    convertedFromRequest: po.convertedFromRequest
      ? {
          id: po.convertedFromRequest.id,
          requestNumber: po.convertedFromRequest.requestNumber,
          status: po.convertedFromRequest.status,
          requestedDate: po.convertedFromRequest.requestedDate,
        }
      : null,
  };
}

class ProcurementWorkflowService {
  private assertBranchAccess(ctx: ResolvedOrgContext, cafeId: string) {
    const inOrg = ctx.allBranches.some((b) => b.id === cafeId);
    if (!inOrg) {
      throw new AppError('Branch does not belong to this organization', 403, 'BRANCH_NOT_IN_ORG');
    }
    if (!ctx.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('You do not have permission to access this branch', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }
  }

  private getApprovalLimitForContext(ctx: ResolvedOrgContext): {
    allowed: boolean;
    limit: number | null;
    roleLabel: string;
  } {
    if (ctx.isPlatformAdmin) {
      return { allowed: true, limit: null, roleLabel: 'PLATFORM_ADMIN' };
    }
    const role = ctx.member?.role;
    const policy = ctx.organization.policy;
    if (!role) return { allowed: false, limit: 0, roleLabel: 'NONE' };

    if (role === OrganizationRole.ORGANIZATION_OWNER || role === OrganizationRole.ORGANIZATION_ADMIN) {
      return { allowed: true, limit: null, roleLabel: role };
    }
    if (role === OrganizationRole.OPERATIONS_MANAGER) {
      const limit =
        policy?.operationsManagerPoApprovalLimit !== null &&
        policy?.operationsManagerPoApprovalLimit !== undefined
          ? decimalToNumber(policy.operationsManagerPoApprovalLimit)
          : null;
      return { allowed: true, limit, roleLabel: role };
    }
    if (role === OrganizationRole.FINANCE_MANAGER) {
      const limit =
        policy?.financeManagerPoApprovalLimit !== null &&
        policy?.financeManagerPoApprovalLimit !== undefined
          ? decimalToNumber(policy.financeManagerPoApprovalLimit)
          : null;
      return { allowed: true, limit, roleLabel: role };
    }
    if (role === OrganizationRole.BRANCH_MANAGER) {
      if (!policy?.allowBranchManagersApprovePo) {
        return { allowed: false, limit: 0, roleLabel: role };
      }
      const limit =
        policy?.branchManagerPoApprovalLimit !== null && policy?.branchManagerPoApprovalLimit !== undefined
          ? decimalToNumber(policy.branchManagerPoApprovalLimit)
          : 0;
      return { allowed: true, limit, roleLabel: role };
    }
    return { allowed: false, limit: 0, roleLabel: role };
  }

  private async notifyPoApprovers(organizationId: string, po: any, submitterName: string) {
    const members = await prisma.organizationMember.findMany({
      where: {
        organizationId,
        status: OrganizationMemberStatus.ACTIVE,
        role: {
          in: [
            OrganizationRole.ORGANIZATION_OWNER,
            OrganizationRole.ORGANIZATION_ADMIN,
            OrganizationRole.FINANCE_MANAGER,
            OrganizationRole.OPERATIONS_MANAGER,
          ],
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });

    const org = await prisma.businessOrganization.findUnique({
      where: { id: organizationId },
      select: { name: true },
    });

    await Promise.allSettled(
      members
        .filter((m) => m.userId !== po.submittedByUserId)
        .map(async (m) => {
          await notificationService.createNotification({
            userId: m.userId,
            title: `PO Approval Needed: ${po.poNumber}`,
            message: `${submitterName} submitted purchase order ${po.poNumber} (${po.currency} ${decimalToNumber(po.grandTotal).toFixed(2)}) for approval.`,
            type: 'PROCUREMENT_PO_APPROVAL',
          });
          if (m.user?.email) {
            await emailService.queueEmail(
              EmailTemplate.PROCUREMENT_PO_APPROVAL_NEEDED,
              m.user.email,
              {
                recipientName: m.user.name,
                organizationName: org?.name || 'Organization',
                poNumber: po.poNumber,
                supplierName: po.supplier?.companyName || 'Supplier',
                grandTotalText: `${po.currency} ${decimalToNumber(po.grandTotal).toFixed(2)}`,
                submittedByName: submitterName,
                poUrl: `${CLIENT_BASE}/organization/procurement/orders/${po.id}`,
              },
              m.userId
            );
          }
        })
    );
  }

  // =========================================================================
  // PURCHASE REQUESTS
  // =========================================================================

  async listPurchaseRequests(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; status?: PurchaseRequestStatus | 'ALL'; search?: string }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const branchIds = filters?.cafeId
      ? [filters.cafeId]
      : ctx.accessibleBranchIds.length > 0
      ? ctx.accessibleBranchIds
      : ['__none__'];

    const requests = await prisma.purchaseRequest.findMany({
      where: {
        organizationId,
        cafeId: { in: branchIds },
        ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
        ...(filters?.search?.trim()
          ? {
              OR: [
                { requestNumber: { contains: filters.search.trim(), mode: 'insensitive' } },
                { reason: { contains: filters.search.trim(), mode: 'insensitive' } },
                { cafe: { name: { contains: filters.search.trim(), mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true } },
        rejectedBy: { select: { id: true, name: true } },
        convertedPurchaseOrder: { select: { id: true, poNumber: true, status: true, grandTotal: true, currency: true } },
        items: {
          include: {
            cafeProduct: { select: { id: true, name: true, sku: true, price: true } },
            supplierProduct: {
              select: {
                id: true,
                supplierId: true,
                supplierProductCode: true,
                supplierProductName: true,
                purchaseUnitPrice: true,
                currency: true,
              },
            },
            suggestedSupplier: { select: { id: true, companyName: true, supplierCode: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return requests.map(serializePurchaseRequest);
  }

  async getPurchaseRequestDetail(organizationId: string, actorUserId: string, requestId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const pr = await prisma.purchaseRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        rejectedBy: { select: { id: true, name: true, email: true } },
        convertedPurchaseOrder: {
          select: { id: true, poNumber: true, status: true, grandTotal: true, currency: true, supplierId: true },
        },
        items: {
          include: {
            cafeProduct: { select: { id: true, name: true, sku: true, price: true, stockQuantity: true } },
            supplierProduct: {
              select: {
                id: true,
                supplierId: true,
                supplierProductCode: true,
                supplierProductName: true,
                purchaseUnitPrice: true,
                currency: true,
                minimumOrderQuantity: true,
                leadTimeDays: true,
              },
            },
            suggestedSupplier: { select: { id: true, companyName: true, supplierCode: true, currency: true } },
          },
        },
      },
    });

    if (!pr) {
      throw new AppError('Purchase request not found', 404, 'PURCHASE_REQUEST_NOT_FOUND');
    }

    this.assertBranchAccess(ctx, pr.cafeId);
    return serializePurchaseRequest(pr);
  }

  private async resolvePurchaseRequestItems(
    organizationId: string,
    cafeId: string,
    items: CreatePurchaseRequestItemInput[]
  ) {
    if (!items || items.length === 0) {
      throw new AppError('Purchase request must include at least one item', 400);
    }

    const prepared: Array<{
      cafeProductId: string | null;
      supplierProductId: string | null;
      suggestedSupplierId: string | null;
      productNameSnapshot: string;
      requestedQuantity: number;
      unitOfMeasure: string;
      estimatedUnitPrice: Prisma.Decimal;
      notes: string | null;
    }> = [];

    for (const item of items) {
      if (!Number.isInteger(item.requestedQuantity) || item.requestedQuantity <= 0) {
        throw new AppError('Requested quantity must be a positive integer', 400, 'INVALID_QUANTITY');
      }

      let cafeProd: { id: string; name: string; cafeId: string } | null = null;
      if (item.cafeProductId) {
        cafeProd = await prisma.cafeProduct.findFirst({
          where: { id: item.cafeProductId, cafeId, cafe: { organizationId } },
          select: { id: true, name: true, cafeId: true },
        });
        if (!cafeProd) {
          throw new AppError('Selected branch product does not belong to the requested branch', 403);
        }
      }

      let sp: any = null;
      if (item.supplierProductId) {
        sp = await prisma.supplierProduct.findFirst({
          where: { id: item.supplierProductId, organizationId },
          include: { supplier: { select: { id: true, status: true } } },
        });
        if (!sp) {
          throw new AppError('Selected supplier product does not belong to this organization', 403);
        }
      }

      const suggestedSupplierId = item.suggestedSupplierId || sp?.supplierId || null;
      if (suggestedSupplierId) {
        const sup = await prisma.supplier.findFirst({
          where: { id: suggestedSupplierId, organizationId },
          select: { id: true },
        });
        if (!sup) {
          throw new AppError('Suggested supplier does not belong to this organization', 403);
        }
      }

      const cleanName = sanitizePlain(
        item.productName || sp?.supplierProductName || cafeProd?.name || ''
      ).trim();
      if (cleanName.length < 2) {
        throw new AppError('Each purchase request item requires a product name or catalog link', 400);
      }

      // Server-authoritative unit price estimate from supplier catalog if linked
      const estCents = sp
        ? toCents(sp.purchaseUnitPrice)
        : toCents(item.estimatedUnitPrice ?? 0);
      if (estCents < 0) {
        throw new AppError('Estimated unit price cannot be negative', 400);
      }

      prepared.push({
        cafeProductId: cafeProd?.id || sp?.cafeProductId || null,
        supplierProductId: sp?.id || null,
        suggestedSupplierId,
        productNameSnapshot: cleanName,
        requestedQuantity: item.requestedQuantity,
        unitOfMeasure: sanitizePlain(item.unitOfMeasure || sp?.unitOfMeasure || 'UNIT')
          .trim()
          .toUpperCase(),
        estimatedUnitPrice: new Prisma.Decimal(estCents).div(100).toDecimalPlaces(2),
        notes: item.notes ? sanitizePlain(item.notes).trim() : null,
      });
    }

    return prepared;
  }

  async createPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      requiredDate?: string | null;
      reason: string;
      notes?: string;
      submitImmediately?: boolean;
      items: CreatePurchaseRequestItemInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'CREATE_PURCHASE_REQUESTS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const reason = sanitizePlain(input.reason || '').trim();
    if (reason.length < 3) {
      throw new AppError('Purchase request reason is required', 400);
    }

    const preparedItems = await this.resolvePurchaseRequestItems(organizationId, input.cafeId, input.items);

    const reqNumber = generateProcurementCode('PR');
    const autoApprove =
      Boolean(input.submitImmediately) && ctx.organization.policy?.requirePurchaseRequestApproval === false;
    const status = input.submitImmediately
      ? autoApprove
        ? PurchaseRequestStatus.APPROVED
        : PurchaseRequestStatus.SUBMITTED
      : PurchaseRequestStatus.DRAFT;

    const created = await prisma.purchaseRequest.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        requestedByUserId: actorUserId,
        requestNumber: reqNumber,
        requiredDate: input.requiredDate ? new Date(input.requiredDate) : null,
        reason,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        status,
        ...(autoApprove ? { approvedByUserId: actorUserId, approvedAt: new Date() } : {}),
        items: { create: preparedItems },
      },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'PROCUREMENT_PR_CREATED',
      entityType: 'PurchaseRequest',
      entityId: created.id,
      description: `Created purchase request ${created.requestNumber} (${created.status}) with ${preparedItems.length} item(s)`,
      ...reqMeta,
    });

    if (status === PurchaseRequestStatus.SUBMITTED) {
      await organizationService.notifyOrganizationManagers(
        organizationId,
        `Purchase Request Submitted: ${created.requestNumber}`,
        `${created.requestedBy.name} submitted purchase request ${created.requestNumber} for ${created.cafe.name}.`,
        'PROCUREMENT_PR_SUBMITTED',
        actorUserId
      );
    }

    return serializePurchaseRequest(created);
  }

  async updatePurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    input: {
      requiredDate?: string | null;
      reason?: string;
      notes?: string | null;
      items?: CreatePurchaseRequestItemInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'CREATE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.purchaseRequest.findFirst({
      where: { id: requestId, organizationId },
    });
    if (!existing) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, existing.cafeId);

    if (existing.status !== PurchaseRequestStatus.DRAFT) {
      throw new AppError(`Cannot edit purchase request in status ${existing.status}`, 400, 'PR_NOT_EDITABLE');
    }

    const preparedItems = input.items
      ? await this.resolvePurchaseRequestItems(organizationId, existing.cafeId, input.items)
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      if (preparedItems) {
        await tx.purchaseRequestItem.deleteMany({ where: { purchaseRequestId: existing.id } });
      }
      return tx.purchaseRequest.update({
        where: { id: existing.id },
        data: {
          ...(input.requiredDate !== undefined
            ? { requiredDate: input.requiredDate ? new Date(input.requiredDate) : null }
            : {}),
          ...(input.reason !== undefined ? { reason: sanitizePlain(input.reason).trim() } : {}),
          ...(input.notes !== undefined ? { notes: input.notes ? sanitizePlain(input.notes).trim() : null } : {}),
          ...(preparedItems ? { items: { create: preparedItems } } : {}),
        },
        include: {
          cafe: { select: { id: true, name: true, city: true, branchCode: true } },
          requestedBy: { select: { id: true, name: true, email: true } },
          items: true,
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'PROCUREMENT_PR_UPDATED',
      entityType: 'PurchaseRequest',
      entityId: updated.id,
      description: `Updated draft purchase request ${updated.requestNumber}`,
      ...reqMeta,
    });

    return serializePurchaseRequest(updated);
  }

  async submitPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'CREATE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const pr = await prisma.purchaseRequest.findFirst({
      where: { id: requestId, organizationId },
      include: {
        cafe: { select: { id: true, name: true } },
        requestedBy: { select: { id: true, name: true } },
        items: true,
      },
    });
    if (!pr) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, pr.cafeId);

    if (pr.status !== PurchaseRequestStatus.DRAFT) {
      throw new AppError(`Only DRAFT requests can be submitted (current: ${pr.status})`, 400);
    }
    if (pr.items.length === 0) {
      throw new AppError('Cannot submit a purchase request without items', 400);
    }

    const autoApprove = ctx.organization.policy?.requirePurchaseRequestApproval === false;
    const nextStatus = autoApprove ? PurchaseRequestStatus.APPROVED : PurchaseRequestStatus.SUBMITTED;

    const updated = await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: {
        status: nextStatus,
        ...(autoApprove ? { approvedByUserId: actorUserId, approvedAt: new Date() } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: pr.cafeId,
      action: 'PROCUREMENT_PR_SUBMITTED',
      entityType: 'PurchaseRequest',
      entityId: pr.id,
      description: `Submitted purchase request ${pr.requestNumber} -> ${nextStatus}`,
      ...reqMeta,
    });

    if (nextStatus === PurchaseRequestStatus.SUBMITTED) {
      await organizationService.notifyOrganizationManagers(
        organizationId,
        `Purchase Request Pending Review: ${pr.requestNumber}`,
        `${pr.requestedBy.name} submitted ${pr.requestNumber} for ${pr.cafe.name}.`,
        'PROCUREMENT_PR_SUBMITTED',
        actorUserId
      );
    }

    return serializePurchaseRequest(updated);
  }

  async reviewPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const pr = await prisma.purchaseRequest.findFirst({ where: { id: requestId, organizationId } });
    if (!pr) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, pr.cafeId);

    if (pr.status !== PurchaseRequestStatus.SUBMITTED) {
      throw new AppError(`Only SUBMITTED requests can enter review (current: ${pr.status})`, 400);
    }

    const updated = await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: { status: PurchaseRequestStatus.UNDER_REVIEW },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: pr.cafeId,
      action: 'PROCUREMENT_PR_UNDER_REVIEW',
      entityType: 'PurchaseRequest',
      entityId: pr.id,
      description: `Marked purchase request ${pr.requestNumber} as UNDER_REVIEW`,
      ...reqMeta,
    });

    return serializePurchaseRequest(updated);
  }

  async approvePurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    notes?: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const pr = await prisma.purchaseRequest.findFirst({
      where: { id: requestId, organizationId },
      include: { cafe: { select: { name: true } } },
    });
    if (!pr) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, pr.cafeId);

    if (
      pr.status !== PurchaseRequestStatus.SUBMITTED &&
      pr.status !== PurchaseRequestStatus.UNDER_REVIEW
    ) {
      throw new AppError(`Purchase request ${pr.requestNumber} cannot be approved from status ${pr.status}`, 400);
    }

    if (
      (ctx.organization.policy?.preventSelfApproveProcurement ?? true) &&
      !ctx.isPlatformAdmin &&
      pr.requestedByUserId === actorUserId
    ) {
      throw new AppError(
        'Organization policy prohibits approving your own purchase request',
        403,
        'SELF_APPROVAL_PROHIBITED'
      );
    }

    const updated = await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: {
        status: PurchaseRequestStatus.APPROVED,
        approvedByUserId: actorUserId,
        approvedAt: new Date(),
        ...(notes ? { notes: sanitizePlain(notes).trim() } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: pr.cafeId,
      action: 'PROCUREMENT_PR_APPROVED',
      entityType: 'PurchaseRequest',
      entityId: pr.id,
      description: `Approved purchase request ${pr.requestNumber}`,
      ...reqMeta,
    });

    if (pr.requestedByUserId !== actorUserId) {
      await notificationService.createNotification({
        userId: pr.requestedByUserId,
        title: `Purchase Request Approved: ${pr.requestNumber}`,
        message: `Your purchase request ${pr.requestNumber} for ${pr.cafe.name} has been approved.`,
        type: 'PROCUREMENT_PR_APPROVED',
      });
    }

    return serializePurchaseRequest(updated);
  }

  async rejectPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    reason: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const cleanReason = sanitizePlain(reason || '').trim();
    if (cleanReason.length < 3) {
      throw new AppError('A clear rejection reason (at least 3 characters) is required', 400, 'REJECTION_REASON_REQUIRED');
    }

    const pr = await prisma.purchaseRequest.findFirst({ where: { id: requestId, organizationId } });
    if (!pr) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, pr.cafeId);

    if (
      pr.status !== PurchaseRequestStatus.SUBMITTED &&
      pr.status !== PurchaseRequestStatus.UNDER_REVIEW
    ) {
      throw new AppError(`Purchase request cannot be rejected from status ${pr.status}`, 400);
    }

    const updated = await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: {
        status: PurchaseRequestStatus.REJECTED,
        rejectionReason: cleanReason,
        rejectedByUserId: actorUserId,
        rejectedAt: new Date(),
      },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        requestedBy: { select: { id: true, name: true, email: true } },
        rejectedBy: { select: { id: true, name: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: pr.cafeId,
      action: 'PROCUREMENT_PR_REJECTED',
      entityType: 'PurchaseRequest',
      entityId: pr.id,
      description: `Rejected purchase request ${pr.requestNumber}: ${cleanReason}`,
      ...reqMeta,
    });

    if (pr.requestedByUserId !== actorUserId) {
      await notificationService.createNotification({
        userId: pr.requestedByUserId,
        title: `Purchase Request Rejected: ${pr.requestNumber}`,
        message: `Purchase request ${pr.requestNumber} was rejected. Reason: ${cleanReason}`,
        type: 'PROCUREMENT_PR_REJECTED',
      });
    }

    return serializePurchaseRequest(updated);
  }

  async cancelPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'CREATE_PURCHASE_REQUESTS',
      allowSuspendedOrgRead: false,
    });

    const pr = await prisma.purchaseRequest.findFirst({ where: { id: requestId, organizationId } });
    if (!pr) throw new AppError('Purchase request not found', 404);
    this.assertBranchAccess(ctx, pr.cafeId);

    const cancellable: PurchaseRequestStatus[] = [
      PurchaseRequestStatus.DRAFT,
      PurchaseRequestStatus.SUBMITTED,
      PurchaseRequestStatus.UNDER_REVIEW,
      PurchaseRequestStatus.APPROVED,
    ];
    if (!cancellable.includes(pr.status)) {
      throw new AppError(`Cannot cancel purchase request in status ${pr.status}`, 400);
    }

    if (pr.requestedByUserId !== actorUserId && !ctx.permissions.has('APPROVE_PURCHASE_REQUESTS')) {
      throw new AppError('Only the requester or an authorized manager can cancel this purchase request', 403);
    }

    const updated = await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: {
        status: PurchaseRequestStatus.CANCELLED,
        cancelledAt: new Date(),
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: pr.cafeId,
      action: 'PROCUREMENT_PR_CANCELLED',
      entityType: 'PurchaseRequest',
      entityId: pr.id,
      description: `Cancelled purchase request ${pr.requestNumber}`,
      ...reqMeta,
    });

    return updated;
  }

  async convertPurchaseRequestToPo(
    organizationId: string,
    actorUserId: string,
    requestId: string,
    input: {
      supplierId: string;
      expectedDeliveryDate?: string | null;
      paymentTerms?: string;
      discountAmount?: number;
      taxRatePercent?: number;
      shippingCost?: number;
      notes?: string;
      itemOverrides?: Array<{
        purchaseRequestItemId: string;
        supplierProductId?: string;
        orderedQuantity?: number;
        unitPrice?: number;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const supplier = await prisma.supplier.findFirst({
      where: { id: input.supplierId, organizationId },
    });
    if (!supplier) throw new AppError('Supplier not found in this organization', 404);
    if (supplier.status !== SupplierStatus.ACTIVE) {
      throw new AppError(`Cannot create purchase order for ${supplier.status} supplier`, 400);
    }

    const overrideMap = new Map(
      (input.itemOverrides || []).map((o) => [o.purchaseRequestItemId, o])
    );

    const createdPo = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{ id: string; status: string; cafeId: string; convertedPurchaseOrderId: string | null }>
      >`SELECT "id", "status", "cafeId", "convertedPurchaseOrderId" FROM "purchase_requests" WHERE "id" = ${requestId} AND "organizationId" = ${organizationId} FOR UPDATE`;

      const row = locked[0];
      if (!row) throw new AppError('Purchase request not found', 404);
      this.assertBranchAccess(ctx, row.cafeId);

      if (row.convertedPurchaseOrderId || row.status === PurchaseRequestStatus.CONVERTED_TO_PURCHASE_ORDER) {
        throw new AppError(
          'This purchase request has already been converted into a purchase order',
          409,
          'PR_ALREADY_CONVERTED'
        );
      }
      if (row.status !== PurchaseRequestStatus.APPROVED) {
        throw new AppError(
          `Only APPROVED purchase requests can be converted into purchase orders (current: ${row.status})`,
          400,
          'PR_NOT_APPROVED'
        );
      }

      const prFull = await tx.purchaseRequest.findUnique({
        where: { id: row.id },
        include: { items: true },
      });
      if (!prFull || prFull.items.length === 0) {
        throw new AppError('Purchase request has no items to convert', 400);
      }

      const resolvedLines: Array<{
        supplierProductId: string | null;
        cafeProductId: string | null;
        orgCatalogProductId: string | null;
        supplierProductCodeSnapshot: string;
        supplierProductNameSnapshot: string;
        descriptionSnapshot: string | null;
        unitOfMeasure: string;
        unitPrice: Prisma.Decimal;
        orderedQuantity: number;
        notes: string | null;
      }> = [];

      for (const prItem of prFull.items) {
        const ov = overrideMap.get(prItem.id);
        const qty = ov?.orderedQuantity ?? prItem.requestedQuantity;
        if (!Number.isInteger(qty) || qty <= 0) {
          throw new AppError('Ordered quantity must be a positive integer', 400);
        }

        const spId = ov?.supplierProductId || prItem.supplierProductId;
        let sp: any = null;
        if (spId) {
          sp = await tx.supplierProduct.findFirst({
            where: { id: spId, organizationId },
          });
        } else if (prItem.cafeProductId) {
          // Try matching an active supplier product from the chosen supplier for this branch product
          sp = await tx.supplierProduct.findFirst({
            where: {
              organizationId,
              supplierId: supplier.id,
              cafeProductId: prItem.cafeProductId,
              isActive: true,
            },
          });
        }

        if (sp && sp.supplierId !== supplier.id) {
          throw new AppError(
            `Supplier product "${sp.supplierProductName}" does not belong to selected supplier "${supplier.companyName}"`,
            400
          );
        }

        const unitCents = sp
          ? toCents(sp.purchaseUnitPrice)
          : toCents(ov?.unitPrice ?? prItem.estimatedUnitPrice);

        resolvedLines.push({
          supplierProductId: sp?.id || null,
          cafeProductId: prItem.cafeProductId || sp?.cafeProductId || null,
          orgCatalogProductId: sp?.orgCatalogProductId || null,
          supplierProductCodeSnapshot: sp?.supplierProductCode || `REQ-${prItem.id.slice(-6).toUpperCase()}`,
          supplierProductNameSnapshot: sp?.supplierProductName || prItem.productNameSnapshot,
          descriptionSnapshot: sp?.description || prItem.notes || null,
          unitOfMeasure: sp?.unitOfMeasure || prItem.unitOfMeasure,
          unitPrice: new Prisma.Decimal(unitCents).div(100).toDecimalPlaces(2),
          orderedQuantity: qty,
          notes: prItem.notes,
        });
      }

      const totals = computePoTotals({
        items: resolvedLines.map((l) => ({ unitPrice: l.unitPrice, orderedQuantity: l.orderedQuantity })),
        discountAmount: input.discountAmount,
        taxRatePercent: input.taxRatePercent,
        shippingCost: input.shippingCost,
      });

      const poNumber = generateProcurementCode('PO');
      const po = await tx.purchaseOrder.create({
        data: {
          organizationId,
          supplierId: supplier.id,
          destinationCafeId: prFull.cafeId,
          allocationMode: PurchaseOrderAllocationMode.SINGLE_BRANCH,
          poNumber,
          purchaseRequestId: prFull.id,
          expectedDeliveryDate: input.expectedDeliveryDate
            ? new Date(input.expectedDeliveryDate)
            : prFull.requiredDate,
          currency: supplier.currency,
          paymentTerms: input.paymentTerms ? sanitizePlain(input.paymentTerms).trim() : supplier.paymentTerms,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxRatePercent: totals.taxRatePercent,
          taxAmount: totals.taxAmount,
          shippingCost: totals.shippingCost,
          grandTotal: totals.grandTotal,
          notes: input.notes ? sanitizePlain(input.notes).trim() : prFull.notes,
          status: PurchaseOrderStatus.DRAFT,
          createdByUserId: actorUserId,
          items: {
            create: resolvedLines.map((line, idx) => ({
              ...line,
              lineTotal: totals.lineTotals[idx],
            })),
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: PurchaseOrderStatus.DRAFT,
              changedByUserId: actorUserId,
              notes: `Converted from Purchase Request ${prFull.requestNumber}`,
            },
          },
        },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          items: true,
          statusHistory: true,
        },
      });

      await tx.purchaseRequest.update({
        where: { id: prFull.id },
        data: {
          status: PurchaseRequestStatus.CONVERTED_TO_PURCHASE_ORDER,
          convertedAt: new Date(),
          convertedPurchaseOrderId: po.id,
        },
      });

      return po;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: createdPo.destinationCafeId || undefined,
      action: 'PROCUREMENT_PR_CONVERTED_TO_PO',
      entityType: 'PurchaseOrder',
      entityId: createdPo.id,
      description: `Converted purchase request ${requestId} into draft PO ${createdPo.poNumber}`,
      ...reqMeta,
    });

    return serializePurchaseOrder(createdPo);
  }

  // =========================================================================
  // PURCHASE ORDERS & APPROVALS
  // =========================================================================

  async listPurchaseOrders(
    organizationId: string,
    actorUserId: string,
    filters?: {
      cafeId?: string;
      supplierId?: string;
      status?: PurchaseOrderStatus | 'ALL';
      search?: string;
    }
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const targetBranchIds = filters?.cafeId
      ? [filters.cafeId]
      : ctx.accessibleBranchIds.length > 0
      ? ctx.accessibleBranchIds
      : ['__none__'];

    const branchScopeFilter: Prisma.PurchaseOrderWhereInput =
      ctx.isPlatformAdmin || ctx.member?.allBranchesAccess
        ? filters?.cafeId
          ? {
              OR: [
                { destinationCafeId: filters.cafeId },
                { branchAllocations: { some: { cafeId: filters.cafeId } } },
              ],
            }
          : {}
        : {
            OR: [
              { destinationCafeId: { in: targetBranchIds } },
              { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
            ],
          };

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        organizationId,
        ...branchScopeFilter,
        ...(filters?.supplierId ? { supplierId: filters.supplierId } : {}),
        ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
        ...(filters?.search?.trim()
          ? {
              OR: [
                { poNumber: { contains: filters.search.trim(), mode: 'insensitive' } },
                { supplier: { companyName: { contains: filters.search.trim(), mode: 'insensitive' } } },
                { notes: { contains: filters.search.trim(), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        supplier: { select: { id: true, supplierCode: true, companyName: true, email: true, paymentTerms: true } },
        destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
        createdBy: { select: { id: true, name: true } },
        approvedBy: { select: { id: true, name: true } },
        _count: { select: { items: true, goodsReceipts: true, branchAllocations: true } },
        items: { select: { orderedQuantity: true, receivedQuantity: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return orders.map(serializePurchaseOrder);
  }

  async getPurchaseOrderDetail(organizationId: string, actorUserId: string, poId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organizationId },
      include: {
        organization: { select: { id: true, name: true, legalName: true, email: true, phone: true, address: true, city: true, country: true } },
        supplier: true,
        destinationCafe: { select: { id: true, name: true, city: true, address: true, branchCode: true } },
        createdBy: { select: { id: true, name: true, email: true } },
        submittedBy: { select: { id: true, name: true, email: true } },
        approvedBy: { select: { id: true, name: true, email: true } },
        rejectedBy: { select: { id: true, name: true, email: true } },
        sentBy: { select: { id: true, name: true, email: true } },
        closedBy: { select: { id: true, name: true, email: true } },
        cancelledBy: { select: { id: true, name: true, email: true } },
        convertedFromRequest: { select: { id: true, requestNumber: true, status: true, requestedDate: true } },
        items: {
          include: {
            supplierProduct: { select: { id: true, supplierProductCode: true, minimumOrderQuantity: true, leadTimeDays: true } },
            cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
            branchAllocations: {
              include: {
                cafe: { select: { id: true, name: true, city: true, branchCode: true } },
                cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
              },
            },
          },
        },
        approvals: {
          include: { approver: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' },
        },
        statusHistory: {
          include: { changedBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
        communications: {
          include: { sentBy: { select: { id: true, name: true } } },
          orderBy: { sentAt: 'desc' },
        },
        goodsReceipts: {
          include: {
            cafe: { select: { id: true, name: true, branchCode: true } },
            receivedBy: { select: { id: true, name: true } },
            confirmedBy: { select: { id: true, name: true } },
            items: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!po) throw new AppError('Purchase order not found', 404, 'PO_NOT_FOUND');

    if (!ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess) {
      const poBranchIds = new Set<string>();
      if (po.destinationCafeId) poBranchIds.add(po.destinationCafeId);
      for (const item of po.items) {
        for (const alloc of item.branchAllocations) poBranchIds.add(alloc.cafeId);
      }
      const hasAnyAccess = Array.from(poBranchIds).some((bid) => ctx.accessibleBranchIds.includes(bid));
      if (!hasAnyAccess) {
        throw new AppError('You do not have branch permission to view this purchase order', 403, 'FORBIDDEN_BRANCH_ACCESS');
      }
    }

    return serializePurchaseOrder(po);
  }

  private async preparePoItemsAndAllocations(
    ctx: ResolvedOrgContext,
    organizationId: string,
    supplierId: string,
    allocationMode: PurchaseOrderAllocationMode,
    destinationCafeId: string | null,
    rawItems: CreatePurchaseOrderItemInput[]
  ) {
    if (!rawItems || rawItems.length === 0) {
      throw new AppError('Purchase order must contain at least one item', 400);
    }

    if (allocationMode === PurchaseOrderAllocationMode.SINGLE_BRANCH) {
      if (!destinationCafeId) {
        throw new AppError('Destination branch is required for SINGLE_BRANCH purchase orders', 400);
      }
      this.assertBranchAccess(ctx, destinationCafeId);
    }

    const preparedItems: Array<{
      supplierProductId: string | null;
      cafeProductId: string | null;
      orgCatalogProductId: string | null;
      supplierProductCodeSnapshot: string;
      supplierProductNameSnapshot: string;
      descriptionSnapshot: string | null;
      unitOfMeasure: string;
      unitPrice: Prisma.Decimal;
      orderedQuantity: number;
      notes: string | null;
      allocations: Array<{ cafeId: string; cafeProductId: string; allocatedQuantity: number }>;
      moqWarning?: string;
    }> = [];

    for (const raw of rawItems) {
      if (!Number.isInteger(raw.orderedQuantity) || raw.orderedQuantity <= 0) {
        throw new AppError('Ordered quantity must be a positive integer', 400);
      }

      let sp: any = null;
      if (raw.supplierProductId) {
        sp = await prisma.supplierProduct.findFirst({
          where: { id: raw.supplierProductId, organizationId, supplierId },
        });
        if (!sp) {
          throw new AppError(
            'Selected supplier product does not belong to the chosen supplier/organization',
            403
          );
        }
      }

      // Server-side price authority: ALWAYS derive from SupplierProduct.purchaseUnitPrice when linked
      const resolvedUnitPriceCents = sp
        ? toCents(sp.purchaseUnitPrice)
        : toCents(raw.unitPrice ?? 0);
      if (resolvedUnitPriceCents < 0) {
        throw new AppError('Unit price cannot be negative', 400);
      }

      let cafeProd: { id: string; cafeId: string; name: string; orgCatalogProductId: string | null } | null = null;
      const candidateCafeProductId = raw.cafeProductId || sp?.cafeProductId || null;
      if (candidateCafeProductId) {
        cafeProd = await prisma.cafeProduct.findFirst({
          where: { id: candidateCafeProductId, cafe: { organizationId } },
          select: { id: true, cafeId: true, name: true, orgCatalogProductId: true },
        });
        if (!cafeProd) {
          throw new AppError('Linked branch product does not belong to this organization', 403);
        }
        if (
          allocationMode === PurchaseOrderAllocationMode.SINGLE_BRANCH &&
          destinationCafeId &&
          cafeProd.cafeId !== destinationCafeId
        ) {
          // If sp belongs to another branch's CafeProduct but shares an orgCatalogProductId, resolve destination branch's CafeProduct
          if (cafeProd.orgCatalogProductId) {
            const destBranchProd = await prisma.cafeProduct.findFirst({
              where: {
                cafeId: destinationCafeId,
                orgCatalogProductId: cafeProd.orgCatalogProductId,
              },
              select: { id: true, cafeId: true, name: true, orgCatalogProductId: true },
            });
            cafeProd = destBranchProd;
          } else {
            cafeProd = null;
          }
        }
      }

      let orgCatalogProductId = raw.orgCatalogProductId || sp?.orgCatalogProductId || cafeProd?.orgCatalogProductId || null;
      if (orgCatalogProductId) {
        const orgCat = await prisma.organizationCatalogProduct.findFirst({
          where: { id: orgCatalogProductId, organizationId },
          select: { id: true },
        });
        if (!orgCat) {
          throw new AppError('Organization catalog product does not belong to this organization', 403);
        }
      }

      const allocations: Array<{ cafeId: string; cafeProductId: string; allocatedQuantity: number }> = [];
      if (allocationMode === PurchaseOrderAllocationMode.MULTI_BRANCH) {
        const rawAllocs = raw.branchAllocations || [];
        if (rawAllocs.length === 0) {
          throw new AppError(
            'MULTI_BRANCH purchase order items must define branchAllocations summing to orderedQuantity',
            400
          );
        }
        const seenCafes = new Set<string>();
        let allocSum = 0;
        for (const alloc of rawAllocs) {
          if (!Number.isInteger(alloc.allocatedQuantity) || alloc.allocatedQuantity <= 0) {
            throw new AppError('Each branch allocation quantity must be a positive integer', 400);
          }
          if (seenCafes.has(alloc.cafeId)) {
            throw new AppError('Duplicate branch allocation on the same line item', 400);
          }
          seenCafes.add(alloc.cafeId);
          this.assertBranchAccess(ctx, alloc.cafeId);

          const targetProd = await prisma.cafeProduct.findFirst({
            where: { id: alloc.cafeProductId, cafeId: alloc.cafeId, cafe: { organizationId } },
            select: { id: true },
          });
          if (!targetProd) {
            throw new AppError(
              'Allocated branch product must belong to the specified organization branch',
              403
            );
          }
          allocSum += alloc.allocatedQuantity;
          allocations.push({
            cafeId: alloc.cafeId,
            cafeProductId: alloc.cafeProductId,
            allocatedQuantity: alloc.allocatedQuantity,
          });
        }
        if (allocSum !== raw.orderedQuantity) {
          throw new AppError(
            `Branch allocation sum (${allocSum}) must equal line ordered quantity (${raw.orderedQuantity})`,
            400,
            'ALLOCATION_MISMATCH'
          );
        }
      }

      const codeSnapshot = sanitizePlain(
        sp?.supplierProductCode || raw.supplierProductCode || 'CUSTOM'
      )
        .trim()
        .toUpperCase();
      const nameSnapshot = sanitizePlain(
        sp?.supplierProductName || raw.supplierProductName || cafeProd?.name || ''
      ).trim();
      if (nameSnapshot.length < 2) {
        throw new AppError('Each purchase order item requires a product description/name', 400);
      }

      const moqWarning =
        sp && raw.orderedQuantity < sp.minimumOrderQuantity
          ? `"${nameSnapshot}" ordered quantity (${raw.orderedQuantity}) is below supplier MOQ (${sp.minimumOrderQuantity})`
          : undefined;

      preparedItems.push({
        supplierProductId: sp?.id || null,
        cafeProductId:
          allocationMode === PurchaseOrderAllocationMode.SINGLE_BRANCH ? cafeProd?.id || null : null,
        orgCatalogProductId,
        supplierProductCodeSnapshot: codeSnapshot,
        supplierProductNameSnapshot: nameSnapshot,
        descriptionSnapshot: sp?.description || (raw.description ? sanitizePlain(raw.description).trim() : null),
        unitOfMeasure: sanitizePlain(sp?.unitOfMeasure || raw.unitOfMeasure || 'UNIT')
          .trim()
          .toUpperCase(),
        unitPrice: new Prisma.Decimal(resolvedUnitPriceCents).div(100).toDecimalPlaces(2),
        orderedQuantity: raw.orderedQuantity,
        notes: raw.notes ? sanitizePlain(raw.notes).trim() : null,
        allocations,
        moqWarning,
      });
    }

    return preparedItems;
  }

  async createPurchaseOrder(
    organizationId: string,
    actorUserId: string,
    input: {
      supplierId: string;
      allocationMode?: PurchaseOrderAllocationMode;
      destinationCafeId?: string | null;
      expectedDeliveryDate?: string | null;
      currency?: string;
      paymentTerms?: string;
      discountAmount?: number;
      taxRatePercent?: number;
      shippingCost?: number;
      notes?: string;
      items: CreatePurchaseOrderItemInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const supplier = await prisma.supplier.findFirst({
      where: { id: input.supplierId, organizationId },
    });
    if (!supplier) throw new AppError('Supplier not found in this organization', 404);
    if (supplier.status !== SupplierStatus.ACTIVE) {
      throw new AppError(`Supplier "${supplier.companyName}" is ${supplier.status} and cannot receive new orders`, 400);
    }

    const mode = input.allocationMode || PurchaseOrderAllocationMode.SINGLE_BRANCH;
    const destinationCafeId =
      mode === PurchaseOrderAllocationMode.SINGLE_BRANCH ? input.destinationCafeId || null : null;

    const preparedItems = await this.preparePoItemsAndAllocations(
      ctx,
      organizationId,
      supplier.id,
      mode,
      destinationCafeId,
      input.items
    );

    const totals = computePoTotals({
      items: preparedItems.map((i) => ({ unitPrice: i.unitPrice, orderedQuantity: i.orderedQuantity })),
      discountAmount: input.discountAmount,
      taxRatePercent: input.taxRatePercent,
      shippingCost: input.shippingCost,
    });

    const currency = validateIsoCurrency(input.currency, supplier.currency);
    const poNumber = generateProcurementCode('PO');

    const created = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.create({
        data: {
          organizationId,
          supplierId: supplier.id,
          destinationCafeId,
          allocationMode: mode,
          poNumber,
          expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null,
          currency,
          paymentTerms: input.paymentTerms ? sanitizePlain(input.paymentTerms).trim() : supplier.paymentTerms,
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxRatePercent: totals.taxRatePercent,
          taxAmount: totals.taxAmount,
          shippingCost: totals.shippingCost,
          grandTotal: totals.grandTotal,
          notes: input.notes ? sanitizePlain(input.notes).trim() : null,
          status: PurchaseOrderStatus.DRAFT,
          createdByUserId: actorUserId,
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: PurchaseOrderStatus.DRAFT,
              changedByUserId: actorUserId,
              notes: 'Purchase order draft created',
            },
          },
        },
      });

      for (let idx = 0; idx < preparedItems.length; idx++) {
        const line = preparedItems[idx];
        const createdItem = await tx.purchaseOrderItem.create({
          data: {
            purchaseOrderId: po.id,
            supplierProductId: line.supplierProductId,
            cafeProductId: line.cafeProductId,
            orgCatalogProductId: line.orgCatalogProductId,
            supplierProductCodeSnapshot: line.supplierProductCodeSnapshot,
            supplierProductNameSnapshot: line.supplierProductNameSnapshot,
            descriptionSnapshot: line.descriptionSnapshot,
            unitOfMeasure: line.unitOfMeasure,
            unitPrice: line.unitPrice,
            orderedQuantity: line.orderedQuantity,
            lineTotal: totals.lineTotals[idx],
            notes: line.notes,
          },
        });

        if (line.allocations.length > 0) {
          await tx.purchaseOrderBranchAllocation.createMany({
            data: line.allocations.map((a) => ({
              purchaseOrderId: po.id,
              purchaseOrderItemId: createdItem.id,
              cafeId: a.cafeId,
              cafeProductId: a.cafeProductId,
              allocatedQuantity: a.allocatedQuantity,
            })),
          });
        }
      }

      return tx.purchaseOrder.findUnique({
        where: { id: po.id },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          items: { include: { branchAllocations: { include: { cafe: { select: { id: true, name: true } } } } } },
          statusHistory: true,
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: destinationCafeId || undefined,
      action: 'PROCUREMENT_PO_CREATED',
      entityType: 'PurchaseOrder',
      entityId: created!.id,
      description: `Created purchase order ${created!.poNumber} (${mode}, ${currency} ${decimalToNumber(created!.grandTotal).toFixed(2)})`,
      ...reqMeta,
    });

    return {
      purchaseOrder: serializePurchaseOrder(created),
      moqWarnings: preparedItems.map((i) => i.moqWarning).filter(Boolean) as string[],
    };
  }

  async updateDraftPurchaseOrder(
    organizationId: string,
    actorUserId: string,
    poId: string,
    input: {
      supplierId?: string;
      allocationMode?: PurchaseOrderAllocationMode;
      destinationCafeId?: string | null;
      expectedDeliveryDate?: string | null;
      currency?: string;
      paymentTerms?: string;
      discountAmount?: number;
      taxRatePercent?: number;
      shippingCost?: number;
      notes?: string | null;
      items?: CreatePurchaseOrderItemInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organizationId },
      include: { items: { include: { branchAllocations: true } } },
    });
    if (!existing) throw new AppError('Purchase order not found', 404);

    if (existing.status !== PurchaseOrderStatus.DRAFT) {
      throw new AppError(
        `Purchase order ${existing.poNumber} cannot be edited in status ${existing.status}`,
        400,
        'PO_NOT_EDITABLE'
      );
    }

    const nextSupplierId = input.supplierId || existing.supplierId;
    const supplier = await prisma.supplier.findFirst({
      where: { id: nextSupplierId, organizationId },
    });
    if (!supplier || supplier.status !== SupplierStatus.ACTIVE) {
      throw new AppError('Selected supplier must be ACTIVE in this organization', 400);
    }

    const nextMode = input.allocationMode || existing.allocationMode;
    const nextDestCafeId =
      nextMode === PurchaseOrderAllocationMode.SINGLE_BRANCH
        ? input.destinationCafeId !== undefined
          ? input.destinationCafeId
          : existing.destinationCafeId
        : null;

    if (nextDestCafeId) {
      this.assertBranchAccess(ctx, nextDestCafeId);
    }

    const preparedItems = input.items
      ? await this.preparePoItemsAndAllocations(
          ctx,
          organizationId,
          supplier.id,
          nextMode,
          nextDestCafeId,
          input.items
        )
      : existing.items.map((item) => ({
          supplierProductId: item.supplierProductId,
          cafeProductId: item.cafeProductId,
          orgCatalogProductId: item.orgCatalogProductId,
          supplierProductCodeSnapshot: item.supplierProductCodeSnapshot,
          supplierProductNameSnapshot: item.supplierProductNameSnapshot,
          descriptionSnapshot: item.descriptionSnapshot,
          unitOfMeasure: item.unitOfMeasure,
          unitPrice: item.unitPrice,
          orderedQuantity: item.orderedQuantity,
          notes: item.notes,
          allocations: item.branchAllocations.map((a) => ({
            cafeId: a.cafeId,
            cafeProductId: a.cafeProductId,
            allocatedQuantity: a.allocatedQuantity,
          })),
        }));

    const totals = computePoTotals({
      items: preparedItems.map((i) => ({ unitPrice: i.unitPrice, orderedQuantity: i.orderedQuantity })),
      discountAmount:
        input.discountAmount !== undefined ? input.discountAmount : decimalToNumber(existing.discountAmount),
      taxRatePercent:
        input.taxRatePercent !== undefined ? input.taxRatePercent : decimalToNumber(existing.taxRatePercent),
      shippingCost:
        input.shippingCost !== undefined ? input.shippingCost : decimalToNumber(existing.shippingCost),
    });

    const nextCurrency = input.currency ? validateIsoCurrency(input.currency) : existing.currency;

    const updated = await prisma.$transaction(async (tx) => {
      if (input.items) {
        await tx.purchaseOrderBranchAllocation.deleteMany({ where: { purchaseOrderId: existing.id } });
        await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: existing.id } });

        for (let idx = 0; idx < preparedItems.length; idx++) {
          const line = preparedItems[idx];
          const createdItem = await tx.purchaseOrderItem.create({
            data: {
              purchaseOrderId: existing.id,
              supplierProductId: line.supplierProductId,
              cafeProductId: line.cafeProductId,
              orgCatalogProductId: line.orgCatalogProductId,
              supplierProductCodeSnapshot: line.supplierProductCodeSnapshot,
              supplierProductNameSnapshot: line.supplierProductNameSnapshot,
              descriptionSnapshot: line.descriptionSnapshot,
              unitOfMeasure: line.unitOfMeasure,
              unitPrice: line.unitPrice,
              orderedQuantity: line.orderedQuantity,
              lineTotal: totals.lineTotals[idx],
              notes: line.notes,
            },
          });

          if (line.allocations.length > 0) {
            await tx.purchaseOrderBranchAllocation.createMany({
              data: line.allocations.map((a) => ({
                purchaseOrderId: existing.id,
                purchaseOrderItemId: createdItem.id,
                cafeId: a.cafeId,
                cafeProductId: a.cafeProductId,
                allocatedQuantity: a.allocatedQuantity,
              })),
            });
          }
        }
      }

      return tx.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          supplierId: supplier.id,
          allocationMode: nextMode,
          destinationCafeId: nextDestCafeId,
          ...(input.expectedDeliveryDate !== undefined
            ? { expectedDeliveryDate: input.expectedDeliveryDate ? new Date(input.expectedDeliveryDate) : null }
            : {}),
          currency: nextCurrency,
          ...(input.paymentTerms !== undefined ? { paymentTerms: sanitizePlain(input.paymentTerms).trim() } : {}),
          ...(input.notes !== undefined ? { notes: input.notes ? sanitizePlain(input.notes).trim() : null } : {}),
          subtotal: totals.subtotal,
          discountAmount: totals.discountAmount,
          taxRatePercent: totals.taxRatePercent,
          taxAmount: totals.taxAmount,
          shippingCost: totals.shippingCost,
          grandTotal: totals.grandTotal,
        },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          items: { include: { branchAllocations: true } },
          statusHistory: true,
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: nextDestCafeId || undefined,
      action: 'PROCUREMENT_PO_UPDATED',
      entityType: 'PurchaseOrder',
      entityId: updated.id,
      description: `Updated draft purchase order ${updated.poNumber}`,
      ...reqMeta,
    });

    return serializePurchaseOrder(updated);
  }

  async submitPurchaseOrder(
    organizationId: string,
    actorUserId: string,
    poId: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organizationId },
      include: {
        supplier: { select: { id: true, companyName: true, status: true } },
        items: true,
        branchAllocations: true,
      },
    });
    if (!po) throw new AppError('Purchase order not found', 404);
    if (po.status !== PurchaseOrderStatus.DRAFT) {
      throw new AppError(`Only DRAFT purchase orders can be submitted (current: ${po.status})`, 400);
    }
    if (po.items.length === 0) {
      throw new AppError('Purchase order must contain at least one item before submission', 400);
    }
    if (po.supplier.status !== SupplierStatus.ACTIVE) {
      throw new AppError(`Supplier "${po.supplier.companyName}" is no longer ACTIVE`, 400);
    }

    const requireApproval = ctx.organization.policy?.requirePurchaseOrderApproval ?? true;
    const nextStatus = requireApproval ? PurchaseOrderStatus.PENDING_APPROVAL : PurchaseOrderStatus.APPROVED;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: nextStatus,
          submittedByUserId: actorUserId,
          submittedAt: new Date(),
          rejectionReason: null,
          ...(!requireApproval ? { approvedByUserId: actorUserId, approvedAt: new Date() } : {}),
        },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          submittedBy: { select: { id: true, name: true } },
          items: true,
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: po.id,
          fromStatus: PurchaseOrderStatus.DRAFT,
          toStatus: nextStatus,
          changedByUserId: actorUserId,
          notes: requireApproval
            ? 'Submitted purchase order for manager approval'
            : 'Auto-approved per organization procurement policy',
        },
      });

      return next;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: po.destinationCafeId || undefined,
      action: 'PROCUREMENT_PO_SUBMITTED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      description: `Submitted PO ${po.poNumber} (${nextStatus})`,
      ...reqMeta,
    });

    if (nextStatus === PurchaseOrderStatus.PENDING_APPROVAL) {
      await this.notifyPoApprovers(organizationId, updated, updated.submittedBy?.name || 'Team Member');
    }

    return serializePurchaseOrder(updated);
  }

  async decidePurchaseOrderApproval(
    organizationId: string,
    actorUserId: string,
    poId: string,
    input: { decision: PurchaseOrderApprovalDecision; reason?: string },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'APPROVE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const authCheck = this.getApprovalLimitForContext(ctx);
    if (!authCheck.allowed) {
      throw new AppError(
        'Your role is not permitted by organization policy to approve or reject purchase orders',
        403,
        'APPROVAL_ROLE_FORBIDDEN'
      );
    }

    const cleanReason = input.reason ? sanitizePlain(input.reason).trim() : '';
    if (input.decision === PurchaseOrderApprovalDecision.REJECTED && cleanReason.length < 3) {
      throw new AppError('Rejection reason (at least 3 characters) is required when rejecting a purchase order', 400, 'REJECTION_REASON_REQUIRED');
    }

    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          destinationCafeId: string | null;
          createdByUserId: string;
          submittedByUserId: string | null;
          grandTotal: any;
          poNumber: string;
        }>
      >`SELECT "id", "status", "destinationCafeId", "createdByUserId", "submittedByUserId", "grandTotal", "poNumber" FROM "purchase_orders" WHERE "id" = ${poId} AND "organizationId" = ${organizationId} FOR UPDATE`;

      const row = locked[0];
      if (!row) throw new AppError('Purchase order not found', 404);

      if (row.status !== PurchaseOrderStatus.PENDING_APPROVAL) {
        throw new AppError(
          `Purchase order ${row.poNumber} is in status ${row.status} and cannot be approved/rejected again`,
          409,
          'CONFLICTING_PO_STATE'
        );
      }

      if (!ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess) {
        const allocs = await tx.purchaseOrderBranchAllocation.findMany({
          where: { purchaseOrderId: row.id },
          select: { cafeId: true },
        });
        const requiredBranchIds = new Set<string>();
        if (row.destinationCafeId) requiredBranchIds.add(row.destinationCafeId);
        for (const a of allocs) requiredBranchIds.add(a.cafeId);
        for (const bid of requiredBranchIds) {
          if (!ctx.accessibleBranchIds.includes(bid)) {
            throw new AppError('You cannot approve a purchase order for a branch outside your scope', 403, 'FORBIDDEN_BRANCH_ACCESS');
          }
        }
      }

      const preventSelfApprove = ctx.organization.policy?.preventSelfApproveProcurement ?? true;
      if (
        preventSelfApprove &&
        !ctx.isPlatformAdmin &&
        (row.createdByUserId === actorUserId || row.submittedByUserId === actorUserId)
      ) {
        throw new AppError(
          'Organization policy prohibits approving or deciding your own purchase order',
          403,
          'SELF_APPROVAL_PROHIBITED'
        );
      }

      const poTotalCents = toCents(row.grandTotal);
      if (
        input.decision === PurchaseOrderApprovalDecision.APPROVED &&
        authCheck.limit !== null &&
        poTotalCents > toCents(authCheck.limit)
      ) {
        throw new AppError(
          `PO total (${decimalToNumber(row.grandTotal).toFixed(2)}) exceeds your role approval limit (${authCheck.limit.toFixed(2)})`,
          403,
          'APPROVAL_LIMIT_EXCEEDED'
        );
      }

      const nextStatus =
        input.decision === PurchaseOrderApprovalDecision.APPROVED
          ? PurchaseOrderStatus.APPROVED
          : PurchaseOrderStatus.DRAFT;

      await tx.purchaseOrderApproval.create({
        data: {
          organizationId,
          purchaseOrderId: row.id,
          approverUserId: actorUserId,
          approverRoleSnapshot: authCheck.roleLabel,
          approvalLimitSnapshot:
            authCheck.limit !== null ? new Prisma.Decimal(authCheck.limit).toDecimalPlaces(2) : null,
          poTotalSnapshot: new Prisma.Decimal(poTotalCents).div(100).toDecimalPlaces(2),
          decision: input.decision,
          reason: cleanReason || null,
        },
      });

      const updatedPo = await tx.purchaseOrder.update({
        where: { id: row.id },
        data: {
          status: nextStatus,
          ...(input.decision === PurchaseOrderApprovalDecision.APPROVED
            ? {
                approvedByUserId: actorUserId,
                approvedAt: new Date(),
                rejectionReason: null,
              }
            : {
                rejectedByUserId: actorUserId,
                rejectedAt: new Date(),
                rejectionReason: cleanReason,
              }),
        },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          approvedBy: { select: { id: true, name: true } },
          rejectedBy: { select: { id: true, name: true } },
          approvals: { include: { approver: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
          statusHistory: { orderBy: { createdAt: 'desc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: row.id,
          fromStatus: PurchaseOrderStatus.PENDING_APPROVAL,
          toStatus: nextStatus,
          changedByUserId: actorUserId,
          reason: cleanReason || null,
          notes:
            input.decision === PurchaseOrderApprovalDecision.APPROVED
              ? `Approved by ${authCheck.roleLabel}`
              : `Rejected back to DRAFT: ${cleanReason}`,
        },
      });

      return updatedPo;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: result.destinationCafeId || undefined,
      action:
        input.decision === PurchaseOrderApprovalDecision.APPROVED
          ? 'PROCUREMENT_PO_APPROVED'
          : 'PROCUREMENT_PO_REJECTED',
      entityType: 'PurchaseOrder',
      entityId: result.id,
      description: `${input.decision === 'APPROVED' ? 'Approved' : 'Rejected'} PO ${result.poNumber}${cleanReason ? `: ${cleanReason}` : ''}`,
      ...reqMeta,
    });

    const targetNotifyUserId = result.submittedByUserId || result.createdByUserId;
    if (targetNotifyUserId && targetNotifyUserId !== actorUserId) {
      const actorUser = await prisma.user.findUnique({
        where: { id: actorUserId },
        select: { name: true },
      });
      await notificationService.createNotification({
        userId: targetNotifyUserId,
        title: `PO ${input.decision === 'APPROVED' ? 'Approved' : 'Rejected'}: ${result.poNumber}`,
        message:
          input.decision === 'APPROVED'
            ? `PO ${result.poNumber} for ${result.supplier.companyName} was approved by ${actorUser?.name || 'Manager'}.`
            : `PO ${result.poNumber} was rejected: ${cleanReason}`,
        type: input.decision === 'APPROVED' ? 'PROCUREMENT_PO_APPROVED' : 'PROCUREMENT_PO_REJECTED',
      });

      if (result.createdBy?.email) {
        if (input.decision === 'APPROVED') {
          await emailService.queueEmail(
            EmailTemplate.PROCUREMENT_PO_APPROVED,
            result.createdBy.email,
            {
              recipientName: result.createdBy.name,
              organizationName: ctx.organization.name,
              poNumber: result.poNumber,
              supplierName: result.supplier.companyName,
              grandTotalText: `${result.currency} ${decimalToNumber(result.grandTotal).toFixed(2)}`,
              approverName: actorUser?.name || 'Manager',
              poUrl: `${CLIENT_BASE}/organization/procurement/orders/${result.id}`,
            },
            result.createdByUserId
          );
        } else {
          await emailService.queueEmail(
            EmailTemplate.PROCUREMENT_PO_REJECTED,
            result.createdBy.email,
            {
              recipientName: result.createdBy.name,
              organizationName: ctx.organization.name,
              poNumber: result.poNumber,
              supplierName: result.supplier.companyName,
              reason: cleanReason,
              reviewerName: actorUser?.name || 'Manager',
              poUrl: `${CLIENT_BASE}/organization/procurement/orders/${result.id}`,
            },
            result.createdByUserId
          );
        }
      }
    }

    return serializePurchaseOrder(result);
  }

  async markPurchaseOrderSent(
    organizationId: string,
    actorUserId: string,
    poId: string,
    input: {
      sendEmail?: boolean;
      recipientEmail?: string;
      message?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organizationId },
      include: {
        supplier: true,
        destinationCafe: { select: { id: true, name: true } },
        branchAllocations: { include: { cafe: { select: { name: true } } } },
      },
    });
    if (!po) throw new AppError('Purchase order not found', 404);
    if (po.status !== PurchaseOrderStatus.APPROVED) {
      throw new AppError(`Only APPROVED purchase orders can be sent to supplier (current: ${po.status})`, 400);
    }

    const targetEmail = input.recipientEmail?.trim() || po.supplier.email || null;
    const shouldEmail = Boolean(input.sendEmail && targetEmail);
    const cleanMessage = input.message ? sanitizePlain(input.message).trim() : null;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: PurchaseOrderStatus.SENT_TO_SUPPLIER,
          sentByUserId: actorUserId,
          sentAt: new Date(),
          ...(shouldEmail ? { emailSentAt: new Date() } : {}),
          ...(cleanMessage ? { supplierMessage: cleanMessage } : {}),
        },
        include: {
          supplier: true,
          destinationCafe: { select: { id: true, name: true, city: true, branchCode: true } },
          items: true,
          statusHistory: { orderBy: { createdAt: 'desc' } },
          communications: { orderBy: { sentAt: 'desc' } },
        },
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: po.id,
          fromStatus: PurchaseOrderStatus.APPROVED,
          toStatus: PurchaseOrderStatus.SENT_TO_SUPPLIER,
          changedByUserId: actorUserId,
          notes: shouldEmail
            ? `Sent to supplier (${targetEmail}) via email`
            : 'Marked as sent to supplier',
        },
      });

      await tx.supplierCommunicationEvent.create({
        data: {
          organizationId,
          supplierId: po.supplierId,
          purchaseOrderId: po.id,
          channel: shouldEmail ? SupplierCommunicationChannel.EMAIL : SupplierCommunicationChannel.MANUAL_LOG,
          recipientEmail: targetEmail,
          subject: `Purchase Order ${po.poNumber} Dispatched`,
          notes: cleanMessage || 'PO dispatched to supplier',
          sentByUserId: actorUserId,
        },
      });

      return next;
    });

    if (shouldEmail && targetEmail) {
      const branchNames =
        po.allocationMode === PurchaseOrderAllocationMode.SINGLE_BRANCH
          ? po.destinationCafe?.name || 'Organization Receiving'
          : Array.from(new Set(po.branchAllocations.map((a) => a.cafe.name))).join(', ');

      await emailService.queueEmail(EmailTemplate.PROCUREMENT_PO_SENT_TO_SUPPLIER, targetEmail, {
        recipientName: po.supplier.contactPerson || po.supplier.companyName,
        organizationName: ctx.organization.name,
        poNumber: po.poNumber,
        expectedDeliveryText: po.expectedDeliveryDate
          ? po.expectedDeliveryDate.toISOString().slice(0, 10)
          : 'As scheduled',
        grandTotalText: `${po.currency} ${decimalToNumber(po.grandTotal).toFixed(2)}`,
        destinationSummary: branchNames,
        notes: cleanMessage || po.notes || undefined,
      });
    }

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: po.destinationCafeId || undefined,
      action: 'PROCUREMENT_PO_SENT',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      description: `Marked PO ${po.poNumber} as SENT_TO_SUPPLIER${shouldEmail ? ` (email: ${targetEmail})` : ''}`,
      ...reqMeta,
    });

    return serializePurchaseOrder(updated);
  }

  async cancelPurchaseOrder(
    organizationId: string,
    actorUserId: string,
    poId: string,
    reason?: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: poId, organizationId },
      include: {
        items: { select: { receivedQuantity: true } },
        goodsReceipts: { where: { status: 'CONFIRMED' }, select: { id: true } },
      },
    });
    if (!po) throw new AppError('Purchase order not found', 404);

    if (
      po.goodsReceipts.length > 0 ||
      po.items.some((i) => i.receivedQuantity > 0) ||
      po.status === PurchaseOrderStatus.PARTIALLY_RECEIVED ||
      po.status === PurchaseOrderStatus.FULLY_RECEIVED ||
      po.status === PurchaseOrderStatus.CLOSED
    ) {
      throw new AppError('Cannot cancel a purchase order that has already received deliveries', 400, 'PO_ALREADY_RECEIVED');
    }
    if (po.status === PurchaseOrderStatus.CANCELLED) {
      throw new AppError('Purchase order is already cancelled', 400);
    }

    const cleanReason = reason ? sanitizePlain(reason).trim() : 'Cancelled by authorized manager';
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: PurchaseOrderStatus.CANCELLED,
          cancellationReason: cleanReason,
          cancelledByUserId: actorUserId,
          cancelledAt: new Date(),
        },
      });
      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: po.id,
          fromStatus: po.status,
          toStatus: PurchaseOrderStatus.CANCELLED,
          changedByUserId: actorUserId,
          reason: cleanReason,
        },
      });
      return next;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: po.destinationCafeId || undefined,
      action: 'PROCUREMENT_PO_CANCELLED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      description: `Cancelled PO ${po.poNumber}: ${cleanReason}`,
      ...reqMeta,
    });

    return serializePurchaseOrder(updated);
  }

  async closePurchaseOrder(
    organizationId: string,
    actorUserId: string,
    poId: string,
    reason?: string,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const po = await prisma.purchaseOrder.findFirst({ where: { id: poId, organizationId } });
    if (!po) throw new AppError('Purchase order not found', 404);

    if (
      po.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED &&
      po.status !== PurchaseOrderStatus.FULLY_RECEIVED
    ) {
      throw new AppError(
        `Only PARTIALLY_RECEIVED or FULLY_RECEIVED orders can be closed (current: ${po.status})`,
        400
      );
    }

    const cleanReason = reason ? sanitizePlain(reason).trim() : 'Closed by authorized manager';
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: PurchaseOrderStatus.CLOSED,
          closedByUserId: actorUserId,
          closedAt: new Date(),
        },
      });
      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: po.id,
          fromStatus: po.status,
          toStatus: PurchaseOrderStatus.CLOSED,
          changedByUserId: actorUserId,
          reason: cleanReason,
        },
      });
      return next;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: po.destinationCafeId || undefined,
      action: 'PROCUREMENT_PO_CLOSED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      description: `Closed PO ${po.poNumber}`,
      ...reqMeta,
    });

    return serializePurchaseOrder(updated);
  }

  async generatePurchaseOrderPdf(organizationId: string, actorUserId: string, poId: string) {
    const po = await this.getPurchaseOrderDetail(organizationId, actorUserId, poId);

    const doc = new PDFDocument({ size: 'A4', margin: 44 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));

    const bufferPromise = new Promise<Buffer>((resolve, reject) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
    });

    doc.fontSize(18).font('Helvetica-Bold').text(po.organization?.name || 'Business Organization');
    doc
      .fontSize(9)
      .font('Helvetica')
      .fillColor('#57534E')
      .text(
        [po.organization?.legalName, po.organization?.address, po.organization?.city, po.organization?.country]
          .filter(Boolean)
          .join(' · ')
      );
    doc.moveDown(0.8);

    doc.fillColor('#1C1917').fontSize(15).font('Helvetica-Bold').text(`PURCHASE ORDER: ${po.poNumber}`);
    doc.fontSize(10).font('Helvetica').text(`Status: ${po.status}   |   Currency: ${po.currency}   |   Payment Terms: ${po.paymentTerms}`);
    doc.text(
      `Order Date: ${new Date(po.orderDate).toISOString().slice(0, 10)}   |   Expected Delivery: ${
        po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate).toISOString().slice(0, 10) : 'TBD'
      }`
    );
    doc.moveDown(0.8);

    doc.font('Helvetica-Bold').fontSize(10).text('Supplier');
    doc.font('Helvetica').fontSize(9.5).text(`${po.supplier.companyName} (${po.supplier.supplierCode})`);
    if (po.supplier.contactPerson) doc.text(`Contact: ${po.supplier.contactPerson}`);
    if (po.supplier.email || po.supplier.phone) {
      doc.text([po.supplier.email, po.supplier.phone].filter(Boolean).join(' · '));
    }
    doc.moveDown(0.6);

    doc.font('Helvetica-Bold').fontSize(10).text('Receiving Destination');
    if (po.allocationMode === 'SINGLE_BRANCH') {
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .text(`${po.destinationCafe?.name || 'Branch'} (${po.destinationCafe?.address || ''}, ${po.destinationCafe?.city || ''})`);
    } else {
      doc.font('Helvetica').fontSize(9.5).text('Multi-Branch Consolidated Order (see branch allocations below)');
    }
    doc.moveDown(1);

    // Line items table
    doc.font('Helvetica-Bold').fontSize(9.5);
    const startX = 44;
    let y = doc.y;
    doc.text('Code', startX, y, { width: 75 });
    doc.text('Item Description', startX + 78, y, { width: 195 });
    doc.text('Qty / UOM', startX + 278, y, { width: 75 });
    doc.text('Unit Price', startX + 356, y, { width: 72, align: 'right' });
    doc.text('Line Total', startX + 432, y, { width: 75, align: 'right' });
    y += 16;
    doc.moveTo(startX, y).lineTo(startX + 507, y).strokeColor('#D6D3D1').stroke();
    y += 6;

    doc.font('Helvetica').fontSize(9);
    for (const item of po.items) {
      if (y > 700) {
        doc.addPage();
        y = 48;
      }
      doc.text(item.supplierProductCodeSnapshot, startX, y, { width: 75 });
      doc.text(item.supplierProductNameSnapshot, startX + 78, y, { width: 195 });
      doc.text(`${item.orderedQuantity} ${item.unitOfMeasure}`, startX + 278, y, { width: 75 });
      doc.text(`${po.currency} ${Number(item.unitPrice).toFixed(2)}`, startX + 356, y, { width: 72, align: 'right' });
      doc.text(`${po.currency} ${Number(item.lineTotal).toFixed(2)}`, startX + 432, y, { width: 75, align: 'right' });
      y += 18;
      if (item.branchAllocations && item.branchAllocations.length > 0) {
        const allocText = item.branchAllocations
          .map((a: any) => `${a.cafe?.name || a.cafeId}: ${a.allocatedQuantity}`)
          .join(' · ');
        doc.fontSize(8).fillColor('#57534E').text(`Allocations: ${allocText}`, startX + 78, y - 4, { width: 425 });
        doc.fillColor('#1C1917').fontSize(9);
        y += 14;
      }
    }

    y += 8;
    doc.moveTo(startX, y).lineTo(startX + 507, y).strokeColor('#D6D3D1').stroke();
    y += 10;

    const totalsX = startX + 320;
    doc.font('Helvetica').fontSize(9.5);
    doc.text(`Subtotal:`, totalsX, y, { width: 100 });
    doc.text(`${po.currency} ${Number(po.subtotal).toFixed(2)}`, totalsX + 102, y, { width: 85, align: 'right' });
    y += 15;
    doc.text(`Discount:`, totalsX, y, { width: 100 });
    doc.text(`-${po.currency} ${Number(po.discountAmount).toFixed(2)}`, totalsX + 102, y, { width: 85, align: 'right' });
    y += 15;
    doc.text(`Tax (${Number(po.taxRatePercent).toFixed(2)}%):`, totalsX, y, { width: 100 });
    doc.text(`${po.currency} ${Number(po.taxAmount).toFixed(2)}`, totalsX + 102, y, { width: 85, align: 'right' });
    y += 15;
    doc.text(`Shipping:`, totalsX, y, { width: 100 });
    doc.text(`${po.currency} ${Number(po.shippingCost).toFixed(2)}`, totalsX + 102, y, { width: 85, align: 'right' });
    y += 17;
    doc.font('Helvetica-Bold').fontSize(11);
    doc.text(`Grand Total:`, totalsX, y, { width: 100 });
    doc.text(`${po.currency} ${Number(po.grandTotal).toFixed(2)}`, totalsX + 102, y, { width: 85, align: 'right' });

    if (po.notes) {
      doc.moveDown(1.5);
      doc.font('Helvetica-Bold').fontSize(9.5).text('Notes & Instructions', startX);
      doc.font('Helvetica').fontSize(9).text(po.notes, startX);
    }

    if (po.approvedBy) {
      doc.moveDown(1);
      doc.fontSize(8.5).fillColor('#57534E').text(
        `Authorized By: ${po.approvedBy.name}${po.approvedAt ? ` on ${new Date(po.approvedAt).toISOString().slice(0, 10)}` : ''}`,
        startX
      );
    }

    doc.end();
    const buffer = await bufferPromise;
    return {
      buffer,
      filename: `${po.poNumber}.pdf`,
      mimeType: 'application/pdf',
    };
  }
}

export const procurementWorkflowService = new ProcurementWorkflowService();
export default procurementWorkflowService;
