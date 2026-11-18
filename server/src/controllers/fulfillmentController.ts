import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  DeliveryTrackingEventType,
  FulfillmentMethod,
  FulfillmentStatus,
  OrderPaymentStatus,
  RefundType,
  ReturnInspectionOutcome,
  ReturnReason,
  ReturnStatus,
} from '@prisma/client';
import { AuthRequest } from '../middleware/authMiddleware.js';
import { fulfillmentService } from '../services/fulfillmentService.js';
import { returnsRefundsService } from '../services/returnsRefundsService.js';
import { deliveryProviderService } from '../services/delivery/deliveryProviderService.js';
import { AppError } from '../utils/AppError.js';

const pickupWindowsArraySchema = z.array(
  z.object({
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:mm format'),
    maxOrders: z.number().int().min(1).nullable().optional(),
    active: z.boolean().optional(),
  })
);

const deliveryZoneSchema = z.object({
  name: z.string().min(1).max(120),
  cities: z.array(z.string()).optional(),
  barangays: z.array(z.string()).optional(),
  postalCodes: z.array(z.string()).optional(),
  fee: z.number().min(0),
  freeDeliveryThreshold: z.number().min(0).nullable().optional(),
  minOrderAmount: z.number().min(0).nullable().optional(),
  maxRadiusKm: z.number().positive().nullable().optional(),
  estimatedMinutes: z.number().int().positive().nullable().optional(),
  scheduleJson: z.any().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

const validateDeliverySchema = z.object({
  city: z.string().optional(),
  barangay: z.string().optional(),
  postalCode: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  subtotal: z.number().min(0).optional(),
});

const createReturnSchema = z.object({
  reason: z.nativeEnum(ReturnReason),
  description: z.string().min(5).max(2000),
  items: z
    .array(
      z.object({
        orderItemId: z.string().min(1),
        quantity: z.number().int().min(1),
      })
    )
    .min(1),
  photoUrls: z.array(z.string()).max(5).optional(),
  idempotencyKey: z.string().max(120).optional(),
});

const transitionFulfillmentSchema = z.object({
  fulfillmentStatus: z.nativeEnum(FulfillmentStatus),
  description: z.string().max(500).optional(),
  location: z.string().max(250).optional(),
  internalNotes: z.string().max(1000).optional(),
  trackingNumber: z.string().max(120).optional(),
  carrierName: z.string().max(120).optional(),
  cancelReason: z.string().max(500).optional(),
});

const trackingEventSchema = z.object({
  eventType: z.nativeEnum(DeliveryTrackingEventType),
  description: z.string().min(2).max(500),
  location: z.string().max(250).optional(),
  internalNotes: z.string().max(1000).optional(),
  isPublic: z.boolean().optional(),
});

const inspectReturnSchema = z.object({
  itemInspections: z
    .array(
      z.object({
        returnItemId: z.string().min(1),
        outcome: z.nativeEnum(ReturnInspectionOutcome),
        inspectedQuantity: z.number().int().min(0).optional(),
        conditionNotes: z.string().max(500).optional(),
        nonRestockableReason: z.string().max(500).optional(),
      })
    )
    .min(1),
  internalNotes: z.string().max(1000).optional(),
  acceptReturn: z.boolean().optional(),
});

const initiateRefundSchema = z.object({
  returnRequestId: z.string().optional(),
  refundType: z.nativeEnum(RefundType),
  amount: z.number().positive(),
  deliveryFeeRefunded: z.number().min(0).optional(),
  reason: z.string().min(2).max(500),
  externalRefundRef: z.string().max(160).optional(),
  markAsManualVerified: z.boolean().optional(),
  idempotencyKey: z.string().max(120).optional(),
});

const confirmRefundSchema = z.object({
  externalRefundRef: z.string().max(160).default(''),
  notes: z.string().max(500).optional(),
  markFailed: z.boolean().optional(),
});

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || 'Validation failed';
    throw new AppError(firstMsg, 400);
  }
  return parsed.data;
}

export class FulfillmentController {
  // =========================================================================
  // Public & Customer Endpoints
  // =========================================================================

  async getPickupSlots(req: Request, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const dateStr =
        (req.query.date as string) || new Date().toISOString().slice(0, 10);
      const data = await fulfillmentService.getAvailablePickupSlots(cafeId, dateStr);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async validateDelivery(req: Request, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const body = parseOrThrow(validateDeliverySchema, req.body);
      const data = await fulfillmentService.validateDeliveryAddress(cafeId, body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async uploadReturnPhoto(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        throw new AppError('No photo file uploaded', 400);
      }
      const relativeUrl = `/uploads/returns/${req.file.filename}`;
      res.status(201).json({
        success: true,
        data: {
          url: relativeUrl,
          filename: req.file.filename,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async createReturnRequest(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { orderId } = req.params;
      const body = parseOrThrow(createReturnSchema, req.body);
      const data = await returnsRefundsService.createReturnRequest(userId, orderId, {
        reason: body.reason,
        description: body.description,
        items: body.items.map((item) => ({
          orderItemId: item.orderItemId,
          quantity: item.quantity,
        })),
        photoUrls: body.photoUrls,
        idempotencyKey: body.idempotencyKey,
      });
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async cancelCustomerReturn(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { returnId } = req.params;
      const { reason } = req.body || {};
      const data = await returnsRefundsService.cancelCustomerReturn(userId, returnId, reason);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async submitCustomerReturnTracking(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const userId = req.user!.id;
      const { returnId } = req.params;
      const trackingInfo = String(req.body?.trackingInfo || '').trim();
      if (!trackingInfo) {
        throw new AppError('Tracking or drop-off details are required', 400);
      }
      const data = await returnsRefundsService.submitCustomerReturnTracking(
        userId,
        returnId,
        trackingInfo
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Delivery Carrier Webhooks
  // =========================================================================

  async handleDeliveryWebhook(req: Request, res: Response, next: NextFunction) {
    try {
      const { provider } = req.params;
      const rawBody: string = (req as any).rawBody || JSON.stringify(req.body || {});
      const signatureHeader =
        (req.headers['x-delivery-signature'] as string | undefined) ||
        (req.headers['x-webhook-signature'] as string | undefined) ||
        (req.headers['x-hub-signature-256'] as string | undefined);

      const data = await deliveryProviderService.processWebhook({
        provider,
        rawBody,
        signatureHeader,
        parsedBody: req.body,
      });

      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Owner Pickup Windows & Delivery Zones
  // =========================================================================

  async getPickupWindows(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      await fulfillmentService.verifyOwnerAccess(req.user!.id, cafeId);
      const data = await fulfillmentService.getPickupWindows(cafeId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async replacePickupWindows(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const windows = parseOrThrow(pickupWindowsArraySchema, req.body?.windows ?? req.body);
      const data = await fulfillmentService.replacePickupWindows(
        req.user!.id,
        cafeId,
        windows.map((w) => ({
          dayOfWeek: w.dayOfWeek,
          startTime: w.startTime,
          endTime: w.endTime,
          maxOrders: w.maxOrders,
          active: w.active,
        }))
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getDeliveryZones(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      await fulfillmentService.verifyOwnerAccess(req.user!.id, cafeId);
      const zones = await fulfillmentService.getDeliveryZones(cafeId);
      res.status(200).json({
        success: true,
        data: zones.map((z) => ({
          ...z,
          fee: Number(z.fee),
          freeDeliveryThreshold: z.freeDeliveryThreshold ? Number(z.freeDeliveryThreshold) : null,
          minOrderAmount: z.minOrderAmount ? Number(z.minOrderAmount) : null,
          maxRadiusKm: z.maxRadiusKm ? Number(z.maxRadiusKm) : null,
        })),
      });
    } catch (error) {
      next(error);
    }
  }

  async createDeliveryZone(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const body = parseOrThrow(deliveryZoneSchema, req.body);
      const z = await fulfillmentService.createDeliveryZone(req.user!.id, cafeId, {
        name: body.name,
        cities: body.cities,
        barangays: body.barangays,
        postalCodes: body.postalCodes,
        fee: body.fee,
        freeDeliveryThreshold: body.freeDeliveryThreshold,
        minOrderAmount: body.minOrderAmount,
        maxRadiusKm: body.maxRadiusKm,
        estimatedMinutes: body.estimatedMinutes,
        scheduleJson: body.scheduleJson,
        active: body.active,
        sortOrder: body.sortOrder,
      });
      res.status(201).json({
        success: true,
        data: {
          ...z,
          fee: Number(z.fee),
          freeDeliveryThreshold: z.freeDeliveryThreshold ? Number(z.freeDeliveryThreshold) : null,
          minOrderAmount: z.minOrderAmount ? Number(z.minOrderAmount) : null,
          maxRadiusKm: z.maxRadiusKm ? Number(z.maxRadiusKm) : null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async updateDeliveryZone(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { zoneId } = req.params;
      const body = parseOrThrow(deliveryZoneSchema.partial(), req.body);
      const z = await fulfillmentService.updateDeliveryZone(req.user!.id, zoneId, body);
      res.status(200).json({
        success: true,
        data: {
          ...z,
          fee: Number(z.fee),
          freeDeliveryThreshold: z.freeDeliveryThreshold ? Number(z.freeDeliveryThreshold) : null,
          minOrderAmount: z.minOrderAmount ? Number(z.minOrderAmount) : null,
          maxRadiusKm: z.maxRadiusKm ? Number(z.maxRadiusKm) : null,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteDeliveryZone(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { zoneId } = req.params;
      const data = await fulfillmentService.deleteDeliveryZone(req.user!.id, zoneId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Owner Fulfillment Queue, Verification & Tracking
  // =========================================================================

  async getFulfillmentQueue(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const data = await fulfillmentService.getOwnerFulfillmentQueue(req.user!.id, cafeId, {
        queue: req.query.queue as any,
        fulfillmentStatus: req.query.fulfillmentStatus as FulfillmentStatus | undefined,
        fulfillmentMethod: req.query.fulfillmentMethod as FulfillmentMethod | undefined,
        search: req.query.search as string | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async transitionFulfillmentStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { orderId } = req.params;
      const body = parseOrThrow(transitionFulfillmentSchema, req.body);
      const data = await fulfillmentService.transitionFulfillmentStatus(req.user!.id, orderId, {
        fulfillmentStatus: body.fulfillmentStatus,
        description: body.description,
        location: body.location,
        internalNotes: body.internalNotes,
        trackingNumber: body.trackingNumber,
        carrierName: body.carrierName,
        cancelReason: body.cancelReason,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async verifyPickupCode(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { orderId } = req.params;
      const { code, note } = req.body || {};
      const data = await fulfillmentService.verifyPickupCode(req.user!.id, orderId, String(code || ''), note);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async addTrackingEvent(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { orderId } = req.params;
      const body = parseOrThrow(trackingEventSchema, req.body);
      const data = await fulfillmentService.addTrackingEvent(req.user!.id, orderId, {
        eventType: body.eventType,
        description: body.description,
        location: body.location,
        internalNotes: body.internalNotes,
        isPublic: body.isPublic,
      });
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Owner Returns & Refunds
  // =========================================================================

  async getOwnerReturns(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const data = await returnsRefundsService.getOwnerReturns(req.user!.id, cafeId, {
        status: req.query.status as ReturnStatus | undefined,
        reason: req.query.reason as ReturnReason | undefined,
        search: req.query.search as string | undefined,
        dateFrom: req.query.dateFrom as string | undefined,
        dateTo: req.query.dateTo as string | undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async updateReturnStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { returnId } = req.params;
      const { status, returnInstructions, internalNotes, publicNotes } = req.body || {};
      if (!status || !Object.values(ReturnStatus).includes(status)) {
        throw new AppError('Valid return status is required', 400);
      }
      const data = await returnsRefundsService.updateReturnStatus(req.user!.id, returnId, {
        status: status as ReturnStatus,
        returnInstructions,
        internalNotes,
        publicNotes,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async inspectAndRestockReturn(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { returnId } = req.params;
      const body = parseOrThrow(inspectReturnSchema, req.body);
      const data = await returnsRefundsService.inspectAndRestockReturn(req.user!.id, returnId, {
        itemInspections: body.itemInspections.map((item) => ({
          returnItemId: item.returnItemId,
          outcome: item.outcome,
          inspectedQuantity: item.inspectedQuantity,
          conditionNotes: item.conditionNotes,
          nonRestockableReason: item.nonRestockableReason,
        })),
        internalNotes: body.internalNotes,
        acceptReturn: body.acceptReturn,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async initiateRefund(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { orderId } = req.params;
      const body = parseOrThrow(initiateRefundSchema, req.body);
      const data = await returnsRefundsService.initiateRefund(req.user!.id, {
        orderId,
        returnRequestId: body.returnRequestId,
        refundType: body.refundType,
        amount: body.amount,
        deliveryFeeRefunded: body.deliveryFeeRefunded,
        reason: body.reason,
        externalRefundRef: body.externalRefundRef,
        markAsManualVerified: body.markAsManualVerified,
        idempotencyKey: body.idempotencyKey,
      });
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async confirmManualRefund(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { refundId } = req.params;
      const body = parseOrThrow(confirmRefundSchema, req.body);
      const data = await returnsRefundsService.confirmManualRefund(req.user!.id, refundId, {
        externalRefundRef: body.externalRefundRef,
        notes: body.notes,
        markFailed: body.markFailed,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getOwnerRefunds(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { cafeId } = req.params;
      const data = await returnsRefundsService.getOwnerRefunds(req.user!.id, cafeId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  // =========================================================================
  // Admin Oversight & Disputes
  // =========================================================================

  async getAdminOrders(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const data = await returnsRefundsService.getAdminOrders({
        search: req.query.search as string | undefined,
        fulfillmentStatus: req.query.fulfillmentStatus as FulfillmentStatus | undefined,
        fulfillmentMethod: req.query.fulfillmentMethod as FulfillmentMethod | undefined,
        paymentStatus: req.query.paymentStatus as OrderPaymentStatus | undefined,
        hasReturn: req.query.hasReturn === 'true',
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getAdminOrderDetail(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { orderId } = req.params;
      const data = await returnsRefundsService.getAdminOrderDetail(orderId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async adminOverrideReturnDispute(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const { returnId } = req.params;
      const { status, returnInstructions, internalNotes, publicNotes, adminDisputeNotes } =
        req.body || {};
      if (!status || !Object.values(ReturnStatus).includes(status)) {
        throw new AppError('Valid return status is required', 400);
      }
      const data = await returnsRefundsService.updateReturnStatus(req.user!.id, returnId, {
        status: status as ReturnStatus,
        returnInstructions,
        internalNotes,
        publicNotes,
        adminDisputeNotes,
        isAdminOverride: true,
      });
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  async getAdminFulfillmentAnalytics(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const cafeId = req.query.cafeId as string | undefined;
      const data = await fulfillmentService.getFulfillmentAndReturnsAnalytics(cafeId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
}

export const fulfillmentController = new FulfillmentController();
