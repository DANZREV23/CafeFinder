import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  Prisma,
  SupportCategory,
  SupportCaseStatus,
  SupportPriority,
  SupportMessageType,
  SupportMessageVisibility,
  SupportResolutionOutcome,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { auditService } from './auditService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import {
  SUPPORT_UPLOAD_DIR,
  MAX_SUPPORT_ATTACHMENTS_PER_CASE,
} from '../config/upload.js';
import {
  verifyImageMagicBytes,
  sanitizeDisplayFilename,
  resolveSafeStoragePath,
} from '../utils/fileMagicBytes.js';
import { logger } from '../utils/logger.js';

const APP_BASE_URL = process.env.CLIENT_URL || 'http://localhost:3000';

export const DEFAULT_SLA_CONFIGS: Record<
  SupportPriority,
  { firstResponseTargetMinutes: number; resolutionTargetMinutes: number; isBusinessHoursTarget: boolean }
> = {
  URGENT: { firstResponseTargetMinutes: 15, resolutionTargetMinutes: 240, isBusinessHoursTarget: false },
  HIGH: { firstResponseTargetMinutes: 60, resolutionTargetMinutes: 720, isBusinessHoursTarget: false },
  NORMAL: { firstResponseTargetMinutes: 240, resolutionTargetMinutes: 1440, isBusinessHoursTarget: false },
  LOW: { firstResponseTargetMinutes: 480, resolutionTargetMinutes: 2880, isBusinessHoursTarget: false },
};

export const VALID_SUPPORT_TRANSITIONS: Record<SupportCaseStatus, SupportCaseStatus[]> = {
  OPEN: [
    SupportCaseStatus.ASSIGNED,
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
    SupportCaseStatus.CANCELLED,
  ],
  ASSIGNED: [
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
    SupportCaseStatus.CANCELLED,
  ],
  IN_PROGRESS: [
    SupportCaseStatus.ASSIGNED,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
  ],
  WAITING_FOR_CUSTOMER: [
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
    SupportCaseStatus.CANCELLED,
  ],
  WAITING_FOR_CAFE: [
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
  ],
  ESCALATED: [
    SupportCaseStatus.ASSIGNED,
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
  ],
  RESOLVED: [SupportCaseStatus.REOPENED, SupportCaseStatus.CLOSED],
  REOPENED: [
    SupportCaseStatus.ASSIGNED,
    SupportCaseStatus.IN_PROGRESS,
    SupportCaseStatus.WAITING_FOR_CUSTOMER,
    SupportCaseStatus.WAITING_FOR_CAFE,
    SupportCaseStatus.ESCALATED,
    SupportCaseStatus.RESOLVED,
    SupportCaseStatus.CLOSED,
  ],
  CLOSED: [SupportCaseStatus.REOPENED],
  CANCELLED: [],
};

const ACTIVE_SLA_STATUSES = new Set<SupportCaseStatus>([
  SupportCaseStatus.OPEN,
  SupportCaseStatus.ASSIGNED,
  SupportCaseStatus.IN_PROGRESS,
  SupportCaseStatus.WAITING_FOR_CUSTOMER,
  SupportCaseStatus.WAITING_FOR_CAFE,
  SupportCaseStatus.ESCALATED,
  SupportCaseStatus.REOPENED,
]);

const CUSTOMER_REOPEN_WINDOW_DAYS = 30;

function generateCaseNumber(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `SUP-${datePart}-${rand}`;
}

function parseHm(hm: string): number {
  const [hStr, mStr] = (hm || '09:00').split(':');
  const h = Math.min(23, Math.max(0, Number(hStr) || 0));
  const m = Math.min(59, Math.max(0, Number(mStr) || 0));
  return h * 60 + m;
}

/**
 * Computes an SLA deadline from `startAt` + `targetMinutes`.
 * If `isBusinessHoursTarget` is true, advances only during weekday business hours (Mon–Fri)
 * in the configured `businessTimezone` (approximated safely via UTC offset conversion for IANA timezones).
 */
export function calculateSlaDeadline(
  startAt: Date,
  targetMinutes: number,
  config?: {
    isBusinessHoursTarget?: boolean;
    businessHoursStart?: string;
    businessHoursEnd?: string;
    businessTimezone?: string;
  }
): Date {
  if (!config?.isBusinessHoursTarget) {
    return new Date(startAt.getTime() + targetMinutes * 60_000);
  }

  const startMin = parseHm(config.businessHoursStart || '09:00');
  const endMin = Math.max(startMin + 60, parseHm(config.businessHoursEnd || '18:00'));
  const tz = config.businessTimezone || 'Asia/Manila';

  // Step minute-by-minute in 15-min chunks (fast & exact enough for SLA windows) up to 30 days
  let remaining = Math.max(1, Math.round(targetMinutes));
  let cursor = startAt.getTime();
  const maxSteps = 60 * 24 * 35; // safety bound
  const step = remaining >= 15 ? 5 : 1;

  for (let i = 0; i < maxSteps && remaining > 0; i++) {
    cursor += step * 60_000;
    const d = new Date(cursor);
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(d);

    const weekday = parts.find((p) => p.type === 'weekday')?.value || 'Mon';
    if (weekday === 'Sat' || weekday === 'Sun') continue;

    const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
    const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    const dayMin = hour * 60 + minute;

    if (dayMin >= startMin && dayMin < endMin) {
      remaining -= step;
    }
  }

  return new Date(cursor);
}

function computeCaseSlaFlags(c: {
  status: SupportCaseStatus;
  firstResponseAt: Date | null;
  firstResponseDueAt: Date | null;
  resolvedAt: Date | null;
  resolutionDueAt: Date | null;
  createdAt: Date;
}) {
  const now = new Date();
  const isActive = ACTIVE_SLA_STATUSES.has(c.status);
  const firstResponseOverdue =
    isActive && !c.firstResponseAt && Boolean(c.firstResponseDueAt && now > c.firstResponseDueAt);
  const resolutionOverdue =
    isActive && !c.resolvedAt && Boolean(c.resolutionDueAt && now > c.resolutionDueAt);

  const firstResponseMet =
    c.firstResponseAt && c.firstResponseDueAt ? c.firstResponseAt <= c.firstResponseDueAt : null;
  const resolutionMet =
    c.resolvedAt && c.resolutionDueAt ? c.resolvedAt <= c.resolutionDueAt : null;

  return {
    firstResponseOverdue,
    resolutionOverdue,
    isSlaOverdue: firstResponseOverdue || resolutionOverdue,
    firstResponseMet,
    resolutionMet,
    elapsedMinutes: Math.max(
      0,
      Math.round(((c.resolvedAt ? c.resolvedAt.getTime() : now.getTime()) - c.createdAt.getTime()) / 60_000)
    ),
  };
}

export class SupportService {
  /**
   * Ensures SLA defaults exist for all priorities and returns all rows.
   */
  async getSlaConfigurations() {
    const priorities: SupportPriority[] = [
      SupportPriority.URGENT,
      SupportPriority.HIGH,
      SupportPriority.NORMAL,
      SupportPriority.LOW,
    ];

    for (const priority of priorities) {
      const defaults = DEFAULT_SLA_CONFIGS[priority];
      await prisma.supportCaseSlaConfiguration.upsert({
        where: { priority },
        update: {},
        create: {
          priority,
          firstResponseTargetMinutes: defaults.firstResponseTargetMinutes,
          resolutionTargetMinutes: defaults.resolutionTargetMinutes,
          isBusinessHoursTarget: defaults.isBusinessHoursTarget,
          businessHoursStart: '09:00',
          businessHoursEnd: '18:00',
          businessTimezone: 'Asia/Manila',
        },
      });
    }

    return prisma.supportCaseSlaConfiguration.findMany({
      orderBy: { firstResponseTargetMinutes: 'asc' },
    });
  }

  async updateSlaConfiguration(
    adminUserId: string,
    priority: SupportPriority,
    input: {
      firstResponseTargetMinutes: number;
      resolutionTargetMinutes: number;
      isBusinessHoursTarget?: boolean;
      businessHoursStart?: string;
      businessHoursEnd?: string;
      businessTimezone?: string;
    }
  ) {
    if (input.firstResponseTargetMinutes < 1 || input.resolutionTargetMinutes < input.firstResponseTargetMinutes) {
      throw {
        status: 400,
        message: 'Resolution SLA target must be at least equal to first response SLA target.',
      };
    }

    const updated = await prisma.supportCaseSlaConfiguration.upsert({
      where: { priority },
      create: {
        priority,
        firstResponseTargetMinutes: input.firstResponseTargetMinutes,
        resolutionTargetMinutes: input.resolutionTargetMinutes,
        isBusinessHoursTarget: Boolean(input.isBusinessHoursTarget),
        businessHoursStart: input.businessHoursStart || '09:00',
        businessHoursEnd: input.businessHoursEnd || '18:00',
        businessTimezone: input.businessTimezone || 'Asia/Manila',
        updatedByUserId: adminUserId,
      },
      update: {
        firstResponseTargetMinutes: input.firstResponseTargetMinutes,
        resolutionTargetMinutes: input.resolutionTargetMinutes,
        ...(input.isBusinessHoursTarget !== undefined
          ? { isBusinessHoursTarget: input.isBusinessHoursTarget }
          : {}),
        ...(input.businessHoursStart ? { businessHoursStart: input.businessHoursStart } : {}),
        ...(input.businessHoursEnd ? { businessHoursEnd: input.businessHoursEnd } : {}),
        ...(input.businessTimezone ? { businessTimezone: input.businessTimezone } : {}),
        updatedByUserId: adminUserId,
      },
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'SUPPORT_SLA_CONFIG_UPDATED',
      entityType: 'SupportCaseSlaConfiguration',
      entityId: updated.id,
      details: { priority, ...input },
    });

    return updated;
  }

  private async getSlaConfigForPriority(priority: SupportPriority) {
    let cfg = await prisma.supportCaseSlaConfiguration.findUnique({ where: { priority } });
    if (!cfg) {
      const def = DEFAULT_SLA_CONFIGS[priority];
      cfg = await prisma.supportCaseSlaConfiguration.create({
        data: {
          priority,
          firstResponseTargetMinutes: def.firstResponseTargetMinutes,
          resolutionTargetMinutes: def.resolutionTargetMinutes,
          isBusinessHoursTarget: def.isBusinessHoursTarget,
          businessHoursStart: '09:00',
          businessHoursEnd: '18:00',
          businessTimezone: 'Asia/Manila',
        },
      });
    }
    return cfg;
  }

  /**
   * Role-aware serializer ensuring customers never see internal notes,
   * investigationNotes, or admin-only attachments, and owners never see ADMIN_ONLY notes.
   */
  private serializeCaseForViewer(
    raw: any,
    viewerRole: 'CUSTOMER' | 'OWNER' | 'ADMIN'
  ) {
    const allowedScopes: SupportMessageVisibility[] =
      viewerRole === 'ADMIN'
        ? [
            SupportMessageVisibility.PUBLIC,
            SupportMessageVisibility.OWNER_AND_ADMIN,
            SupportMessageVisibility.ADMIN_ONLY,
          ]
        : viewerRole === 'OWNER'
        ? [SupportMessageVisibility.PUBLIC, SupportMessageVisibility.OWNER_AND_ADMIN]
        : [SupportMessageVisibility.PUBLIC];

    const filteredMessages = (raw.messages || [])
      .filter((m: any) => allowedScopes.includes(m.visibilityScope))
      .map((m: any) => ({
        id: m.id,
        caseId: m.caseId,
        authorRole: m.authorRole,
        authorName: m.authorName,
        messageType: m.messageType,
        visibilityScope: m.visibilityScope,
        body: m.body,
        isEditable: m.isEditable,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
        attachments: (m.attachments || [])
          .filter((a: any) => allowedScopes.includes(a.visibilityScope))
          .map((a: any) => this.serializeAttachment(a)),
      }));

    const filteredAttachments = (raw.attachments || [])
      .filter((a: any) => allowedScopes.includes(a.visibilityScope))
      .map((a: any) => this.serializeAttachment(a));

    const slaFlags = computeCaseSlaFlags(raw);

    const resolution = raw.resolution
      ? {
          id: raw.resolution.id,
          caseId: raw.resolution.caseId,
          outcome: raw.resolution.outcome,
          summary: raw.resolution.summary,
          customerVisibleNotes: raw.resolution.customerVisibleNotes,
          ...(viewerRole !== 'CUSTOMER'
            ? { investigationNotes: raw.resolution.investigationNotes }
            : {}),
          recommendedRefundAmount:
            raw.resolution.recommendedRefundAmount !== null &&
            raw.resolution.recommendedRefundAmount !== undefined
              ? Number(raw.resolution.recommendedRefundAmount)
              : null,
          approvedRefundAmount:
            raw.resolution.approvedRefundAmount !== null &&
            raw.resolution.approvedRefundAmount !== undefined
              ? Number(raw.resolution.approvedRefundAmount)
              : null,
          linkedOrderId: raw.resolution.linkedOrderId,
          linkedReturnId: raw.resolution.linkedReturnId,
          linkedRefundId: raw.resolution.linkedRefundId,
          resolvedAt: raw.resolution.resolvedAt,
          updatedAt: raw.resolution.updatedAt,
        }
      : null;

    const base: any = {
      id: raw.id,
      caseNumber: raw.caseNumber,
      customerId: raw.customerId,
      cafeId: raw.cafeId,
      orderId: raw.orderId,
      returnRequestId: raw.returnRequestId,
      refundId: raw.refundId,
      inquiryId: raw.inquiryId,
      referenceType: raw.referenceType,
      referenceId: raw.referenceId,
      category: raw.category,
      subject: raw.subject,
      description: raw.description,
      status: raw.status,
      priority: raw.priority,
      resolutionSummary: raw.resolutionSummary,
      firstResponseAt: raw.firstResponseAt,
      firstResponseDueAt: raw.firstResponseDueAt,
      resolutionDueAt: raw.resolutionDueAt,
      escalatedAt: raw.escalatedAt,
      resolvedAt: raw.resolvedAt,
      closedAt: raw.closedAt,
      reopenedAt: raw.reopenedAt,
      reopenCount: raw.reopenCount,
      cancelledAt: raw.cancelledAt,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
      sla: slaFlags,
      cafe: raw.cafe
        ? {
            id: raw.cafe.id,
            name: raw.cafe.name,
            slug: raw.cafe.slug,
            city: raw.cafe.city,
          }
        : null,
      order: raw.order
        ? {
            id: raw.order.id,
            orderNumber: raw.order.orderNumber,
            status: raw.order.status,
            fulfillmentStatus: raw.order.fulfillmentStatus,
            fulfillmentMethod: raw.order.fulfillmentMethod,
            paymentStatus: raw.order.paymentStatus,
            paymentMethod: raw.order.paymentMethod,
            totalAmount: Number(raw.order.totalAmount),
            totalRefundedAmount: Number(raw.order.totalRefundedAmount || 0),
            createdAt: raw.order.createdAt,
          }
        : null,
      returnRequest: raw.returnRequest
        ? {
            id: raw.returnRequest.id,
            returnNumber: raw.returnRequest.returnNumber,
            status: raw.returnRequest.status,
            reason: raw.returnRequest.reason,
            createdAt: raw.returnRequest.createdAt,
          }
        : null,
      refund: raw.refund
        ? {
            id: raw.refund.id,
            refundNumber: raw.refund.refundNumber,
            status: raw.refund.status,
            refundType: raw.refund.refundType,
            amount: Number(raw.refund.amount),
            createdAt: raw.refund.createdAt,
          }
        : null,
      inquiry: raw.inquiry
        ? {
            id: raw.inquiry.id,
            subject: raw.inquiry.subject,
            category: raw.inquiry.category,
            status: raw.inquiry.status,
          }
        : null,
      messages: filteredMessages,
      attachments: filteredAttachments,
      resolution,
      statusHistory: (raw.statusHistory || []).map((h: any) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        reason: viewerRole === 'CUSTOMER' && h.changedByRole === 'ADMIN' ? h.reason : h.reason,
        changedByRole: h.changedByRole,
        createdAt: h.createdAt,
      })),
    };

    if (viewerRole !== 'CUSTOMER') {
      base.customer = raw.customer
        ? {
            id: raw.customer.id,
            name: raw.customer.name,
            email: raw.customer.email,
          }
        : null;
      base.escalationReason = raw.escalationReason;
      base.assignedOwner = raw.assignedOwner
        ? { id: raw.assignedOwner.id, name: raw.assignedOwner.name }
        : null;
      base.assignedOwnerId = raw.assignedOwnerId;
    }

    if (viewerRole === 'ADMIN') {
      base.assignedAdminId = raw.assignedAdminId;
      base.assignedAdmin = raw.assignedAdmin
        ? { id: raw.assignedAdmin.id, name: raw.assignedAdmin.name, email: raw.assignedAdmin.email }
        : null;
      base.assignments = raw.assignments || [];
    } else if (viewerRole === 'CUSTOMER') {
      base.assignedSupportLabel = raw.assignedAdminId ? 'Support Specialist Assigned' : null;
      base.canCustomerReopen =
        raw.status === SupportCaseStatus.RESOLVED &&
        Boolean(
          raw.resolvedAt &&
            Date.now() - new Date(raw.resolvedAt).getTime() <=
              CUSTOMER_REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000
        );
      base.canCustomerClose = raw.status === SupportCaseStatus.RESOLVED;
      base.canCustomerCancel =
        raw.status === SupportCaseStatus.OPEN || raw.status === SupportCaseStatus.REOPENED;
    }

    return base;
  }

  private serializeAttachment(a: any) {
    return {
      id: a.id,
      caseId: a.caseId,
      messageId: a.messageId,
      originalFilename: a.originalFilename,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      visibilityScope: a.visibilityScope,
      uploadedByUserId: a.uploadedByUserId,
      downloadUrl: `/api/support/attachments/${a.id}`,
      createdAt: a.createdAt,
    };
  }

  private getCaseInclude() {
    return {
      customer: { select: { id: true, name: true, email: true } },
      cafe: { select: { id: true, name: true, slug: true, city: true, ownerId: true } },
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          fulfillmentStatus: true,
          fulfillmentMethod: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmount: true,
          totalRefundedAmount: true,
          createdAt: true,
        },
      },
      returnRequest: {
        select: {
          id: true,
          returnNumber: true,
          status: true,
          reason: true,
          createdAt: true,
        },
      },
      refund: {
        select: {
          id: true,
          refundNumber: true,
          status: true,
          refundType: true,
          amount: true,
          createdAt: true,
        },
      },
      inquiry: {
        select: {
          id: true,
          subject: true,
          category: true,
          status: true,
        },
      },
      assignedAdmin: { select: { id: true, name: true, email: true } },
      assignedOwner: { select: { id: true, name: true, email: true } },
      messages: {
        orderBy: { createdAt: 'asc' as const },
        include: {
          attachments: true,
        },
      },
      attachments: {
        orderBy: { createdAt: 'asc' as const },
      },
      statusHistory: {
        orderBy: { createdAt: 'asc' as const },
      },
      assignments: {
        orderBy: { createdAt: 'desc' as const },
        include: {
          assignedTo: { select: { id: true, name: true, email: true, role: true } },
          assignedBy: { select: { id: true, name: true, role: true } },
        },
      },
      resolution: true,
    };
  }

  /**
   * Customer helper: fetch recent orders, returns, refunds, and inquiries
   * to link on `/dashboard/support/new`.
   */
  async getCustomerLinkableRecords(userId: string) {
    const [orders, returns, refunds, inquiries, cafes] = await Promise.all([
      prisma.cafeOrder.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          orderNumber: true,
          status: true,
          totalAmount: true,
          cafeId: true,
          createdAt: true,
          cafe: { select: { id: true, name: true } },
        },
      }),
      prisma.cafeReturnRequest.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          returnNumber: true,
          orderId: true,
          cafeId: true,
          status: true,
          reason: true,
          createdAt: true,
        },
      }),
      prisma.cafeOrderRefund.findMany({
        where: { order: { userId } },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          refundNumber: true,
          orderId: true,
          cafeId: true,
          returnRequestId: true,
          amount: true,
          status: true,
          createdAt: true,
        },
      }),
      prisma.cafeInquiry.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          subject: true,
          category: true,
          cafeId: true,
          cafe: { select: { id: true, name: true } },
        },
      }),
      prisma.cafe.findMany({
        where: { status: 'PUBLISHED' },
        orderBy: { name: 'asc' },
        take: 100,
        select: { id: true, name: true, city: true },
      }),
    ]);

    return {
      orders: orders.map((o) => ({ ...o, totalAmount: Number(o.totalAmount) })),
      returns,
      refunds: refunds.map((r) => ({ ...r, amount: Number(r.amount) })),
      inquiries,
      cafes,
    };
  }

  /**
   * Customer creates a new support case.
   */
  async createCustomerCase(
    customerId: string,
    input: {
      category: SupportCategory;
      subject: string;
      description: string;
      priority?: SupportPriority;
      cafeId?: string | null;
      orderId?: string | null;
      returnRequestId?: string | null;
      refundId?: string | null;
      inquiryId?: string | null;
      referenceType?: string | null;
      referenceId?: string | null;
    }
  ) {
    const customer = await prisma.user.findUnique({
      where: { id: customerId },
      select: { id: true, name: true, email: true, status: true },
    });
    if (!customer) throw { status: 404, message: 'Customer account not found' };

    const subject = sanitizePlainText(input.subject).trim();
    const description = sanitizePlainText(input.description).trim();
    if (subject.length < 4 || subject.length > 200) {
      throw { status: 400, message: 'Subject must be between 4 and 200 characters' };
    }
    if (description.length < 10 || description.length > 5000) {
      throw { status: 400, message: 'Description must be between 10 and 5000 characters' };
    }

    // Duplicate/spam protection: block identical subject within last 60s
    const duplicateRecent = await prisma.supportCase.findFirst({
      where: {
        customerId,
        subject,
        deletedAt: null,
        createdAt: { gt: new Date(Date.now() - 60_000) },
      },
      select: { id: true },
    });
    if (duplicateRecent) {
      throw {
        status: 429,
        message: 'A similar support case was just submitted. Please wait a moment or update the existing case.',
      };
    }

    let resolvedCafeId = input.cafeId || null;
    let resolvedOrderId = input.orderId || null;
    let resolvedReturnId = input.returnRequestId || null;
    const resolvedRefundId = input.refundId || null;
    const resolvedInquiryId = input.inquiryId || null;
    let resolvedOwnerId: string | null = null;

    if (resolvedOrderId) {
      const order = await prisma.cafeOrder.findUnique({
        where: { id: resolvedOrderId },
        select: { id: true, userId: true, cafeId: true },
      });
      if (!order || order.userId !== customerId) {
        throw { status: 403, message: 'You can only link your own orders to a support case' };
      }
      resolvedCafeId = resolvedCafeId || order.cafeId;
    }

    if (resolvedReturnId) {
      const ret = await prisma.cafeReturnRequest.findUnique({
        where: { id: resolvedReturnId },
        select: { id: true, userId: true, cafeId: true, orderId: true },
      });
      if (!ret || ret.userId !== customerId) {
        throw { status: 403, message: 'You can only link your own return requests' };
      }
      resolvedCafeId = resolvedCafeId || ret.cafeId;
      resolvedOrderId = resolvedOrderId || ret.orderId;
    }

    if (resolvedRefundId) {
      const refund = await prisma.cafeOrderRefund.findUnique({
        where: { id: resolvedRefundId },
        include: { order: { select: { userId: true, cafeId: true } } },
      });
      if (!refund || refund.order.userId !== customerId) {
        throw { status: 403, message: 'You can only link refunds belonging to your own orders' };
      }
      resolvedCafeId = resolvedCafeId || refund.cafeId;
      resolvedOrderId = resolvedOrderId || refund.orderId;
      resolvedReturnId = resolvedReturnId || refund.returnRequestId;
    }

    if (resolvedInquiryId) {
      const inq = await prisma.cafeInquiry.findUnique({
        where: { id: resolvedInquiryId },
        select: { id: true, userId: true, cafeId: true },
      });
      if (!inq || inq.userId !== customerId) {
        throw { status: 403, message: 'You can only link your own inquiries' };
      }
      resolvedCafeId = resolvedCafeId || inq.cafeId;
    }

    if (resolvedCafeId) {
      const cafe = await prisma.cafe.findUnique({
        where: { id: resolvedCafeId },
        select: { id: true, ownerId: true, name: true },
      });
      if (!cafe) throw { status: 404, message: 'Referenced cafe not found' };
      resolvedOwnerId = cafe.ownerId || null;
    }

    // Determine initial priority safely (customers can request LOW/NORMAL/HIGH; URGENT reserved or promoted by policy/payment issues if explicit)
    const priority = input.priority || SupportPriority.NORMAL;
    const slaConfig = await this.getSlaConfigForPriority(priority);
    const now = new Date();
    const firstResponseDueAt = calculateSlaDeadline(now, slaConfig.firstResponseTargetMinutes, slaConfig);
    const resolutionDueAt = calculateSlaDeadline(now, slaConfig.resolutionTargetMinutes, slaConfig);
    const caseNumber = generateCaseNumber();

    const created = await prisma.$transaction(async (tx) => {
      const c = await tx.supportCase.create({
        data: {
          caseNumber,
          customerId,
          cafeId: resolvedCafeId,
          orderId: resolvedOrderId,
          returnRequestId: resolvedReturnId,
          refundId: resolvedRefundId,
          inquiryId: resolvedInquiryId,
          referenceType: input.referenceType ? sanitizePlainText(input.referenceType).slice(0, 50) : null,
          referenceId: input.referenceId ? sanitizePlainText(input.referenceId).slice(0, 100) : null,
          category: input.category,
          subject,
          description,
          status: SupportCaseStatus.OPEN,
          priority,
          assignedOwnerId: resolvedOwnerId,
          firstResponseDueAt,
          resolutionDueAt,
        },
      });

      await tx.supportCaseMessage.create({
        data: {
          caseId: c.id,
          authorUserId: customerId,
          authorRole: 'CUSTOMER',
          authorName: customer.name,
          messageType: SupportMessageType.CUSTOMER_MESSAGE,
          visibilityScope: SupportMessageVisibility.PUBLIC,
          body: description,
          isEditable: false,
        },
      });

      await tx.supportCaseMessage.create({
        data: {
          caseId: c.id,
          authorUserId: null,
          authorRole: 'SYSTEM',
          authorName: 'System',
          messageType: SupportMessageType.SYSTEM_EVENT,
          visibilityScope: SupportMessageVisibility.PUBLIC,
          body: `Support case ${caseNumber} opened under category ${input.category.replace(/_/g, ' ')}.`,
          isEditable: false,
        },
      });

      await tx.supportCaseStatusHistory.create({
        data: {
          caseId: c.id,
          fromStatus: null,
          toStatus: SupportCaseStatus.OPEN,
          reason: 'Customer submitted support case',
          changedByUserId: customerId,
          changedByRole: 'CUSTOMER',
        },
      });

      return tx.supportCase.findUniqueOrThrow({
        where: { id: c.id },
        include: this.getCaseInclude(),
      });
    });

    await auditService.log({
      actorUserId: customerId,
      action: 'SUPPORT_CASE_CREATED',
      entityType: 'SupportCase',
      entityId: created.id,
      details: {
        caseNumber: created.caseNumber,
        category: created.category,
        priority: created.priority,
        cafeId: created.cafeId,
        orderId: created.orderId,
      },
    });

    // Notify customer & cafe owner (if cafe linked) & admins (for URGENT/HIGH) cleanly via deduplication
    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `support-created-customer-${created.id}`,
      userId: customer.id,
      email: customer.email,
      title: `Support Case ${created.caseNumber} Opened`,
      message: `We received your ${created.category.replace(/_/g, ' ').toLowerCase()} request: "${created.subject}".`,
      notificationType: 'SUPPORT_CASE',
      link: `/dashboard/support/${created.id}`,
      template: EmailTemplate.SUPPORT_CASE_CREATED,
      payload: {
        recipientName: customer.name,
        caseNumber: created.caseNumber,
        category: created.category.replace(/_/g, ' '),
        subject: created.subject,
        priority: created.priority,
        caseUrl: `${APP_BASE_URL}/dashboard/support/${created.id}`,
      },
    });

    if (resolvedOwnerId && resolvedOwnerId !== customerId) {
      const owner = await prisma.user.findUnique({
        where: { id: resolvedOwnerId },
        select: { id: true, name: true, email: true },
      });
      if (owner) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `support-created-owner-${created.id}`,
          userId: owner.id,
          email: owner.email,
          title: `New Support Case ${created.caseNumber}`,
          message: `A customer opened a ${created.category.replace(/_/g, ' ').toLowerCase()} case for your cafe.`,
          notificationType: 'SUPPORT_CASE',
          link: `/owner/support`,
          template: EmailTemplate.SUPPORT_CASE_CREATED,
          payload: {
            recipientName: owner.name,
            caseNumber: created.caseNumber,
            category: created.category.replace(/_/g, ' '),
            subject: created.subject,
            priority: created.priority,
            caseUrl: `${APP_BASE_URL}/owner/support?caseId=${created.id}`,
          },
        });
      }
    }

    return this.serializeCaseForViewer(created, 'CUSTOMER');
  }

  async listCustomerCases(
    customerId: string,
    query: { status?: string; category?: string; page?: number; limit?: number }
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const where: Prisma.SupportCaseWhereInput = {
      customerId,
      deletedAt: null,
      ...(query.status ? { status: query.status as SupportCaseStatus } : {}),
      ...(query.category ? { category: query.category as SupportCategory } : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.supportCase.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          cafe: { select: { id: true, name: true, slug: true, city: true } },
          order: { select: { id: true, orderNumber: true, totalAmount: true, status: true, paymentStatus: true, fulfillmentStatus: true, fulfillmentMethod: true, paymentMethod: true, totalRefundedAmount: true, createdAt: true } },
          returnRequest: { select: { id: true, returnNumber: true, status: true, reason: true, createdAt: true } },
          refund: { select: { id: true, refundNumber: true, status: true, refundType: true, amount: true, createdAt: true } },
          resolution: true,
          _count: { select: { messages: true, attachments: true } },
        },
      }),
      prisma.supportCase.count({ where }),
    ]);

    return {
      cases: rows.map((r) => this.serializeCaseForViewer(r, 'CUSTOMER')),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getCustomerCaseById(customerId: string, caseId: string) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: this.getCaseInclude(),
    });
    if (!c) throw { status: 404, message: 'Support case not found' };
    if (c.customerId !== customerId) {
      throw { status: 403, message: 'You do not have permission to view this support case' };
    }
    return this.serializeCaseForViewer(c, 'CUSTOMER');
  }

  async addCustomerMessage(customerId: string, caseId: string, rawBody: string) {
    const body = sanitizePlainText(rawBody).trim();
    if (body.length < 2 || body.length > 5000) {
      throw { status: 400, message: 'Message must be between 2 and 5000 characters' };
    }

    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { customer: { select: { id: true, name: true } }, cafe: { select: { ownerId: true, name: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };
    if (c.customerId !== customerId) {
      throw { status: 403, message: 'You do not have permission to post to this support case' };
    }
    if (c.status === SupportCaseStatus.CLOSED || c.status === SupportCaseStatus.CANCELLED) {
      throw { status: 400, message: 'Cannot post messages to a closed or cancelled case.' };
    }

    // Burst rate guard: max 15 messages per 5 minutes by customer on same case
    const recentCount = await prisma.supportCaseMessage.count({
      where: {
        caseId,
        authorUserId: customerId,
        createdAt: { gt: new Date(Date.now() - 5 * 60_000) },
      },
    });
    if (recentCount >= 15) {
      throw { status: 429, message: 'Too many messages sent recently. Please wait before posting again.' };
    }

    const nextStatus =
      c.status === SupportCaseStatus.WAITING_FOR_CUSTOMER
        ? SupportCaseStatus.IN_PROGRESS
        : c.status;

    const msg = await prisma.$transaction(async (tx) => {
      const created = await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorUserId: customerId,
          authorRole: 'CUSTOMER',
          authorName: c.customer.name,
          messageType: SupportMessageType.CUSTOMER_MESSAGE,
          visibilityScope: SupportMessageVisibility.PUBLIC,
          body,
          isEditable: false,
        },
        include: { attachments: true },
      });

      if (nextStatus !== c.status) {
        await tx.supportCase.update({
          where: { id: caseId },
          data: { status: nextStatus },
        });
        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: nextStatus,
            reason: 'Customer submitted additional information',
            changedByUserId: customerId,
            changedByRole: 'CUSTOMER',
          },
        });
      } else {
        await tx.supportCase.update({
          where: { id: caseId },
          data: { updatedAt: new Date() },
        });
      }

      return created;
    });

    await auditService.log({
      actorUserId: customerId,
      action: 'SUPPORT_MESSAGE_ADDED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { messageId: msg.id, authorRole: 'CUSTOMER', visibilityScope: 'PUBLIC' },
    });

    // Notify assigned admin or owner
    const notifyTargets = [c.assignedAdminId, c.assignedOwnerId || c.cafe?.ownerId].filter(
      (id): id is string => Boolean(id && id !== customerId)
    );
    for (const targetId of Array.from(new Set(notifyTargets))) {
      const targetUser = await prisma.user.findUnique({
        where: { id: targetId },
        select: { id: true, name: true, email: true, role: true },
      });
      if (targetUser) {
        const portalPath = targetUser.role === 'ADMIN' ? `/admin/support?caseId=${c.id}` : `/owner/support?caseId=${c.id}`;
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `support-msg-${msg.id}-${targetUser.id}`,
          userId: targetUser.id,
          email: targetUser.email,
          title: `Customer Reply on ${c.caseNumber}`,
          message: `Customer posted an update on support case ${c.caseNumber}.`,
          notificationType: 'SUPPORT_CASE',
          link: portalPath,
          template: EmailTemplate.SUPPORT_CASE_MESSAGE_RECEIVED,
          payload: {
            recipientName: targetUser.name,
            caseNumber: c.caseNumber,
            senderLabel: 'Customer',
            subject: c.subject,
            caseUrl: `${APP_BASE_URL}${portalPath}`,
          },
        });
      }
    }

    return msg;
  }

  async customerTransitionCase(
    customerId: string,
    caseId: string,
    action: 'REOPEN' | 'CLOSE' | 'CANCEL',
    rawReason?: string
  ) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };
    if (c.customerId !== customerId) {
      throw { status: 403, message: 'You do not have permission to update this case' };
    }

    const reason = rawReason ? sanitizePlainText(rawReason).trim() : undefined;
    let toStatus: SupportCaseStatus;
    const now = new Date();
    const updateData: Prisma.SupportCaseUpdateInput = {};

    if (action === 'REOPEN') {
      if (c.status !== SupportCaseStatus.RESOLVED) {
        throw { status: 400, message: 'Only resolved cases can be reopened by the customer.' };
      }
      if (
        c.resolvedAt &&
        now.getTime() - c.resolvedAt.getTime() > CUSTOMER_REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000
      ) {
        throw {
          status: 400,
          message: `The ${CUSTOMER_REOPEN_WINDOW_DAYS}-day reopen window has expired. Please open a new support case.`,
        };
      }
      toStatus = SupportCaseStatus.REOPENED;
      updateData.status = toStatus;
      updateData.reopenedAt = now;
      updateData.reopenCount = { increment: 1 };
    } else if (action === 'CLOSE') {
      if (c.status !== SupportCaseStatus.RESOLVED) {
        throw { status: 400, message: 'Only resolved cases can be marked closed.' };
      }
      toStatus = SupportCaseStatus.CLOSED;
      updateData.status = toStatus;
      updateData.closedAt = now;
    } else {
      if (c.status !== SupportCaseStatus.OPEN && c.status !== SupportCaseStatus.REOPENED) {
        throw { status: 400, message: 'Only open cases before investigation can be cancelled.' };
      }
      toStatus = SupportCaseStatus.CANCELLED;
      updateData.status = toStatus;
      updateData.cancelledAt = now;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportCase.update({ where: { id: caseId }, data: updateData });
      await tx.supportCaseStatusHistory.create({
        data: {
          caseId,
          fromStatus: c.status,
          toStatus,
          reason: reason || `Customer ${action.toLowerCase()}ed the case`,
          changedByUserId: customerId,
          changedByRole: 'CUSTOMER',
        },
      });
      await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorRole: 'SYSTEM',
          authorName: 'System',
          messageType: SupportMessageType.SYSTEM_EVENT,
          visibilityScope: SupportMessageVisibility.PUBLIC,
          body: `Case status changed from ${c.status.replace(/_/g, ' ')} to ${toStatus.replace(/_/g, ' ')}${reason ? `: ${reason}` : ''}.`,
          isEditable: false,
        },
      });
      return tx.supportCase.findUniqueOrThrow({ where: { id: caseId }, include: this.getCaseInclude() });
    });

    await auditService.log({
      actorUserId: customerId,
      action: `SUPPORT_CASE_${action}ED`,
      entityType: 'SupportCase',
      entityId: caseId,
      details: { fromStatus: c.status, toStatus, reason },
    });

    if (action === 'REOPEN' && (c.assignedAdminId || c.assignedOwnerId)) {
      const targetId = c.assignedAdminId || c.assignedOwnerId!;
      const staff = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, name: true, email: true, role: true } });
      if (staff) {
        const portal = staff.role === 'ADMIN' ? `/admin/support?caseId=${c.id}` : `/owner/support?caseId=${c.id}`;
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `support-reopened-${c.id}-${updated.reopenCount}-${staff.id}`,
          userId: staff.id,
          email: staff.email,
          title: `Support Case ${c.caseNumber} Reopened`,
          message: `Customer reopened case ${c.caseNumber}.`,
          notificationType: 'SUPPORT_CASE',
          link: portal,
          template: EmailTemplate.SUPPORT_CASE_REOPENED,
          payload: {
            recipientName: staff.name,
            caseNumber: c.caseNumber,
            subject: c.subject,
            caseUrl: `${APP_BASE_URL}${portal}`,
          },
        });
      }
    }

    return this.serializeCaseForViewer(updated, 'CUSTOMER');
  }

  // =========================================================================
  // OWNER WORKSPACE (STRICT CAFE OWNERSHIP SCOPING, NO ADMIN-ONLY NOTES)
  // =========================================================================

  private async verifyOwnerCaseAccess(ownerUserId: string, caseId: string) {
    const user = await prisma.user.findUnique({
      where: { id: ownerUserId },
      select: { id: true, name: true, role: true },
    });
    if (!user || (user.role !== 'OWNER' && user.role !== 'ADMIN')) {
      throw { status: 403, message: 'Owner privileges required' };
    }

    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: this.getCaseInclude(),
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    const ownsCafe = Boolean(c.cafe && c.cafe.ownerId === ownerUserId);
    const isAssignedOwner = c.assignedOwnerId === ownerUserId;
    if (user.role !== 'ADMIN' && !ownsCafe && !isAssignedOwner) {
      throw { status: 403, message: 'Access denied: case does not belong to your cafe' };
    }
    return { supportCase: c, user };
  }

  async listOwnerCases(
    ownerUserId: string,
    query: {
      cafeId?: string;
      status?: string;
      category?: string;
      priority?: string;
      search?: string;
      dateFrom?: string;
      dateTo?: string;
      page?: number;
      limit?: number;
    }
  ) {
    const ownedCafes = await prisma.cafe.findMany({
      where: { ownerId: ownerUserId },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });
    const ownedIds = ownedCafes.map((c) => c.id);

    if (query.cafeId && !ownedIds.includes(query.cafeId)) {
      throw { status: 403, message: 'Cafe not owned by your account' };
    }

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const where: Prisma.SupportCaseWhereInput = {
      deletedAt: null,
      OR: [
        ...(ownedIds.length > 0 ? [{ cafeId: query.cafeId ? query.cafeId : { in: ownedIds } }] : []),
        { assignedOwnerId: ownerUserId },
      ],
      ...(query.status ? { status: query.status as SupportCaseStatus } : {}),
      ...(query.category ? { category: query.category as SupportCategory } : {}),
      ...(query.priority ? { priority: query.priority as SupportPriority } : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            createdAt: {
              ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            AND: [
              {
                OR: [
                  { caseNumber: { contains: query.search, mode: 'insensitive' } },
                  { subject: { contains: query.search, mode: 'insensitive' } },
                  { order: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
                  { customer: { name: { contains: query.search, mode: 'insensitive' } } },
                ],
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      prisma.supportCase.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: this.getCaseInclude(),
      }),
      prisma.supportCase.count({ where }),
    ]);

    return {
      cafes: ownedCafes,
      cases: rows.map((r) => this.serializeCaseForViewer(r, 'OWNER')),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async getOwnerCaseById(ownerUserId: string, caseId: string) {
    const { supportCase } = await this.verifyOwnerCaseAccess(ownerUserId, caseId);
    return this.serializeCaseForViewer(supportCase, 'OWNER');
  }

  async addOwnerMessage(
    ownerUserId: string,
    caseId: string,
    rawBody: string,
    isInternalNote = false
  ) {
    const body = sanitizePlainText(rawBody).trim();
    if (body.length < 2 || body.length > 5000) {
      throw { status: 400, message: 'Message must be between 2 and 5000 characters' };
    }
    const { supportCase: c, user } = await this.verifyOwnerCaseAccess(ownerUserId, caseId);
    if (c.status === SupportCaseStatus.CLOSED || c.status === SupportCaseStatus.CANCELLED) {
      throw { status: 400, message: 'Cannot add messages to closed or cancelled cases' };
    }

    const visibilityScope = isInternalNote
      ? SupportMessageVisibility.OWNER_AND_ADMIN
      : SupportMessageVisibility.PUBLIC;
    const messageType = isInternalNote
      ? SupportMessageType.INTERNAL_NOTE
      : SupportMessageType.CAFE_OWNER_MESSAGE;

    const now = new Date();
    const shouldSetFirstResponse = !isInternalNote && !c.firstResponseAt;

    const msg = await prisma.$transaction(async (tx) => {
      const created = await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorUserId: ownerUserId,
          authorRole: 'OWNER',
          authorName: `${user.name} (Cafe Team)`,
          messageType,
          visibilityScope,
          body,
          isEditable: false,
        },
        include: { attachments: true },
      });

      const nextStatus =
        !isInternalNote &&
        (c.status === SupportCaseStatus.OPEN ||
          c.status === SupportCaseStatus.ASSIGNED ||
          c.status === SupportCaseStatus.WAITING_FOR_CAFE ||
          c.status === SupportCaseStatus.REOPENED)
          ? SupportCaseStatus.WAITING_FOR_CUSTOMER
          : c.status;

      await tx.supportCase.update({
        where: { id: caseId },
        data: {
          ...(shouldSetFirstResponse ? { firstResponseAt: now } : {}),
          ...(nextStatus !== c.status ? { status: nextStatus } : { updatedAt: now }),
        },
      });

      if (nextStatus !== c.status) {
        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: nextStatus,
            reason: 'Cafe owner responded to customer',
            changedByUserId: ownerUserId,
            changedByRole: 'OWNER',
          },
        });
      }

      return created;
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: isInternalNote ? 'SUPPORT_OWNER_INTERNAL_NOTE_ADDED' : 'SUPPORT_OWNER_REPLY_ADDED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { messageId: msg.id, visibilityScope },
    });

    if (!isInternalNote && c.customer) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `support-owner-reply-${msg.id}`,
        userId: c.customer.id,
        email: c.customer.email,
        title: `Update on Support Case ${c.caseNumber}`,
        message: `${c.cafe?.name || 'Cafe team'} replied to your support case ${c.caseNumber}.`,
        notificationType: 'SUPPORT_CASE',
        link: `/dashboard/support/${c.id}`,
        template: EmailTemplate.SUPPORT_CASE_MESSAGE_RECEIVED,
        payload: {
          recipientName: c.customer.name,
          caseNumber: c.caseNumber,
          senderLabel: c.cafe?.name || 'Cafe Team',
          subject: c.subject,
          caseUrl: `${APP_BASE_URL}/dashboard/support/${c.id}`,
        },
      });
    }

    return msg;
  }

  async ownerUpdateCaseStatus(
    ownerUserId: string,
    caseId: string,
    toStatus: SupportCaseStatus,
    rawReason?: string
  ) {
    const { supportCase: c } = await this.verifyOwnerCaseAccess(ownerUserId, caseId);

    const OWNER_PERMITTED_TARGETS: SupportCaseStatus[] = [
      SupportCaseStatus.IN_PROGRESS,
      SupportCaseStatus.WAITING_FOR_CUSTOMER,
      SupportCaseStatus.ESCALATED,
    ];
    if (!OWNER_PERMITTED_TARGETS.includes(toStatus)) {
      throw {
        status: 403,
        message: 'Cafe owners can only move cases to In Progress, Waiting for Customer, or Escalate to Admin.',
      };
    }

    const allowedNext = VALID_SUPPORT_TRANSITIONS[c.status] || [];
    if (!allowedNext.includes(toStatus)) {
      throw { status: 400, message: `Invalid status transition from ${c.status} to ${toStatus}` };
    }

    const reason = rawReason ? sanitizePlainText(rawReason).trim() : undefined;
    if (toStatus === SupportCaseStatus.ESCALATED && (!reason || reason.length < 5)) {
      throw { status: 400, message: 'Please provide an escalation reason (minimum 5 characters).' };
    }

    const now = new Date();
    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportCase.update({
        where: { id: caseId },
        data: {
          status: toStatus,
          ...(toStatus === SupportCaseStatus.ESCALATED
            ? { escalatedAt: now, escalationReason: reason }
            : {}),
        },
      });
      await tx.supportCaseStatusHistory.create({
        data: {
          caseId,
          fromStatus: c.status,
          toStatus,
          reason: reason || `Cafe owner updated status to ${toStatus}`,
          changedByUserId: ownerUserId,
          changedByRole: 'OWNER',
        },
      });
      await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorRole: 'SYSTEM',
          authorName: 'System',
          messageType: SupportMessageType.SYSTEM_EVENT,
          visibilityScope: SupportMessageVisibility.PUBLIC,
          body:
            toStatus === SupportCaseStatus.ESCALATED
              ? 'Case escalated to platform support administration for review.'
              : `Case status updated to ${toStatus.replace(/_/g, ' ')}.`,
          isEditable: false,
        },
      });
      return tx.supportCase.findUniqueOrThrow({ where: { id: caseId }, include: this.getCaseInclude() });
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action:
        toStatus === SupportCaseStatus.ESCALATED
          ? 'SUPPORT_CASE_ESCALATED_BY_OWNER'
          : 'SUPPORT_CASE_STATUS_UPDATED_BY_OWNER',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { fromStatus: c.status, toStatus, reason },
    });

    if (toStatus === SupportCaseStatus.ESCALATED) {
      await this.notifyAdminsEscalation(updated);
    }

    return this.serializeCaseForViewer(updated, 'OWNER');
  }

  // =========================================================================
  // ADMIN SUPPORT & DISPUTE RESOLUTION WORKSPACE
  // =========================================================================

  async listAdminCases(query: {
    search?: string;
    status?: string;
    category?: string;
    priority?: string;
    assignedAdminId?: string;
    cafeId?: string;
    overdueOnly?: boolean;
    dateFrom?: string;
    dateTo?: string;
    page?: number;
    limit?: number;
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 20));
    const now = new Date();

    const where: Prisma.SupportCaseWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status as SupportCaseStatus } : {}),
      ...(query.category ? { category: query.category as SupportCategory } : {}),
      ...(query.priority ? { priority: query.priority as SupportPriority } : {}),
      ...(query.assignedAdminId === 'UNASSIGNED'
        ? { assignedAdminId: null }
        : query.assignedAdminId
        ? { assignedAdminId: query.assignedAdminId }
        : {}),
      ...(query.cafeId ? { cafeId: query.cafeId } : {}),
      ...(query.overdueOnly
        ? {
            status: { in: Array.from(ACTIVE_SLA_STATUSES) },
            OR: [
              { firstResponseAt: null, firstResponseDueAt: { lt: now } },
              { resolvedAt: null, resolutionDueAt: { lt: now } },
            ],
          }
        : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            createdAt: {
              ...(query.dateFrom ? { gte: new Date(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: new Date(query.dateTo) } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { caseNumber: { contains: query.search, mode: 'insensitive' } },
              { subject: { contains: query.search, mode: 'insensitive' } },
              { customer: { name: { contains: query.search, mode: 'insensitive' } } },
              { customer: { email: { contains: query.search, mode: 'insensitive' } } },
              { cafe: { name: { contains: query.search, mode: 'insensitive' } } },
              { order: { orderNumber: { contains: query.search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [rows, total, admins, cafes] = await Promise.all([
      prisma.supportCase.findMany({
        where,
        orderBy: [{ priority: 'desc' }, { updatedAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
        include: this.getCaseInclude(),
      }),
      prisma.supportCase.count({ where }),
      prisma.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { id: true, name: true, email: true },
        orderBy: { name: 'asc' },
      }),
      prisma.cafe.findMany({
        where: { status: 'PUBLISHED' },
        select: { id: true, name: true, city: true, ownerId: true },
        orderBy: { name: 'asc' },
        take: 150,
      }),
    ]);

    return {
      cases: rows.map((r) => this.serializeCaseForViewer(r, 'ADMIN')),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      staffAdmins: admins,
      cafes,
    };
  }

  async getAdminCaseById(caseId: string) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: this.getCaseInclude(),
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    // Also include rich order/payment/return snapshot for investigation
    let orderInvestigationSnapshot: any = null;
    if (c.orderId) {
      const ord = await prisma.cafeOrder.findUnique({
        where: { id: c.orderId },
        include: {
          items: { select: { id: true, productName: true, variantName: true, quantity: true, unitPrice: true, lineTotal: true } },
          payments: { select: { id: true, amount: true, status: true, paymentMethod: true, providerReference: true, confirmedAt: true, createdAt: true } },
          trackingEvents: { orderBy: { createdAt: 'desc' }, take: 10 },
          returnRequests: { select: { id: true, returnNumber: true, status: true, reason: true, createdAt: true } },
          refunds: { select: { id: true, refundNumber: true, status: true, refundType: true, amount: true, createdAt: true } },
        },
      });
      if (ord) {
        orderInvestigationSnapshot = {
          id: ord.id,
          orderNumber: ord.orderNumber,
          status: ord.status,
          fulfillmentStatus: ord.fulfillmentStatus,
          fulfillmentMethod: ord.fulfillmentMethod,
          paymentStatus: ord.paymentStatus,
          paymentMethod: ord.paymentMethod,
          subtotal: Number(ord.subtotal),
          deliveryFee: Number(ord.deliveryFee),
          shippingFee: Number(ord.shippingFee),
          discountAmount: Number(ord.discountAmount),
          totalAmount: Number(ord.totalAmount),
          totalRefundedAmount: Number(ord.totalRefundedAmount),
          deliveryZoneName: ord.deliveryZoneName,
          pickupSlotStart: ord.pickupSlotStart,
          pickupVerifiedAt: ord.pickupVerifiedAt,
          items: ord.items.map((i) => ({ ...i, unitPrice: Number(i.unitPrice), lineTotal: Number(i.lineTotal) })),
          payments: ord.payments.map((p) => ({ ...p, amount: Number(p.amount) })),
          trackingEvents: ord.trackingEvents,
          returnRequests: ord.returnRequests,
          refunds: ord.refunds.map((rf) => ({ ...rf, amount: Number(rf.amount) })),
        };
      }
    }

    const serialized = this.serializeCaseForViewer(c, 'ADMIN');
    return { ...serialized, orderInvestigationSnapshot };
  }

  /**
   * Real-time support operations KPIs & SLA analytics.
   * Excludes CANCELLED and soft-deleted cases from resolution metrics. Never fabricates data.
   */
  async getSupportAnalytics(cafeId?: string) {
    const now = new Date();
    const last7Days = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const baseWhere: Prisma.SupportCaseWhereInput = {
      deletedAt: null,
      ...(cafeId ? { cafeId } : {}),
    };

    const allCases = await prisma.supportCase.findMany({
      where: baseWhere,
      select: {
        id: true,
        status: true,
        priority: true,
        category: true,
        assignedAdminId: true,
        firstResponseAt: true,
        firstResponseDueAt: true,
        resolvedAt: true,
        resolutionDueAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    const openStatuses = new Set<SupportCaseStatus>([
      SupportCaseStatus.OPEN,
      SupportCaseStatus.ASSIGNED,
      SupportCaseStatus.IN_PROGRESS,
      SupportCaseStatus.WAITING_FOR_CUSTOMER,
      SupportCaseStatus.WAITING_FOR_CAFE,
      SupportCaseStatus.ESCALATED,
      SupportCaseStatus.REOPENED,
    ]);

    const openCount = allCases.filter((c) => openStatuses.has(c.status)).length;
    const unassignedCount = allCases.filter((c) => openStatuses.has(c.status) && !c.assignedAdminId).length;
    const urgentCount = allCases.filter((c) => openStatuses.has(c.status) && c.priority === SupportPriority.URGENT).length;
    const awaitingCustomerCount = allCases.filter((c) => c.status === SupportCaseStatus.WAITING_FOR_CUSTOMER).length;
    const awaitingCafeCount = allCases.filter((c) => c.status === SupportCaseStatus.WAITING_FOR_CAFE).length;
    const escalatedCount = allCases.filter((c) => c.status === SupportCaseStatus.ESCALATED).length;
    const recentlyResolvedCount = allCases.filter(
      (c) =>
        (c.status === SupportCaseStatus.RESOLVED || c.status === SupportCaseStatus.CLOSED) &&
        c.resolvedAt &&
        c.resolvedAt >= last7Days
    ).length;

    const overdueCasesCount = allCases.filter((c) => computeCaseSlaFlags(c).isSlaOverdue).length;

    // Exclude CANCELLED cases from response and resolution time calculations
    const nonCancelled = allCases.filter((c) => c.status !== SupportCaseStatus.CANCELLED);
    const withFirstResponse = nonCancelled.filter((c) => c.firstResponseAt);
    const withResolved = nonCancelled.filter((c) => c.resolvedAt);

    const avgFirstResponseMinutes =
      withFirstResponse.length > 0
        ? Math.round(
            withFirstResponse.reduce(
              (acc, c) => acc + Math.max(0, (c.firstResponseAt!.getTime() - c.createdAt.getTime()) / 60_000),
              0
            ) / withFirstResponse.length
          )
        : null;

    const avgResolutionMinutes =
      withResolved.length > 0
        ? Math.round(
            withResolved.reduce(
              (acc, c) => acc + Math.max(0, (c.resolvedAt!.getTime() - c.createdAt.getTime()) / 60_000),
              0
            ) / withResolved.length
          )
        : null;

    const byCategory: Record<string, number> = {};
    for (const c of nonCancelled) {
      byCategory[c.category] = (byCategory[c.category] || 0) + 1;
    }

    return {
      totalCases: allCases.length,
      openCount,
      unassignedCount,
      urgentCount,
      awaitingCustomerCount,
      awaitingCafeCount,
      escalatedCount,
      recentlyResolvedCount,
      overdueCasesCount,
      avgFirstResponseMinutes,
      avgResolutionMinutes,
      resolvedSampleCount: withResolved.length,
      firstResponseSampleCount: withFirstResponse.length,
      byCategory,
    };
  }

  async assignAdminCase(
    adminUserId: string,
    caseId: string,
    input: {
      assignedAdminId?: string | null;
      assignedOwnerId?: string | null;
      notes?: string;
    }
  ) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { cafe: { select: { ownerId: true, name: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    if (input.assignedAdminId) {
      const targetAdmin = await prisma.user.findUnique({
        where: { id: input.assignedAdminId },
        select: { id: true, role: true, name: true, email: true },
      });
      if (!targetAdmin || targetAdmin.role !== 'ADMIN') {
        throw { status: 400, message: 'Assigned administrator must be an active ADMIN user.' };
      }
    }

    if (input.assignedOwnerId) {
      const targetOwner = await prisma.user.findUnique({
        where: { id: input.assignedOwnerId },
        select: { id: true, role: true },
      });
      if (!targetOwner || (targetOwner.role !== 'OWNER' && targetOwner.role !== 'ADMIN')) {
        throw { status: 400, message: 'Assigned owner must have OWNER or ADMIN role.' };
      }
    }

    const notes = input.notes ? sanitizePlainText(input.notes).trim() : undefined;
    const nextStatus =
      c.status === SupportCaseStatus.OPEN && input.assignedAdminId
        ? SupportCaseStatus.ASSIGNED
        : c.status;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportCase.update({
        where: { id: caseId },
        data: {
          ...(input.assignedAdminId !== undefined ? { assignedAdminId: input.assignedAdminId || null } : {}),
          ...(input.assignedOwnerId !== undefined ? { assignedOwnerId: input.assignedOwnerId || null } : {}),
          ...(nextStatus !== c.status ? { status: nextStatus } : {}),
        },
      });

      if (input.assignedAdminId !== undefined) {
        await tx.supportCaseAssignment.create({
          data: {
            caseId,
            assigneeType: 'ADMIN',
            assignedToUserId: input.assignedAdminId || null,
            assignedByUserId: adminUserId,
            notes: notes || null,
          },
        });
      }

      if (input.assignedOwnerId !== undefined) {
        await tx.supportCaseAssignment.create({
          data: {
            caseId,
            assigneeType: 'OWNER',
            assignedToUserId: input.assignedOwnerId || null,
            assignedByUserId: adminUserId,
            notes: notes || null,
          },
        });
      }

      if (nextStatus !== c.status) {
        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: nextStatus,
            reason: notes || 'Assigned to support administrator',
            changedByUserId: adminUserId,
            changedByRole: 'ADMIN',
          },
        });
      }

      await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorRole: 'SYSTEM',
          authorName: 'System',
          messageType: SupportMessageType.SYSTEM_EVENT,
          visibilityScope: SupportMessageVisibility.OWNER_AND_ADMIN,
          body: `Case assignment updated by support operations${notes ? ` (${notes})` : ''}.`,
          isEditable: false,
        },
      });

      return tx.supportCase.findUniqueOrThrow({ where: { id: caseId }, include: this.getCaseInclude() });
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'SUPPORT_CASE_ASSIGNED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: input,
    });

    if (input.assignedAdminId) {
      const target = await prisma.user.findUnique({
        where: { id: input.assignedAdminId },
        select: { id: true, name: true, email: true },
      });
      if (target) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `support-assign-admin-${caseId}-${target.id}-${Date.now().toString().slice(0, -4)}`,
          userId: target.id,
          email: target.email,
          title: `Case ${updated.caseNumber} Assigned to You`,
          message: `You were assigned support case ${updated.caseNumber} (${updated.priority}).`,
          notificationType: 'SUPPORT_CASE',
          link: `/admin/support?caseId=${updated.id}`,
          template: EmailTemplate.SUPPORT_CASE_ASSIGNED,
          payload: {
            recipientName: target.name,
            caseNumber: updated.caseNumber,
            category: updated.category.replace(/_/g, ' '),
            subject: updated.subject,
            priority: updated.priority,
            caseUrl: `${APP_BASE_URL}/admin/support?caseId=${updated.id}`,
          },
        });
      }
    }

    return this.serializeCaseForViewer(updated, 'ADMIN');
  }

  async addAdminMessage(
    adminUserId: string,
    caseId: string,
    rawBody: string,
    mode: 'PUBLIC_REPLY' | 'INTERNAL_OWNER_ADMIN' | 'INTERNAL_ADMIN_ONLY'
  ) {
    const body = sanitizePlainText(rawBody).trim();
    if (body.length < 2 || body.length > 5000) {
      throw { status: 400, message: 'Message must be between 2 and 5000 characters' };
    }

    const admin = await prisma.user.findUnique({
      where: { id: adminUserId },
      select: { id: true, name: true, role: true },
    });
    if (!admin || admin.role !== 'ADMIN') {
      throw { status: 403, message: 'Administrator role required' };
    }

    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    const isPublic = mode === 'PUBLIC_REPLY';
    const messageType = isPublic ? SupportMessageType.SUPPORT_MESSAGE : SupportMessageType.INTERNAL_NOTE;
    const visibilityScope =
      mode === 'PUBLIC_REPLY'
        ? SupportMessageVisibility.PUBLIC
        : mode === 'INTERNAL_OWNER_ADMIN'
        ? SupportMessageVisibility.OWNER_AND_ADMIN
        : SupportMessageVisibility.ADMIN_ONLY;

    const now = new Date();
    const shouldSetFirstResponse = isPublic && !c.firstResponseAt;

    const msg = await prisma.$transaction(async (tx) => {
      const created = await tx.supportCaseMessage.create({
        data: {
          caseId,
          authorUserId: adminUserId,
          authorRole: 'ADMIN',
          authorName: `${admin.name} (Support Team)`,
          messageType,
          visibilityScope,
          body,
          isEditable: false,
        },
        include: { attachments: true },
      });

      const nextStatus =
        isPublic &&
        (c.status === SupportCaseStatus.OPEN ||
          c.status === SupportCaseStatus.ASSIGNED ||
          c.status === SupportCaseStatus.IN_PROGRESS ||
          c.status === SupportCaseStatus.REOPENED)
          ? SupportCaseStatus.WAITING_FOR_CUSTOMER
          : c.status;

      await tx.supportCase.update({
        where: { id: caseId },
        data: {
          ...(shouldSetFirstResponse ? { firstResponseAt: now } : {}),
          ...(nextStatus !== c.status ? { status: nextStatus } : { updatedAt: now }),
        },
      });

      if (nextStatus !== c.status) {
        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: nextStatus,
            reason: 'Support administrator sent public reply',
            changedByUserId: adminUserId,
            changedByRole: 'ADMIN',
          },
        });
      }

      return created;
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: isPublic ? 'SUPPORT_ADMIN_REPLY_ADDED' : 'SUPPORT_INTERNAL_NOTE_ADDED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { messageId: msg.id, visibilityScope },
    });

    if (isPublic && c.customer) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `support-admin-reply-${msg.id}`,
        userId: c.customer.id,
        email: c.customer.email,
        title: `Support Team Replied to ${c.caseNumber}`,
        message: `CafeFinder Support responded to your case "${c.subject}".`,
        notificationType: 'SUPPORT_CASE',
        link: `/dashboard/support/${c.id}`,
        template: EmailTemplate.SUPPORT_CASE_MESSAGE_RECEIVED,
        payload: {
          recipientName: c.customer.name,
          caseNumber: c.caseNumber,
          senderLabel: 'CafeFinder Support',
          subject: c.subject,
          caseUrl: `${APP_BASE_URL}/dashboard/support/${c.id}`,
        },
      });
    }

    return msg;
  }

  async adminUpdateCase(
    adminUserId: string,
    caseId: string,
    input: {
      status?: SupportCaseStatus;
      priority?: SupportPriority;
      cafeId?: string | null;
      orderId?: string | null;
      returnRequestId?: string | null;
      refundId?: string | null;
      escalationReason?: string;
      statusReason?: string;
    }
  ) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    if (input.status && input.status !== c.status) {
      const allowed = VALID_SUPPORT_TRANSITIONS[c.status] || [];
      if (!allowed.includes(input.status)) {
        throw { status: 400, message: `Invalid status transition from ${c.status} to ${input.status}` };
      }
    }

    const now = new Date();
    const updateData: Prisma.SupportCaseUpdateInput = {};
    let recalculateSla = false;

    if (input.priority && input.priority !== c.priority) {
      updateData.priority = input.priority;
      recalculateSla = true;
    }

    if (recalculateSla && input.priority) {
      const slaCfg = await this.getSlaConfigForPriority(input.priority);
      updateData.firstResponseDueAt = calculateSlaDeadline(c.createdAt, slaCfg.firstResponseTargetMinutes, slaCfg);
      updateData.resolutionDueAt = calculateSlaDeadline(c.createdAt, slaCfg.resolutionTargetMinutes, slaCfg);
    }

    if (input.cafeId !== undefined) {
      if (input.cafeId) {
        updateData.cafe = { connect: { id: input.cafeId } };
      } else {
        updateData.cafe = { disconnect: true };
      }
    }
    if (input.orderId !== undefined) {
      updateData.order = input.orderId ? { connect: { id: input.orderId } } : { disconnect: true };
    }
    if (input.returnRequestId !== undefined) {
      updateData.returnRequest = input.returnRequestId
        ? { connect: { id: input.returnRequestId } }
        : { disconnect: true };
    }
    if (input.refundId !== undefined) {
      updateData.refund = input.refundId ? { connect: { id: input.refundId } } : { disconnect: true };
    }

    const reasonClean = input.statusReason ? sanitizePlainText(input.statusReason).trim() : undefined;
    const escReasonClean = input.escalationReason ? sanitizePlainText(input.escalationReason).trim() : undefined;

    if (input.status && input.status !== c.status) {
      updateData.status = input.status;
      if (input.status === SupportCaseStatus.ESCALATED) {
        updateData.escalatedAt = now;
        if (escReasonClean) updateData.escalationReason = escReasonClean;
      } else if (input.status === SupportCaseStatus.RESOLVED) {
        updateData.resolvedAt = now;
      } else if (input.status === SupportCaseStatus.CLOSED) {
        updateData.closedAt = now;
      } else if (input.status === SupportCaseStatus.REOPENED) {
        updateData.reopenedAt = now;
        updateData.reopenCount = { increment: 1 };
      } else if (input.status === SupportCaseStatus.CANCELLED) {
        updateData.cancelledAt = now;
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportCase.update({ where: { id: caseId }, data: updateData });

      if (input.status && input.status !== c.status) {
        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: input.status,
            reason: reasonClean || escReasonClean || `Status updated by administrator to ${input.status}`,
            changedByUserId: adminUserId,
            changedByRole: 'ADMIN',
          },
        });

        await tx.supportCaseMessage.create({
          data: {
            caseId,
            authorRole: 'SYSTEM',
            authorName: 'System',
            messageType: SupportMessageType.SYSTEM_EVENT,
            visibilityScope: SupportMessageVisibility.PUBLIC,
            body: `Status updated from ${c.status.replace(/_/g, ' ')} to ${input.status.replace(/_/g, ' ')}.`,
            isEditable: false,
          },
        });
      }

      if (input.priority && input.priority !== c.priority) {
        await tx.supportCaseMessage.create({
          data: {
            caseId,
            authorRole: 'SYSTEM',
            authorName: 'System',
            messageType: SupportMessageType.SYSTEM_EVENT,
            visibilityScope: SupportMessageVisibility.OWNER_AND_ADMIN,
            body: `Priority updated from ${c.priority} to ${input.priority}.`,
            isEditable: false,
          },
        });
      }

      return tx.supportCase.findUniqueOrThrow({ where: { id: caseId }, include: this.getCaseInclude() });
    });

    await auditService.log({
      actorUserId: adminUserId,
      action:
        input.status === SupportCaseStatus.ESCALATED
          ? 'SUPPORT_CASE_ESCALATED'
          : 'SUPPORT_CASE_UPDATED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { ...input, previousStatus: c.status, previousPriority: c.priority },
    });

    if (input.status === SupportCaseStatus.ESCALATED) {
      await this.notifyAdminsEscalation(updated);
    }

    return this.serializeCaseForViewer(updated, 'ADMIN');
  }

  /**
   * Records structured dispute resolution without automatically triggering financial refunds.
   * Actual refunds must still be executed via Stage 45–46 `returnsRefundsService.initiateRefund`.
   */
  async recordResolution(
    adminUserId: string,
    caseId: string,
    input: {
      outcome: SupportResolutionOutcome;
      summary: string;
      investigationNotes?: string;
      customerVisibleNotes?: string;
      recommendedRefundAmount?: number | null;
      approvedRefundAmount?: number | null;
      linkedOrderId?: string | null;
      linkedReturnId?: string | null;
      linkedRefundId?: string | null;
      markResolved?: boolean;
    }
  ) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { customer: { select: { id: true, name: true, email: true } } },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    const summary = sanitizePlainText(input.summary).trim();
    if (summary.length < 5) {
      throw { status: 400, message: 'Resolution summary must be at least 5 characters.' };
    }

    const investigationNotes = input.investigationNotes
      ? sanitizePlainText(input.investigationNotes).trim()
      : null;
    const customerVisibleNotes = input.customerVisibleNotes
      ? sanitizePlainText(input.customerVisibleNotes).trim()
      : null;

    if (input.approvedRefundAmount !== undefined && input.approvedRefundAmount !== null) {
      if (Number(input.approvedRefundAmount) < 0) {
        throw { status: 400, message: 'Approved refund amount cannot be negative' };
      }
      const orderIdToCheck = input.linkedOrderId || c.orderId;
      if (orderIdToCheck) {
        const order = await prisma.cafeOrder.findUnique({
          where: { id: orderIdToCheck },
          select: { totalAmount: true },
        });
        if (order && Number(input.approvedRefundAmount) > Number(order.totalAmount)) {
          throw {
            status: 400,
            message: 'Approved refund amount cannot exceed the original order total.',
          };
        }
      }
    }

    const now = new Date();
    const shouldResolve = input.markResolved !== false && c.status !== SupportCaseStatus.CLOSED;

    if (shouldResolve && c.status !== SupportCaseStatus.RESOLVED) {
      const allowed = VALID_SUPPORT_TRANSITIONS[c.status] || [];
      if (!allowed.includes(SupportCaseStatus.RESOLVED)) {
        throw { status: 400, message: `Cannot transition case from ${c.status} to RESOLVED.` };
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.supportCaseResolution.upsert({
        where: { caseId },
        create: {
          caseId,
          outcome: input.outcome,
          summary,
          investigationNotes,
          customerVisibleNotes,
          recommendedRefundAmount:
            input.recommendedRefundAmount !== undefined && input.recommendedRefundAmount !== null
              ? new Prisma.Decimal(input.recommendedRefundAmount)
              : null,
          approvedRefundAmount:
            input.approvedRefundAmount !== undefined && input.approvedRefundAmount !== null
              ? new Prisma.Decimal(input.approvedRefundAmount)
              : null,
          linkedOrderId: input.linkedOrderId || c.orderId || null,
          linkedReturnId: input.linkedReturnId || c.returnRequestId || null,
          linkedRefundId: input.linkedRefundId || c.refundId || null,
          resolvedByUserId: adminUserId,
          resolvedAt: now,
        },
        update: {
          outcome: input.outcome,
          summary,
          investigationNotes,
          customerVisibleNotes,
          recommendedRefundAmount:
            input.recommendedRefundAmount !== undefined && input.recommendedRefundAmount !== null
              ? new Prisma.Decimal(input.recommendedRefundAmount)
              : null,
          approvedRefundAmount:
            input.approvedRefundAmount !== undefined && input.approvedRefundAmount !== null
              ? new Prisma.Decimal(input.approvedRefundAmount)
              : null,
          linkedOrderId: input.linkedOrderId ?? c.orderId ?? null,
          linkedReturnId: input.linkedReturnId ?? c.returnRequestId ?? null,
          linkedRefundId: input.linkedRefundId ?? c.refundId ?? null,
          resolvedByUserId: adminUserId,
          resolvedAt: now,
        },
      });

      const caseUpdate: Prisma.SupportCaseUpdateInput = {
        resolutionSummary: summary,
        ...(input.linkedOrderId ? { order: { connect: { id: input.linkedOrderId } } } : {}),
        ...(input.linkedReturnId ? { returnRequest: { connect: { id: input.linkedReturnId } } } : {}),
        ...(input.linkedRefundId ? { refund: { connect: { id: input.linkedRefundId } } } : {}),
      };

      if (shouldResolve && c.status !== SupportCaseStatus.RESOLVED) {
        caseUpdate.status = SupportCaseStatus.RESOLVED;
        caseUpdate.resolvedAt = now;
        if (!c.firstResponseAt) caseUpdate.firstResponseAt = now;

        await tx.supportCaseStatusHistory.create({
          data: {
            caseId,
            fromStatus: c.status,
            toStatus: SupportCaseStatus.RESOLVED,
            reason: `Resolution recorded: ${input.outcome.replace(/_/g, ' ')}`,
            changedByUserId: adminUserId,
            changedByRole: 'ADMIN',
          },
        });

        await tx.supportCaseMessage.create({
          data: {
            caseId,
            authorRole: 'SYSTEM',
            authorName: 'System',
            messageType: SupportMessageType.SYSTEM_EVENT,
            visibilityScope: SupportMessageVisibility.PUBLIC,
            body: `Case resolved with outcome ${input.outcome.replace(/_/g, ' ')}. ${summary}`,
            isEditable: false,
          },
        });
      }

      await tx.supportCase.update({
        where: { id: caseId },
        data: caseUpdate,
      });

      return tx.supportCase.findUniqueOrThrow({ where: { id: caseId }, include: this.getCaseInclude() });
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'SUPPORT_CASE_RESOLVED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: {
        outcome: input.outcome,
        approvedRefundAmount: input.approvedRefundAmount ?? null,
        linkedOrderId: input.linkedOrderId || c.orderId,
        linkedRefundId: input.linkedRefundId || c.refundId,
      },
    });

    if (shouldResolve && c.customer) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `support-resolved-${c.id}-${now.toISOString().slice(0, 16)}`,
        userId: c.customer.id,
        email: c.customer.email,
        title: `Support Case ${c.caseNumber} Resolved`,
        message: `Your support case "${c.subject}" was resolved: ${input.outcome.replace(/_/g, ' ')}.`,
        notificationType: 'SUPPORT_CASE',
        link: `/dashboard/support/${c.id}`,
        template: EmailTemplate.SUPPORT_CASE_RESOLVED,
        payload: {
          recipientName: c.customer.name,
          caseNumber: c.caseNumber,
          outcomeLabel: input.outcome.replace(/_/g, ' '),
          subject: c.subject,
          resolutionSummary: summary,
          caseUrl: `${APP_BASE_URL}/dashboard/support/${c.id}`,
        },
      });
    }

    return this.serializeCaseForViewer(updated, 'ADMIN');
  }

  /**
   * Soft delete protection against cases linked to financial/order/return/refund records.
   */
  async deleteSupportCase(adminUserId: string, caseId: string) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { resolution: true },
    });
    if (!c) throw { status: 404, message: 'Support case not found' };

    if (
      c.orderId ||
      c.returnRequestId ||
      c.refundId ||
      c.resolution?.linkedOrderId ||
      c.resolution?.linkedReturnId ||
      c.resolution?.linkedRefundId
    ) {
      throw {
        status: 409,
        message: 'Support cases linked to orders, returns, or refunds cannot be deleted for audit compliance.',
      };
    }

    await prisma.supportCase.update({
      where: { id: caseId },
      data: { deletedAt: new Date() },
    });

    await auditService.log({
      actorUserId: adminUserId,
      action: 'SUPPORT_CASE_SOFT_DELETED',
      entityType: 'SupportCase',
      entityId: caseId,
      details: { caseNumber: c.caseNumber },
    });

    return { deleted: true, caseId };
  }

  // =========================================================================
  // SECURE ATTACHMENTS & EVIDENCE LIFECYCLE
  // =========================================================================

  async uploadCaseAttachment(
    actorUserId: string,
    actorRole: 'USER' | 'OWNER' | 'ADMIN',
    caseId: string,
    file: Express.Multer.File,
    options?: { messageId?: string; visibilityScope?: SupportMessageVisibility }
  ) {
    const c = await prisma.supportCase.findFirst({
      where: { id: caseId, deletedAt: null },
      include: { cafe: { select: { ownerId: true } } },
    });
    if (!c) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw { status: 404, message: 'Support case not found' };
    }

    const isCustomer = c.customerId === actorUserId;
    const isCafeOwner = Boolean(c.cafe && c.cafe.ownerId === actorUserId) || c.assignedOwnerId === actorUserId;
    const isAdmin = actorRole === 'ADMIN';

    if (!isCustomer && !isCafeOwner && !isAdmin) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw { status: 403, message: 'You do not have permission to attach files to this support case' };
    }

    if (c.status === SupportCaseStatus.CLOSED || c.status === SupportCaseStatus.CANCELLED) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw { status: 400, message: 'Cannot upload attachments to a closed or cancelled case' };
    }

    // Verify magic bytes regardless of file extension/MIME
    const detectedMime = await verifyImageMagicBytes(file.path);
    if (!detectedMime) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw { status: 400, message: 'Unsupported or corrupted image file. Only genuine JPEG, PNG, and WebP images are permitted.' };
    }

    const existingCount = await prisma.supportCaseAttachment.count({ where: { caseId } });
    if (existingCount >= MAX_SUPPORT_ATTACHMENTS_PER_CASE) {
      await fs.promises.unlink(file.path).catch(() => undefined);
      throw {
        status: 400,
        message: `Maximum of ${MAX_SUPPORT_ATTACHMENTS_PER_CASE} attachments per support case exceeded`,
      };
    }

    // Restrict visibility scope by role (customers can only create PUBLIC attachments)
    let visibilityScope: SupportMessageVisibility = SupportMessageVisibility.PUBLIC;
    if (options?.visibilityScope && (isAdmin || isCafeOwner)) {
      if (options.visibilityScope === SupportMessageVisibility.ADMIN_ONLY && !isAdmin) {
        visibilityScope = SupportMessageVisibility.OWNER_AND_ADMIN;
      } else {
        visibilityScope = options.visibilityScope;
      }
    }

    const storageKey = path.basename(file.filename || file.path);
    const displayName = sanitizeDisplayFilename(file.originalname);

    const record = await prisma.supportCaseAttachment.create({
      data: {
        caseId,
        messageId: options?.messageId || null,
        uploadedByUserId: actorUserId,
        originalFilename: displayName,
        storageKey,
        mimeType: detectedMime,
        sizeBytes: file.size,
        visibilityScope,
      },
    });

    await auditService.log({
      actorUserId,
      action: 'SUPPORT_ATTACHMENT_UPLOADED',
      entityType: 'SupportCaseAttachment',
      entityId: record.id,
      details: { caseId, originalFilename: displayName, mimeType: detectedMime, sizeBytes: file.size, visibilityScope },
    });

    return this.serializeAttachment(record);
  }

  async getAuthorizedAttachmentForDownload(
    actorUserId: string,
    actorRole: 'USER' | 'OWNER' | 'ADMIN',
    attachmentId: string
  ) {
    const attachment = await prisma.supportCaseAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        supportCase: {
          include: { cafe: { select: { ownerId: true } } },
        },
        message: { select: { visibilityScope: true } },
      },
    });
    if (!attachment || attachment.supportCase.deletedAt) {
      throw { status: 404, message: 'Attachment not found' };
    }

    const c = attachment.supportCase;
    const isAdmin = actorRole === 'ADMIN';
    const isCafeOwner =
      (actorRole === 'OWNER' || actorRole === 'ADMIN') &&
      (c.cafe?.ownerId === actorUserId || c.assignedOwnerId === actorUserId);
    const isCustomer = c.customerId === actorUserId;

    if (!isAdmin && !isCafeOwner && !isCustomer) {
      throw { status: 403, message: 'You do not have permission to access this attachment' };
    }

    const effectiveScope = attachment.message?.visibilityScope || attachment.visibilityScope;
    if (!isAdmin) {
      if (effectiveScope === SupportMessageVisibility.ADMIN_ONLY) {
        throw { status: 403, message: 'Attachment restricted to support administrators' };
      }
      if (!isCafeOwner && effectiveScope === SupportMessageVisibility.OWNER_AND_ADMIN) {
        throw { status: 403, message: 'Attachment restricted to support staff and cafe team' };
      }
    }

    const filePath = resolveSafeStoragePath(SUPPORT_UPLOAD_DIR, attachment.storageKey);
    if (!fs.existsSync(filePath)) {
      throw { status: 404, message: 'Attachment file is missing on storage' };
    }

    return {
      filePath,
      mimeType: attachment.mimeType,
      originalFilename: attachment.originalFilename,
    };
  }

  async deleteAttachment(
    actorUserId: string,
    actorRole: 'USER' | 'OWNER' | 'ADMIN',
    attachmentId: string
  ) {
    const attachment = await prisma.supportCaseAttachment.findUnique({
      where: { id: attachmentId },
      include: {
        supportCase: { include: { cafe: { select: { ownerId: true } } } },
      },
    });
    if (!attachment) throw { status: 404, message: 'Attachment not found' };

    const isAdmin = actorRole === 'ADMIN';
    const isUploader = attachment.uploadedByUserId === actorUserId;
    if (!isAdmin && !isUploader) {
      throw { status: 403, message: 'Only the uploader or an administrator can remove this attachment' };
    }

    const filePath = resolveSafeStoragePath(SUPPORT_UPLOAD_DIR, attachment.storageKey);

    await prisma.supportCaseAttachment.delete({ where: { id: attachmentId } });
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath).catch(() => undefined);
    }

    await auditService.log({
      actorUserId,
      action: 'SUPPORT_ATTACHMENT_REMOVED',
      entityType: 'SupportCaseAttachment',
      entityId: attachmentId,
      details: { caseId: attachment.caseId, originalFilename: attachment.originalFilename },
    });

    return { removed: true, attachmentId };
  }

  // =========================================================================
  // NOTIFICATIONS & MAINTENANCE JOBS
  // =========================================================================

  private async notifyAdminsEscalation(supportCase: any) {
    try {
      const admins = await prisma.user.findMany({
        where: { role: 'ADMIN', status: 'ACTIVE' },
        select: { id: true, name: true, email: true },
        take: 10,
      });

      for (const admin of admins) {
        await fulfillmentNotificationService.notifyUserIdempotent({
          idempotencyKey: `support-escalated-${supportCase.id}-${admin.id}-${supportCase.escalatedAt ? new Date(supportCase.escalatedAt).toISOString().slice(0, 16) : 'now'}`,
          userId: admin.id,
          email: admin.email,
          title: `Escalated Case ${supportCase.caseNumber}`,
          message: `Support case ${supportCase.caseNumber} (${supportCase.priority}) requires administrative escalation review.`,
          notificationType: 'SUPPORT_CASE',
          link: `/admin/support?caseId=${supportCase.id}`,
          template: EmailTemplate.SUPPORT_CASE_ESCALATED,
          payload: {
            recipientName: admin.name,
            caseNumber: supportCase.caseNumber,
            priority: supportCase.priority,
            subject: supportCase.subject,
            caseUrl: `${APP_BASE_URL}/admin/support?caseId=${supportCase.id}`,
          },
        });
      }
    } catch (err: any) {
      logger.warn('[SupportService]: Failed to notify admins of escalation:', err?.message || err);
    }
  }

  /**
   * Maintenance job:
   * 1. Scans active cases for overdue first-response / resolution SLA thresholds and alerts admins idempotently.
   * 2. Cleans orphaned attachment files in `SUPPORT_UPLOAD_DIR` not referenced in `support_case_attachments` older than 24h.
   */
  async runMaintenanceJobs() {
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    let slaBreachesFlagged = 0;
    let orphanedAttachmentsCleaned = 0;

    try {
      const overdueCases = await prisma.supportCase.findMany({
        where: {
          deletedAt: null,
          status: { in: Array.from(ACTIVE_SLA_STATUSES) },
          OR: [
            { firstResponseAt: null, firstResponseDueAt: { lt: now } },
            { resolvedAt: null, resolutionDueAt: { lt: now } },
          ],
        },
        select: {
          id: true,
          caseNumber: true,
          priority: true,
          status: true,
          assignedAdminId: true,
          firstResponseAt: true,
          firstResponseDueAt: true,
          resolvedAt: true,
          resolutionDueAt: true,
          createdAt: true,
        },
        take: 100,
      });

      if (overdueCases.length > 0) {
        const admins = await prisma.user.findMany({
          where: { role: 'ADMIN', status: 'ACTIVE' },
          select: { id: true, name: true, email: true },
          take: 5,
        });

        for (const c of overdueCases) {
          const flags = computeCaseSlaFlags(c);
          const breachType = flags.resolutionOverdue ? 'RESOLUTION_SLA_OVERDUE' : 'FIRST_RESPONSE_SLA_OVERDUE';
          const targets = c.assignedAdminId
            ? admins.filter((a) => a.id === c.assignedAdminId).length > 0
              ? admins.filter((a) => a.id === c.assignedAdminId)
              : admins
            : admins;

          for (const admin of targets) {
            const res = await fulfillmentNotificationService.notifyUserIdempotent({
              idempotencyKey: `support-sla-${c.id}-${breachType}-${todayKey}-${admin.id}`,
              userId: admin.id,
              email: admin.email,
              title: `SLA Breach Alert: ${c.caseNumber}`,
              message: `Support case ${c.caseNumber} (${c.priority}) exceeded its ${breachType.replace(/_/g, ' ').toLowerCase()} target.`,
              notificationType: 'SUPPORT_SLA_ALERT',
              link: `/admin/support?caseId=${c.id}`,
              template: EmailTemplate.SUPPORT_CASE_SLA_BREACH,
              payload: {
                recipientName: admin.name,
                caseNumber: c.caseNumber,
                priority: c.priority,
                breachType: breachType.replace(/_/g, ' '),
                caseUrl: `${APP_BASE_URL}/admin/support?caseId=${c.id}`,
              },
            });
            if (res.sent) slaBreachesFlagged++;
          }
        }
      }
    } catch (err: any) {
      logger.warn('[SupportService]: SLA scan error:', err?.message || err);
    }

    try {
      if (fs.existsSync(SUPPORT_UPLOAD_DIR)) {
        const files = await fs.promises.readdir(SUPPORT_UPLOAD_DIR);
        const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
        const dbKeys = await prisma.supportCaseAttachment.findMany({
          select: { storageKey: true },
        });
        const keySet = new Set(dbKeys.map((k) => k.storageKey));

        for (const fileName of files) {
          if (keySet.has(fileName)) continue;
          const full = path.join(SUPPORT_UPLOAD_DIR, fileName);
          const stat = await fs.promises.stat(full).catch(() => null);
          if (stat && stat.isFile() && stat.mtimeMs < cutoffMs) {
            await fs.promises.unlink(full).catch(() => undefined);
            orphanedAttachmentsCleaned++;
          }
        }
      }
    } catch (err: any) {
      logger.warn('[SupportService]: Orphaned attachment cleanup error:', err?.message || err);
    }

    return { slaBreachesFlagged, orphanedAttachmentsCleaned };
  }
}

export const supportService = new SupportService();
export default supportService;
