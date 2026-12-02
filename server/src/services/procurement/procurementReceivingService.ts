import {
  GoodsReceiptStatus,
  InventoryTransactionType,
  Prisma,
  PurchaseOrderAllocationMode,
  PurchaseOrderStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { sanitizePlain } from '../../utils/sanitization.js';
import { organizationAuthService, ResolvedOrgContext } from '../organizationAuthService.js';
import { organizationService, RequestMeta } from '../organizationService.js';
import { notificationService } from '../notificationService.js';
import { decimalToNumber, generateProcurementCode } from './procurementUtils.js';

export interface GoodsReceiptLineInput {
  purchaseOrderItemId: string;
  branchAllocationId?: string | null;
  receivedQuantity: number;
  damagedQuantity?: number;
  rejectedQuantity?: number;
  missingQuantity?: number;
  batchNumber?: string | null;
  expirationDate?: string | null;
  notes?: string | null;
}

const RECEIVABLE_PO_STATUSES: PurchaseOrderStatus[] = [
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
];

class ProcurementReceivingService {
  private assertBranchAccess(ctx: ResolvedOrgContext, cafeId: string) {
    if (!ctx.allBranches.some((b) => b.id === cafeId)) {
      throw new AppError('Branch does not belong to this organization', 403, 'BRANCH_NOT_IN_ORG');
    }
    if (!ctx.accessibleBranchIds.includes(cafeId)) {
      throw new AppError('You do not have permission to receive goods at this branch', 403, 'FORBIDDEN_BRANCH_ACCESS');
    }
  }

  async getEligibleOrdersForReceiving(
    organizationId: string,
    actorUserId: string,
    cafeId?: string
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      requestedCafeId: cafeId || null,
      allowSuspendedOrgRead: false,
    });

    const branchIds = cafeId
      ? [cafeId]
      : ctx.accessibleBranchIds.length > 0
      ? ctx.accessibleBranchIds
      : ['__none__'];

    const orders = await prisma.purchaseOrder.findMany({
      where: {
        organizationId,
        status: { in: RECEIVABLE_PO_STATUSES },
        OR: [
          { allocationMode: PurchaseOrderAllocationMode.SINGLE_BRANCH, destinationCafeId: { in: branchIds } },
          {
            allocationMode: PurchaseOrderAllocationMode.MULTI_BRANCH,
            branchAllocations: { some: { cafeId: { in: branchIds } } },
          },
        ],
      },
      include: {
        supplier: { select: { id: true, supplierCode: true, companyName: true } },
        destinationCafe: { select: { id: true, name: true, branchCode: true } },
        items: {
          include: {
            cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
            branchAllocations: {
              include: {
                cafe: { select: { id: true, name: true, branchCode: true } },
                cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
              },
            },
          },
        },
      },
      orderBy: { orderDate: 'desc' },
    });

    return orders.map((po) => ({
      ...po,
      grandTotal: decimalToNumber(po.grandTotal),
      items: po.items.map((item) => ({
        ...item,
        unitPrice: decimalToNumber(item.unitPrice),
        lineTotal: decimalToNumber(item.lineTotal),
        remainingQuantity: Math.max(0, item.orderedQuantity - item.receivedQuantity),
        branchAllocations: item.branchAllocations.map((a) => ({
          ...a,
          remainingQuantity: Math.max(0, a.allocatedQuantity - a.receivedQuantity),
        })),
      })),
    }));
  }

  async listGoodsReceipts(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeId?: string; purchaseOrderId?: string; status?: GoodsReceiptStatus | 'ALL' }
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

    return prisma.goodsReceipt.findMany({
      where: {
        organizationId,
        cafeId: { in: branchIds },
        ...(filters?.purchaseOrderId ? { purchaseOrderId: filters.purchaseOrderId } : {}),
        ...(filters?.status && filters.status !== 'ALL' ? { status: filters.status } : {}),
      },
      include: {
        cafe: { select: { id: true, name: true, branchCode: true } },
        purchaseOrder: {
          select: {
            id: true,
            poNumber: true,
            status: true,
            supplier: { select: { id: true, companyName: true, supplierCode: true } },
          },
        },
        receivedBy: { select: { id: true, name: true, email: true } },
        confirmedBy: { select: { id: true, name: true } },
        items: {
          include: {
            cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
          },
        },
        statusHistory: {
          include: { changedBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async getGoodsReceiptDetail(organizationId: string, actorUserId: string, receiptId: string) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const receipt = await prisma.goodsReceipt.findFirst({
      where: { id: receiptId, organizationId },
      include: {
        cafe: { select: { id: true, name: true, city: true, branchCode: true } },
        purchaseOrder: {
          include: {
            supplier: { select: { id: true, companyName: true, supplierCode: true } },
          },
        },
        receivedBy: { select: { id: true, name: true, email: true } },
        confirmedBy: { select: { id: true, name: true, email: true } },
        items: {
          include: {
            purchaseOrderItem: true,
            branchAllocation: true,
            cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } },
          },
        },
        statusHistory: {
          include: { changedBy: { select: { id: true, name: true } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!receipt) throw new AppError('Goods receipt not found', 404, 'RECEIPT_NOT_FOUND');
    this.assertBranchAccess(ctx, receipt.cafeId);
    return receipt;
  }

  private async evaluateReceiptLines(
    organizationId: string,
    po: any,
    cafeId: string,
    autoFlagOverDelivery: boolean,
    rawLines: GoodsReceiptLineInput[]
  ) {
    if (!rawLines || rawLines.length === 0) {
      throw new AppError('At least one goods receipt line item is required', 400);
    }

    const itemById = new Map<string, any>(po.items.map((i: any) => [i.id, i]));
    const evaluated: Array<{
      purchaseOrderItemId: string;
      branchAllocationId: string | null;
      cafeProductId: string | null;
      productNameSnapshot: string;
      expectedRemainingQuantity: number;
      receivedQuantity: number;
      damagedQuantity: number;
      rejectedQuantity: number;
      missingQuantity: number;
      overDeliveryQuantity: number;
      batchNumber: string | null;
      expirationDate: Date | null;
      notes: string | null;
    }> = [];

    let hasOverDeliveryWarning = false;
    let hasDiscrepancy = false;

    for (const line of rawLines) {
      const poItem = itemById.get(line.purchaseOrderItemId);
      if (!poItem) {
        throw new AppError('Line item does not belong to the selected purchase order', 400);
      }

      const receivedQty = Number(line.receivedQuantity ?? 0);
      const damagedQty = Number(line.damagedQuantity ?? 0);
      const rejectedQty = Number(line.rejectedQuantity ?? 0);
      const missingQty = Number(line.missingQuantity ?? 0);

      for (const [label, v] of [
        ['receivedQuantity', receivedQty],
        ['damagedQuantity', damagedQty],
        ['rejectedQuantity', rejectedQty],
        ['missingQuantity', missingQty],
      ] as Array<[string, number]>) {
        if (!Number.isInteger(v) || v < 0) {
          throw new AppError(`${label} must be a non-negative integer`, 400, 'INVALID_QUANTITY');
        }
      }

      if (receivedQty + damagedQty + rejectedQty + missingQty === 0) {
        throw new AppError(
          `Line "${poItem.supplierProductNameSnapshot}" must have at least one non-zero received/damaged/rejected/missing count`,
          400
        );
      }

      let expectedRemaining = 0;
      let branchAllocationId: string | null = null;
      let resolvedCafeProductId: string | null = null;

      if (po.allocationMode === PurchaseOrderAllocationMode.MULTI_BRANCH) {
        const alloc = (poItem.branchAllocations || []).find((a: any) =>
          line.branchAllocationId ? a.id === line.branchAllocationId : a.cafeId === cafeId
        );
        if (!alloc || alloc.cafeId !== cafeId) {
          throw new AppError(
            `Purchase order item "${poItem.supplierProductNameSnapshot}" has no branch allocation for the selected branch`,
            400
          );
        }
        branchAllocationId = alloc.id;
        resolvedCafeProductId = alloc.cafeProductId;
        expectedRemaining = Math.max(0, alloc.allocatedQuantity - alloc.receivedQuantity);
      } else {
        if (po.destinationCafeId !== cafeId) {
          throw new AppError('Receiving branch must match purchase order destination branch', 400);
        }
        expectedRemaining = Math.max(0, poItem.orderedQuantity - poItem.receivedQuantity);
        if (poItem.cafeProductId) {
          const cp = await prisma.cafeProduct.findFirst({
            where: { id: poItem.cafeProductId, cafeId },
            select: { id: true },
          });
          if (cp) resolvedCafeProductId = cp.id;
        }
        if (!resolvedCafeProductId && poItem.orgCatalogProductId) {
          const cp = await prisma.cafeProduct.findFirst({
            where: { cafeId, orgCatalogProductId: poItem.orgCatalogProductId },
            select: { id: true },
          });
          if (cp) resolvedCafeProductId = cp.id;
        }
      }

      // Check that resolvedCafeProductId actually belongs to cafeId & organizationId
      if (resolvedCafeProductId) {
        const verified = await prisma.cafeProduct.findFirst({
          where: { id: resolvedCafeProductId, cafeId, cafe: { organizationId } },
          select: { id: true },
        });
        resolvedCafeProductId = verified ? verified.id : null;
      }

      const totalPhysicallyDelivered = receivedQty + damagedQty + rejectedQty;
      const overDeliveryQty = Math.max(0, totalPhysicallyDelivered - expectedRemaining);
      if (overDeliveryQty > 0 && autoFlagOverDelivery) {
        hasOverDeliveryWarning = true;
      }
      if (damagedQty > 0 || rejectedQty > 0 || missingQty > 0 || overDeliveryQty > 0) {
        hasDiscrepancy = true;
      }

      evaluated.push({
        purchaseOrderItemId: poItem.id,
        branchAllocationId,
        cafeProductId: resolvedCafeProductId,
        productNameSnapshot: poItem.supplierProductNameSnapshot,
        expectedRemainingQuantity: expectedRemaining,
        receivedQuantity: receivedQty,
        damagedQuantity: damagedQty,
        rejectedQuantity: rejectedQty,
        missingQuantity: missingQty,
        overDeliveryQuantity: overDeliveryQty,
        batchNumber: line.batchNumber ? sanitizePlain(line.batchNumber).trim() : null,
        expirationDate: line.expirationDate ? new Date(line.expirationDate) : null,
        notes: line.notes ? sanitizePlain(line.notes).trim() : null,
      });
    }

    return { evaluated, hasOverDeliveryWarning, hasDiscrepancy };
  }

  async createReceivingSession(
    organizationId: string,
    actorUserId: string,
    input: {
      purchaseOrderId: string;
      cafeId: string;
      supplierDeliveryRef?: string | null;
      deliveryDate?: string | null;
      notes?: string | null;
      documentUrls?: string[];
      idempotencyKey?: string;
      confirmImmediately?: boolean;
      items: GoodsReceiptLineInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'RECEIVE_GOODS',
      requestedCafeId: input.cafeId,
      branchCapability: 'canManageInventory',
      allowSuspendedOrgRead: false,
    });

    if (input.idempotencyKey) {
      const existingByKey = await prisma.goodsReceipt.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true, statusHistory: true },
      });
      if (existingByKey) {
        if (existingByKey.organizationId !== organizationId) {
          throw new AppError('Idempotency key belongs to another organization', 409);
        }
        return existingByKey;
      }
    }

    const po = await prisma.purchaseOrder.findFirst({
      where: { id: input.purchaseOrderId, organizationId },
      include: {
        items: {
          include: {
            branchAllocations: true,
          },
        },
      },
    });
    if (!po) throw new AppError('Purchase order not found', 404);
    if (!RECEIVABLE_PO_STATUSES.includes(po.status)) {
      throw new AppError(
        `Purchase order ${po.poNumber} in status ${po.status} is not eligible for goods receiving`,
        400,
        'PO_NOT_RECEIVABLE'
      );
    }

    const autoFlag = ctx.organization.policy?.autoFlagOverDelivery ?? true;
    const { evaluated, hasOverDeliveryWarning, hasDiscrepancy } = await this.evaluateReceiptLines(
      organizationId,
      po,
      input.cafeId,
      autoFlag,
      input.items
    );

    const receiptNumber = generateProcurementCode('GR');
    const cleanDocs = (input.documentUrls || []).map((u) => sanitizePlain(u).trim()).filter(Boolean);

    const created = await prisma.goodsReceipt.create({
      data: {
        organizationId,
        purchaseOrderId: po.id,
        cafeId: input.cafeId,
        receiptNumber,
        supplierDeliveryRef: input.supplierDeliveryRef ? sanitizePlain(input.supplierDeliveryRef).trim() : null,
        deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : new Date(),
        receivedByUserId: actorUserId,
        status: GoodsReceiptStatus.DRAFT,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        documentUrls: cleanDocs,
        hasOverDeliveryWarning,
        hasDiscrepancy,
        idempotencyKey: input.idempotencyKey || null,
        items: { create: evaluated },
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: GoodsReceiptStatus.DRAFT,
            changedByUserId: actorUserId,
            notes: `Opened goods receiving session for PO ${po.poNumber}`,
          },
        },
      },
      include: {
        items: true,
        cafe: { select: { id: true, name: true, branchCode: true } },
        purchaseOrder: { select: { id: true, poNumber: true, status: true } },
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: input.cafeId,
      action: 'PROCUREMENT_RECEIPT_SESSION_OPENED',
      entityType: 'GoodsReceipt',
      entityId: created.id,
      description: `Opened goods receipt ${created.receiptNumber} for PO ${po.poNumber}`,
      ...reqMeta,
    });

    if (input.confirmImmediately) {
      return this.confirmGoodsReceipt(
        organizationId,
        actorUserId,
        created.id,
        { idempotencyKey: input.idempotencyKey },
        reqMeta
      );
    }

    return created;
  }

  async updateDraftGoodsReceipt(
    organizationId: string,
    actorUserId: string,
    receiptId: string,
    input: {
      supplierDeliveryRef?: string | null;
      deliveryDate?: string | null;
      notes?: string | null;
      documentUrls?: string[];
      items?: GoodsReceiptLineInput[];
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'RECEIVE_GOODS',
      branchCapability: 'canManageInventory',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.goodsReceipt.findFirst({
      where: { id: receiptId, organizationId },
      include: {
        purchaseOrder: { include: { items: { include: { branchAllocations: true } } } },
        items: true,
      },
    });
    if (!existing) throw new AppError('Goods receipt not found', 404);
    this.assertBranchAccess(ctx, existing.cafeId);

    if (existing.status !== GoodsReceiptStatus.DRAFT) {
      throw new AppError(`Goods receipt ${existing.receiptNumber} cannot be edited in status ${existing.status}`, 400);
    }

    const autoFlag = ctx.organization.policy?.autoFlagOverDelivery ?? true;
    const lineEval = input.items
      ? await this.evaluateReceiptLines(organizationId, existing.purchaseOrder, existing.cafeId, autoFlag, input.items)
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      if (lineEval) {
        await tx.goodsReceiptItem.deleteMany({ where: { goodsReceiptId: existing.id } });
        await tx.goodsReceiptItem.createMany({
          data: lineEval.evaluated.map((e) => ({ ...e, goodsReceiptId: existing.id })),
        });
      }

      return tx.goodsReceipt.update({
        where: { id: existing.id },
        data: {
          ...(input.supplierDeliveryRef !== undefined
            ? { supplierDeliveryRef: input.supplierDeliveryRef ? sanitizePlain(input.supplierDeliveryRef).trim() : null }
            : {}),
          ...(input.deliveryDate !== undefined
            ? { deliveryDate: input.deliveryDate ? new Date(input.deliveryDate) : new Date() }
            : {}),
          ...(input.notes !== undefined
            ? { notes: input.notes ? sanitizePlain(input.notes).trim() : null }
            : {}),
          ...(input.documentUrls !== undefined
            ? { documentUrls: input.documentUrls.map((u) => sanitizePlain(u).trim()).filter(Boolean) }
            : {}),
          ...(lineEval
            ? {
                hasOverDeliveryWarning: lineEval.hasOverDeliveryWarning,
                hasDiscrepancy: lineEval.hasDiscrepancy,
              }
            : {}),
        },
        include: {
          items: true,
          cafe: { select: { id: true, name: true, branchCode: true } },
          purchaseOrder: { select: { id: true, poNumber: true, status: true } },
        },
      });
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'PROCUREMENT_RECEIPT_UPDATED',
      entityType: 'GoodsReceipt',
      entityId: updated.id,
      description: `Updated draft goods receipt ${updated.receiptNumber}`,
      ...reqMeta,
    });

    return updated;
  }

  /**
   * Confirms goods receipt inside a database transaction:
   * - Row-locks GoodsReceipt, PurchaseOrder, and CafeProduct rows (sorted ASC) with FOR UPDATE.
   * - Enforces idempotency so confirming the same GoodsReceipt or idempotencyKey twice NEVER duplicates inventory.
   * - Increments CafeProduct.stockQuantity ONLY for item.receivedQuantity > 0 (damaged & rejected NEVER enter stock).
   * - Creates immutable CafeInventoryTransaction (STOCK_RECEIVED) ledger entries.
   */
  async confirmGoodsReceipt(
    organizationId: string,
    actorUserId: string,
    receiptId: string,
    input: { idempotencyKey?: string } = {},
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'RECEIVE_GOODS',
      allowSuspendedOrgRead: false,
    });

    const outcome = await prisma.$transaction(async (tx) => {
      const lockedReceipts = await tx.$queryRaw<
        Array<{
          id: string;
          status: string;
          purchaseOrderId: string;
          cafeId: string;
          receiptNumber: string;
          idempotencyKey: string | null;
        }>
      >`SELECT "id", "status", "purchaseOrderId", "cafeId", "receiptNumber", "idempotencyKey" FROM "goods_receipts" WHERE "id" = ${receiptId} AND "organizationId" = ${organizationId} FOR UPDATE`;

      const receiptRow = lockedReceipts[0];
      if (!receiptRow) {
        throw new AppError('Goods receipt not found', 404, 'RECEIPT_NOT_FOUND');
      }

      this.assertBranchAccess(ctx, receiptRow.cafeId);
      if (!ctx.isPlatformAdmin && !ctx.member?.allBranchesAccess) {
        const ba = ctx.branchAccessByCafeId.get(receiptRow.cafeId);
        if (!ba || !ba.canManageInventory) {
          throw new AppError('You do not have inventory receiving permission for this branch', 403, 'FORBIDDEN_BRANCH_ACCESS');
        }
      }

      // Idempotency guard: if already CONFIRMED, return existing record safely without touching inventory
      if (receiptRow.status === GoodsReceiptStatus.CONFIRMED) {
        const existingFull = await tx.goodsReceipt.findUnique({
          where: { id: receiptRow.id },
          include: {
            items: true,
            cafe: { select: { id: true, name: true, branchCode: true } },
            purchaseOrder: { select: { id: true, poNumber: true, status: true } },
          },
        });
        return { receipt: existingFull!, alreadyConfirmed: true, totalReceivedUnits: 0, poNumber: existingFull!.purchaseOrder.poNumber };
      }

      if (receiptRow.status !== GoodsReceiptStatus.DRAFT) {
        throw new AppError(`Cannot confirm receipt in status ${receiptRow.status}`, 400);
      }

      if (input.idempotencyKey) {
        const dupConfirmed = await tx.goodsReceipt.findFirst({
          where: {
            idempotencyKey: input.idempotencyKey,
            status: GoodsReceiptStatus.CONFIRMED,
            id: { not: receiptRow.id },
          },
          select: { id: true, receiptNumber: true },
        });
        if (dupConfirmed) {
          throw new AppError(
            `Idempotency key already used to confirm receipt ${dupConfirmed.receiptNumber}`,
            409,
            'DUPLICATE_RECEIPT_KEY'
          );
        }
      }

      const lockedPo = await tx.$queryRaw<
        Array<{ id: string; status: string; poNumber: string }>
      >`SELECT "id", "status", "poNumber" FROM "purchase_orders" WHERE "id" = ${receiptRow.purchaseOrderId} FOR UPDATE`;
      const poRow = lockedPo[0];
      if (!poRow) throw new AppError('Linked purchase order not found', 404);
      if (!RECEIVABLE_PO_STATUSES.includes(poRow.status as PurchaseOrderStatus)) {
        throw new AppError(`Purchase order ${poRow.poNumber} in status ${poRow.status} cannot be received`, 400);
      }

      const receiptItems = await tx.goodsReceiptItem.findMany({
        where: { goodsReceiptId: receiptRow.id },
        orderBy: { id: 'asc' },
      });
      if (receiptItems.length === 0) {
        throw new AppError('Goods receipt has no items to confirm', 400);
      }

      // Resolve any missing cafeProductId via purchaseOrderItem / orgCatalogProduct fallback if needed
      const resolvedCafeProductIds = new Map<string, string | null>();
      for (const item of receiptItems) {
        let targetProdId = item.cafeProductId;
        if (!targetProdId) {
          const poItem = await tx.purchaseOrderItem.findUnique({
            where: { id: item.purchaseOrderItemId },
            select: { cafeProductId: true, orgCatalogProductId: true },
          });
          if (poItem?.cafeProductId) {
            const match = await tx.cafeProduct.findFirst({
              where: { id: poItem.cafeProductId, cafeId: receiptRow.cafeId },
              select: { id: true },
            });
            targetProdId = match?.id || null;
          } else if (poItem?.orgCatalogProductId) {
            const match = await tx.cafeProduct.findFirst({
              where: { cafeId: receiptRow.cafeId, orgCatalogProductId: poItem.orgCatalogProductId },
              select: { id: true },
            });
            targetProdId = match?.id || null;
          }
        }
        resolvedCafeProductIds.set(item.id, targetProdId);
      }

      // Lock all involved CafeProduct rows in ascending order to prevent deadlocks
      const productIdsToLock = Array.from(
        new Set(
          receiptItems
            .filter((i) => i.receivedQuantity > 0)
            .map((i) => resolvedCafeProductIds.get(i.id))
            .filter((id): id is string => Boolean(id))
        )
      ).sort();

      const productStateMap = new Map<string, { id: string; stockQuantity: number; name: string }>();
      if (productIdsToLock.length > 0) {
        const lockedProducts = await tx.$queryRaw<
          Array<{ id: string; stockQuantity: number; name: string }>
        >`SELECT "id", "stockQuantity", "name" FROM "cafe_products" WHERE "id" IN (${Prisma.join(productIdsToLock)}) ORDER BY "id" ASC FOR UPDATE`;
        for (const p of lockedProducts) {
          productStateMap.set(p.id, { ...p });
        }
      }

      let totalReceivedUnits = 0;

      for (const item of receiptItems) {
        totalReceivedUnits += item.receivedQuantity;

        // CRITICAL INVENTORY RULE:
        // Only confirmed `receivedQuantity` increments CafeProduct.stockQuantity via inventory ledger.
        // Damaged, rejected, and missing quantities MUST NOT increase available stock.
        const prodId = resolvedCafeProductIds.get(item.id);
        if (item.receivedQuantity > 0 && prodId) {
          const prodState = productStateMap.get(prodId);
          if (prodState) {
            const ledgerIdempotencyKey = `po-receipt:${receiptRow.id}:${item.id}`;
            const existingTx = await tx.cafeInventoryTransaction.findUnique({
              where: { idempotencyKey: ledgerIdempotencyKey },
              select: { id: true },
            });
            if (!existingTx) {
              const qtyBefore = prodState.stockQuantity;
              const qtyAfter = qtyBefore + item.receivedQuantity;
              prodState.stockQuantity = qtyAfter;

              await tx.cafeProduct.update({
                where: { id: prodId },
                data: { stockQuantity: qtyAfter },
              });

              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: receiptRow.cafeId,
                  productId: prodId,
                  type: InventoryTransactionType.STOCK_RECEIVED,
                  quantity: item.receivedQuantity,
                  quantityBefore: qtyBefore,
                  quantityAfter: qtyAfter,
                  referenceType: 'GoodsReceipt',
                  referenceId: receiptRow.id,
                  idempotencyKey: ledgerIdempotencyKey,
                  reason: `PO ${poRow.poNumber} Receipt ${receiptRow.receiptNumber}${item.batchNumber ? ` (Batch: ${item.batchNumber})` : ''}`,
                  createdByUserId: actorUserId,
                },
              });
            }
          }
        }

        // Update PurchaseOrderItem cumulative quantities
        await tx.purchaseOrderItem.update({
          where: { id: item.purchaseOrderItemId },
          data: {
            receivedQuantity: { increment: item.receivedQuantity },
            damagedQuantity: { increment: item.damagedQuantity },
            rejectedQuantity: { increment: item.rejectedQuantity },
            missingQuantity: { increment: item.missingQuantity },
          },
        });

        // Update Multi-Branch Allocation cumulative quantities if applicable
        if (item.branchAllocationId) {
          await tx.purchaseOrderBranchAllocation.update({
            where: { id: item.branchAllocationId },
            data: {
              receivedQuantity: { increment: item.receivedQuantity },
              damagedQuantity: { increment: item.damagedQuantity },
              rejectedQuantity: { increment: item.rejectedQuantity },
              missingQuantity: { increment: item.missingQuantity },
            },
          });
        }
      }

      // Re-evaluate overall PurchaseOrder status across all line items
      const updatedPoItems = await tx.purchaseOrderItem.findMany({
        where: { purchaseOrderId: poRow.id },
        select: { orderedQuantity: true, receivedQuantity: true },
      });

      const allFullyReceived =
        updatedPoItems.length > 0 && updatedPoItems.every((i) => i.receivedQuantity >= i.orderedQuantity);
      const nextPoStatus = allFullyReceived
        ? PurchaseOrderStatus.FULLY_RECEIVED
        : PurchaseOrderStatus.PARTIALLY_RECEIVED;

      if (poRow.status !== nextPoStatus) {
        await tx.purchaseOrder.update({
          where: { id: poRow.id },
          data: { status: nextPoStatus },
        });
        await tx.purchaseOrderStatusHistory.create({
          data: {
            purchaseOrderId: poRow.id,
            fromStatus: poRow.status as PurchaseOrderStatus,
            toStatus: nextPoStatus,
            changedByUserId: actorUserId,
            notes: `Goods receipt ${receiptRow.receiptNumber} confirmed (+${totalReceivedUnits} unit(s))`,
          },
        });
      }

      const confirmedReceipt = await tx.goodsReceipt.update({
        where: { id: receiptRow.id },
        data: {
          status: GoodsReceiptStatus.CONFIRMED,
          confirmedByUserId: actorUserId,
          confirmedAt: new Date(),
          ...(input.idempotencyKey && !receiptRow.idempotencyKey
            ? { idempotencyKey: input.idempotencyKey }
            : {}),
        },
        include: {
          items: {
            include: { cafeProduct: { select: { id: true, name: true, sku: true, stockQuantity: true } } },
          },
          cafe: { select: { id: true, name: true, branchCode: true } },
          purchaseOrder: { select: { id: true, poNumber: true, status: true } },
          statusHistory: { orderBy: { createdAt: 'desc' } },
        },
      });

      await tx.goodsReceiptStatusHistory.create({
        data: {
          goodsReceiptId: receiptRow.id,
          fromStatus: GoodsReceiptStatus.DRAFT,
          toStatus: GoodsReceiptStatus.CONFIRMED,
          changedByUserId: actorUserId,
          notes: `Confirmed ${totalReceivedUnits} usable unit(s) into branch inventory`,
        },
      });

      return {
        receipt: confirmedReceipt,
        alreadyConfirmed: false,
        totalReceivedUnits,
        poNumber: poRow.poNumber,
        nextPoStatus,
      };
    });

    if (!outcome.alreadyConfirmed) {
      await organizationService.recordOrgAudit({
        organizationId,
        actorUserId,
        cafeId: outcome.receipt.cafeId,
        action: 'PROCUREMENT_GOODS_RECEIPT_CONFIRMED',
        entityType: 'GoodsReceipt',
        entityId: outcome.receipt.id,
        description: `Confirmed goods receipt ${outcome.receipt.receiptNumber} for PO ${outcome.poNumber} (+${outcome.totalReceivedUnits} unit(s))`,
        details: {
          poStatus: outcome.nextPoStatus,
          hasDiscrepancy: outcome.receipt.hasDiscrepancy,
          hasOverDeliveryWarning: outcome.receipt.hasOverDeliveryWarning,
        },
        ...reqMeta,
      });

      await organizationService.notifyOrganizationManagers(
        organizationId,
        `Goods Receipt Confirmed: ${outcome.receipt.receiptNumber}`,
        `Receipt ${outcome.receipt.receiptNumber} for PO ${outcome.poNumber} at ${outcome.receipt.cafe.name} confirmed +${outcome.totalReceivedUnits} unit(s).${
          outcome.receipt.hasDiscrepancy ? ' Discrepancies or over-delivery were flagged.' : ''
        }`,
        'PROCUREMENT_GOODS_RECEIVED',
        actorUserId
      );
    }

    return outcome;
  }

  async cancelGoodsReceipt(
    organizationId: string,
    actorUserId: string,
    receiptId: string,
    reason?: string,
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'RECEIVE_GOODS',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.goodsReceipt.findFirst({ where: { id: receiptId, organizationId } });
    if (!existing) throw new AppError('Goods receipt not found', 404);
    this.assertBranchAccess(ctx, existing.cafeId);

    if (existing.status !== GoodsReceiptStatus.DRAFT) {
      throw new AppError(`Cannot cancel goods receipt in status ${existing.status}`, 400);
    }

    const cleanReason = reason ? sanitizePlain(reason).trim() : 'Cancelled draft receiving session';
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.goodsReceipt.update({
        where: { id: existing.id },
        data: { status: GoodsReceiptStatus.CANCELLED, cancelledAt: new Date() },
      });
      await tx.goodsReceiptStatusHistory.create({
        data: {
          goodsReceiptId: existing.id,
          fromStatus: GoodsReceiptStatus.DRAFT,
          toStatus: GoodsReceiptStatus.CANCELLED,
          changedByUserId: actorUserId,
          reason: cleanReason,
        },
      });
      return next;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      cafeId: existing.cafeId,
      action: 'PROCUREMENT_RECEIPT_CANCELLED',
      entityType: 'GoodsReceipt',
      entityId: existing.id,
      description: `Cancelled draft goods receipt ${existing.receiptNumber}`,
      ...reqMeta,
    });

    return updated;
  }
}

export const procurementReceivingService = new ProcurementReceivingService();
export default procurementReceivingService;
