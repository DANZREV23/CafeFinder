import {
  GoodsReceiptStatus,
  InventoryTransferStatus,
  Prisma,
  PurchaseOrderAllocationMode,
  PurchaseOrderStatus,
  PurchaseRequestStatus,
  SupplierStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { sanitizePlain } from '../../utils/sanitization.js';
import { organizationAuthService, ResolvedOrgContext } from '../organizationAuthService.js';
import { organizationService, RequestMeta } from '../organizationService.js';
import { escapeCsvField } from '../biExportService.js';
import {
  computePoTotals,
  decimalToNumber,
  generateProcurementCode,
  toCents,
} from './procurementUtils.js';

const OPEN_PO_STATUSES: PurchaseOrderStatus[] = [
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
];

const COMMITTED_SPEND_PO_STATUSES: PurchaseOrderStatus[] = [
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
  PurchaseOrderStatus.FULLY_RECEIVED,
  PurchaseOrderStatus.CLOSED,
];

const ACTIVE_INCOMING_TRANSFER_STATUSES: InventoryTransferStatus[] = [
  InventoryTransferStatus.REQUESTED,
  InventoryTransferStatus.APPROVED,
  InventoryTransferStatus.IN_TRANSIT,
];

export interface ReorderSuggestionRow {
  cafeProductId: string;
  cafeId: string;
  branchName: string;
  branchCode: string | null;
  productName: string;
  sku: string | null;
  orgCatalogProductId: string | null;
  trackInventory: boolean;
  stockQuantity: number;
  reservedQuantity: number;
  availableStock: number;
  minimumStockLevel: number;
  reorderPoint: number;
  targetStockLevel: number;
  pendingIncomingPoQty: number;
  pendingIncomingTransferQty: number;
  pendingIncomingQty: number;
  projectedStock: number;
  needsReorder: boolean;
  isBelowMinimum: boolean;
  suggestedOrderQty: number;
  preferredSupplier: {
    id: string;
    supplierCode: string;
    companyName: string;
    currency: string;
  } | null;
  preferredSupplierProduct: {
    id: string;
    supplierProductCode: string;
    supplierProductName: string;
    unitOfMeasure: string;
    purchaseUnitPrice: number;
    currency: string;
    minimumOrderQuantity: number;
    leadTimeDays: number;
  } | null;
  estimatedCost: number | null;
  estimatedCurrency: string | null;
  hasCustomConfig: boolean;
}

class ProcurementPlanningService {
  private assertBranchAccess(ctx: ResolvedOrgContext, cafeId: string) {
    if (!ctx.allBranches.some((b) => b.id === cafeId)) {
      throw new AppError('Branch does not belong to this organization', 403, 'BRANCH_NOT_IN_ORG');
    }
    if (!ctx.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('You do not have permission to access this branch', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }
  }

  async listReorderPlanning(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; onlyNeedsReorder?: boolean; search?: string }
  ): Promise<{
    suggestions: ReorderSuggestionRow[];
    summary: {
      totalMonitoredSkus: number;
      needsReorderCount: number;
      belowMinimumCount: number;
      estimatedTotalByCurrency: Record<string, number>;
    };
  }> {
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

    const [products, reorderConfigs, openPos, pendingTransfers, activeSupplierProducts] = await Promise.all([
      prisma.cafeProduct.findMany({
        where: {
          cafeId: { in: targetBranchIds },
          ...(filters?.search?.trim()
            ? {
                OR: [
                  { name: { contains: filters.search.trim(), mode: 'insensitive' } },
                  { sku: { contains: filters.search.trim(), mode: 'insensitive' } },
                ],
              }
            : {}),
        },
        include: {
          cafe: { select: { id: true, name: true, branchCode: true } },
        },
        orderBy: [{ cafe: { name: 'asc' } }, { name: 'asc' }],
      }),
      prisma.branchInventoryReorderConfig.findMany({
        where: { organizationId, cafeId: { in: targetBranchIds }, isActive: true },
        include: {
          preferredSupplier: {
            select: { id: true, supplierCode: true, companyName: true, currency: true, status: true },
          },
          preferredSupplierProduct: true,
        },
      }),
      prisma.purchaseOrder.findMany({
        where: {
          organizationId,
          status: { in: OPEN_PO_STATUSES },
        },
        include: {
          items: {
            include: {
              branchAllocations: true,
            },
          },
        },
      }),
      prisma.inventoryTransfer.findMany({
        where: {
          organizationId,
          destinationCafeId: { in: targetBranchIds },
          status: { in: ACTIVE_INCOMING_TRANSFER_STATUSES },
        },
        include: {
          items: true,
        },
      }),
      prisma.supplierProduct.findMany({
        where: {
          organizationId,
          isActive: true,
          supplier: { status: SupplierStatus.ACTIVE },
        },
        include: {
          supplier: {
            select: { id: true, supplierCode: true, companyName: true, currency: true },
          },
        },
        orderBy: [{ purchaseUnitPrice: 'asc' }, { leadTimeDays: 'asc' }],
      }),
    ]);

    const configByProductId = new Map(reorderConfigs.map((c) => [c.cafeProductId, c]));

    // Map incoming PO quantities per cafeProductId AND fallback (cafeId + orgCatalogProductId)
    const incomingPoByProductId = new Map<string, number>();
    const incomingPoByCafeCatalog = new Map<string, number>();

    for (const po of openPos) {
      for (const item of po.items) {
        if (po.allocationMode === PurchaseOrderAllocationMode.MULTI_BRANCH) {
          for (const alloc of item.branchAllocations) {
            if (!targetBranchIds.includes(alloc.cafeId)) continue;
            const rem = Math.max(0, alloc.allocatedQuantity - alloc.receivedQuantity);
            if (rem > 0) {
              incomingPoByProductId.set(
                alloc.cafeProductId,
                (incomingPoByProductId.get(alloc.cafeProductId) || 0) + rem
              );
            }
          }
        } else if (po.destinationCafeId && targetBranchIds.includes(po.destinationCafeId)) {
          const rem = Math.max(0, item.orderedQuantity - item.receivedQuantity);
          if (rem > 0) {
            if (item.cafeProductId) {
              incomingPoByProductId.set(
                item.cafeProductId,
                (incomingPoByProductId.get(item.cafeProductId) || 0) + rem
              );
            } else if (item.orgCatalogProductId) {
              const key = `${po.destinationCafeId}:${item.orgCatalogProductId}`;
              incomingPoByCafeCatalog.set(key, (incomingPoByCafeCatalog.get(key) || 0) + rem);
            }
          }
        }
      }
    }

    const incomingTransferByProductId = new Map<string, number>();
    for (const tr of pendingTransfers) {
      for (const item of tr.items) {
        if (item.destinationProductId) {
          incomingTransferByProductId.set(
            item.destinationProductId,
            (incomingTransferByProductId.get(item.destinationProductId) || 0) + item.requestedQuantity
          );
        }
      }
    }

    // Index supplier products by cafeProductId and orgCatalogProductId
    const spByCafeProduct = new Map<string, typeof activeSupplierProducts>();
    const spByOrgCatalog = new Map<string, typeof activeSupplierProducts>();
    for (const sp of activeSupplierProducts) {
      if (sp.cafeProductId) {
        const list = spByCafeProduct.get(sp.cafeProductId) || [];
        list.push(sp);
        spByCafeProduct.set(sp.cafeProductId, list);
      }
      if (sp.orgCatalogProductId) {
        const list = spByOrgCatalog.get(sp.orgCatalogProductId) || [];
        list.push(sp);
        spByOrgCatalog.set(sp.orgCatalogProductId, list);
      }
    }

    const policyDefaultMin = ctx.organization.policy?.defaultLowStockThreshold ?? 5;
    const rows: ReorderSuggestionRow[] = [];

    for (const prod of products) {
      const config = configByProductId.get(prod.id);
      const availableStock = Math.max(0, prod.stockQuantity - prod.reservedQuantity);
      const minimumStockLevel = config?.minimumStockLevel ?? prod.lowStockThreshold ?? policyDefaultMin;
      const reorderPoint = config?.reorderPoint ?? Math.max(minimumStockLevel, prod.lowStockThreshold);
      const targetStockLevel = config?.targetStockLevel ?? Math.max(reorderPoint * 2, reorderPoint + 10);

      const directPoQty = incomingPoByProductId.get(prod.id) || 0;
      const catalogPoQty = prod.orgCatalogProductId
        ? incomingPoByCafeCatalog.get(`${prod.cafeId}:${prod.orgCatalogProductId}`) || 0
        : 0;
      const pendingIncomingPoQty = directPoQty + catalogPoQty;
      const pendingIncomingTransferQty = incomingTransferByProductId.get(prod.id) || 0;
      const pendingIncomingQty = pendingIncomingPoQty + pendingIncomingTransferQty;

      const projectedStock = availableStock + pendingIncomingQty;
      const isBelowMinimum = prod.trackInventory && availableStock <= minimumStockLevel;
      const needsReorder = prod.trackInventory && projectedStock <= reorderPoint;

      // Resolve preferred supplier product
      let prefSp: (typeof activeSupplierProducts)[number] | null = null;
      if (config?.preferredSupplierProduct && config.preferredSupplierProduct.isActive) {
        prefSp =
          activeSupplierProducts.find((sp) => sp.id === config.preferredSupplierProductId) || null;
      }
      if (!prefSp) {
        const directMatches = spByCafeProduct.get(prod.id) || [];
        const catalogMatches = prod.orgCatalogProductId
          ? spByOrgCatalog.get(prod.orgCatalogProductId) || []
          : [];
        const allMatches = [...directMatches, ...catalogMatches];
        if (config?.preferredSupplierId) {
          prefSp = allMatches.find((sp) => sp.supplierId === config.preferredSupplierId) || null;
        }
        if (!prefSp && allMatches.length > 0) {
          prefSp = allMatches[0]; // already sorted by lowest unit price
        }
      }

      const prefSupplier =
        prefSp?.supplier ||
        (config?.preferredSupplier && config.preferredSupplier.status === SupplierStatus.ACTIVE
          ? {
              id: config.preferredSupplier.id,
              supplierCode: config.preferredSupplier.supplierCode,
              companyName: config.preferredSupplier.companyName,
              currency: config.preferredSupplier.currency,
            }
          : null);

      const shortfall = Math.max(0, targetStockLevel - projectedStock);
      const minMoq = prefSp?.minimumOrderQuantity ?? 1;
      const suggestedOrderQty = needsReorder ? Math.max(shortfall, minMoq, 1) : 0;

      const estimatedCost =
        prefSp && suggestedOrderQty > 0
          ? Number(new Prisma.Decimal(prefSp.purchaseUnitPrice).mul(suggestedOrderQty).toFixed(2))
          : null;

      const row: ReorderSuggestionRow = {
        cafeProductId: prod.id,
        cafeId: prod.cafeId,
        branchName: prod.cafe.name,
        branchCode: prod.cafe.branchCode,
        productName: prod.name,
        sku: prod.sku,
        orgCatalogProductId: prod.orgCatalogProductId,
        trackInventory: prod.trackInventory,
        stockQuantity: prod.stockQuantity,
        reservedQuantity: prod.reservedQuantity,
        availableStock,
        minimumStockLevel,
        reorderPoint,
        targetStockLevel,
        pendingIncomingPoQty,
        pendingIncomingTransferQty,
        pendingIncomingQty,
        projectedStock,
        needsReorder,
        isBelowMinimum,
        suggestedOrderQty,
        preferredSupplier: prefSupplier,
        preferredSupplierProduct: prefSp
          ? {
              id: prefSp.id,
              supplierProductCode: prefSp.supplierProductCode,
              supplierProductName: prefSp.supplierProductName,
              unitOfMeasure: prefSp.unitOfMeasure,
              purchaseUnitPrice: decimalToNumber(prefSp.purchaseUnitPrice),
              currency: prefSp.currency,
              minimumOrderQuantity: prefSp.minimumOrderQuantity,
              leadTimeDays: prefSp.leadTimeDays,
            }
          : null,
        estimatedCost,
        estimatedCurrency: prefSp?.currency || null,
        hasCustomConfig: Boolean(config),
      };

      if (!filters?.onlyNeedsReorder || row.needsReorder) {
        rows.push(row);
      }
    }

    const estimatedTotalByCurrency: Record<string, number> = {};
    for (const r of rows) {
      if (r.needsReorder && r.estimatedCost !== null && r.estimatedCurrency) {
        estimatedTotalByCurrency[r.estimatedCurrency] = Number(
          ((estimatedTotalByCurrency[r.estimatedCurrency] || 0) + r.estimatedCost).toFixed(2)
        );
      }
    }

    return {
      suggestions: rows,
      summary: {
        totalMonitoredSkus: rows.length,
        needsReorderCount: rows.filter((r) => r.needsReorder).length,
        belowMinimumCount: rows.filter((r) => r.isBelowMinimum).length,
        estimatedTotalByCurrency,
      },
    };
  }

  async upsertReorderConfig(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      cafeProductId: string;
      minimumStockLevel: number;
      reorderPoint: number;
      targetStockLevel: number;
      preferredSupplierId?: string | null;
      preferredSupplierProductId?: string | null;
      isActive?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_REORDER_PLANNING',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    const prod = await prisma.cafeProduct.findFirst({
      where: { id: input.cafeProductId, cafeId: input.cafeId, cafe: { organizationId } },
      select: { id: true, name: true },
    });
    if (!prod) {
      throw new AppError('Branch product not found in the selected branch/organization', 404);
    }

    for (const [label, v] of [
      ['minimumStockLevel', input.minimumStockLevel],
      ['reorderPoint', input.reorderPoint],
      ['targetStockLevel', input.targetStockLevel],
    ] as Array<[string, number]>) {
      if (!Number.isInteger(v) || v < 0) {
        throw new AppError(`${label} must be a non-negative integer`, 400);
      }
    }

    if (input.reorderPoint < input.minimumStockLevel) {
      throw new AppError('reorderPoint must be greater than or equal to minimumStockLevel', 400);
    }
    if (input.targetStockLevel < input.reorderPoint || input.targetStockLevel < 1) {
      throw new AppError('targetStockLevel must be at least equal to reorderPoint and >= 1', 400);
    }

    let preferredSupplierId = input.preferredSupplierId || null;
    if (preferredSupplierId) {
      const sup = await prisma.supplier.findFirst({
        where: { id: preferredSupplierId, organizationId },
        select: { id: true },
      });
      if (!sup) throw new AppError('Preferred supplier does not belong to this organization', 403);
    }

    let preferredSupplierProductId = input.preferredSupplierProductId || null;
    if (preferredSupplierProductId) {
      const sp = await prisma.supplierProduct.findFirst({
        where: { id: preferredSupplierProductId, organizationId },
        select: { id: true, supplierId: true },
      });
      if (!sp) throw new AppError('Preferred supplier product does not belong to this organization', 403);
      if (!preferredSupplierId) preferredSupplierId = sp.supplierId;
    }

    const config = await prisma.branchInventoryReorderConfig.upsert({
      where: { cafeProductId: input.cafeProductId },
      update: {
        minimumStockLevel: input.minimumStockLevel,
        reorderPoint: input.reorderPoint,
        targetStockLevel: input.targetStockLevel,
        preferredSupplierId,
        preferredSupplierProductId,
        isActive: input.isActive !== false,
        updatedByUserId: actorUserId,
      },
      create: {
        organizationId,
        cafeId: input.cafeId,
        cafeProductId: input.cafeProductId,
        minimumStockLevel: input.minimumStockLevel,
        reorderPoint: input.reorderPoint,
        targetStockLevel: input.targetStockLevel,
        preferredSupplierId,
        preferredSupplierProductId,
        isActive: input.isActive !== false,
        updatedByUserId: actorUserId,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'PROCUREMENT_REORDER_CONFIG_UPDATED',
      entityType: 'BranchInventoryReorderConfig',
      entityId: config.id,
      description: `Configured reorder planning for "${prod.name}" (Min: ${input.minimumStockLevel}, Reorder: ${input.reorderPoint}, Target: ${input.targetStockLevel})`,
      ...reqMeta,
    });

    return config;
  }

  async convertSuggestionsToPurchaseRequest(
    organizationId: string,
    actorUserId: string,
    input: {
      cafeId: string;
      requiredDate?: string | null;
      reason?: string;
      submitImmediately?: boolean;
      items: Array<{
        cafeProductId: string;
        quantity: number;
        supplierProductId?: string | null;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'CREATE_PURCHASE_REQUESTS',
      requestedCafeId: input.cafeId,
      allowSuspendedOrgRead: false,
    });

    if (!input.items || input.items.length === 0) {
      throw new AppError('Select at least one reorder item to convert', 400);
    }

    const prItems: Array<{
      cafeProductId: string;
      supplierProductId: string | null;
      suggestedSupplierId: string | null;
      productNameSnapshot: string;
      requestedQuantity: number;
      unitOfMeasure: string;
      estimatedUnitPrice: Prisma.Decimal;
    }> = [];

    for (const raw of input.items) {
      if (!Number.isInteger(raw.quantity) || raw.quantity <= 0) {
        throw new AppError('Requested quantity must be a positive integer', 400);
      }
      const prod = await prisma.cafeProduct.findFirst({
        where: { id: raw.cafeProductId, cafeId: input.cafeId, cafe: { organizationId } },
        select: { id: true, name: true },
      });
      if (!prod) {
        throw new AppError('Selected product does not belong to the chosen branch', 403);
      }

      let sp: any = null;
      if (raw.supplierProductId) {
        sp = await prisma.supplierProduct.findFirst({
          where: { id: raw.supplierProductId, organizationId },
        });
      }

      prItems.push({
        cafeProductId: prod.id,
        supplierProductId: sp?.id || null,
        suggestedSupplierId: sp?.supplierId || null,
        productNameSnapshot: prod.name,
        requestedQuantity: raw.quantity,
        unitOfMeasure: sp?.unitOfMeasure || 'UNIT',
        estimatedUnitPrice: sp ? sp.purchaseUnitPrice : new Prisma.Decimal(0),
      });
    }

    const autoApprove =
      Boolean(input.submitImmediately) && ctx.organization.policy?.requirePurchaseRequestApproval === false;
    const status = input.submitImmediately
      ? autoApprove
        ? PurchaseRequestStatus.APPROVED
        : PurchaseRequestStatus.SUBMITTED
      : PurchaseRequestStatus.DRAFT;

    const reqNumber = generateProcurementCode('PR');
    const created = await prisma.purchaseRequest.create({
      data: {
        organizationId,
        cafeId: input.cafeId,
        requestedByUserId: actorUserId,
        requestNumber: reqNumber,
        requiredDate: input.requiredDate ? new Date(input.requiredDate) : null,
        reason: input.reason
          ? sanitizePlain(input.reason).trim()
          : 'Replenishment generated from branch reorder planning alerts',
        status,
        ...(autoApprove ? { approvedByUserId: actorUserId, approvedAt: new Date() } : {}),
        items: { create: prItems },
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        items: true,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'PROCUREMENT_REORDER_CONVERTED_TO_PR',
      entityType: 'PurchaseRequest',
      entityId: created.id,
      description: `Converted ${prItems.length} reorder suggestion(s) into purchase request ${created.requestNumber}`,
      ...reqMeta,
    });

    return created;
  }

  async convertSuggestionsToPurchaseOrders(
    organizationId: string,
    actorUserId: string,
    input: {
      notes?: string;
      items: Array<{
        cafeId: string;
        cafeProductId: string;
        supplierId: string;
        supplierProductId?: string | null;
        quantity: number;
      }>;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    if (!input.items || input.items.length === 0) {
      throw new AppError('Select at least one reorder suggestion to convert', 400);
    }

    // Validate all branches, products, suppliers, and supplier products upfront
    const enriched: Array<{
      cafeId: string;
      cafeProduct: { id: string; name: string; sku: string | null; orgCatalogProductId: string | null };
      supplier: { id: string; companyName: string; currency: string; paymentTerms: string };
      supplierProduct: any | null;
      quantity: number;
    }> = [];

    for (const raw of input.items) {
      this.assertBranchAccess(ctx, raw.cafeId);
      if (!Number.isInteger(raw.quantity) || raw.quantity <= 0) {
        throw new AppError('Suggested purchase order quantity must be a positive integer', 400);
      }

      const prod = await prisma.cafeProduct.findFirst({
        where: { id: raw.cafeProductId, cafeId: raw.cafeId, cafe: { organizationId } },
        select: { id: true, name: true, sku: true, orgCatalogProductId: true },
      });
      if (!prod) throw new AppError('Branch product not found in this organization', 403);

      const sup = await prisma.supplier.findFirst({
        where: { id: raw.supplierId, organizationId, status: SupplierStatus.ACTIVE },
        select: { id: true, companyName: true, currency: true, paymentTerms: true },
      });
      if (!sup) {
        throw new AppError('All reorder-to-PO items must reference an ACTIVE supplier in this organization', 400);
      }

      let sp: any = null;
      if (raw.supplierProductId) {
        sp = await prisma.supplierProduct.findFirst({
          where: { id: raw.supplierProductId, organizationId, supplierId: sup.id },
        });
      }

      enriched.push({
        cafeId: raw.cafeId,
        cafeProduct: prod,
        supplier: sup,
        supplierProduct: sp,
        quantity: raw.quantity,
      });
    }

    // Group by supplierId + currency
    const bySupplier = new Map<string, typeof enriched>();
    for (const entry of enriched) {
      const list = bySupplier.get(entry.supplier.id) || [];
      list.push(entry);
      bySupplier.set(entry.supplier.id, list);
    }

    const createdOrders = await prisma.$transaction(async (tx) => {
      const results: any[] = [];

      for (const entries of bySupplier.values()) {
        const sup = entries[0].supplier;
        const distinctBranches = Array.from(new Set(entries.map((e) => e.cafeId)));
        const isMultiBranch = distinctBranches.length > 1;
        const mode = isMultiBranch
          ? PurchaseOrderAllocationMode.MULTI_BRANCH
          : PurchaseOrderAllocationMode.SINGLE_BRANCH;

        const lines = entries.map((e) => ({
          supplierProductId: e.supplierProduct?.id || null,
          cafeProductId: !isMultiBranch ? e.cafeProduct.id : null,
          orgCatalogProductId: e.supplierProduct?.orgCatalogProductId || e.cafeProduct.orgCatalogProductId || null,
          supplierProductCodeSnapshot:
            e.supplierProduct?.supplierProductCode || e.cafeProduct.sku || `SKU-${e.cafeProduct.id.slice(-5).toUpperCase()}`,
          supplierProductNameSnapshot: e.supplierProduct?.supplierProductName || e.cafeProduct.name,
          descriptionSnapshot: e.supplierProduct?.description || null,
          unitOfMeasure: e.supplierProduct?.unitOfMeasure || 'UNIT',
          unitPrice: e.supplierProduct
            ? e.supplierProduct.purchaseUnitPrice
            : new Prisma.Decimal(0),
          orderedQuantity: e.quantity,
          allocations: isMultiBranch
            ? [
                {
                  cafeId: e.cafeId,
                  cafeProductId: e.cafeProduct.id,
                  allocatedQuantity: e.quantity,
                },
              ]
            : [],
        }));

        const totals = computePoTotals({
          items: lines.map((l) => ({ unitPrice: l.unitPrice, orderedQuantity: l.orderedQuantity })),
        });

        const po = await tx.purchaseOrder.create({
          data: {
            organizationId,
            supplierId: sup.id,
            destinationCafeId: !isMultiBranch ? distinctBranches[0] : null,
            allocationMode: mode,
            poNumber: generateProcurementCode('PO'),
            currency: sup.currency,
            paymentTerms: sup.paymentTerms,
            subtotal: totals.subtotal,
            discountAmount: totals.discountAmount,
            taxRatePercent: totals.taxRatePercent,
            taxAmount: totals.taxAmount,
            shippingCost: totals.shippingCost,
            grandTotal: totals.grandTotal,
            notes: input.notes
              ? sanitizePlain(input.notes).trim()
              : 'Draft PO generated from Reorder Planning suggestions',
            status: PurchaseOrderStatus.DRAFT,
            createdByUserId: actorUserId,
            statusHistory: {
              create: {
                fromStatus: null,
                toStatus: PurchaseOrderStatus.DRAFT,
                changedByUserId: actorUserId,
                notes: 'Created draft purchase order from reorder planning suggestions',
              },
            },
          },
        });

        for (let idx = 0; idx < lines.length; idx++) {
          const line = lines[idx];
          const item = await tx.purchaseOrderItem.create({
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
            },
          });

          if (line.allocations.length > 0) {
            await tx.purchaseOrderBranchAllocation.createMany({
              data: line.allocations.map((a) => ({
                purchaseOrderId: po.id,
                purchaseOrderItemId: item.id,
                cafeId: a.cafeId,
                cafeProductId: a.cafeProductId,
                allocatedQuantity: a.allocatedQuantity,
              })),
            });
          }
        }

        const fullPo = await tx.purchaseOrder.findUnique({
          where: { id: po.id },
          include: {
            supplier: { select: { id: true, companyName: true, supplierCode: true } },
            destinationCafe: { select: { id: true, name: true } },
            items: true,
          },
        });
        results.push(fullPo);
      }

      return results;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_REORDER_CONVERTED_TO_PO',
      entityType: 'PurchaseOrder',
      entityId: createdOrders[0]?.id,
      description: `Converted ${enriched.length} reorder suggestion(s) into ${createdOrders.length} draft purchase order(s)`,
      ...reqMeta,
    });

    return createdOrders.map((po) => ({
      ...po,
      grandTotal: decimalToNumber(po.grandTotal),
    }));
  }

  // =========================================================================
  // DASHBOARD & REPORTING
  // =========================================================================

  async getProcurementDashboard(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string }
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

    const [
      activeSuppliersCount,
      pendingRequestsCount,
      pendingApprovalPosCount,
      awaitingDeliveryPos,
      recentReceiptsCount,
      discrepancyReceiptsCount,
      reorderData,
      committedLast30Days,
    ] = await Promise.all([
      prisma.supplier.count({ where: { organizationId, status: SupplierStatus.ACTIVE } }),
      prisma.purchaseRequest.count({
        where: {
          organizationId,
          cafeId: { in: targetBranchIds },
          status: { in: [PurchaseRequestStatus.SUBMITTED, PurchaseRequestStatus.UNDER_REVIEW] },
        },
      }),
      prisma.purchaseOrder.count({
        where: {
          organizationId,
          status: PurchaseOrderStatus.PENDING_APPROVAL,
          OR: [
            { destinationCafeId: { in: targetBranchIds } },
            { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
          ],
        },
      }),
      prisma.purchaseOrder.findMany({
        where: {
          organizationId,
          status: { in: OPEN_PO_STATUSES },
          OR: [
            { destinationCafeId: { in: targetBranchIds } },
            { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
          ],
        },
        select: { id: true, currency: true, grandTotal: true },
      }),
      prisma.goodsReceipt.count({
        where: {
          organizationId,
          cafeId: { in: targetBranchIds },
          status: GoodsReceiptStatus.CONFIRMED,
        },
      }),
      prisma.goodsReceipt.count({
        where: {
          organizationId,
          cafeId: { in: targetBranchIds },
          status: GoodsReceiptStatus.CONFIRMED,
          OR: [{ hasDiscrepancy: true }, { hasOverDeliveryWarning: true }],
        },
      }),
      this.listReorderPlanning(organizationId, actorUserId, {
        cafeId: filters?.cafeId,
        onlyNeedsReorder: true,
      }),
      prisma.purchaseOrder.findMany({
        where: {
          organizationId,
          status: { in: COMMITTED_SPEND_PO_STATUSES },
          orderDate: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
          OR: [
            { destinationCafeId: { in: targetBranchIds } },
            { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
          ],
        },
        select: { id: true, currency: true, grandTotal: true },
      }),
    ]);

    const openSpendByCurrency: Record<string, number> = {};
    for (const po of awaitingDeliveryPos) {
      openSpendByCurrency[po.currency] = Number(
        ((openSpendByCurrency[po.currency] || 0) + decimalToNumber(po.grandTotal)).toFixed(2)
      );
    }

    const thirtyDaySpendByCurrency: Record<string, number> = {};
    for (const po of committedLast30Days) {
      thirtyDaySpendByCurrency[po.currency] = Number(
        ((thirtyDaySpendByCurrency[po.currency] || 0) + decimalToNumber(po.grandTotal)).toFixed(2)
      );
    }

    return {
      activeSuppliersCount,
      pendingRequestsCount,
      pendingApprovalPosCount,
      awaitingDeliveryPosCount: awaitingDeliveryPos.length,
      confirmedReceiptsCount: recentReceiptsCount,
      discrepancyReceiptsCount,
      reorderAlertsCount: reorderData.summary.needsReorderCount,
      belowMinimumCount: reorderData.summary.belowMinimumCount,
      openSpendByCurrency,
      thirtyDaySpendByCurrency,
    };
  }

  async getProcurementReports(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; from?: string; to?: string }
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

    const dateFilter: Prisma.DateTimeFilter | undefined =
      filters?.from || filters?.to
        ? {
            ...(filters?.from ? { gte: new Date(filters.from) } : {}),
            ...(filters?.to ? { lte: new Date(filters.to) } : {}),
          }
        : undefined;

    const [orders, receipts, reorderData] = await Promise.all([
      prisma.purchaseOrder.findMany({
        where: {
          organizationId,
          status: { in: COMMITTED_SPEND_PO_STATUSES },
          ...(dateFilter ? { orderDate: dateFilter } : {}),
          OR: [
            { destinationCafeId: { in: targetBranchIds } },
            { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
          ],
        },
        include: {
          supplier: { select: { id: true, supplierCode: true, companyName: true } },
          destinationCafe: { select: { id: true, name: true, branchCode: true } },
          items: {
            include: {
              branchAllocations: {
                include: { cafe: { select: { id: true, name: true, branchCode: true } } },
              },
            },
          },
          goodsReceipts: {
            where: { status: GoodsReceiptStatus.CONFIRMED },
            select: { deliveryDate: true },
            orderBy: { deliveryDate: 'asc' },
          },
        },
        orderBy: { orderDate: 'desc' },
      }),
      prisma.goodsReceipt.findMany({
        where: {
          organizationId,
          cafeId: { in: targetBranchIds },
          status: GoodsReceiptStatus.CONFIRMED,
          ...(dateFilter ? { deliveryDate: dateFilter } : {}),
          OR: [{ hasDiscrepancy: true }, { hasOverDeliveryWarning: true }],
        },
        include: {
          cafe: { select: { id: true, name: true, branchCode: true } },
          purchaseOrder: {
            select: {
              id: true,
              poNumber: true,
              supplier: { select: { id: true, companyName: true } },
            },
          },
          items: true,
        },
        orderBy: { deliveryDate: 'desc' },
        take: 100,
      }),
      this.listReorderPlanning(organizationId, actorUserId, { cafeId: filters?.cafeId }),
    ]);

    // 1. Spend strictly separated by Branch & Currency
    const branchSpendMap = new Map<
      string,
      {
        cafeId: string;
        branchName: string;
        branchCode: string | null;
        currency: string;
        orderCount: number;
        totalSpend: number;
      }
    >();

    // 2. Spend & Reliability strictly separated by Supplier & Currency
    const supplierSpendMap = new Map<
      string,
      {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        currency: string;
        orderCount: number;
        totalSpend: number;
        receivedUnits: number;
        damagedUnits: number;
        rejectedUnits: number;
        missingUnits: number;
        onTimeEligibleCount: number;
        onTimeMetCount: number;
      }
    >();

    for (const po of orders) {
      // Supplier aggregation
      const supKey = `${po.supplierId}:${po.currency}`;
      if (!supplierSpendMap.has(supKey)) {
        supplierSpendMap.set(supKey, {
          supplierId: po.supplierId,
          supplierCode: po.supplier.supplierCode,
          supplierName: po.supplier.companyName,
          currency: po.currency,
          orderCount: 0,
          totalSpend: 0,
          receivedUnits: 0,
          damagedUnits: 0,
          rejectedUnits: 0,
          missingUnits: 0,
          onTimeEligibleCount: 0,
          onTimeMetCount: 0,
        });
      }
      const supEntry = supplierSpendMap.get(supKey)!;
      supEntry.orderCount += 1;
      supEntry.totalSpend = Number((supEntry.totalSpend + decimalToNumber(po.grandTotal)).toFixed(2));
      if (po.expectedDeliveryDate && po.goodsReceipts.length > 0) {
        supEntry.onTimeEligibleCount += 1;
        if (po.goodsReceipts[0].deliveryDate.getTime() <= po.expectedDeliveryDate.getTime()) {
          supEntry.onTimeMetCount += 1;
        }
      }
      for (const item of po.items) {
        supEntry.receivedUnits += item.receivedQuantity;
        supEntry.damagedUnits += item.damagedQuantity;
        supEntry.rejectedUnits += item.rejectedQuantity;
        supEntry.missingUnits += item.missingQuantity;
      }

      // Branch spend aggregation (prorated accurately per allocation in MULTI_BRANCH)
      if (po.allocationMode === PurchaseOrderAllocationMode.SINGLE_BRANCH && po.destinationCafe) {
        if (targetBranchIds.includes(po.destinationCafe.id)) {
          const bKey = `${po.destinationCafe.id}:${po.currency}`;
          if (!branchSpendMap.has(bKey)) {
            branchSpendMap.set(bKey, {
              cafeId: po.destinationCafe.id,
              branchName: po.destinationCafe.name,
              branchCode: po.destinationCafe.branchCode,
              currency: po.currency,
              orderCount: 0,
              totalSpend: 0,
            });
          }
          const bEntry = branchSpendMap.get(bKey)!;
          bEntry.orderCount += 1;
          bEntry.totalSpend = Number((bEntry.totalSpend + decimalToNumber(po.grandTotal)).toFixed(2));
        }
      } else {
        const seenPoBranches = new Set<string>();
        for (const item of po.items) {
          const unitCents = toCents(item.unitPrice);
          for (const alloc of item.branchAllocations) {
            if (!targetBranchIds.includes(alloc.cafeId)) continue;
            const bKey = `${alloc.cafeId}:${po.currency}`;
            if (!branchSpendMap.has(bKey)) {
              branchSpendMap.set(bKey, {
                cafeId: alloc.cafeId,
                branchName: alloc.cafe.name,
                branchCode: alloc.cafe.branchCode,
                currency: po.currency,
                orderCount: 0,
                totalSpend: 0,
              });
            }
            const bEntry = branchSpendMap.get(bKey)!;
            if (!seenPoBranches.has(alloc.cafeId)) {
              seenPoBranches.add(alloc.cafeId);
              bEntry.orderCount += 1;
            }
            const allocAmt = Number(((unitCents * alloc.allocatedQuantity) / 100).toFixed(2));
            bEntry.totalSpend = Number((bEntry.totalSpend + allocAmt).toFixed(2));
          }
        }
      }
    }

    const spendBySupplierAndCurrency = Array.from(supplierSpendMap.values()).map((s) => {
      const inspected = s.receivedUnits + s.damagedUnits + s.rejectedUnits;
      return {
        ...s,
        defectRatePercent:
          inspected > 0 ? Number((((s.damagedUnits + s.rejectedUnits) / inspected) * 100).toFixed(2)) : null,
        onTimeRatePercent:
          s.onTimeEligibleCount > 0
            ? Number(((s.onTimeMetCount / s.onTimeEligibleCount) * 100).toFixed(2))
            : null,
        hasSufficientDeliverySample: s.onTimeEligibleCount >= 2,
      };
    });

    const discrepancyLog = receipts.map((r) => ({
      id: r.id,
      receiptNumber: r.receiptNumber,
      deliveryDate: r.deliveryDate,
      poNumber: r.purchaseOrder.poNumber,
      purchaseOrderId: r.purchaseOrder.id,
      supplierName: r.purchaseOrder.supplier.companyName,
      branchName: r.cafe.name,
      hasOverDeliveryWarning: r.hasOverDeliveryWarning,
      hasDiscrepancy: r.hasDiscrepancy,
      damagedUnits: r.items.reduce((s, i) => s + i.damagedQuantity, 0),
      rejectedUnits: r.items.reduce((s, i) => s + i.rejectedQuantity, 0),
      missingUnits: r.items.reduce((s, i) => s + i.missingQuantity, 0),
      overDeliveredUnits: r.items.reduce((s, i) => s + i.overDeliveryQuantity, 0),
    }));

    return {
      spendByBranchAndCurrency: Array.from(branchSpendMap.values()).sort((a, b) =>
        a.branchName.localeCompare(b.branchName)
      ),
      spendBySupplierAndCurrency: spendBySupplierAndCurrency.sort((a, b) =>
        b.totalSpend - a.totalSpend
      ),
      discrepancyLog,
      reorderSummary: reorderData.summary,
    };
  }

  async exportProcurementCsv(
    organizationId: string,
    actorUserId: string,
    reportType: 'orders' | 'suppliers' | 'discrepancies',
    filters?: { cafeId?: string; from?: string; to?: string },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'EXPORT_PROCUREMENT',
      requestedCafeId: filters?.cafeId || null,
      allowSuspendedOrgRead: true,
    });

    const reports = await this.getProcurementReports(organizationId, actorUserId, filters);
    const lines: string[] = [];

    if (reportType === 'suppliers') {
      lines.push(
        ['Supplier Code', 'Supplier Name', 'Currency', 'PO Count', 'Total Spend', 'Received Units', 'Damaged', 'Rejected', 'Missing', 'On-Time %']
          .map(escapeCsvField)
          .join(',')
      );
      for (const s of reports.spendBySupplierAndCurrency) {
        lines.push(
          [
            s.supplierCode,
            s.supplierName,
            s.currency,
            s.orderCount,
            s.totalSpend.toFixed(2),
            s.receivedUnits,
            s.damagedUnits,
            s.rejectedUnits,
            s.missingUnits,
            s.onTimeRatePercent !== null ? `${s.onTimeRatePercent}%` : 'Insufficient sample',
          ]
            .map(escapeCsvField)
            .join(',')
        );
      }
    } else if (reportType === 'discrepancies') {
      lines.push(
        ['Receipt Number', 'PO Number', 'Delivery Date', 'Branch', 'Supplier', 'Damaged', 'Rejected', 'Missing', 'Over-Delivered']
          .map(escapeCsvField)
          .join(',')
      );
      for (const d of reports.discrepancyLog) {
        lines.push(
          [
            d.receiptNumber,
            d.poNumber,
            new Date(d.deliveryDate).toISOString().slice(0, 10),
            d.branchName,
            d.supplierName,
            d.damagedUnits,
            d.rejectedUnits,
            d.missingUnits,
            d.overDeliveredUnits,
          ]
            .map(escapeCsvField)
            .join(',')
        );
      }
    } else {
      const targetBranchIds = filters?.cafeId
        ? [filters.cafeId]
        : ctx.accessibleBranchIds.length > 0
        ? ctx.accessibleBranchIds
        : ['__none__'];

      const orders = await prisma.purchaseOrder.findMany({
        where: {
          organizationId,
          OR: [
            { destinationCafeId: { in: targetBranchIds } },
            { branchAllocations: { some: { cafeId: { in: targetBranchIds } } } },
          ],
        },
        include: {
          supplier: { select: { companyName: true, supplierCode: true } },
          destinationCafe: { select: { name: true } },
        },
        orderBy: { orderDate: 'desc' },
        take: 1000,
      });

      lines.push(
        ['PO Number', 'Status', 'Order Date', 'Supplier', 'Allocation Mode', 'Destination Branch', 'Currency', 'Subtotal', 'Discount', 'Tax', 'Shipping', 'Grand Total']
          .map(escapeCsvField)
          .join(',')
      );
      for (const po of orders) {
        lines.push(
          [
            po.poNumber,
            po.status,
            new Date(po.orderDate).toISOString().slice(0, 10),
            po.supplier.companyName,
            po.allocationMode,
            po.destinationCafe?.name || 'Multi-Branch',
            po.currency,
            decimalToNumber(po.subtotal).toFixed(2),
            decimalToNumber(po.discountAmount).toFixed(2),
            decimalToNumber(po.taxAmount).toFixed(2),
            decimalToNumber(po.shippingCost).toFixed(2),
            decimalToNumber(po.grandTotal).toFixed(2),
          ]
            .map(escapeCsvField)
            .join(',')
        );
      }
    }

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: filters?.cafeId,
      action: 'PROCUREMENT_REPORT_EXPORTED',
      entityType: 'ProcurementReport',
      description: `Exported procurement CSV report (${reportType})`,
      ...reqMeta,
    });

    return {
      filename: `procurement-${reportType}-${new Date().toISOString().slice(0, 10)}.csv`,
      mimeType: 'text/csv; charset=utf-8',
      buffer: Buffer.from(lines.join('\r\n'), 'utf8'),
    };
  }
}

export const procurementPlanningService = new ProcurementPlanningService();
export default procurementPlanningService;
