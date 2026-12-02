import {
  Prisma,
  PurchaseOrderStatus,
  SupplierCommunicationChannel,
  SupplierStatus,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AppError } from '../../utils/AppError.js';
import { sanitizePlain } from '../../utils/sanitization.js';
import { organizationAuthService } from '../organizationAuthService.js';
import { organizationService, RequestMeta } from '../organizationService.js';
import {
  decimalToNumber,
  generateProcurementCode,
  normalizeCompanyName,
  normalizeEmail,
  normalizePhone,
  toCents,
  validateIsoCurrency,
} from './procurementUtils.js';

export interface DuplicateSupplierWarning {
  supplierId: string;
  supplierCode: string;
  companyName: string;
  status: SupplierStatus;
  matchReasons: string[];
}

const COMMITTED_PO_STATUSES: PurchaseOrderStatus[] = [
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
  PurchaseOrderStatus.FULLY_RECEIVED,
  PurchaseOrderStatus.CLOSED,
];

const OUTSTANDING_PO_STATUSES: PurchaseOrderStatus[] = [
  PurchaseOrderStatus.PENDING_APPROVAL,
  PurchaseOrderStatus.APPROVED,
  PurchaseOrderStatus.SENT_TO_SUPPLIER,
  PurchaseOrderStatus.PARTIALLY_RECEIVED,
];

class ProcurementSupplierService {
  async findDuplicateWarningsInternal(
    organizationId: string,
    input: {
      companyName?: string | null;
      email?: string | null;
      phone?: string | null;
      excludeSupplierId?: string;
    }
  ): Promise<DuplicateSupplierWarning[]> {
    const normName = input.companyName ? normalizeCompanyName(input.companyName) : '';
    const normEmail = normalizeEmail(input.email);
    const normPhone = normalizePhone(input.phone);

    const orClauses: Prisma.SupplierWhereInput[] = [];
    if (normName) orClauses.push({ normalizedCompanyName: normName });
    if (normEmail) orClauses.push({ normalizedEmail: normEmail });
    if (normPhone) orClauses.push({ normalizedPhone: normPhone });

    if (orClauses.length === 0) return [];

    const candidates = await prisma.supplier.findMany({
      where: {
        organizationId,
        status: { not: SupplierStatus.ARCHIVED },
        ...(input.excludeSupplierId ? { id: { not: input.excludeSupplierId } } : {}),
        OR: orClauses,
      },
      select: {
        id: true,
        supplierCode: true,
        companyName: true,
        status: true,
        normalizedCompanyName: true,
        normalizedEmail: true,
        normalizedPhone: true,
      },
      take: 10,
    });

    return candidates.map((c) => {
      const matchReasons: string[] = [];
      if (normName && c.normalizedCompanyName === normName) matchReasons.push('Similar company name');
      if (normEmail && c.normalizedEmail === normEmail) matchReasons.push('Matching email address');
      if (normPhone && c.normalizedPhone === normPhone) matchReasons.push('Matching phone number');
      return {
        supplierId: c.id,
        supplierCode: c.supplierCode,
        companyName: c.companyName,
        status: c.status,
        matchReasons,
      };
    });
  }

  async checkDuplicateSuppliers(
    organizationId: string,
    actorUserId: string,
    input: {
      companyName?: string;
      email?: string;
      phone?: string;
      excludeSupplierId?: string;
    }
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const warnings = await this.findDuplicateWarningsInternal(organizationId, input);
    return {
      hasWarnings: warnings.length > 0,
      warnings,
    };
  }

  async listSuppliers(
    organizationId: string,
    actorUserId: string,
    filters?: {
      search?: string;
      status?: SupplierStatus | 'ALL';
      includeArchived?: boolean;
    }
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const where: Prisma.SupplierWhereInput = {
      organizationId,
    };

    if (filters?.status && filters.status !== 'ALL') {
      where.status = filters.status;
    } else if (!filters?.includeArchived) {
      where.status = { not: SupplierStatus.ARCHIVED };
    }

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { companyName: { contains: q, mode: 'insensitive' } },
        { supplierCode: { contains: q, mode: 'insensitive' } },
        { contactPerson: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
      ];
    }

    const suppliers = await prisma.supplier.findMany({
      where,
      include: {
        _count: {
          select: {
            supplierProducts: { where: { isActive: true } },
            purchaseOrders: true,
          },
        },
        purchaseOrders: {
          where: { status: { in: OUTSTANDING_PO_STATUSES } },
          select: { id: true, grandTotal: true, currency: true },
        },
      },
      orderBy: [{ status: 'asc' }, { companyName: 'asc' }],
    });

    return suppliers.map((s) => {
      const outstandingByCurrency: Record<string, { count: number; amount: number }> = {};
      for (const po of s.purchaseOrders) {
        if (!outstandingByCurrency[po.currency]) {
          outstandingByCurrency[po.currency] = { count: 0, amount: 0 };
        }
        outstandingByCurrency[po.currency].count += 1;
        outstandingByCurrency[po.currency].amount = Number(
          (outstandingByCurrency[po.currency].amount + decimalToNumber(po.grandTotal)).toFixed(2)
        );
      }

      return {
        id: s.id,
        organizationId: s.organizationId,
        supplierCode: s.supplierCode,
        companyName: s.companyName,
        contactPerson: s.contactPerson,
        email: s.email,
        phone: s.phone,
        website: s.website,
        address: s.address,
        city: s.city,
        region: s.region,
        country: s.country,
        taxIdentificationNumber: s.taxIdentificationNumber,
        paymentTerms: s.paymentTerms,
        currency: s.currency,
        notes: s.notes,
        status: s.status,
        archivedAt: s.archivedAt,
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
        activeCatalogCount: s._count.supplierProducts,
        totalOrdersCount: s._count.purchaseOrders,
        outstandingCount: s.purchaseOrders.length,
        outstandingByCurrency,
      };
    });
  }

  async getSupplierDetail(organizationId: string, actorUserId: string, supplierId: string) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, organizationId },
      include: {
        createdBy: { select: { id: true, name: true, email: true } },
        supplierProducts: {
          include: {
            cafeProduct: {
              select: {
                id: true,
                name: true,
                sku: true,
                price: true,
                cafeId: true,
                cafe: { select: { id: true, name: true, branchCode: true } },
              },
            },
            orgCatalogProduct: {
              select: { id: true, name: true, baseSku: true, defaultPrice: true },
            },
            priceHistory: {
              orderBy: { createdAt: 'desc' },
              take: 10,
              include: {
                changedBy: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: [{ isActive: 'desc' }, { supplierProductName: 'asc' }],
        },
        purchaseOrders: {
          include: {
            destinationCafe: { select: { id: true, name: true, branchCode: true } },
            _count: { select: { items: true, goodsReceipts: true } },
            items: {
              select: {
                orderedQuantity: true,
                receivedQuantity: true,
                damagedQuantity: true,
                rejectedQuantity: true,
                missingQuantity: true,
              },
            },
            goodsReceipts: {
              where: { status: 'CONFIRMED' },
              select: { id: true, deliveryDate: true, hasDiscrepancy: true, hasOverDeliveryWarning: true },
              orderBy: { deliveryDate: 'asc' },
            },
          },
          orderBy: { orderDate: 'desc' },
          take: 100,
        },
        communications: {
          include: {
            sentBy: { select: { id: true, name: true, email: true } },
            purchaseOrder: { select: { id: true, poNumber: true } },
          },
          orderBy: { sentAt: 'desc' },
          take: 50,
        },
      },
    });

    if (!supplier) {
      throw new AppError('Supplier not found in this organization', 404, 'SUPPLIER_NOT_FOUND');
    }

    const spendByCurrency: Record<string, { currency: string; totalOrders: number; totalSpend: number }> = {};
    let totalReceivedUnits = 0;
    let totalDamagedUnits = 0;
    let totalRejectedUnits = 0;
    let totalMissingUnits = 0;
    let totalOrderedUnits = 0;
    let onTimeEligibleCount = 0;
    let onTimeMetCount = 0;

    for (const po of supplier.purchaseOrders) {
      if (COMMITTED_PO_STATUSES.includes(po.status)) {
        if (!spendByCurrency[po.currency]) {
          spendByCurrency[po.currency] = { currency: po.currency, totalOrders: 0, totalSpend: 0 };
        }
        spendByCurrency[po.currency].totalOrders += 1;
        spendByCurrency[po.currency].totalSpend = Number(
          (spendByCurrency[po.currency].totalSpend + decimalToNumber(po.grandTotal)).toFixed(2)
        );
      }

      for (const item of po.items) {
        totalOrderedUnits += item.orderedQuantity;
        totalReceivedUnits += item.receivedQuantity;
        totalDamagedUnits += item.damagedQuantity;
        totalRejectedUnits += item.rejectedQuantity;
        totalMissingUnits += item.missingQuantity;
      }

      if (po.expectedDeliveryDate && po.goodsReceipts.length > 0) {
        onTimeEligibleCount += 1;
        const firstDelivery = po.goodsReceipts[0].deliveryDate;
        if (firstDelivery.getTime() <= po.expectedDeliveryDate.getTime()) {
          onTimeMetCount += 1;
        }
      }
    }

    const inspectedUnits = totalReceivedUnits + totalDamagedUnits + totalRejectedUnits;
    const defectRatePercent =
      inspectedUnits > 0
        ? Number((((totalDamagedUnits + totalRejectedUnits) / inspectedUnits) * 100).toFixed(2))
        : null;
    const onTimeDeliveryRatePercent =
      onTimeEligibleCount > 0
        ? Number(((onTimeMetCount / onTimeEligibleCount) * 100).toFixed(2))
        : null;

    const outstandingPurchaseOrders = supplier.purchaseOrders.filter((po) =>
      OUTSTANDING_PO_STATUSES.includes(po.status)
    );

    return {
      ...supplier,
      supplierProducts: supplier.supplierProducts.map((sp) => ({
        ...sp,
        purchaseUnitPrice: decimalToNumber(sp.purchaseUnitPrice),
        cafeProduct: sp.cafeProduct
          ? { ...sp.cafeProduct, price: decimalToNumber(sp.cafeProduct.price) }
          : null,
        orgCatalogProduct: sp.orgCatalogProduct
          ? { ...sp.orgCatalogProduct, defaultPrice: decimalToNumber(sp.orgCatalogProduct.defaultPrice) }
          : null,
        priceHistory: sp.priceHistory.map((h) => ({
          ...h,
          previousPrice: h.previousPrice !== null ? decimalToNumber(h.previousPrice) : null,
          newPrice: decimalToNumber(h.newPrice),
        })),
      })),
      purchaseOrders: supplier.purchaseOrders.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        status: po.status,
        allocationMode: po.allocationMode,
        orderDate: po.orderDate,
        expectedDeliveryDate: po.expectedDeliveryDate,
        currency: po.currency,
        grandTotal: decimalToNumber(po.grandTotal),
        destinationCafe: po.destinationCafe,
        itemCount: po._count.items,
        receiptCount: po._count.goodsReceipts,
      })),
      outstandingPurchaseOrders: outstandingPurchaseOrders.map((po) => ({
        id: po.id,
        poNumber: po.poNumber,
        status: po.status,
        orderDate: po.orderDate,
        expectedDeliveryDate: po.expectedDeliveryDate,
        currency: po.currency,
        grandTotal: decimalToNumber(po.grandTotal),
        destinationCafe: po.destinationCafe,
      })),
      performanceSummary: {
        totalPurchaseOrders: supplier.purchaseOrders.length,
        outstandingOrderCount: outstandingPurchaseOrders.length,
        spendByCurrency: Object.values(spendByCurrency),
        totalOrderedUnits,
        totalReceivedUnits,
        totalDamagedUnits,
        totalRejectedUnits,
        totalMissingUnits,
        defectRatePercent,
        onTimeEligibleCount,
        onTimeDeliveryRatePercent,
        hasSufficientDeliverySample: onTimeEligibleCount >= 2,
      },
    };
  }

  async createSupplier(
    organizationId: string,
    actorUserId: string,
    input: {
      supplierCode?: string;
      companyName: string;
      contactPerson?: string;
      email?: string;
      phone?: string;
      website?: string;
      address?: string;
      city?: string;
      region?: string;
      country?: string;
      taxIdentificationNumber?: string;
      paymentTerms?: string;
      currency?: string;
      notes?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    const ctx = await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SUPPLIERS',
      allowSuspendedOrgRead: false,
    });

    const companyName = sanitizePlain(input.companyName || '').trim();
    if (companyName.length < 2) {
      throw new AppError('Supplier company name must be at least 2 characters', 400);
    }

    const currency = validateIsoCurrency(
      input.currency,
      ctx.organization.policy?.procurementDefaultCurrency || ctx.organization.defaultCurrency || 'PHP'
    );

    const supplierCode = input.supplierCode
      ? sanitizePlain(input.supplierCode).trim().toUpperCase()
      : generateProcurementCode('SUP');

    if (supplierCode.length < 2 || supplierCode.length > 48) {
      throw new AppError('Supplier code must be between 2 and 48 characters', 400);
    }

    const existingCode = await prisma.supplier.findUnique({
      where: { organizationId_supplierCode: { organizationId, supplierCode } },
      select: { id: true },
    });
    if (existingCode) {
      throw new AppError(`Supplier code "${supplierCode}" already exists in this organization`, 409, 'DUPLICATE_SUPPLIER_CODE');
    }

    const cleanEmail = input.email ? input.email.trim() : null;
    const cleanPhone = input.phone ? sanitizePlain(input.phone).trim() : null;

    const duplicateWarnings = await this.findDuplicateWarningsInternal(organizationId, {
      companyName,
      email: cleanEmail,
      phone: cleanPhone,
    });

    const supplier = await prisma.supplier.create({
      data: {
        organizationId,
        supplierCode,
        companyName,
        normalizedCompanyName: normalizeCompanyName(companyName),
        contactPerson: input.contactPerson ? sanitizePlain(input.contactPerson).trim() : null,
        email: cleanEmail,
        normalizedEmail: normalizeEmail(cleanEmail),
        phone: cleanPhone,
        normalizedPhone: normalizePhone(cleanPhone),
        website: input.website ? input.website.trim() : null,
        address: input.address ? sanitizePlain(input.address).trim() : null,
        city: input.city ? sanitizePlain(input.city).trim() : null,
        region: input.region ? sanitizePlain(input.region).trim() : null,
        country: input.country ? sanitizePlain(input.country).trim() : 'Philippines',
        taxIdentificationNumber: input.taxIdentificationNumber
          ? sanitizePlain(input.taxIdentificationNumber).trim()
          : null,
        paymentTerms: input.paymentTerms ? sanitizePlain(input.paymentTerms).trim() : 'NET_30',
        currency,
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        status: SupplierStatus.ACTIVE,
        createdByUserId: actorUserId,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: supplier.id,
      description: `Created supplier "${supplier.companyName}" (${supplier.supplierCode})`,
      details: { supplierCode: supplier.supplierCode, duplicateWarningsCount: duplicateWarnings.length },
      ...reqMeta,
    });

    return { supplier, duplicateWarnings };
  }

  async updateSupplier(
    organizationId: string,
    actorUserId: string,
    supplierId: string,
    input: {
      supplierCode?: string;
      companyName?: string;
      contactPerson?: string | null;
      email?: string | null;
      phone?: string | null;
      website?: string | null;
      address?: string | null;
      city?: string | null;
      region?: string | null;
      country?: string;
      taxIdentificationNumber?: string | null;
      paymentTerms?: string;
      currency?: string;
      notes?: string | null;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SUPPLIERS',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.supplier.findFirst({
      where: { id: supplierId, organizationId },
    });
    if (!existing) {
      throw new AppError('Supplier not found in this organization', 404, 'SUPPLIER_NOT_FOUND');
    }

    const nextData: Prisma.SupplierUpdateInput = {};

    if (input.supplierCode !== undefined) {
      const code = sanitizePlain(input.supplierCode).trim().toUpperCase();
      if (code.length < 2) throw new AppError('Supplier code must be at least 2 characters', 400);
      if (code !== existing.supplierCode) {
        const collision = await prisma.supplier.findUnique({
          where: { organizationId_supplierCode: { organizationId, supplierCode: code } },
          select: { id: true },
        });
        if (collision) throw new AppError(`Supplier code "${code}" is already in use`, 409);
      }
      nextData.supplierCode = code;
    }

    if (input.companyName !== undefined) {
      const cleanName = sanitizePlain(input.companyName).trim();
      if (cleanName.length < 2) throw new AppError('Company name must be at least 2 characters', 400);
      nextData.companyName = cleanName;
      nextData.normalizedCompanyName = normalizeCompanyName(cleanName);
    }

    if (input.contactPerson !== undefined) {
      nextData.contactPerson = input.contactPerson ? sanitizePlain(input.contactPerson).trim() : null;
    }
    if (input.email !== undefined) {
      const cleanEmail = input.email ? input.email.trim() : null;
      nextData.email = cleanEmail;
      nextData.normalizedEmail = normalizeEmail(cleanEmail);
    }
    if (input.phone !== undefined) {
      const cleanPhone = input.phone ? sanitizePlain(input.phone).trim() : null;
      nextData.phone = cleanPhone;
      nextData.normalizedPhone = normalizePhone(cleanPhone);
    }
    if (input.website !== undefined) nextData.website = input.website ? input.website.trim() : null;
    if (input.address !== undefined) nextData.address = input.address ? sanitizePlain(input.address).trim() : null;
    if (input.city !== undefined) nextData.city = input.city ? sanitizePlain(input.city).trim() : null;
    if (input.region !== undefined) nextData.region = input.region ? sanitizePlain(input.region).trim() : null;
    if (input.country !== undefined) nextData.country = sanitizePlain(input.country).trim() || 'Philippines';
    if (input.taxIdentificationNumber !== undefined) {
      nextData.taxIdentificationNumber = input.taxIdentificationNumber
        ? sanitizePlain(input.taxIdentificationNumber).trim()
        : null;
    }
    if (input.paymentTerms !== undefined) {
      nextData.paymentTerms = sanitizePlain(input.paymentTerms).trim() || 'NET_30';
    }
    if (input.currency !== undefined) nextData.currency = validateIsoCurrency(input.currency);
    if (input.notes !== undefined) nextData.notes = input.notes ? sanitizePlain(input.notes).trim() : null;

    const updated = await prisma.supplier.update({
      where: { id: existing.id },
      data: nextData,
    });

    const duplicateWarnings = await this.findDuplicateWarningsInternal(organizationId, {
      companyName: updated.companyName,
      email: updated.email,
      phone: updated.phone,
      excludeSupplierId: updated.id,
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_UPDATED',
      entityType: 'Supplier',
      entityId: updated.id,
      description: `Updated supplier "${updated.companyName}"`,
      details: { updatedFields: Object.keys(nextData) },
      ...reqMeta,
    });

    return { supplier: updated, duplicateWarnings };
  }

  async updateSupplierStatus(
    organizationId: string,
    actorUserId: string,
    supplierId: string,
    status: SupplierStatus,
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SUPPLIERS',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.supplier.findFirst({
      where: { id: supplierId, organizationId },
    });
    if (!existing) {
      throw new AppError('Supplier not found in this organization', 404, 'SUPPLIER_NOT_FOUND');
    }

    const updated = await prisma.supplier.update({
      where: { id: existing.id },
      data: {
        status,
        archivedAt: status === SupplierStatus.ARCHIVED ? new Date() : null,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_STATUS_UPDATED',
      entityType: 'Supplier',
      entityId: updated.id,
      description: `Changed supplier "${updated.companyName}" status from ${existing.status} to ${status}`,
      details: { fromStatus: existing.status, toStatus: status },
      ...reqMeta,
    });

    return updated;
  }

  async logSupplierCommunication(
    organizationId: string,
    actorUserId: string,
    supplierId: string,
    input: {
      purchaseOrderId?: string;
      channel?: SupplierCommunicationChannel;
      recipientEmail?: string;
      subject: string;
      notes?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_PURCHASE_ORDERS',
      allowSuspendedOrgRead: false,
    });

    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, organizationId },
      select: { id: true, companyName: true, email: true },
    });
    if (!supplier) {
      throw new AppError('Supplier not found in this organization', 404, 'SUPPLIER_NOT_FOUND');
    }

    if (input.purchaseOrderId) {
      const po = await prisma.purchaseOrder.findFirst({
        where: { id: input.purchaseOrderId, organizationId, supplierId },
        select: { id: true },
      });
      if (!po) {
        throw new AppError('Purchase order does not belong to this supplier/organization', 404);
      }
    }

    const event = await prisma.supplierCommunicationEvent.create({
      data: {
        organizationId,
        supplierId,
        purchaseOrderId: input.purchaseOrderId || null,
        channel: input.channel || SupplierCommunicationChannel.MANUAL_LOG,
        recipientEmail: input.recipientEmail?.trim() || supplier.email || null,
        subject: sanitizePlain(input.subject).trim(),
        notes: input.notes ? sanitizePlain(input.notes).trim() : null,
        sentByUserId: actorUserId,
      },
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_COMMUNICATION_LOGGED',
      entityType: 'SupplierCommunicationEvent',
      entityId: event.id,
      description: `Logged supplier communication with "${supplier.companyName}": ${event.subject}`,
      ...reqMeta,
    });

    return event;
  }

  // ---- Supplier Product Catalog & Price History ----

  async listSupplierProducts(
    organizationId: string,
    actorUserId: string,
    filters?: {
      supplierId?: string;
      cafeProductId?: string;
      orgCatalogProductId?: string;
      activeOnly?: boolean;
      search?: string;
    }
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const where: Prisma.SupplierProductWhereInput = {
      organizationId,
      ...(filters?.supplierId ? { supplierId: filters.supplierId } : {}),
      ...(filters?.cafeProductId ? { cafeProductId: filters.cafeProductId } : {}),
      ...(filters?.orgCatalogProductId ? { orgCatalogProductId: filters.orgCatalogProductId } : {}),
      ...(filters?.activeOnly ? { isActive: true } : {}),
      ...(filters?.search?.trim()
        ? {
            OR: [
              { supplierProductName: { contains: filters.search.trim(), mode: 'insensitive' } },
              { supplierProductCode: { contains: filters.search.trim(), mode: 'insensitive' } },
              { supplier: { companyName: { contains: filters.search.trim(), mode: 'insensitive' } } },
              { cafeProduct: { name: { contains: filters.search.trim(), mode: 'insensitive' } } },
              { orgCatalogProduct: { name: { contains: filters.search.trim(), mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const items = await prisma.supplierProduct.findMany({
      where,
      include: {
        supplier: {
          select: { id: true, supplierCode: true, companyName: true, status: true, paymentTerms: true, currency: true },
        },
        cafeProduct: {
          select: {
            id: true,
            name: true,
            sku: true,
            price: true,
            currency: true,
            cafeId: true,
            cafe: { select: { id: true, name: true, branchCode: true } },
          },
        },
        orgCatalogProduct: {
          select: { id: true, name: true, baseSku: true, defaultPrice: true, defaultCurrency: true },
        },
        priceHistory: {
          orderBy: { createdAt: 'desc' },
          take: 5,
          include: { changedBy: { select: { id: true, name: true } } },
        },
      },
      orderBy: [{ isActive: 'desc' }, { supplierProductName: 'asc' }],
    });

    return items.map((sp) => ({
      ...sp,
      purchaseUnitPrice: decimalToNumber(sp.purchaseUnitPrice),
      cafeProduct: sp.cafeProduct
        ? { ...sp.cafeProduct, price: decimalToNumber(sp.cafeProduct.price) }
        : null,
      orgCatalogProduct: sp.orgCatalogProduct
        ? { ...sp.orgCatalogProduct, defaultPrice: decimalToNumber(sp.orgCatalogProduct.defaultPrice) }
        : null,
      priceHistory: sp.priceHistory.map((h) => ({
        ...h,
        previousPrice: h.previousPrice !== null ? decimalToNumber(h.previousPrice) : null,
        newPrice: decimalToNumber(h.newPrice),
      })),
    }));
  }

  async createSupplierProduct(
    organizationId: string,
    actorUserId: string,
    input: {
      supplierId: string;
      cafeProductId?: string | null;
      orgCatalogProductId?: string | null;
      supplierProductCode: string;
      supplierProductName: string;
      description?: string;
      unitOfMeasure?: string;
      purchaseUnitPrice: number;
      currency?: string;
      minimumOrderQuantity?: number;
      leadTimeDays?: number;
      isActive?: boolean;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SUPPLIER_CATALOG',
      allowSuspendedOrgRead: false,
    });

    const supplier = await prisma.supplier.findFirst({
      where: { id: input.supplierId, organizationId },
    });
    if (!supplier) {
      throw new AppError('Supplier not found in this organization', 404, 'SUPPLIER_NOT_FOUND');
    }
    if (supplier.status === SupplierStatus.ARCHIVED) {
      throw new AppError('Cannot add catalog products to an archived supplier', 400);
    }

    if (input.cafeProductId) {
      const cafeProd = await prisma.cafeProduct.findFirst({
        where: { id: input.cafeProductId, cafe: { organizationId } },
        select: { id: true },
      });
      if (!cafeProd) {
        throw new AppError('Linked branch product does not belong to this organization', 403, 'FORBIDDEN_PRODUCT');
      }
    }

    if (input.orgCatalogProductId) {
      const orgCat = await prisma.organizationCatalogProduct.findFirst({
        where: { id: input.orgCatalogProductId, organizationId },
        select: { id: true },
      });
      if (!orgCat) {
        throw new AppError('Linked organization catalog product does not belong to this organization', 403);
      }
    }

    const code = sanitizePlain(input.supplierProductCode || '').trim().toUpperCase();
    const name = sanitizePlain(input.supplierProductName || '').trim();
    if (code.length < 1 || name.length < 2) {
      throw new AppError('Supplier product code and name are required', 400);
    }

    const priceCents = toCents(input.purchaseUnitPrice);
    if (priceCents < 0) {
      throw new AppError('Purchase unit price cannot be negative', 400);
    }

    const moq = input.minimumOrderQuantity ?? 1;
    const leadTimeDays = input.leadTimeDays ?? 3;
    if (!Number.isInteger(moq) || moq < 1) {
      throw new AppError('Minimum order quantity must be a positive integer', 400);
    }
    if (!Number.isInteger(leadTimeDays) || leadTimeDays < 0) {
      throw new AppError('Lead time days must be a non-negative integer', 400);
    }

    const existingSku = await prisma.supplierProduct.findUnique({
      where: { supplierId_supplierProductCode: { supplierId: supplier.id, supplierProductCode: code } },
      select: { id: true },
    });
    if (existingSku) {
      throw new AppError(`Supplier product code "${code}" already exists for "${supplier.companyName}"`, 409);
    }

    const currency = validateIsoCurrency(input.currency, supplier.currency);
    const priceDecimal = new Prisma.Decimal(priceCents).div(100).toDecimalPlaces(2);

    const created = await prisma.$transaction(async (tx) => {
      const sp = await tx.supplierProduct.create({
        data: {
          organizationId,
          supplierId: supplier.id,
          cafeProductId: input.cafeProductId || null,
          orgCatalogProductId: input.orgCatalogProductId || null,
          supplierProductCode: code,
          supplierProductName: name,
          description: input.description ? sanitizePlain(input.description).trim() : null,
          unitOfMeasure: input.unitOfMeasure ? sanitizePlain(input.unitOfMeasure).trim().toUpperCase() : 'UNIT',
          purchaseUnitPrice: priceDecimal,
          currency,
          minimumOrderQuantity: moq,
          leadTimeDays,
          isActive: input.isActive !== false,
        },
        include: {
          supplier: { select: { id: true, supplierCode: true, companyName: true } },
          cafeProduct: { select: { id: true, name: true, sku: true, price: true } },
          orgCatalogProduct: { select: { id: true, name: true, baseSku: true, defaultPrice: true } },
        },
      });

      await tx.supplierProductPriceHistory.create({
        data: {
          organizationId,
          supplierProductId: sp.id,
          previousPrice: null,
          newPrice: priceDecimal,
          currency,
          reason: 'Initial supplier catalog price',
          changedByUserId: actorUserId,
        },
      });

      return sp;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_PRODUCT_CREATED',
      entityType: 'SupplierProduct',
      entityId: created.id,
      description: `Added supplier product "${created.supplierProductName}" (${created.supplierProductCode}) at ${currency} ${priceDecimal.toFixed(2)}`,
      ...reqMeta,
    });

    return {
      ...created,
      purchaseUnitPrice: decimalToNumber(created.purchaseUnitPrice),
      cafeProduct: created.cafeProduct
        ? { ...created.cafeProduct, price: decimalToNumber(created.cafeProduct.price) }
        : null,
      orgCatalogProduct: created.orgCatalogProduct
        ? { ...created.orgCatalogProduct, defaultPrice: decimalToNumber(created.orgCatalogProduct.defaultPrice) }
        : null,
    };
  }

  async updateSupplierProduct(
    organizationId: string,
    actorUserId: string,
    supplierProductId: string,
    input: {
      cafeProductId?: string | null;
      orgCatalogProductId?: string | null;
      supplierProductCode?: string;
      supplierProductName?: string;
      description?: string | null;
      unitOfMeasure?: string;
      purchaseUnitPrice?: number;
      currency?: string;
      minimumOrderQuantity?: number;
      leadTimeDays?: number;
      isActive?: boolean;
      priceChangeReason?: string;
    },
    reqMeta: RequestMeta = {}
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'MANAGE_SUPPLIER_CATALOG',
      allowSuspendedOrgRead: false,
    });

    const existing = await prisma.supplierProduct.findFirst({
      where: { id: supplierProductId, organizationId },
    });
    if (!existing) {
      throw new AppError('Supplier product not found in this organization', 404, 'SUPPLIER_PRODUCT_NOT_FOUND');
    }

    if (input.cafeProductId) {
      const cafeProd = await prisma.cafeProduct.findFirst({
        where: { id: input.cafeProductId, cafe: { organizationId } },
        select: { id: true },
      });
      if (!cafeProd) {
        throw new AppError('Linked branch product does not belong to this organization', 403);
      }
    }

    if (input.orgCatalogProductId) {
      const orgCat = await prisma.organizationCatalogProduct.findFirst({
        where: { id: input.orgCatalogProductId, organizationId },
        select: { id: true },
      });
      if (!orgCat) {
        throw new AppError('Linked organization catalog product does not belong to this organization', 403);
      }
    }

    const updateData: Prisma.SupplierProductUpdateInput = {};

    if (input.cafeProductId !== undefined) {
      updateData.cafeProduct = input.cafeProductId ? { connect: { id: input.cafeProductId } } : { disconnect: true };
    }
    if (input.orgCatalogProductId !== undefined) {
      updateData.orgCatalogProduct = input.orgCatalogProductId
        ? { connect: { id: input.orgCatalogProductId } }
        : { disconnect: true };
    }
    if (input.supplierProductCode !== undefined) {
      const code = sanitizePlain(input.supplierProductCode).trim().toUpperCase();
      if (!code) throw new AppError('Supplier product code cannot be empty', 400);
      if (code !== existing.supplierProductCode) {
        const dup = await prisma.supplierProduct.findUnique({
          where: { supplierId_supplierProductCode: { supplierId: existing.supplierId, supplierProductCode: code } },
          select: { id: true },
        });
        if (dup) throw new AppError(`Supplier product code "${code}" already exists for this supplier`, 409);
      }
      updateData.supplierProductCode = code;
    }
    if (input.supplierProductName !== undefined) {
      const name = sanitizePlain(input.supplierProductName).trim();
      if (name.length < 2) throw new AppError('Supplier product name must be at least 2 characters', 400);
      updateData.supplierProductName = name;
    }
    if (input.description !== undefined) {
      updateData.description = input.description ? sanitizePlain(input.description).trim() : null;
    }
    if (input.unitOfMeasure !== undefined) {
      updateData.unitOfMeasure = sanitizePlain(input.unitOfMeasure).trim().toUpperCase() || 'UNIT';
    }
    if (input.minimumOrderQuantity !== undefined) {
      if (!Number.isInteger(input.minimumOrderQuantity) || input.minimumOrderQuantity < 1) {
        throw new AppError('Minimum order quantity must be a positive integer', 400);
      }
      updateData.minimumOrderQuantity = input.minimumOrderQuantity;
    }
    if (input.leadTimeDays !== undefined) {
      if (!Number.isInteger(input.leadTimeDays) || input.leadTimeDays < 0) {
        throw new AppError('Lead time days must be a non-negative integer', 400);
      }
      updateData.leadTimeDays = input.leadTimeDays;
    }
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
    }

    const nextCurrency = input.currency ? validateIsoCurrency(input.currency) : existing.currency;
    if (input.currency !== undefined) {
      updateData.currency = nextCurrency;
    }

    const existingCents = toCents(existing.purchaseUnitPrice);
    const nextPriceCents =
      input.purchaseUnitPrice !== undefined ? toCents(input.purchaseUnitPrice) : existingCents;
    if (nextPriceCents < 0) {
      throw new AppError('Purchase unit price cannot be negative', 400);
    }

    const priceChanged = nextPriceCents !== existingCents || nextCurrency !== existing.currency;
    const nextPriceDecimal = new Prisma.Decimal(nextPriceCents).div(100).toDecimalPlaces(2);
    if (input.purchaseUnitPrice !== undefined) {
      updateData.purchaseUnitPrice = nextPriceDecimal;
    }

    // IMPORTANT: Never overwrite CafeProduct.price or OrganizationCatalogProduct.defaultPrice here!
    const updated = await prisma.$transaction(async (tx) => {
      const sp = await tx.supplierProduct.update({
        where: { id: existing.id },
        data: updateData,
        include: {
          supplier: { select: { id: true, supplierCode: true, companyName: true } },
          cafeProduct: { select: { id: true, name: true, sku: true, price: true } },
          orgCatalogProduct: { select: { id: true, name: true, baseSku: true, defaultPrice: true } },
          priceHistory: { orderBy: { createdAt: 'desc' }, take: 10 },
        },
      });

      if (priceChanged) {
        await tx.supplierProductPriceHistory.create({
          data: {
            organizationId,
            supplierProductId: sp.id,
            previousPrice: existing.purchaseUnitPrice,
            newPrice: nextPriceDecimal,
            currency: nextCurrency,
            reason: input.priceChangeReason
              ? sanitizePlain(input.priceChangeReason).trim()
              : 'Updated supplier purchase unit price',
            changedByUserId: actorUserId,
          },
        });
      }

      return sp;
    });

    await organizationService.recordOrgAudit({
      organizationId,
      actorUserId,
      action: 'PROCUREMENT_SUPPLIER_PRODUCT_UPDATED',
      entityType: 'SupplierProduct',
      entityId: updated.id,
      description: priceChanged
        ? `Updated supplier product "${updated.supplierProductName}" price (${decimalToNumber(existing.purchaseUnitPrice)} -> ${nextPriceDecimal.toFixed(2)} ${nextCurrency})`
        : `Updated supplier product "${updated.supplierProductName}"`,
      ...reqMeta,
    });

    return {
      ...updated,
      purchaseUnitPrice: decimalToNumber(updated.purchaseUnitPrice),
      cafeProduct: updated.cafeProduct
        ? { ...updated.cafeProduct, price: decimalToNumber(updated.cafeProduct.price) }
        : null,
      orgCatalogProduct: updated.orgCatalogProduct
        ? { ...updated.orgCatalogProduct, defaultPrice: decimalToNumber(updated.orgCatalogProduct.defaultPrice) }
        : null,
      priceHistory: updated.priceHistory.map((h) => ({
        ...h,
        previousPrice: h.previousPrice !== null ? decimalToNumber(h.previousPrice) : null,
        newPrice: decimalToNumber(h.newPrice),
      })),
    };
  }

  async compareSupplierPrices(
    organizationId: string,
    actorUserId: string,
    filters?: { cafeProductId?: string; orgCatalogProductId?: string; search?: string }
  ) {
    await organizationAuthService.resolveContext(organizationId, actorUserId, {
      requiredPermission: 'VIEW_PROCUREMENT',
      allowSuspendedOrgRead: true,
    });

    const items = await prisma.supplierProduct.findMany({
      where: {
        organizationId,
        isActive: true,
        supplier: { status: SupplierStatus.ACTIVE },
        ...(filters?.cafeProductId ? { cafeProductId: filters.cafeProductId } : {}),
        ...(filters?.orgCatalogProductId ? { orgCatalogProductId: filters.orgCatalogProductId } : {}),
        ...(filters?.search?.trim()
          ? {
              OR: [
                { supplierProductName: { contains: filters.search.trim(), mode: 'insensitive' } },
                { cafeProduct: { name: { contains: filters.search.trim(), mode: 'insensitive' } } },
                { orgCatalogProduct: { name: { contains: filters.search.trim(), mode: 'insensitive' } } },
              ],
            }
          : {}),
      },
      include: {
        supplier: {
          select: { id: true, supplierCode: true, companyName: true, paymentTerms: true, currency: true },
        },
        cafeProduct: {
          select: { id: true, name: true, sku: true, price: true, cafe: { select: { id: true, name: true } } },
        },
        orgCatalogProduct: {
          select: { id: true, name: true, baseSku: true, defaultPrice: true },
        },
      },
      orderBy: [{ purchaseUnitPrice: 'asc' }, { leadTimeDays: 'asc' }],
    });

    const groups = new Map<
      string,
      {
        comparisonKey: string;
        productLabel: string;
        cafeProductId: string | null;
        orgCatalogProductId: string | null;
        retailReferencePrice: number | null;
        offers: Array<{
          supplierProductId: string;
          supplierId: string;
          supplierCode: string;
          supplierName: string;
          paymentTerms: string;
          supplierProductCode: string;
          supplierProductName: string;
          unitOfMeasure: string;
          purchaseUnitPrice: number;
          currency: string;
          minimumOrderQuantity: number;
          leadTimeDays: number;
          isLowestPriceInCurrency: boolean;
        }>;
      }
    >();

    for (const sp of items) {
      const key = sp.orgCatalogProductId
        ? `org:${sp.orgCatalogProductId}`
        : sp.cafeProductId
        ? `cafe:${sp.cafeProductId}`
        : `name:${sp.supplierProductName.trim().toLowerCase()}`;

      const label =
        sp.orgCatalogProduct?.name ||
        (sp.cafeProduct ? `${sp.cafeProduct.name} (${sp.cafeProduct.cafe.name})` : sp.supplierProductName);
      const retailRef = sp.orgCatalogProduct
        ? decimalToNumber(sp.orgCatalogProduct.defaultPrice)
        : sp.cafeProduct
        ? decimalToNumber(sp.cafeProduct.price)
        : null;

      if (!groups.has(key)) {
        groups.set(key, {
          comparisonKey: key,
          productLabel: label,
          cafeProductId: sp.cafeProductId,
          orgCatalogProductId: sp.orgCatalogProductId,
          retailReferencePrice: retailRef,
          offers: [],
        });
      }

      groups.get(key)!.offers.push({
        supplierProductId: sp.id,
        supplierId: sp.supplier.id,
        supplierCode: sp.supplier.supplierCode,
        supplierName: sp.supplier.companyName,
        paymentTerms: sp.supplier.paymentTerms,
        supplierProductCode: sp.supplierProductCode,
        supplierProductName: sp.supplierProductName,
        unitOfMeasure: sp.unitOfMeasure,
        purchaseUnitPrice: decimalToNumber(sp.purchaseUnitPrice),
        currency: sp.currency,
        minimumOrderQuantity: sp.minimumOrderQuantity,
        leadTimeDays: sp.leadTimeDays,
        isLowestPriceInCurrency: false,
      });
    }

    for (const grp of groups.values()) {
      const lowestPerCurrency = new Map<string, number>();
      for (const offer of grp.offers) {
        const cur = offer.currency;
        const prev = lowestPerCurrency.get(cur);
        if (prev === undefined || offer.purchaseUnitPrice < prev) {
          lowestPerCurrency.set(cur, offer.purchaseUnitPrice);
        }
      }
      for (const offer of grp.offers) {
        offer.isLowestPriceInCurrency = offer.purchaseUnitPrice === lowestPerCurrency.get(offer.currency);
      }
    }

    return Array.from(groups.values()).sort((a, b) => a.productLabel.localeCompare(b.productLabel));
  }
}

export const procurementSupplierService = new ProcurementSupplierService();
export default procurementSupplierService;
