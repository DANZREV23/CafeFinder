import fs from 'fs';
import path from 'path';
import {
  CafeOrderStatus,
  DeliveryTrackingEventType,
  FulfillmentMethod,
  FulfillmentStatus,
  GiftCardStatus,
  GiftCardTransactionType,
  InventoryTransactionType,
  OrderPaymentMethod,
  OrderPaymentStatus,
  Prisma,
  ProductStatus,
  RefundStatus,
  RefundType,
  ReturnInspectionOutcome,
  ReturnReason,
  ReturnStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { auditService } from './auditService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import { generateRefundNumber, generateReturnNumber } from '../utils/orderSecurity.js';
import { RETURN_UPLOAD_DIR } from '../config/upload.js';
import { discountEngineService } from './discountEngineService.js';

const Decimal = Prisma.Decimal;
const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

const ELIGIBLE_RETURN_ORDER_STATUSES: CafeOrderStatus[] = [
  CafeOrderStatus.DELIVERED,
  CafeOrderStatus.COMPLETED,
];
const ELIGIBLE_RETURN_FULFILLMENT_STATUSES: FulfillmentStatus[] = [
  FulfillmentStatus.DELIVERED,
  FulfillmentStatus.PICKED_UP,
];

const ACTIVE_RETURN_STATUSES: ReturnStatus[] = [
  ReturnStatus.REQUESTED,
  ReturnStatus.UNDER_REVIEW,
  ReturnStatus.APPROVED,
  ReturnStatus.RETURN_INSTRUCTIONS_SENT,
  ReturnStatus.ITEM_IN_TRANSIT,
  ReturnStatus.ITEM_RECEIVED,
  ReturnStatus.INSPECTION_REQUIRED,
  ReturnStatus.ACCEPTED,
  ReturnStatus.REFUND_PENDING,
  ReturnStatus.REFUNDED,
  ReturnStatus.COMPLETED,
];

const VALID_RETURN_TRANSITIONS: Record<ReturnStatus, ReturnStatus[]> = {
  REQUESTED: [ReturnStatus.UNDER_REVIEW, ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  UNDER_REVIEW: [ReturnStatus.APPROVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  APPROVED: [ReturnStatus.RETURN_INSTRUCTIONS_SENT, ReturnStatus.ITEM_IN_TRANSIT, ReturnStatus.ITEM_RECEIVED, ReturnStatus.REJECTED, ReturnStatus.CANCELLED],
  RETURN_INSTRUCTIONS_SENT: [ReturnStatus.ITEM_IN_TRANSIT, ReturnStatus.ITEM_RECEIVED, ReturnStatus.CANCELLED],
  ITEM_IN_TRANSIT: [ReturnStatus.ITEM_RECEIVED, ReturnStatus.REJECTED],
  ITEM_RECEIVED: [ReturnStatus.INSPECTION_REQUIRED, ReturnStatus.ACCEPTED, ReturnStatus.REJECTED],
  INSPECTION_REQUIRED: [ReturnStatus.ACCEPTED, ReturnStatus.REJECTED],
  ACCEPTED: [ReturnStatus.REFUND_PENDING, ReturnStatus.REFUNDED, ReturnStatus.COMPLETED],
  REFUND_PENDING: [ReturnStatus.REFUNDED, ReturnStatus.COMPLETED],
  REFUNDED: [ReturnStatus.COMPLETED],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

export class ReturnsRefundsService {
  private async verifyOwnerOrAdmin(actorUserId: string, cafeId: string) {
    const user = await prisma.user.findUnique({ where: { id: actorUserId } });
    if (!user) throw new AppError('User not found', 404);
    if (user.role === Role.ADMIN) return user;
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);
    if (cafe.ownerId !== actorUserId) {
      throw new AppError('Not authorized to manage returns or refunds for this cafe', 403);
    }
    return user;
  }

  /**
   * Renames temp-ret-<uuid> file to ret-<uuid> once bound to a persisted return request
   * so maintenance cleanup never removes actively referenced customer return evidence photos.
   */
  private finalizeUploadedPhotoUrls(urls: string[]): string[] {
    return urls.map((rawUrl) => {
      if (rawUrl.startsWith('/uploads/returns/temp-ret-')) {
        const filename = path.basename(rawUrl);
        const permanentName = filename.replace(/^temp-ret-/, 'ret-');
        const oldPath = path.join(RETURN_UPLOAD_DIR, filename);
        const newPath = path.join(RETURN_UPLOAD_DIR, permanentName);
        if (fs.existsSync(oldPath)) {
          try {
            fs.renameSync(oldPath, newPath);
            return `/uploads/returns/${permanentName}`;
          } catch {
            return rawUrl;
          }
        }
      }
      return rawUrl;
    });
  }

  // =========================================================================
  // 1. CUSTOMER RETURN SUBMISSION & ACTIONS
  // =========================================================================

  async createReturnRequest(
    customerId: string,
    orderId: string,
    input: {
      reason: ReturnReason;
      description: string;
      items: Array<{ orderItemId: string; quantity: number }>;
      photoUrls?: string[];
      idempotencyKey?: string;
    }
  ) {
    if (!input.items || input.items.length === 0) {
      throw new AppError('Please select at least one order item to return', 400);
    }
    const cleanDescription = sanitizePlainText((input.description || '').trim());
    if (!cleanDescription || cleanDescription.length < 5) {
      throw new AppError('Please describe why you are requesting a return', 400);
    }

    if (input.idempotencyKey) {
      const existingDup = await prisma.cafeReturnRequest.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { items: true, statusHistory: true },
      });
      if (existingDup) return existingDup;
    }

    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: { include: { owner: true, storeSettings: true } },
        items: true,
        returnRequests: {
          where: { status: { in: ACTIVE_RETURN_STATUSES } },
          include: { items: true },
        },
      },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.userId !== customerId) {
      throw new AppError('You are not authorized to request a return for this order', 403);
    }

    const settings = order.cafe.storeSettings;
    if (settings && !settings.returnsEnabled) {
      throw new AppError('Returns are currently disabled for this cafe', 400);
    }

    const isEligibleStatus =
      ELIGIBLE_RETURN_ORDER_STATUSES.includes(order.status) ||
      ELIGIBLE_RETURN_FULFILLMENT_STATUSES.includes(order.fulfillmentStatus);
    if (!isEligibleStatus) {
      throw new AppError(
        'Returns can only be requested after an order has been delivered or picked up',
        400
      );
    }

    // Enforce cafe return window
    const returnWindowDays = settings?.returnWindowDays ?? 7;
    const referenceDate = order.completedAt || order.pickupVerifiedAt || order.updatedAt;
    const deadlineMs = referenceDate.getTime() + returnWindowDays * 24 * 60 * 60 * 1000;
    if (Date.now() > deadlineMs) {
      throw new AppError(
        `The ${returnWindowDays}-day return window for this order expired on ${new Date(deadlineMs).toLocaleDateString()}`,
        400
      );
    }

    // Aggregate already active/completed returned quantities per order item
    const claimedQtyByOrderItem = new Map<string, number>();
    for (const req of order.returnRequests) {
      for (const ri of req.items) {
        claimedQtyByOrderItem.set(
          ri.orderItemId,
          (claimedQtyByOrderItem.get(ri.orderItemId) || 0) + ri.quantity
        );
      }
    }

    const itemsToCreate: Array<{
      orderItemId: string;
      quantity: number;
      unitPriceSnapshot: Prisma.Decimal;
    }> = [];

    for (const sel of input.items) {
      const qty = Math.floor(Number(sel.quantity));
      if (!qty || qty <= 0) {
        throw new AppError('Return item quantity must be at least 1', 400);
      }
      const orderItem = order.items.find((it) => it.id === sel.orderItemId);
      if (!orderItem) {
        throw new AppError('One or more selected items do not belong to this order', 400);
      }
      const alreadyRequested = claimedQtyByOrderItem.get(orderItem.id) || 0;
      const maxReturnable = Math.max(0, orderItem.quantity - Math.max(alreadyRequested, orderItem.returnedQuantity));
      if (qty > maxReturnable) {
        throw new AppError(
          `Return quantity (${qty}) for "${orderItem.productName}" exceeds remaining returnable quantity (${maxReturnable})`,
          400
        );
      }
      claimedQtyByOrderItem.set(orderItem.id, alreadyRequested + qty);
      itemsToCreate.push({
        orderItemId: orderItem.id,
        quantity: qty,
        unitPriceSnapshot: orderItem.unitPrice,
      });
    }

    const sanitizedPhotos = this.finalizeUploadedPhotoUrls(
      (input.photoUrls || []).slice(0, 5).map((u) => sanitizePlain(u.trim())).filter(Boolean)
    );

    const returnNumber = generateReturnNumber();
    const created = await prisma.$transaction(async (tx) => {
      return tx.cafeReturnRequest.create({
        data: {
          returnNumber,
          orderId: order.id,
          cafeId: order.cafeId,
          userId: customerId,
          status: ReturnStatus.REQUESTED,
          reason: input.reason,
          description: cleanDescription,
          photoUrls: sanitizedPhotos,
          idempotencyKey: input.idempotencyKey || undefined,
          items: {
            create: itemsToCreate,
          },
          statusHistory: {
            create: {
              fromStatus: null,
              toStatus: ReturnStatus.REQUESTED,
              notes: `Customer submitted return request (${input.reason})`,
              changedByUserId: customerId,
            },
          },
        },
        include: {
          items: { include: { orderItem: true } },
          statusHistory: { orderBy: { createdAt: 'asc' } },
          refunds: true,
        },
      });
    });

    await auditService.log({
      actorUserId: customerId,
      action: 'RETURN_REQUEST_CREATED',
      entityType: 'CafeReturnRequest',
      entityId: created.id,
      details: {
        returnNumber: created.returnNumber,
        orderNumber: order.orderNumber,
        reason: input.reason,
        itemCount: itemsToCreate.length,
      },
    });

    if (order.cafe.owner) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `return-requested-owner:${created.id}`,
        userId: order.cafe.owner.id,
        email: order.cafe.owner.email,
        title: `New Return Request (${created.returnNumber})`,
        message: `Order ${order.orderNumber} has a new return request (${input.reason.replace(/_/g, ' ')}).`,
        notificationType: 'RETURN_REQUESTED',
        link: `/owner/returns`,
        template: EmailTemplate.RETURN_REQUEST_RECEIVED_OWNER,
        payload: {
          ownerName: order.cafe.owner.name,
          cafeName: order.cafe.name,
          orderNumber: order.orderNumber,
          returnNumber: created.returnNumber,
          reason: input.reason.replace(/_/g, ' '),
          returnsUrl: `${CLIENT_BASE}/owner/returns`,
        },
      });
    }

    return created;
  }

  async cancelCustomerReturn(customerId: string, returnId: string, reason?: string) {
    const ret = await prisma.cafeReturnRequest.findUnique({ where: { id: returnId } });
    if (!ret) throw new AppError('Return request not found', 404);
    if (ret.userId !== customerId) throw new AppError('Not authorized', 403);

    const cancellable: ReturnStatus[] = [
      ReturnStatus.REQUESTED,
      ReturnStatus.UNDER_REVIEW,
      ReturnStatus.APPROVED,
      ReturnStatus.RETURN_INSTRUCTIONS_SENT,
    ];
    if (!cancellable.includes(ret.status)) {
      throw new AppError(`Cannot cancel return request in ${ret.status} status`, 400);
    }

    const updated = await prisma.cafeReturnRequest.update({
      where: { id: returnId },
      data: {
        status: ReturnStatus.CANCELLED,
        cancelledAt: new Date(),
        statusHistory: {
          create: {
            fromStatus: ret.status,
            toStatus: ReturnStatus.CANCELLED,
            notes: reason ? sanitizePlainText(reason) : 'Cancelled by customer',
            changedByUserId: customerId,
          },
        },
      },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
    });

    await auditService.log({
      actorUserId: customerId,
      action: 'RETURN_REQUEST_CANCELLED',
      entityType: 'CafeReturnRequest',
      entityId: ret.id,
      details: { returnNumber: ret.returnNumber },
    });

    return updated;
  }

  async submitCustomerReturnTracking(customerId: string, returnId: string, trackingInfo: string) {
    const ret = await prisma.cafeReturnRequest.findUnique({ where: { id: returnId } });
    if (!ret) throw new AppError('Return request not found', 404);
    if (ret.userId !== customerId) throw new AppError('Not authorized', 403);

    if (
      ret.status !== ReturnStatus.APPROVED &&
      ret.status !== ReturnStatus.RETURN_INSTRUCTIONS_SENT
    ) {
      throw new AppError('Return must be approved before submitting drop-off/shipment tracking', 400);
    }

    return prisma.cafeReturnRequest.update({
      where: { id: returnId },
      data: {
        status: ReturnStatus.ITEM_IN_TRANSIT,
        customerTrackingInfo: sanitizePlainText(trackingInfo),
        statusHistory: {
          create: {
            fromStatus: ret.status,
            toStatus: ReturnStatus.ITEM_IN_TRANSIT,
            notes: `Customer marked return in transit: ${sanitizePlainText(trackingInfo)}`,
            changedByUserId: customerId,
          },
        },
      },
    });
  }

  // =========================================================================
  // 2. OWNER RETURN REVIEW, RECEIPT, INSPECTION & RESTOCKING
  // =========================================================================

  async getOwnerReturns(
    actorUserId: string,
    cafeId: string,
    filters?: {
      status?: ReturnStatus;
      reason?: ReturnReason;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      limit?: number;
    }
  ) {
    await this.verifyOwnerOrAdmin(actorUserId, cafeId);
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeReturnRequestWhereInput = { cafeId };
    if (filters?.status) where.status = filters.status;
    if (filters?.reason) where.reason = filters.reason;
    if (filters?.dateFrom || filters?.dateTo) {
      where.createdAt = {
        ...(filters.dateFrom ? { gte: new Date(filters.dateFrom) } : {}),
        ...(filters.dateTo ? { lte: new Date(filters.dateTo) } : {}),
      };
    }
    if (filters?.search) {
      where.OR = [
        { returnNumber: { contains: filters.search, mode: 'insensitive' } },
        { order: { orderNumber: { contains: filters.search, mode: 'insensitive' } } },
        { user: { name: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const [returns, total] = await Promise.all([
      prisma.cafeReturnRequest.findMany({
        where,
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              totalAmount: true,
              shippingFee: true,
              deliveryFee: true,
              totalRefundedAmount: true,
              paymentMethod: true,
              paymentStatus: true,
              currency: true,
            },
          },
          user: { select: { id: true, name: true, email: true } },
          items: { include: { orderItem: true } },
          statusHistory: { orderBy: { createdAt: 'desc' } },
          refunds: { include: { history: { orderBy: { createdAt: 'desc' } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeReturnRequest.count({ where }),
    ]);

    return {
      returns: returns.map((r) => ({
        ...r,
        order: {
          ...r.order,
          totalAmount: Number(r.order.totalAmount),
          shippingFee: Number(r.order.shippingFee),
          deliveryFee: Number(r.order.deliveryFee),
          totalRefundedAmount: Number(r.order.totalRefundedAmount),
        },
        items: r.items.map((it) => ({
          ...it,
          unitPriceSnapshot: Number(it.unitPriceSnapshot),
        })),
        refunds: r.refunds.map((rf) => ({
          ...rf,
          amount: Number(rf.amount),
          deliveryFeeRefunded: Number(rf.deliveryFeeRefunded),
        })),
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async updateReturnStatus(
    actorUserId: string,
    returnId: string,
    input: {
      status: ReturnStatus;
      returnInstructions?: string;
      internalNotes?: string;
      publicNotes?: string;
      adminDisputeNotes?: string;
      isAdminOverride?: boolean;
    }
  ) {
    const ret = await prisma.cafeReturnRequest.findUnique({
      where: { id: returnId },
      include: {
        order: { select: { id: true, orderNumber: true, customerName: true, customerEmail: true } },
        cafe: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!ret) throw new AppError('Return request not found', 404);

    const actor = await this.verifyOwnerOrAdmin(actorUserId, ret.cafeId);
    if (input.isAdminOverride && actor.role !== Role.ADMIN) {
      throw new AppError('Only administrators may perform dispute overrides', 403);
    }

    if (ret.status !== input.status && !input.isAdminOverride) {
      const allowed = VALID_RETURN_TRANSITIONS[ret.status] || [];
      if (!allowed.includes(input.status)) {
        throw new AppError(`Invalid return transition from ${ret.status} to ${input.status}`, 400);
      }
    }

    const now = new Date();
    const updateData: Prisma.CafeReturnRequestUpdateInput = {
      status: input.status,
    };
    if (input.returnInstructions !== undefined) {
      updateData.returnInstructions = sanitizePlainText(input.returnInstructions);
    }
    if (input.internalNotes !== undefined) {
      updateData.internalNotes = sanitizePlainText(input.internalNotes);
    }
    if (input.adminDisputeNotes !== undefined && actor.role === Role.ADMIN) {
      updateData.adminDisputeNotes = sanitizePlainText(input.adminDisputeNotes);
    }

    if (
      input.status === ReturnStatus.APPROVED ||
      input.status === ReturnStatus.REJECTED ||
      input.status === ReturnStatus.UNDER_REVIEW
    ) {
      updateData.reviewedBy = { connect: { id: actorUserId } };
      updateData.reviewedAt = now;
    }
    if (input.status === ReturnStatus.ITEM_RECEIVED) {
      updateData.receivedBy = { connect: { id: actorUserId } };
      updateData.receivedAt = now;
    }
    if (input.status === ReturnStatus.COMPLETED) {
      updateData.completedAt = now;
    }

    const updated = await prisma.cafeReturnRequest.update({
      where: { id: returnId },
      data: {
        ...updateData,
        statusHistory: {
          create: {
            fromStatus: ret.status,
            toStatus: input.status,
            notes: input.publicNotes
              ? sanitizePlainText(input.publicNotes)
              : input.returnInstructions
              ? `Return instructions provided: ${sanitizePlainText(input.returnInstructions)}`
              : `Return updated to ${input.status}`,
            internalOnly: false,
            changedByUserId: actorUserId,
          },
        },
      },
      include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } }, refunds: true },
    });

    await auditService.log({
      actorUserId,
      action: input.isAdminOverride ? 'ADMIN_RETURN_DISPUTE_OVERRIDE' : 'RETURN_STATUS_UPDATED',
      entityType: 'CafeReturnRequest',
      entityId: ret.id,
      details: {
        returnNumber: ret.returnNumber,
        fromStatus: ret.status,
        toStatus: input.status,
      },
    });

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `return-status:${ret.id}:${input.status}`,
      userId: ret.userId,
      email: ret.user.email,
      title: `Return ${ret.returnNumber}: ${input.status.replace(/_/g, ' ')}`,
      message: `Your return request for order ${ret.order.orderNumber} at ${ret.cafe.name} is now ${input.status.replace(/_/g, ' ')}.`,
      notificationType: 'RETURN_STATUS_UPDATED',
      link: `/dashboard/orders/${ret.order.id}`,
      template: EmailTemplate.RETURN_STATUS_UPDATED,
      payload: {
        customerName: ret.user.name,
        cafeName: ret.cafe.name,
        orderNumber: ret.order.orderNumber,
        returnNumber: ret.returnNumber,
        status: input.status.replace(/_/g, ' '),
        notes: input.publicNotes || input.returnInstructions,
        orderUrl: `${CLIENT_BASE}/dashboard/orders/${ret.order.id}`,
      },
    });

    return updated;
  }

  /**
   * Inspects received return items and ONLY restocks items marked RESTOCKABLE.
   * Uses transactional idempotency keys to guarantee zero duplicate restocking!
   */
  async inspectAndRestockReturn(
    actorUserId: string,
    returnId: string,
    input: {
      itemInspections: Array<{
        returnItemId: string;
        outcome: ReturnInspectionOutcome;
        inspectedQuantity?: number;
        conditionNotes?: string;
        nonRestockableReason?: string;
      }>;
      internalNotes?: string;
      acceptReturn?: boolean;
    }
  ) {
    const ret = await prisma.cafeReturnRequest.findUnique({
      where: { id: returnId },
      include: {
        order: true,
        cafe: true,
        user: { select: { id: true, name: true, email: true } },
        items: { include: { orderItem: true } },
      },
    });
    if (!ret) throw new AppError('Return request not found', 404);
    await this.verifyOwnerOrAdmin(actorUserId, ret.cafeId);

    if (
      ret.status !== ReturnStatus.ITEM_RECEIVED &&
      ret.status !== ReturnStatus.INSPECTION_REQUIRED
    ) {
      throw new AppError(
        'Return items must be marked ITEM_RECEIVED or INSPECTION_REQUIRED before inspection and restocking',
        400
      );
    }

    const now = new Date();
    const shouldAccept = input.acceptReturn ?? true;
    const nextStatus = shouldAccept ? ReturnStatus.ACCEPTED : ReturnStatus.REJECTED;

    const result = await prisma.$transaction(async (tx) => {
      let restockedCount = 0;
      let nonRestockableCount = 0;

      for (const insp of input.itemInspections) {
        const retItem = ret.items.find((i) => i.id === insp.returnItemId);
        if (!retItem) {
          throw new AppError(`Return item ${insp.returnItemId} does not belong to this return request`, 400);
        }

        const inspectedQty =
          insp.inspectedQuantity !== undefined
            ? Math.min(retItem.quantity, Math.max(0, Math.floor(insp.inspectedQuantity)))
            : retItem.quantity;

        if (insp.outcome === ReturnInspectionOutcome.RESTOCKABLE && inspectedQty > 0) {
          const idempKey = `restock:${retItem.id}`;
          // Lock guard against duplicate restock!
          if (!retItem.restockedAt) {
            const existingTx = await tx.cafeInventoryTransaction.findUnique({
              where: { idempotencyKey: idempKey },
            });

            if (!existingTx) {
              if (retItem.orderItem.variantId) {
                const variant = await tx.cafeProductVariant.findUnique({
                  where: { id: retItem.orderItem.variantId },
                });
                if (variant) {
                  const newVariantQty = Math.max(0, variant.stockQuantity + inspectedQty);
                  await tx.cafeProductVariant.update({
                    where: { id: variant.id },
                    data: { stockQuantity: newVariantQty },
                  });
                  await tx.cafeProduct.update({
                    where: { id: retItem.orderItem.productId },
                    data: {
                      stockQuantity: { increment: inspectedQty },
                      status: ProductStatus.PUBLISHED,
                    },
                  });
                  await tx.cafeInventoryTransaction.create({
                    data: {
                      cafeId: ret.cafeId,
                      productId: retItem.orderItem.productId,
                      variantId: variant.id,
                      type: InventoryTransactionType.RETURNED,
                      quantity: inspectedQty,
                      quantityBefore: variant.stockQuantity,
                      quantityAfter: newVariantQty,
                      referenceType: 'RETURN_INSPECTION',
                      referenceId: ret.id,
                      reason: `Restocked from verified return ${ret.returnNumber}`,
                      idempotencyKey: idempKey,
                      createdByUserId: actorUserId,
                    },
                  });
                }
              } else {
                const product = await tx.cafeProduct.findUnique({
                  where: { id: retItem.orderItem.productId },
                });
                if (product) {
                  const newProdQty = Math.max(0, product.stockQuantity + inspectedQty);
                  await tx.cafeProduct.update({
                    where: { id: product.id },
                    data: {
                      stockQuantity: newProdQty,
                      status: newProdQty > 0 ? ProductStatus.PUBLISHED : product.status,
                    },
                  });
                  await tx.cafeInventoryTransaction.create({
                    data: {
                      cafeId: ret.cafeId,
                      productId: product.id,
                      type: InventoryTransactionType.RETURNED,
                      quantity: inspectedQty,
                      quantityBefore: product.stockQuantity,
                      quantityAfter: newProdQty,
                      referenceType: 'RETURN_INSPECTION',
                      referenceId: ret.id,
                      reason: `Restocked from verified return ${ret.returnNumber}`,
                      idempotencyKey: idempKey,
                      createdByUserId: actorUserId,
                    },
                  });
                }
              }

              await tx.cafeOrderItem.update({
                where: { id: retItem.orderItemId },
                data: { returnedQuantity: { increment: inspectedQty } },
              });
            }

            await tx.cafeReturnItem.update({
              where: { id: retItem.id },
              data: {
                inspectionOutcome: ReturnInspectionOutcome.RESTOCKABLE,
                inspectedQuantity: inspectedQty,
                conditionNotes: insp.conditionNotes ? sanitizePlainText(insp.conditionNotes) : null,
                restockedAt: now,
                restockIdempotencyKey: idempKey,
              },
            });
            restockedCount += inspectedQty;
          }
        } else {
          // Non-restockable outcome: record audit without restoring sellable stock
          if (insp.outcome === ReturnInspectionOutcome.NON_RESTOCKABLE && !insp.nonRestockableReason) {
            throw new AppError('A reason is required when marking returned items as non-restockable', 400);
          }

          await tx.cafeReturnItem.update({
            where: { id: retItem.id },
            data: {
              inspectionOutcome: insp.outcome,
              inspectedQuantity: inspectedQty,
              conditionNotes: insp.conditionNotes ? sanitizePlainText(insp.conditionNotes) : null,
              nonRestockableReason: insp.nonRestockableReason
                ? sanitizePlainText(insp.nonRestockableReason)
                : null,
            },
          });

          if (shouldAccept && inspectedQty > 0) {
            await tx.cafeOrderItem.update({
              where: { id: retItem.orderItemId },
              data: { returnedQuantity: { increment: inspectedQty } },
            });
          }
          nonRestockableCount += inspectedQty;
        }
      }

      const updatedReturn = await tx.cafeReturnRequest.update({
        where: { id: ret.id },
        data: {
          status: nextStatus,
          inspectedAt: now,
          internalNotes: input.internalNotes ? sanitizePlainText(input.internalNotes) : ret.internalNotes,
          statusHistory: {
            create: {
              fromStatus: ret.status,
              toStatus: nextStatus,
              notes: `Inspection completed (restocked: ${restockedCount}, non-restockable: ${nonRestockableCount})`,
              changedByUserId: actorUserId,
            },
          },
        },
        include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } } },
      });

      return { returnRequest: updatedReturn, restockedCount, nonRestockableCount };
    });

    await auditService.log({
      actorUserId,
      action: 'RETURN_INSPECTED_AND_PROCESSED',
      entityType: 'CafeReturnRequest',
      entityId: ret.id,
      details: {
        returnNumber: ret.returnNumber,
        status: nextStatus,
        restockedCount: result.restockedCount,
        nonRestockableCount: result.nonRestockableCount,
      },
    });

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `return-inspected:${ret.id}:${nextStatus}`,
      userId: ret.userId,
      email: ret.user.email,
      title: `Return ${ret.returnNumber} Inspection Complete`,
      message: `Your return for Order ${ret.order.orderNumber} was inspected and marked ${nextStatus}.`,
      notificationType: 'RETURN_STATUS_UPDATED',
      link: `/dashboard/orders/${ret.order.id}`,
      template: EmailTemplate.RETURN_STATUS_UPDATED,
      payload: {
        customerName: ret.user.name,
        cafeName: ret.cafe.name,
        orderNumber: ret.order.orderNumber,
        returnNumber: ret.returnNumber,
        status: nextStatus,
        notes: `Inspection result: ${nextStatus}`,
        orderUrl: `${CLIENT_BASE}/dashboard/orders/${ret.order.id}`,
      },
    });

    return result;
  }

  // =========================================================================
  // 3. REFUND MANAGEMENT (Transactionally Safe & Non-Fabricated)
  // =========================================================================

  async initiateRefund(
    actorUserId: string,
    input: {
      orderId: string;
      returnRequestId?: string;
      refundType: RefundType;
      amount: number;
      deliveryFeeRefunded?: number;
      reason: string;
      externalRefundRef?: string;
      markAsManualVerified?: boolean;
      idempotencyKey?: string;
    }
  ) {
    if (input.idempotencyKey) {
      const existing = await prisma.cafeOrderRefund.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { history: { orderBy: { createdAt: 'desc' } } },
      });
      if (existing) return existing;
    }

    const order = await prisma.cafeOrder.findUnique({
      where: { id: input.orderId },
      include: {
        cafe: { include: { storeSettings: true } },
        payments: { where: { status: OrderPaymentStatus.PAID }, orderBy: { createdAt: 'desc' } },
        refunds: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!order) throw new AppError('Order not found', 404);

    const actor = await this.verifyOwnerOrAdmin(actorUserId, order.cafeId);

    const amountDec = new Decimal(Number(input.amount || 0).toFixed(2));
    const deliveryFeeDec = new Decimal(Number(input.deliveryFeeRefunded || 0).toFixed(2));
    if (amountDec.lessThanOrEqualTo(0)) {
      throw new AppError('Refund amount must be greater than zero', 400);
    }
    if (deliveryFeeDec.lessThan(0) || deliveryFeeDec.greaterThan(amountDec)) {
      throw new AppError('deliveryFeeRefunded must be between 0 and total refund amount', 400);
    }

    const settings = order.cafe.storeSettings;
    if (
      deliveryFeeDec.greaterThan(0) &&
      !settings?.allowDeliveryFeeRefund &&
      actor.role !== Role.ADMIN
    ) {
      // Allow delivery fee refund if linked return is defective/wrong/missing/damaged item
      let allowForFault = false;
      if (input.returnRequestId) {
        const ret = await prisma.cafeReturnRequest.findUnique({
          where: { id: input.returnRequestId },
          select: { reason: true },
        });
        const faultReasons: ReturnReason[] = [
          ReturnReason.DAMAGED_ITEM,
          ReturnReason.DEFECTIVE_PRODUCT,
          ReturnReason.WRONG_ITEM,
          ReturnReason.MISSING_ITEM,
        ];
        if (ret && faultReasons.includes(ret.reason)) {
          allowForFault = true;
        }
      }
      if (!allowForFault) {
        throw new AppError('This cafe store policy does not allow delivery fee refunds for non-fault returns', 400);
      }
    }

    const paidPayment = order.payments[0];
    if (!paidPayment) {
      throw new AppError('Cannot initiate a monetary refund because no confirmed PAID payment exists for this order', 400);
    }

    const cleanReason = sanitizePlainText((input.reason || '').trim());
    if (!cleanReason) throw new AppError('Refund reason is required', 400);

    const createdRefundResult = await prisma.$transaction(async (tx) => {
      const existingActiveRefunds = await tx.cafeOrderRefund.findMany({
        where: {
          orderId: order.id,
          status: {
            in: [
              RefundStatus.REQUESTED,
              RefundStatus.PENDING_PROVIDER,
              RefundStatus.CONFIRMED,
              RefundStatus.MANUAL_VERIFIED,
            ],
          },
        },
      });

      const committedSum = existingActiveRefunds.reduce(
        (sum, r) => sum.plus(r.amount.toString()),
        new Decimal(0)
      );
      const maxRefundable = new Decimal(paidPayment.amount.toString()).minus(committedSum);
      if (amountDec.greaterThan(maxRefundable)) {
        throw new AppError(
          `Refund amount ₱${amountDec.toFixed(2)} exceeds remaining refundable paid balance (₱${maxRefundable.toFixed(2)})`,
          400
        );
      }

      let initialStatus: RefundStatus = RefundStatus.REQUESTED;
      let confirmedAt: Date | null = null;
      let processedAt: Date | null = null;
      let externalRef = input.externalRefundRef ? sanitizePlain(input.externalRefundRef) : null;

      // Real automated reversal for Gift Card payments onto the internal ledger
      if (order.paymentMethod === OrderPaymentMethod.GIFT_CARD && paidPayment.giftCardId) {
        const card = await tx.cafeGiftCard.findUnique({ where: { id: paidPayment.giftCardId } });
        if (card) {
          const newCardBalance = new Decimal(card.currentBalance.toString()).plus(amountDec);
          await tx.cafeGiftCard.update({
            where: { id: card.id },
            data: {
              currentBalance: newCardBalance,
              status: GiftCardStatus.ACTIVE,
            },
          });
          await tx.cafeGiftCardTransaction.create({
            data: {
              giftCardId: card.id,
              type: GiftCardTransactionType.REFUND,
              amount: amountDec,
              balanceAfter: newCardBalance,
              currency: order.currency,
              referenceType: 'STORE_ORDER_REFUND',
              referenceId: order.id,
              description: `Store order ${order.orderNumber} refund: ${cleanReason}`,
              createdByUserId: actorUserId,
            },
          });
          initialStatus = RefundStatus.CONFIRMED;
          confirmedAt = new Date();
          processedAt = new Date();
          externalRef = externalRef || `GC-LEDGER-${card.codeHint}`;
        }
      } else if (input.markAsManualVerified && externalRef) {
        // Explicit human verification with real external transfer/cash proof reference
        initialStatus = RefundStatus.MANUAL_VERIFIED;
        confirmedAt = new Date();
        processedAt = new Date();
      } else if (order.paymentMethod === OrderPaymentMethod.PROVIDER_CHECKOUT) {
        // Real external card/gateway credentials are not assumed configured -> keep explicit PENDING_PROVIDER
        initialStatus = RefundStatus.PENDING_PROVIDER;
      }

      const refundNumber = generateRefundNumber();
      const refund = await tx.cafeOrderRefund.create({
        data: {
          refundNumber,
          orderId: order.id,
          orderPaymentId: paidPayment.id,
          returnRequestId: input.returnRequestId || null,
          cafeId: order.cafeId,
          refundType: input.refundType,
          status: initialStatus,
          amount: amountDec,
          deliveryFeeRefunded: deliveryFeeDec,
          currency: order.currency,
          reason: cleanReason,
          paymentMethod: order.paymentMethod,
          externalRefundRef: externalRef,
          idempotencyKey: input.idempotencyKey || undefined,
          requestedByUserId: actorUserId,
          approvedByUserId:
            initialStatus === RefundStatus.CONFIRMED || initialStatus === RefundStatus.MANUAL_VERIFIED
              ? actorUserId
              : null,
          processedByUserId:
            initialStatus === RefundStatus.CONFIRMED || initialStatus === RefundStatus.MANUAL_VERIFIED
              ? actorUserId
              : null,
          processedAt,
          confirmedAt,
          history: {
            create: {
              fromStatus: null,
              toStatus: initialStatus,
              notes: `Refund initiated (${input.refundType}): ₱${amountDec.toFixed(2)} — ${cleanReason}`,
              changedByUserId: actorUserId,
            },
          },
        },
        include: { history: true },
      });

      if (initialStatus === RefundStatus.CONFIRMED || initialStatus === RefundStatus.MANUAL_VERIFIED) {
        const newRefundTotal = new Decimal(order.totalRefundedAmount.toString()).plus(amountDec);
        const isFullRefund = newRefundTotal.greaterThanOrEqualTo(order.totalAmount.toString());

        await tx.cafeOrder.update({
          where: { id: order.id },
          data: {
            totalRefundedAmount: newRefundTotal,
            ...(isFullRefund
              ? { paymentStatus: OrderPaymentStatus.REFUNDED, status: CafeOrderStatus.REFUNDED }
              : {}),
          },
        });

        if (isFullRefund) {
          await discountEngineService.releaseOrReverseOrderRedemptionsInTx(
            tx,
            order.id,
            `Full refund ${refundNumber}: ${cleanReason}`,
            'REFUND'
          );
        }

        await tx.cafeOrderPayment.update({
          where: { id: paidPayment.id },
          data: {
            refundedAmount: newRefundTotal,
            refundReason: cleanReason,
            ...(isFullRefund ? { status: OrderPaymentStatus.REFUNDED } : {}),
          },
        });

        if (input.returnRequestId) {
          await tx.cafeReturnRequest.update({
            where: { id: input.returnRequestId },
            data: {
              status: ReturnStatus.REFUNDED,
              completedAt: new Date(),
              statusHistory: {
                create: {
                  fromStatus: ReturnStatus.ACCEPTED,
                  toStatus: ReturnStatus.REFUNDED,
                  notes: `Refund ${refundNumber} confirmed (₱${amountDec.toFixed(2)})`,
                  changedByUserId: actorUserId,
                },
              },
            },
          });
        }
      } else if (input.returnRequestId) {
        await tx.cafeReturnRequest.update({
          where: { id: input.returnRequestId },
          data: {
            status: ReturnStatus.REFUND_PENDING,
            statusHistory: {
              create: {
                fromStatus: ReturnStatus.ACCEPTED,
                toStatus: ReturnStatus.REFUND_PENDING,
                notes: `Refund ${refundNumber} pending confirmation`,
                changedByUserId: actorUserId,
              },
            },
          },
        });
      }

      return { refund, isFullRefund: initialStatus === RefundStatus.CONFIRMED || initialStatus === RefundStatus.MANUAL_VERIFIED ? new Decimal(order.totalRefundedAmount.toString()).plus(amountDec).greaterThanOrEqualTo(order.totalAmount.toString()) : false };
    });

    const createdRefund = createdRefundResult.refund;
    if (createdRefundResult.isFullRefund) {
      try {
        const { advertisingService } = await import('./advertisingService.js');
        await advertisingService.reverseOrderConversions(order.id, `Full refund ${createdRefund.refundNumber}`);
      } catch (_) {}
    }

    await auditService.log({
      actorUserId,
      action: 'ORDER_REFUND_INITIATED',
      entityType: 'CafeOrderRefund',
      entityId: createdRefund.id,
      details: {
        refundNumber: createdRefund.refundNumber,
        orderNumber: order.orderNumber,
        amount: Number(createdRefund.amount),
        status: createdRefund.status,
      },
    });

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `refund-status:${createdRefund.id}:${createdRefund.status}`,
      userId: order.userId,
      email: order.customerEmail,
      title: `Refund ${createdRefund.refundNumber} (${createdRefund.status})`,
      message: `Refund of ₱${Number(createdRefund.amount).toFixed(2)} for Order ${order.orderNumber} is ${createdRefund.status}.`,
      notificationType: 'REFUND_UPDATED',
      link: `/dashboard/orders/${order.id}`,
      template: EmailTemplate.REFUND_STATUS_UPDATED,
      payload: {
        customerName: order.customerName,
        cafeName: order.cafe.name,
        orderNumber: order.orderNumber,
        refundNumber: createdRefund.refundNumber,
        amount: `₱${Number(createdRefund.amount).toFixed(2)}`,
        status: createdRefund.status.replace(/_/g, ' '),
        reason: cleanReason,
        orderUrl: `${CLIENT_BASE}/dashboard/orders/${order.id}`,
      },
    });

    return createdRefund;
  }

  async confirmManualRefund(
    actorUserId: string,
    refundId: string,
    input: { externalRefundRef: string; notes?: string; markFailed?: boolean }
  ) {
    const refund = await prisma.cafeOrderRefund.findUnique({
      where: { id: refundId },
      include: {
        order: { include: { cafe: true, payments: { where: { status: OrderPaymentStatus.PAID }, take: 1 } } },
      },
    });
    if (!refund) throw new AppError('Refund not found', 404);
    await this.verifyOwnerOrAdmin(actorUserId, refund.cafeId);

    if (refund.status === RefundStatus.CONFIRMED || refund.status === RefundStatus.MANUAL_VERIFIED) {
      throw new AppError('Refund is already confirmed', 409);
    }

    const nextStatus = input.markFailed ? RefundStatus.FAILED : RefundStatus.MANUAL_VERIFIED;
    if (!input.markFailed && !input.externalRefundRef?.trim()) {
      throw new AppError('External refund transfer reference is required to verify a manual refund', 400);
    }

    const now = new Date();
    const updatedResult = await prisma.$transaction(async (tx) => {
      const rf = await tx.cafeOrderRefund.update({
        where: { id: refundId },
        data: {
          status: nextStatus,
          externalRefundRef: input.externalRefundRef ? sanitizePlain(input.externalRefundRef) : refund.externalRefundRef,
          processedByUserId: actorUserId,
          approvedByUserId: actorUserId,
          processedAt: now,
          confirmedAt: input.markFailed ? null : now,
          failureReason: input.markFailed ? sanitizePlainText(input.notes || 'Refund marked failed') : null,
          history: {
            create: {
              fromStatus: refund.status,
              toStatus: nextStatus,
              notes: input.notes
                ? sanitizePlainText(input.notes)
                : input.markFailed
                ? 'Marked as FAILED'
                : `Verified with ref ${sanitizePlain(input.externalRefundRef)}`,
              changedByUserId: actorUserId,
            },
          },
        },
        include: { history: { orderBy: { createdAt: 'desc' } } },
      });

      if (!input.markFailed) {
        const newTotalRefunded = new Decimal(refund.order.totalRefundedAmount.toString()).plus(refund.amount.toString());
        const isFullRefund = newTotalRefunded.greaterThanOrEqualTo(refund.order.totalAmount.toString());

        await tx.cafeOrder.update({
          where: { id: refund.orderId },
          data: {
            totalRefundedAmount: newTotalRefunded,
            ...(isFullRefund
              ? { paymentStatus: OrderPaymentStatus.REFUNDED, status: CafeOrderStatus.REFUNDED }
              : {}),
          },
        });

        if (isFullRefund) {
          await discountEngineService.releaseOrReverseOrderRedemptionsInTx(
            tx,
            refund.orderId,
            `Manual refund ${refund.refundNumber} verified`,
            'REFUND'
          );
        }

        const paidPayment = refund.order.payments[0];
        if (paidPayment) {
          await tx.cafeOrderPayment.update({
            where: { id: paidPayment.id },
            data: {
              refundedAmount: newTotalRefunded,
              ...(isFullRefund ? { status: OrderPaymentStatus.REFUNDED } : {}),
            },
          });
        }

        if (refund.returnRequestId) {
          await tx.cafeReturnRequest.update({
            where: { id: refund.returnRequestId },
            data: {
              status: ReturnStatus.REFUNDED,
              completedAt: now,
              statusHistory: {
                create: {
                  fromStatus: ReturnStatus.REFUND_PENDING,
                  toStatus: ReturnStatus.REFUNDED,
                  notes: `Refund ${refund.refundNumber} manually verified`,
                  changedByUserId: actorUserId,
                },
              },
            },
          });
        }
      }

      return { rf, isFullRefund: !input.markFailed ? new Decimal(refund.order.totalRefundedAmount.toString()).plus(refund.amount.toString()).greaterThanOrEqualTo(refund.order.totalAmount.toString()) : false };
    });

    const updated = updatedResult.rf;
    if (updatedResult.isFullRefund) {
      try {
        const { advertisingService } = await import('./advertisingService.js');
        await advertisingService.reverseOrderConversions(refund.orderId, `Manual full refund ${refund.refundNumber} verified`);
      } catch (_) {}
    }

    await auditService.log({
      actorUserId,
      action: input.markFailed ? 'ORDER_REFUND_FAILED' : 'ORDER_REFUND_VERIFIED',
      entityType: 'CafeOrderRefund',
      entityId: refund.id,
      details: {
        refundNumber: refund.refundNumber,
        status: nextStatus,
        externalRefundRef: updated.externalRefundRef,
      },
    });

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `refund-status:${updated.id}:${updated.status}`,
      userId: refund.order.userId,
      email: refund.order.customerEmail,
      title: `Refund ${updated.refundNumber} ${input.markFailed ? 'Failed' : 'Confirmed'}`,
      message: input.markFailed
        ? `Your refund ${updated.refundNumber} could not be processed: ${updated.failureReason}`
        : `Your refund of ₱${Number(updated.amount).toFixed(2)} for Order ${refund.order.orderNumber} has been confirmed.`,
      notificationType: 'REFUND_UPDATED',
      link: `/dashboard/orders/${refund.orderId}`,
      template: EmailTemplate.REFUND_STATUS_UPDATED,
      payload: {
        customerName: refund.order.customerName,
        cafeName: refund.order.cafe.name,
        orderNumber: refund.order.orderNumber,
        refundNumber: updated.refundNumber,
        amount: `₱${Number(updated.amount).toFixed(2)}`,
        status: updated.status.replace(/_/g, ' '),
        reason: updated.failureReason || refund.reason,
        orderUrl: `${CLIENT_BASE}/dashboard/orders/${refund.orderId}`,
      },
    });

    return updated;
  }

  async getOwnerRefunds(actorUserId: string, cafeId: string) {
    await this.verifyOwnerOrAdmin(actorUserId, cafeId);
    const refunds = await prisma.cafeOrderRefund.findMany({
      where: { cafeId },
      include: {
        order: { select: { id: true, orderNumber: true, customerName: true, totalAmount: true } },
        returnRequest: { select: { id: true, returnNumber: true, status: true } },
        history: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return refunds.map((r) => ({
      ...r,
      amount: Number(r.amount),
      deliveryFeeRefunded: Number(r.deliveryFeeRefunded),
      order: { ...r.order, totalAmount: Number(r.order.totalAmount) },
    }));
  }

  // =========================================================================
  // 4. ADMIN ORDER, FULFILLMENT, RETURNS & DISPUTE OVERSIGHT
  // =========================================================================

  async getAdminOrders(filters?: {
    search?: string;
    fulfillmentStatus?: FulfillmentStatus;
    fulfillmentMethod?: FulfillmentMethod;
    paymentStatus?: OrderPaymentStatus;
    hasReturn?: boolean;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeOrderWhereInput = {};
    if (filters?.fulfillmentStatus) where.fulfillmentStatus = filters.fulfillmentStatus;
    if (filters?.fulfillmentMethod) where.fulfillmentMethod = filters.fulfillmentMethod;
    if (filters?.paymentStatus) where.paymentStatus = filters.paymentStatus;
    if (filters?.hasReturn) where.returnRequests = { some: {} };
    if (filters?.search) {
      where.OR = [
        { orderNumber: { contains: filters.search, mode: 'insensitive' } },
        { customerName: { contains: filters.search, mode: 'insensitive' } },
        { customerEmail: { contains: filters.search, mode: 'insensitive' } },
        { cafe: { name: { contains: filters.search, mode: 'insensitive' } } },
      ];
    }

    const [orders, total] = await Promise.all([
      prisma.cafeOrder.findMany({
        where,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true } },
          items: true,
          returnRequests: { select: { id: true, returnNumber: true, status: true, reason: true } },
          refunds: { select: { id: true, refundNumber: true, status: true, amount: true, currency: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeOrder.count({ where }),
    ]);

    return {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        cafe: o.cafe,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        status: o.status,
        fulfillmentStatus: o.fulfillmentStatus,
        fulfillmentMethod: o.fulfillmentMethod,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        totalAmount: Number(o.totalAmount),
        totalRefundedAmount: Number(o.totalRefundedAmount),
        currency: o.currency,
        pickupSlotStart: o.pickupSlotStart,
        pickupVerifiedAt: o.pickupVerifiedAt,
        deliveryZoneName: o.deliveryZoneName,
        fulfillmentOverdueFlaggedAt: o.fulfillmentOverdueFlaggedAt,
        itemsCount: o.items.reduce((s, it) => s + it.quantity, 0),
        returnRequests: o.returnRequests,
        refunds: o.refunds.map((rf) => ({ ...rf, amount: Number(rf.amount) })),
        createdAt: o.createdAt,
      })),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Admin detail view — NEVER exposes payment provider secret keys, pickup code hashes, or webhook secrets.
   */
  async getAdminOrderDetail(orderId: string) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: { select: { id: true, name: true, slug: true, city: true, address: true } },
        user: { select: { id: true, name: true, email: true } },
        pickupVerifiedBy: { select: { id: true, name: true, email: true } },
        items: true,
        payments: {
          select: {
            id: true,
            amount: true,
            currency: true,
            paymentMethod: true,
            status: true,
            providerReference: true,
            confirmedAt: true,
            failureReason: true,
            refundedAmount: true,
            refundReason: true,
            createdAt: true,
          },
        },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        trackingEvents: { orderBy: { createdAt: 'asc' } },
        returnRequests: {
          include: {
            items: { include: { orderItem: true } },
            statusHistory: { orderBy: { createdAt: 'asc' } },
            refunds: { include: { history: { orderBy: { createdAt: 'asc' } } } },
          },
          orderBy: { createdAt: 'desc' },
        },
        refunds: {
          include: { history: { orderBy: { createdAt: 'asc' } } },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!order) throw new AppError('Order not found', 404);

    // Strip any raw secret columns explicitly
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      cafe: order.cafe,
      customer: order.user,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      status: order.status,
      fulfillmentStatus: order.fulfillmentStatus,
      fulfillmentMethod: order.fulfillmentMethod,
      paymentStatus: order.paymentStatus,
      paymentMethod: order.paymentMethod,
      subtotal: Number(order.subtotal),
      shippingFee: Number(order.shippingFee),
      deliveryFee: Number(order.deliveryFee),
      discountAmount: Number(order.discountAmount),
      promotionDiscountAmount: Number(order.promotionDiscountAmount),
      deliveryDiscountAmount: Number(order.deliveryDiscountAmount),
      appliedCampaignId: order.appliedCampaignId,
      appliedCouponId: order.appliedCouponId,
      appliedCouponCode: order.appliedCouponCode,
      promotionSnapshotJson: order.promotionSnapshotJson,
      totalAmount: Number(order.totalAmount),
      totalRefundedAmount: Number(order.totalRefundedAmount),
      currency: order.currency,
      pickupSlotStart: order.pickupSlotStart,
      pickupSlotEnd: order.pickupSlotEnd,
      pickupTimezone: order.pickupTimezone,
      pickupCodeHint: order.pickupCodeHint,
      pickupVerifiedAt: order.pickupVerifiedAt,
      pickupVerifiedBy: order.pickupVerifiedBy,
      deliveryZoneName: order.deliveryZoneName,
      deliveryAddressSnapshot: order.deliveryAddressSnapshot,
      shippingAddress: order.shippingAddress,
      shippingCity: order.shippingCity,
      shippingPostalCode: order.shippingPostalCode,
      estimatedDeliveryAt: order.estimatedDeliveryAt,
      deliveryProvider: order.deliveryProvider,
      deliveryProviderRef: order.deliveryProviderRef,
      trackingNumber: order.trackingNumber,
      carrierName: order.carrierName,
      fulfillmentOverdueFlaggedAt: order.fulfillmentOverdueFlaggedAt,
      createdAt: order.createdAt,
      completedAt: order.completedAt,
      cancelledAt: order.cancelledAt,
      items: order.items.map((it) => ({
        ...it,
        unitPrice: Number(it.unitPrice),
        lineTotal: Number(it.lineTotal),
      })),
      payments: order.payments.map((p) => ({
        ...p,
        amount: Number(p.amount),
        refundedAmount: p.refundedAmount ? Number(p.refundedAmount) : null,
      })),
      statusHistory: order.statusHistory,
      trackingEvents: order.trackingEvents,
      returnRequests: order.returnRequests.map((rr) => ({
        ...rr,
        items: rr.items.map((ri) => ({ ...ri, unitPriceSnapshot: Number(ri.unitPriceSnapshot) })),
        refunds: rr.refunds.map((rf) => ({
          ...rf,
          amount: Number(rf.amount),
          deliveryFeeRefunded: Number(rf.deliveryFeeRefunded),
        })),
      })),
      refunds: order.refunds.map((rf) => ({
        ...rf,
        amount: Number(rf.amount),
        deliveryFeeRefunded: Number(rf.deliveryFeeRefunded),
      })),
    };
  }

  // =========================================================================
  // 5. STAGE 46 SCHEDULED MAINTENANCE JOBS
  // =========================================================================

  async runMaintenanceJobs(): Promise<{
    expiredPickups: number;
    flaggedOverdueOrders: number;
    stuckReturnsFlagged: number;
    incompleteDeliveriesFlagged: number;
    cleanedTempUploads: number;
  }> {
    const now = new Date();

    // 1. Expire abandoned pickup slots (>24h past pickupSlotEnd while still READY_FOR_PICKUP)
    const pickupExpiryCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const abandonedPickups = await prisma.cafeOrder.findMany({
      where: {
        fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
        fulfillmentStatus: FulfillmentStatus.READY_FOR_PICKUP,
        pickupSlotEnd: { lt: pickupExpiryCutoff },
        pickupAbandonedAt: null,
      },
      select: { id: true, orderNumber: true },
    });
    for (const o of abandonedPickups) {
      await prisma.cafeOrder.update({
        where: { id: o.id },
        data: {
          pickupAbandonedAt: now,
          trackingEvents: {
            create: {
              eventType: DeliveryTrackingEventType.DELIVERY_ATTEMPTED,
              description: 'Pickup window elapsed without collection (marked abandoned after 24h)',
              internalNotes: 'Maintenance job flagged abandoned pickup slot',
              isPublic: false,
            },
          },
        },
      });
    }

    // 2. Flag overdue unfulfilled/preparing paid orders (>48h old)
    const overdueCutoff = new Date(now.getTime() - 48 * 60 * 60 * 1000);
    const overdueOrders = await prisma.cafeOrder.findMany({
      where: {
        paymentStatus: OrderPaymentStatus.PAID,
        fulfillmentStatus: { in: [FulfillmentStatus.UNFULFILLED, FulfillmentStatus.PREPARING] },
        createdAt: { lt: overdueCutoff },
        fulfillmentOverdueFlaggedAt: null,
      },
      select: { id: true },
    });
    for (const o of overdueOrders) {
      await prisma.cafeOrder.update({
        where: { id: o.id },
        data: { fulfillmentOverdueFlaggedAt: now },
      });
    }

    // 3. Detect stuck return / pending refund workflows (>7 days without update)
    const stuckCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const stuckReturnsCount = await prisma.cafeReturnRequest.count({
      where: {
        status: { in: [ReturnStatus.REQUESTED, ReturnStatus.UNDER_REVIEW, ReturnStatus.REFUND_PENDING] },
        updatedAt: { lt: stuckCutoff },
      },
    });

    // 4. Detect incomplete delivery records (OUT_FOR_DELIVERY > 24h without update)
    const incompleteDeliveriesCount = await prisma.cafeOrder.count({
      where: {
        fulfillmentStatus: FulfillmentStatus.OUT_FOR_DELIVERY,
        updatedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
      },
    });

    // 5. Clean up expired temporary return uploads (temp-ret-* older than 24h)
    let cleanedTempUploads = 0;
    if (fs.existsSync(RETURN_UPLOAD_DIR)) {
      const files = fs.readdirSync(RETURN_UPLOAD_DIR);
      const tempCutoff = now.getTime() - 24 * 60 * 60 * 1000;
      for (const file of files) {
        if (file.startsWith('temp-ret-')) {
          const fullPath = path.join(RETURN_UPLOAD_DIR, file);
          try {
            const stat = fs.statSync(fullPath);
            if (stat.mtimeMs < tempCutoff) {
              fs.unlinkSync(fullPath);
              cleanedTempUploads++;
            }
          } catch {}
        }
      }
    }

    return {
      expiredPickups: abandonedPickups.length,
      flaggedOverdueOrders: overdueOrders.length,
      stuckReturnsFlagged: stuckReturnsCount,
      incompleteDeliveriesFlagged: incompleteDeliveriesCount,
      cleanedTempUploads,
    };
  }
}

export const returnsRefundsService = new ReturnsRefundsService();
