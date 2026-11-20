import {
  CafeAnalyticsEventType,
  CafeOrderStatus,
  DeliveryTrackingEventType,
  FulfillmentMethod,
  FulfillmentStatus,
  InventoryTransactionType,
  LoyaltyProgramStatus,
  Prisma,
  ProductStatus,
  Role,
} from '@prisma/client';
import { prisma } from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { sanitizePlainText } from '../utils/sanitize.js';
import { sanitizePlain } from '../utils/sanitization.js';
import { auditService } from './auditService.js';
import { fulfillmentNotificationService } from './fulfillmentNotificationService.js';
import { EmailTemplate } from './email/types.js';
import { LoyaltyService } from './loyaltyService.js';
import {
  decryptPickupCode,
  hashPickupCode,
  secureCompareHashes,
} from '../utils/orderSecurity.js';
import { discountEngineService } from './discountEngineService.js';

const Decimal = Prisma.Decimal;
const CLIENT_BASE = process.env.CLIENT_URL || 'http://localhost:3000';

/**
 * Valid Stage 46 FulfillmentStatus transition table
 */
export const VALID_FULFILLMENT_TRANSITIONS: Record<FulfillmentStatus, FulfillmentStatus[]> = {
  UNFULFILLED: [FulfillmentStatus.PREPARING, FulfillmentStatus.CANCELLED],
  PREPARING: [
    FulfillmentStatus.READY_FOR_PICKUP,
    FulfillmentStatus.READY_FOR_DISPATCH,
    FulfillmentStatus.SHIPPED,
    FulfillmentStatus.FULFILLMENT_FAILED,
    FulfillmentStatus.CANCELLED,
  ],
  READY_FOR_PICKUP: [
    FulfillmentStatus.PICKED_UP,
    FulfillmentStatus.FULFILLMENT_FAILED,
    FulfillmentStatus.CANCELLED,
  ],
  READY_FOR_DISPATCH: [
    FulfillmentStatus.OUT_FOR_DELIVERY,
    FulfillmentStatus.FULFILLMENT_FAILED,
    FulfillmentStatus.CANCELLED,
  ],
  OUT_FOR_DELIVERY: [FulfillmentStatus.DELIVERED, FulfillmentStatus.FULFILLMENT_FAILED],
  SHIPPED: [FulfillmentStatus.DELIVERED, FulfillmentStatus.FULFILLMENT_FAILED],
  FULFILLMENT_FAILED: [
    FulfillmentStatus.PREPARING,
    FulfillmentStatus.READY_FOR_DISPATCH,
    FulfillmentStatus.CANCELLED,
  ],
  DELIVERED: [],
  PICKED_UP: [],
  CANCELLED: [],
};

export function normalizeFulfillmentMethodInput(method: string): FulfillmentMethod {
  const upper = (method || '').trim().toUpperCase();
  if (upper === 'CUSTOMER_PICKUP' || upper === 'PICKUP' || upper === 'CAFE_PICKUP') {
    return FulfillmentMethod.CAFE_PICKUP;
  }
  if (upper === 'DELIVERY' || upper === 'LOCAL_DELIVERY') {
    return FulfillmentMethod.LOCAL_DELIVERY;
  }
  if (upper === 'SHIPPING') {
    return FulfillmentMethod.SHIPPING;
  }
  throw new AppError(`Unsupported fulfillment method: ${method}`, 400);
}

/**
 * Haversine great-circle distance in kilometers
 */
export function calculateHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Resolves a local date + HH:mm in a target IANA timezone into a UTC Date.
 */
function getZonedDateParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string
): Date {
  const guessUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0, 0));
  const zoned = getZonedDateParts(guessUtc, timeZone);
  const zonedAsUtc = Date.UTC(zoned.year, zoned.month - 1, zoned.day, zoned.hour, zoned.minute, 0, 0);
  const desiredAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const diffMs = desiredAsUtc - zonedAsUtc;
  return new Date(guessUtc.getTime() + diffMs);
}

function parseHmToMinutes(hm: string): number {
  const [hStr, mStr] = hm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return -1;
  return h * 60 + m;
}

export class FulfillmentService {
  async verifyOwnerAccess(userId: string, cafeId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppError('User not found', 404);
    if (user.role === Role.ADMIN) return true;
    const cafe = await prisma.cafe.findUnique({ where: { id: cafeId } });
    if (!cafe) throw new AppError('Cafe not found', 404);
    if (cafe.ownerId !== userId) {
      throw new AppError('You do not have permission to manage fulfillment for this cafe', 403);
    }
    return true;
  }

  // =========================================================================
  // 1. PICKUP SCHEDULING & SLOT ENGINE
  // =========================================================================

  async getPickupWindows(cafeId: string) {
    return prisma.cafePickupWindow.findMany({
      where: { cafeId },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }

  async replacePickupWindows(
    ownerUserId: string,
    cafeId: string,
    windows: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      maxOrders?: number | null;
      active?: boolean;
    }>
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    for (const w of windows) {
      if (w.dayOfWeek < 0 || w.dayOfWeek > 6) {
        throw new AppError('dayOfWeek must be between 0 (Sunday) and 6 (Saturday)', 400);
      }
      const startM = parseHmToMinutes(w.startTime);
      const endM = parseHmToMinutes(w.endTime);
      if (startM < 0 || endM < 0 || startM >= endM) {
        throw new AppError(`Invalid pickup window time range: ${w.startTime} - ${w.endTime}`, 400);
      }
      if (w.maxOrders !== undefined && w.maxOrders !== null && w.maxOrders < 1) {
        throw new AppError('maxOrders must be at least 1 when set', 400);
      }
    }

    await prisma.$transaction(async (tx) => {
      await tx.cafePickupWindow.deleteMany({ where: { cafeId } });
      if (windows.length > 0) {
        await tx.cafePickupWindow.createMany({
          data: windows.map((w) => ({
            cafeId,
            dayOfWeek: w.dayOfWeek,
            startTime: w.startTime,
            endTime: w.endTime,
            maxOrders: w.maxOrders ?? null,
            active: w.active ?? true,
          })),
        });
      }
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'PICKUP_WINDOWS_UPDATED',
      entityType: 'Cafe',
      entityId: cafeId,
      details: { count: windows.length },
    });

    return this.getPickupWindows(cafeId);
  }

  async getAvailablePickupSlots(
    cafeId: string,
    dateStr: string,
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
      throw new AppError('Date must be in YYYY-MM-DD format', 400);
    }

    const cafe = await db.cafe.findUnique({
      where: { id: cafeId },
      include: { hours: true },
    });
    const settings = await db.cafeStoreSettings.findUnique({ where: { cafeId } });
    const windows = await db.cafePickupWindow.findMany({ where: { cafeId, active: true } });

    if (!cafe) throw new AppError('Cafe not found', 404);
    if (!settings?.storeEnabled || !settings?.allowPickup) {
      return {
        cafeId,
        date: dateStr,
        timezone: settings?.pickupTimezone || 'Asia/Manila',
        pickupEnabled: false,
        pickupSchedulingEnabled: Boolean(settings?.pickupSchedulingEnabled),
        slots: [],
        reason: 'Customer pickup is not enabled for this cafe',
      };
    }

    const tz = settings.pickupTimezone || 'Asia/Manila';
    try {
      Intl.DateTimeFormat('en-US', { timeZone: tz });
    } catch {
      throw new AppError(`Invalid configured cafe timezone: ${tz}`, 500);
    }

    const [year, month, day] = dateStr.split('-').map(Number);
    const noonUtc = zonedDateTimeToUtc(year, month, day, 12, 0, tz);
    const now = new Date();
    const prepMinutes = Math.max(0, settings.pickupPrepMinutes ?? 30);
    const slotDuration = Math.max(15, Math.min(180, settings.pickupSlotDurationMinutes ?? 30));
    const maxAdvanceDays = Math.max(1, settings.pickupAdvanceDays ?? 7);

    const todayParts = getZonedDateParts(now, tz);
    const todayDateVal = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
    const requestedDateVal = Date.UTC(year, month - 1, day);
    const diffDays = Math.round((requestedDateVal - todayDateVal) / (24 * 60 * 60 * 1000));

    if (diffDays < 0 || diffDays > maxAdvanceDays) {
      return {
        cafeId,
        date: dateStr,
        timezone: tz,
        pickupEnabled: true,
        pickupSchedulingEnabled: settings.pickupSchedulingEnabled,
        slots: [],
        reason:
          diffDays < 0
            ? 'Cannot schedule pickup in the past'
            : `Pickup can only be scheduled up to ${maxAdvanceDays} days in advance`,
      };
    }

    const dayOfWeek = noonUtc.getUTCDay();
    const cafeDayHours = cafe.hours.find((h) => h.dayOfWeek === dayOfWeek);

    let openMinute = 0;
    let closeMinute = 24 * 60;
    if (!cafe.isOpen247 && cafeDayHours) {
      if (cafeDayHours.isClosed) {
        return {
          cafeId,
          date: dateStr,
          timezone: tz,
          pickupEnabled: true,
          pickupSchedulingEnabled: settings.pickupSchedulingEnabled,
          slots: [],
          reason: 'Cafe is closed on the selected day',
        };
      }
      if (cafeDayHours.openTime && cafeDayHours.closeTime) {
        const o = parseHmToMinutes(cafeDayHours.openTime);
        const c = parseHmToMinutes(cafeDayHours.closeTime);
        if (o >= 0 && c > o) {
          openMinute = o;
          closeMinute = c;
        }
      }
    } else if (!cafe.isOpen247 && cafe.hours.length === 0) {
      // Sensible cafe fallback hours if hours table wasn't populated
      openMinute = 8 * 60;
      closeMinute = 20 * 60;
    }

    const dayWindows = windows.filter((w) => w.dayOfWeek === dayOfWeek);
    const activeRanges: Array<{ startMin: number; endMin: number; maxOrders: number | null }> =
      dayWindows.length > 0
        ? dayWindows
            .map((w) => ({
              startMin: Math.max(openMinute, parseHmToMinutes(w.startTime)),
              endMin: Math.min(closeMinute, parseHmToMinutes(w.endTime)),
              maxOrders: w.maxOrders ?? settings.maxPickupsPerSlot ?? null,
            }))
            .filter((r) => r.startMin < r.endMin)
        : [
            {
              startMin: openMinute,
              endMin: closeMinute,
              maxOrders: settings.maxPickupsPerSlot ?? null,
            },
          ];

    const dayStartUtc = zonedDateTimeToUtc(year, month, day, 0, 0, tz);
    const dayEndUtc = zonedDateTimeToUtc(year, month, day, 23, 59, tz);

    const bookedOrders = await db.cafeOrder.findMany({
      where: {
        cafeId,
        fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
        fulfillmentStatus: { not: FulfillmentStatus.CANCELLED },
        status: { not: CafeOrderStatus.CANCELLED },
        pickupSlotStart: { gte: dayStartUtc, lte: dayEndUtc },
      },
      select: { pickupSlotStart: true, pickupSlotEnd: true },
    });

    const earliestValidTime = new Date(now.getTime() + prepMinutes * 60 * 1000);
    const slots: Array<{
      slotStart: string;
      slotEnd: string;
      label: string;
      bookedCount: number;
      maxOrders: number | null;
      remainingCapacity: number | null;
      available: boolean;
    }> = [];

    for (const range of activeRanges) {
      for (let m = range.startMin; m + slotDuration <= range.endMin; m += slotDuration) {
        const startH = Math.floor(m / 60);
        const startMin = m % 60;
        const endM = m + slotDuration;
        const endH = Math.floor(endM / 60);
        const endMin = endM % 60;

        const slotStart = zonedDateTimeToUtc(year, month, day, startH, startMin, tz);
        const slotEnd = zonedDateTimeToUtc(year, month, day, endH, endMin, tz);

        if (slotStart.getTime() < earliestValidTime.getTime()) continue;

        const bookedCount = bookedOrders.filter(
          (b) => b.pickupSlotStart && b.pickupSlotStart.getTime() === slotStart.getTime()
        ).length;

        const remainingCapacity =
          range.maxOrders !== null ? Math.max(0, range.maxOrders - bookedCount) : null;
        const available = range.maxOrders === null ? true : bookedCount < range.maxOrders;

        const pad = (n: number) => String(n).padStart(2, '0');
        slots.push({
          slotStart: slotStart.toISOString(),
          slotEnd: slotEnd.toISOString(),
          label: `${pad(startH)}:${pad(startMin)} - ${pad(endH)}:${pad(endMin)}`,
          bookedCount,
          maxOrders: range.maxOrders,
          remainingCapacity,
          available,
        });
      }
    }

    return {
      cafeId,
      date: dateStr,
      timezone: tz,
      pickupEnabled: true,
      pickupSchedulingEnabled: settings.pickupSchedulingEnabled,
      prepMinutes,
      slotDurationMinutes: slotDuration,
      slots,
    };
  }

  async validateSelectedPickupSlot(
    tx: Prisma.TransactionClient,
    cafeId: string,
    slotStartIso: string,
    slotEndIso?: string
  ) {
    const slotStart = new Date(slotStartIso);
    if (isNaN(slotStart.getTime())) {
      throw new AppError('Invalid pickup slot start timestamp', 400);
    }

    const settings = await tx.cafeStoreSettings.findUnique({ where: { cafeId } });
    if (!settings?.allowPickup) {
      throw new AppError('Pickup is not enabled for this cafe', 400);
    }

    const tz = settings.pickupTimezone || 'Asia/Manila';
    const parts = getZonedDateParts(slotStart, tz);
    const dateStr = `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;

    const availability = await this.getAvailablePickupSlots(cafeId, dateStr, tx);
    const matched = availability.slots.find(
      (s) => new Date(s.slotStart).getTime() === slotStart.getTime()
    );
    if (!matched) {
      throw new AppError('Selected pickup time is outside configured cafe pickup schedule or preparation window', 400);
    }

    // Re-check atomic count inside transaction
    if (matched.maxOrders !== null) {
      const currentCount = await tx.cafeOrder.count({
        where: {
          cafeId,
          fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
          fulfillmentStatus: { not: FulfillmentStatus.CANCELLED },
          status: { not: CafeOrderStatus.CANCELLED },
          pickupSlotStart: slotStart,
        },
      });
      if (currentCount >= matched.maxOrders) {
        throw new AppError('Selected pickup time slot has reached maximum order capacity', 409);
      }
    }

    const resolvedEnd = slotEndIso ? new Date(slotEndIso) : new Date(matched.slotEnd);
    return {
      slotStart,
      slotEnd: resolvedEnd,
      timezone: tz,
    };
  }

  // =========================================================================
  // 2. DELIVERY ZONES & AUTHORITATIVE VALIDATION
  // =========================================================================

  async getDeliveryZones(cafeId: string) {
    return prisma.cafeDeliveryZone.findMany({
      where: { cafeId },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async createDeliveryZone(
    ownerUserId: string,
    cafeId: string,
    input: {
      name: string;
      cities?: string[];
      barangays?: string[];
      postalCodes?: string[];
      fee: number;
      freeDeliveryThreshold?: number | null;
      minOrderAmount?: number | null;
      maxRadiusKm?: number | null;
      estimatedMinutes?: number | null;
      scheduleJson?: any;
      active?: boolean;
      sortOrder?: number;
    }
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);
    const name = sanitizePlainText(input.name.trim());
    if (!name) throw new AppError('Delivery zone name is required', 400);
    if (input.fee < 0) throw new AppError('Delivery fee cannot be negative', 400);

    const zone = await prisma.cafeDeliveryZone.create({
      data: {
        cafeId,
        name,
        cities: (input.cities || []).map((c) => sanitizePlainText(c.trim())).filter(Boolean),
        barangays: (input.barangays || []).map((b) => sanitizePlainText(b.trim())).filter(Boolean),
        postalCodes: (input.postalCodes || []).map((p) => sanitizePlain(p.trim())).filter(Boolean),
        fee: new Decimal(input.fee),
        freeDeliveryThreshold:
          input.freeDeliveryThreshold !== undefined && input.freeDeliveryThreshold !== null
            ? new Decimal(input.freeDeliveryThreshold)
            : null,
        minOrderAmount:
          input.minOrderAmount !== undefined && input.minOrderAmount !== null
            ? new Decimal(input.minOrderAmount)
            : null,
        maxRadiusKm:
          input.maxRadiusKm !== undefined && input.maxRadiusKm !== null
            ? new Decimal(input.maxRadiusKm)
            : null,
        estimatedMinutes: input.estimatedMinutes ?? null,
        scheduleJson: input.scheduleJson ?? undefined,
        active: input.active ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    });

    await auditService.log({
      actorUserId: ownerUserId,
      action: 'DELIVERY_ZONE_CREATED',
      entityType: 'CafeDeliveryZone',
      entityId: zone.id,
      details: { cafeId, name },
    });

    return zone;
  }

  async updateDeliveryZone(
    ownerUserId: string,
    zoneId: string,
    input: Partial<{
      name: string;
      cities: string[];
      barangays: string[];
      postalCodes: string[];
      fee: number;
      freeDeliveryThreshold: number | null;
      minOrderAmount: number | null;
      maxRadiusKm: number | null;
      estimatedMinutes: number | null;
      scheduleJson: any;
      active: boolean;
      sortOrder: number;
    }>
  ) {
    const existing = await prisma.cafeDeliveryZone.findUnique({ where: { id: zoneId } });
    if (!existing) throw new AppError('Delivery zone not found', 404);
    await this.verifyOwnerAccess(ownerUserId, existing.cafeId);

    const data: Prisma.CafeDeliveryZoneUpdateInput = {};
    if (input.name !== undefined) data.name = sanitizePlainText(input.name.trim());
    if (input.cities !== undefined) data.cities = input.cities.map((c) => sanitizePlainText(c.trim())).filter(Boolean);
    if (input.barangays !== undefined) data.barangays = input.barangays.map((b) => sanitizePlainText(b.trim())).filter(Boolean);
    if (input.postalCodes !== undefined) data.postalCodes = input.postalCodes.map((p) => sanitizePlain(p.trim())).filter(Boolean);
    if (input.fee !== undefined) {
      if (input.fee < 0) throw new AppError('Delivery fee cannot be negative', 400);
      data.fee = new Decimal(input.fee);
    }
    if (input.freeDeliveryThreshold !== undefined) {
      data.freeDeliveryThreshold =
        input.freeDeliveryThreshold !== null ? new Decimal(input.freeDeliveryThreshold) : null;
    }
    if (input.minOrderAmount !== undefined) {
      data.minOrderAmount = input.minOrderAmount !== null ? new Decimal(input.minOrderAmount) : null;
    }
    if (input.maxRadiusKm !== undefined) {
      data.maxRadiusKm = input.maxRadiusKm !== null ? new Decimal(input.maxRadiusKm) : null;
    }
    if (input.estimatedMinutes !== undefined) data.estimatedMinutes = input.estimatedMinutes;
    if (input.scheduleJson !== undefined) data.scheduleJson = input.scheduleJson;
    if (input.active !== undefined) data.active = input.active;
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    return prisma.cafeDeliveryZone.update({ where: { id: zoneId }, data });
  }

  async deleteDeliveryZone(ownerUserId: string, zoneId: string) {
    const existing = await prisma.cafeDeliveryZone.findUnique({ where: { id: zoneId } });
    if (!existing) throw new AppError('Delivery zone not found', 404);
    await this.verifyOwnerAccess(ownerUserId, existing.cafeId);
    await prisma.cafeDeliveryZone.delete({ where: { id: zoneId } });
    return { deleted: true, zoneId };
  }

  /**
   * Authoritative backend validation of customer delivery address against configured zones & radius rules.
   * Never invents distance or zone availability!
   */
  async validateDeliveryAddress(
    cafeId: string,
    input: {
      city?: string;
      barangay?: string;
      postalCode?: string;
      latitude?: number;
      longitude?: number;
      subtotal?: number;
    },
    db: Prisma.TransactionClient | typeof prisma = prisma
  ) {
    const cafe = await db.cafe.findUnique({
      where: { id: cafeId },
      select: { id: true, name: true, city: true, latitude: true, longitude: true },
    });
    const settings = await db.cafeStoreSettings.findUnique({ where: { cafeId } });
    const zones = await db.cafeDeliveryZone.findMany({
      where: { cafeId, active: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    if (!cafe) throw new AppError('Cafe not found', 404);
    if (!settings?.allowLocalDelivery) {
      return {
        supported: false,
        reason: 'Local delivery is not enabled by this cafe',
      };
    }

    const cityNorm = (input.city || '').trim().toLowerCase();
    const barangayNorm = (input.barangay || '').trim().toLowerCase();
    const postalNorm = (input.postalCode || '').trim().toLowerCase();
    const subtotal = Number(input.subtotal ?? 0);

    // Real Haversine distance ONLY if both cafe and customer coordinates are legitimately provided
    let computedDistanceKm: number | null = null;
    if (
      cafe.latitude !== null &&
      cafe.longitude !== null &&
      input.latitude !== undefined &&
      input.longitude !== undefined &&
      !isNaN(Number(input.latitude)) &&
      !isNaN(Number(input.longitude))
    ) {
      computedDistanceKm = calculateHaversineKm(
        Number(cafe.latitude),
        Number(cafe.longitude),
        Number(input.latitude),
        Number(input.longitude)
      );
    }

    if (zones.length === 0) {
      return {
        supported: false,
        reason: 'This cafe has not configured any active local delivery zones',
      };
    }

    let matchedZone: (typeof zones)[number] | null = null;
    for (const z of zones) {
      const hasCityRule = z.cities.length > 0;
      const hasBarangayRule = z.barangays.length > 0;
      const hasPostalRule = z.postalCodes.length > 0;
      const hasRadiusRule = z.maxRadiusKm !== null;

      if (!hasCityRule && !hasBarangayRule && !hasPostalRule && !hasRadiusRule) {
        continue;
      }

      let matches = true;
      if (hasCityRule) {
        matches = matches && Boolean(cityNorm && z.cities.some((c) => c.toLowerCase() === cityNorm));
      }
      if (hasBarangayRule) {
        matches =
          matches &&
          Boolean(
            barangayNorm &&
              z.barangays.some((b) => barangayNorm.includes(b.toLowerCase()) || b.toLowerCase().includes(barangayNorm))
          );
      }
      if (hasPostalRule) {
        matches = matches && Boolean(postalNorm && z.postalCodes.some((p) => p.toLowerCase() === postalNorm));
      }
      if (hasRadiusRule) {
        if (computedDistanceKm === null) {
          matches = false;
        } else {
          matches = matches && computedDistanceKm <= Number(z.maxRadiusKm);
        }
      }

      if (matches) {
        matchedZone = z;
        break;
      }
    }

    if (!matchedZone) {
      return {
        supported: false,
        distanceKm: computedDistanceKm,
        reason: 'Your delivery address is outside this cafe’s configured local delivery zones or radius',
      };
    }

    const effectiveMinOrder =
      matchedZone.minOrderAmount !== null
        ? Number(matchedZone.minOrderAmount)
        : settings.minimumOrderAmount !== null
        ? Number(settings.minimumOrderAmount)
        : null;

    if (effectiveMinOrder !== null && subtotal > 0 && subtotal < effectiveMinOrder) {
      return {
        supported: false,
        zoneId: matchedZone.id,
        zoneName: matchedZone.name,
        distanceKm: computedDistanceKm,
        minOrderAmount: effectiveMinOrder,
        reason: `Minimum order for delivery to ${matchedZone.name} is ₱${effectiveMinOrder.toFixed(2)}`,
      };
    }

    const freeThreshold =
      matchedZone.freeDeliveryThreshold !== null
        ? Number(matchedZone.freeDeliveryThreshold)
        : settings.freeDeliveryThreshold !== null
        ? Number(settings.freeDeliveryThreshold)
        : null;

    const baseFee = Number(matchedZone.fee);
    const deliveryFee =
      freeThreshold !== null && subtotal >= freeThreshold ? 0 : baseFee;

    const estimatedMinutes = matchedZone.estimatedMinutes ?? settings.deliveryEstimatedMinutes ?? null;
    const estimatedDeliveryAt =
      estimatedMinutes !== null
        ? new Date(Date.now() + (estimatedMinutes + (settings.pickupPrepMinutes ?? 15)) * 60 * 1000).toISOString()
        : null;

    return {
      supported: true,
      zoneId: matchedZone.id,
      zoneName: matchedZone.name,
      deliveryFee,
      baseFee,
      freeDeliveryThreshold: freeThreshold,
      minOrderAmount: effectiveMinOrder,
      distanceKm: computedDistanceKm,
      estimatedMinutes,
      estimatedDeliveryAt,
      deliveryInstructions: settings.deliveryInstructions || null,
    };
  }

  // =========================================================================
  // 3. SECURE PICKUP CODE VERIFICATION
  // =========================================================================

  async verifyPickupCode(
    verifierUserId: string,
    orderId: string,
    rawCode: string,
    note?: string
  ) {
    if (!rawCode || !rawCode.trim()) {
      throw new AppError('Pickup verification code is required', 400);
    }

    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: true,
        items: true,
        user: { select: { id: true, name: true, email: true } },
      },
    });
    if (!order) throw new AppError('Order not found', 404);

    await this.verifyOwnerAccess(verifierUserId, order.cafeId);

    if (order.fulfillmentMethod !== FulfillmentMethod.CAFE_PICKUP) {
      throw new AppError('Order is not a customer pickup order', 400);
    }
    if (!order.pickupCodeHash) {
      throw new AppError('This order does not have a pickup verification code configured', 400);
    }
    if (order.pickupVerifiedAt || order.fulfillmentStatus === FulfillmentStatus.PICKED_UP) {
      throw new AppError('Pickup verification code has already been used and cannot be reused', 409);
    }
    if (
      order.fulfillmentStatus === FulfillmentStatus.CANCELLED ||
      order.status === CafeOrderStatus.CANCELLED
    ) {
      throw new AppError('Cannot verify pickup for a cancelled order', 400);
    }

    if (order.pickupVerifyLockedUntil && new Date() < order.pickupVerifyLockedUntil) {
      throw new AppError(
        'Pickup verification temporarily locked due to too many failed attempts. Try again later.',
        429
      );
    }

    const candidateHash = hashPickupCode(rawCode);
    const isMatch = secureCompareHashes(candidateHash, order.pickupCodeHash);

    if (!isMatch) {
      const nextAttempts = (order.pickupVerifyAttempts || 0) + 1;
      const shouldLock = nextAttempts >= 5;
      await prisma.cafeOrder.update({
        where: { id: order.id },
        data: {
          pickupVerifyAttempts: nextAttempts,
          pickupVerifyLockedUntil: shouldLock ? new Date(Date.now() + 15 * 60 * 1000) : null,
        },
      });

      await auditService.log({
        actorUserId: verifierUserId,
        action: 'PICKUP_VERIFICATION_FAILED',
        entityType: 'CafeOrder',
        entityId: order.id,
        details: {
          orderNumber: order.orderNumber,
          attempts: nextAttempts,
          locked: shouldLock,
        },
      });

      throw new AppError(
        shouldLock
          ? 'Invalid pickup code. Too many failed attempts; verification locked for 15 minutes.'
          : `Invalid pickup verification code (${5 - nextAttempts} attempts remaining)`,
        400
      );
    }

    const now = new Date();
    const verifier = await prisma.user.findUnique({
      where: { id: verifierUserId },
      select: { id: true, name: true },
    });

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.cafeOrder.update({
        where: { id: order.id },
        data: {
          pickupVerifiedAt: now,
          pickupVerifiedByUserId: verifierUserId,
          pickupVerifyAttempts: 0,
          pickupVerifyLockedUntil: null,
          fulfillmentStatus: FulfillmentStatus.PICKED_UP,
          status: CafeOrderStatus.COMPLETED,
          completedAt: order.completedAt || now,
          statusHistory: {
            create: {
              fromStatus: order.status,
              toStatus: CafeOrderStatus.COMPLETED,
              notes: note
                ? `Pickup code verified by ${verifier?.name || 'Staff'}: ${sanitizePlainText(note)}`
                : `Pickup code verified by ${verifier?.name || 'Staff'}`,
              changedByUserId: verifierUserId,
            },
          },
          trackingEvents: {
            create: {
              eventType: DeliveryTrackingEventType.PICKED_UP,
              description: 'Customer pickup verified at cafe counter',
              internalNotes: note ? sanitizePlainText(note) : null,
              actorUserId: verifierUserId,
              actorName: verifier?.name || 'Cafe Staff',
              isPublic: true,
            },
          },
        },
        include: {
          items: true,
          statusHistory: { orderBy: { createdAt: 'desc' } },
          trackingEvents: { orderBy: { createdAt: 'asc' } },
        },
      });

      for (const item of order.items) {
        await tx.cafeInventoryTransaction.create({
          data: {
            cafeId: order.cafeId,
            productId: item.productId,
            variantId: item.variantId,
            type: InventoryTransactionType.ORDER_FULFILLED,
            quantity: 0,
            quantityBefore: 0,
            quantityAfter: 0,
            referenceType: 'STORE_ORDER_PICKUP',
            referenceId: order.id,
            reason: `Order ${order.orderNumber} picked up and verified`,
            createdByUserId: verifierUserId,
          },
        });
      }

      // Award loyalty points on verified pickup if program active
      try {
        const program = await tx.cafeLoyaltyProgram.findUnique({ where: { cafeId: order.cafeId } });
        if (program && program.status === LoyaltyProgramStatus.ACTIVE && order.userId) {
          let account = await tx.cafeLoyaltyAccount.findUnique({
            where: { programId_userId: { programId: program.id, userId: order.userId } },
          });
          if (!account) {
            account = await tx.cafeLoyaltyAccount.create({
              data: { programId: program.id, userId: order.userId },
            });
          }
          const pointsToAward = Math.max(1, Math.floor(Number(order.totalAmount) / 20));
          await LoyaltyService.recordLedgerTransaction(
            {
              accountId: account.id,
              type: 'EARN',
              points: pointsToAward,
              description: `Earned from verified pickup order #${order.orderNumber}`,
              referenceType: 'STORE_ORDER',
              referenceId: order.id,
              idempotencyKey: `loyalty-order-${order.id}`,
              createdByUserId: verifierUserId,
            },
            tx
          );
        }
      } catch (_) {}

      return updated;
    });

    await auditService.log({
      actorUserId: verifierUserId,
      action: 'PICKUP_VERIFIED',
      entityType: 'CafeOrder',
      entityId: order.id,
      details: { orderNumber: order.orderNumber, verifiedAt: now.toISOString() },
    });

    await fulfillmentNotificationService.notifyUserIdempotent({
      idempotencyKey: `order-picked-up:${order.id}`,
      userId: order.userId,
      email: order.customerEmail,
      title: `Pickup Verified (${order.orderNumber})`,
      message: `Your order ${order.orderNumber} at ${order.cafe.name} has been marked picked up.`,
      notificationType: 'ORDER_PICKED_UP',
      link: `/dashboard/orders/${order.id}`,
      template: EmailTemplate.ORDER_PICKED_UP,
      payload: {
        customerName: order.customerName,
        cafeName: order.cafe.name,
        orderNumber: order.orderNumber,
        verifiedAtText: now.toLocaleString('en-PH', { timeZone: order.pickupTimezone || 'Asia/Manila' }),
        orderUrl: `${CLIENT_BASE}/dashboard/orders/${order.id}`,
      },
    });

    return updatedOrder;
  }

  // =========================================================================
  // 4. FULFILLMENT STATE MACHINE & TRACKING EVENTS
  // =========================================================================

  async transitionFulfillmentStatus(
    actorUserId: string,
    orderId: string,
    input: {
      fulfillmentStatus: FulfillmentStatus;
      description?: string;
      location?: string;
      internalNotes?: string;
      trackingNumber?: string;
      carrierName?: string;
      cancelReason?: string;
      bypassRoleCheck?: boolean;
    }
  ) {
    const order = await prisma.cafeOrder.findUnique({
      where: { id: orderId },
      include: {
        cafe: true,
        items: true,
      },
    });
    if (!order) throw new AppError('Order not found', 404);

    if (!input.bypassRoleCheck) {
      await this.verifyOwnerAccess(actorUserId, order.cafeId);
    }

    const fromFulfillment = order.fulfillmentStatus;
    const toFulfillment = input.fulfillmentStatus;

    if (fromFulfillment === toFulfillment) {
      return order;
    }

    const allowedNext = VALID_FULFILLMENT_TRANSITIONS[fromFulfillment] || [];
    if (!allowedNext.includes(toFulfillment)) {
      throw new AppError(
        `Invalid fulfillment transition from ${fromFulfillment} to ${toFulfillment}`,
        400
      );
    }

    // Method-specific guards
    if (
      toFulfillment === FulfillmentStatus.READY_FOR_PICKUP ||
      toFulfillment === FulfillmentStatus.PICKED_UP
    ) {
      if (order.fulfillmentMethod !== FulfillmentMethod.CAFE_PICKUP) {
        throw new AppError(`Cannot transition non-pickup order to ${toFulfillment}`, 400);
      }
    }
    if (
      toFulfillment === FulfillmentStatus.READY_FOR_DISPATCH ||
      toFulfillment === FulfillmentStatus.OUT_FOR_DELIVERY
    ) {
      if (order.fulfillmentMethod !== FulfillmentMethod.LOCAL_DELIVERY) {
        throw new AppError(`Cannot transition ${order.fulfillmentMethod} order to ${toFulfillment}`, 400);
      }
    }

    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true },
    });

    // Map FulfillmentStatus -> corresponding CafeOrderStatus for backward compatibility
    let mappedOrderStatus: CafeOrderStatus = order.status;
    if (toFulfillment === FulfillmentStatus.PREPARING) mappedOrderStatus = CafeOrderStatus.PROCESSING;
    else if (toFulfillment === FulfillmentStatus.READY_FOR_PICKUP) mappedOrderStatus = CafeOrderStatus.READY_FOR_PICKUP;
    else if (toFulfillment === FulfillmentStatus.READY_FOR_DISPATCH) mappedOrderStatus = CafeOrderStatus.READY_TO_SHIP;
    else if (toFulfillment === FulfillmentStatus.OUT_FOR_DELIVERY || toFulfillment === FulfillmentStatus.SHIPPED)
      mappedOrderStatus = CafeOrderStatus.SHIPPED;
    else if (toFulfillment === FulfillmentStatus.DELIVERED) mappedOrderStatus = CafeOrderStatus.DELIVERED;
    else if (toFulfillment === FulfillmentStatus.PICKED_UP) mappedOrderStatus = CafeOrderStatus.COMPLETED;
    else if (toFulfillment === FulfillmentStatus.CANCELLED) mappedOrderStatus = CafeOrderStatus.CANCELLED;

    const eventTypeMap: Record<FulfillmentStatus, DeliveryTrackingEventType> = {
      UNFULFILLED: DeliveryTrackingEventType.ORDER_PREPARING,
      PREPARING: DeliveryTrackingEventType.ORDER_PREPARING,
      READY_FOR_PICKUP: DeliveryTrackingEventType.READY_FOR_PICKUP,
      READY_FOR_DISPATCH: DeliveryTrackingEventType.READY_FOR_DISPATCH,
      OUT_FOR_DELIVERY: DeliveryTrackingEventType.OUT_FOR_DELIVERY,
      SHIPPED: DeliveryTrackingEventType.CARRIER_SHIPPED,
      DELIVERED: DeliveryTrackingEventType.DELIVERED,
      PICKED_UP: DeliveryTrackingEventType.PICKED_UP,
      FULFILLMENT_FAILED: DeliveryTrackingEventType.DELIVERY_FAILED,
      CANCELLED: DeliveryTrackingEventType.FULFILLMENT_CANCELLED,
    };

    const now = new Date();
    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updateData: Prisma.CafeOrderUpdateInput = {
        fulfillmentStatus: toFulfillment,
        status: mappedOrderStatus,
        processedBy: { connect: { id: actorUserId } },
      };

      if (input.trackingNumber) updateData.trackingNumber = sanitizePlain(input.trackingNumber);
      if (input.carrierName) updateData.carrierName = sanitizePlainText(input.carrierName);
      if (input.cancelReason) updateData.cancelReason = sanitizePlainText(input.cancelReason);

      if (toFulfillment === FulfillmentStatus.PREPARING && !order.processedAt) updateData.processedAt = now;
      if (
        (toFulfillment === FulfillmentStatus.READY_FOR_PICKUP ||
          toFulfillment === FulfillmentStatus.READY_FOR_DISPATCH) &&
        !order.readyAt
      ) {
        updateData.readyAt = now;
      }
      if (
        (toFulfillment === FulfillmentStatus.OUT_FOR_DELIVERY || toFulfillment === FulfillmentStatus.SHIPPED) &&
        !order.shippedAt
      ) {
        updateData.shippedAt = now;
      }
      if (toFulfillment === FulfillmentStatus.DELIVERED || toFulfillment === FulfillmentStatus.PICKED_UP) {
        updateData.completedAt = order.completedAt || now;
        if (toFulfillment === FulfillmentStatus.PICKED_UP && !order.pickupVerifiedAt) {
          updateData.pickupVerifiedAt = now;
          updateData.pickupVerifiedBy = { connect: { id: actorUserId } };
        }
      }
      if (toFulfillment === FulfillmentStatus.CANCELLED) {
        updateData.cancelledAt = now;
        // Release reserved inventory back to stock on cancellation
        for (const item of order.items) {
          if (item.variantId) {
            const v = await tx.cafeProductVariant.findUnique({ where: { id: item.variantId } });
            if (v) {
              const newQty = v.stockQuantity + item.quantity;
              await tx.cafeProductVariant.update({ where: { id: v.id }, data: { stockQuantity: newQty } });
              await tx.cafeProduct.update({
                where: { id: item.productId },
                data: { stockQuantity: { increment: item.quantity }, status: ProductStatus.PUBLISHED },
              });
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: order.cafeId,
                  productId: item.productId,
                  variantId: item.variantId,
                  type: InventoryTransactionType.ORDER_RELEASED,
                  quantity: item.quantity,
                  quantityBefore: v.stockQuantity,
                  quantityAfter: newQty,
                  reason: `Released stock on fulfillment cancellation (${order.orderNumber})`,
                  createdByUserId: actorUserId,
                },
              });
            }
          } else {
            const p = await tx.cafeProduct.findUnique({ where: { id: item.productId } });
            if (p) {
              const newQty = p.stockQuantity + item.quantity;
              await tx.cafeProduct.update({
                where: { id: p.id },
                data: { stockQuantity: newQty, status: ProductStatus.PUBLISHED },
              });
              await tx.cafeInventoryTransaction.create({
                data: {
                  cafeId: order.cafeId,
                  productId: item.productId,
                  type: InventoryTransactionType.ORDER_RELEASED,
                  quantity: item.quantity,
                  quantityBefore: p.stockQuantity,
                  quantityAfter: newQty,
                  reason: `Released stock on fulfillment cancellation (${order.orderNumber})`,
                  createdByUserId: actorUserId,
                },
              });
            }
          }
        }
        await discountEngineService.releaseOrReverseOrderRedemptionsInTx(
          tx,
          order.id,
          input.cancelReason || 'Fulfillment cancelled',
          'CANCEL'
        );
      }

      if (mappedOrderStatus !== order.status) {
        await tx.cafeOrderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: order.status,
            toStatus: mappedOrderStatus,
            notes: input.description
              ? sanitizePlainText(input.description)
              : `Fulfillment status updated to ${toFulfillment}`,
            changedByUserId: actorUserId,
          },
        });
      }

      await tx.cafeOrderTrackingEvent.create({
        data: {
          orderId: order.id,
          eventType: eventTypeMap[toFulfillment],
          description: input.description
            ? sanitizePlainText(input.description)
            : `Order status: ${toFulfillment.replace(/_/g, ' ')}`,
          location: input.location ? sanitizePlainText(input.location) : null,
          internalNotes: input.internalNotes ? sanitizePlainText(input.internalNotes) : null,
          actorUserId,
          actorName: actor?.name || 'Cafe Staff',
          isPublic: true,
        },
      });

      return tx.cafeOrder.update({
        where: { id: order.id },
        data: updateData,
        include: {
          items: true,
          trackingEvents: { orderBy: { createdAt: 'asc' } },
          statusHistory: { orderBy: { createdAt: 'desc' } },
        },
      });
    });

    await auditService.log({
      actorUserId,
      action: 'FULFILLMENT_STATUS_UPDATED',
      entityType: 'CafeOrder',
      entityId: order.id,
      details: {
        orderNumber: order.orderNumber,
        fromFulfillment,
        toFulfillment,
      },
    });

    // Trigger idempotent milestone notifications
    if (toFulfillment === FulfillmentStatus.READY_FOR_PICKUP) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `order-ready-pickup:${order.id}`,
        userId: order.userId,
        email: order.customerEmail,
        title: `Order ${order.orderNumber} Ready for Pickup`,
        message: `Your order from ${order.cafe.name} is ready! Present your verification code at the counter.`,
        notificationType: 'ORDER_READY_FOR_PICKUP',
        link: `/dashboard/orders/${order.id}`,
        template: EmailTemplate.ORDER_READY_FOR_PICKUP,
        payload: {
          customerName: order.customerName,
          cafeName: order.cafe.name,
          orderNumber: order.orderNumber,
          pickupWindowText: order.pickupSlotStart
            ? new Date(order.pickupSlotStart).toLocaleString('en-PH', { timeZone: order.pickupTimezone || 'Asia/Manila' })
            : undefined,
          pickupCodeHint: order.pickupCodeHint || undefined,
          orderUrl: `${CLIENT_BASE}/dashboard/orders/${order.id}`,
        },
      });
    } else if (toFulfillment === FulfillmentStatus.DELIVERED) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `order-delivered:${order.id}`,
        userId: order.userId,
        email: order.customerEmail,
        title: `Order ${order.orderNumber} Delivered`,
        message: `Your order from ${order.cafe.name} has been delivered.`,
        notificationType: 'ORDER_DELIVERED',
        link: `/dashboard/orders/${order.id}`,
        template: EmailTemplate.ORDER_DELIVERED,
        payload: {
          customerName: order.customerName,
          cafeName: order.cafe.name,
          orderNumber: order.orderNumber,
          deliveredAtText: now.toLocaleString('en-PH', { timeZone: 'Asia/Manila' }),
          orderUrl: `${CLIENT_BASE}/dashboard/orders/${order.id}`,
        },
      });
    } else if (
      toFulfillment === FulfillmentStatus.OUT_FOR_DELIVERY ||
      toFulfillment === FulfillmentStatus.SHIPPED ||
      toFulfillment === FulfillmentStatus.FULFILLMENT_FAILED ||
      toFulfillment === FulfillmentStatus.READY_FOR_DISPATCH
    ) {
      await fulfillmentNotificationService.notifyUserIdempotent({
        idempotencyKey: `order-delivery-milestone:${order.id}:${toFulfillment}`,
        userId: order.userId,
        email: order.customerEmail,
        title: `Order ${order.orderNumber}: ${toFulfillment.replace(/_/g, ' ')}`,
        message: input.description || `Your order from ${order.cafe.name} is now ${toFulfillment.replace(/_/g, ' ')}.`,
        notificationType: 'ORDER_DELIVERY_UPDATE',
        link: `/dashboard/orders/${order.id}`,
        template: EmailTemplate.ORDER_DELIVERY_UPDATE,
        payload: {
          customerName: order.customerName,
          cafeName: order.cafe.name,
          orderNumber: order.orderNumber,
          statusLabel: toFulfillment.replace(/_/g, ' '),
          description: input.description || '',
          orderUrl: `${CLIENT_BASE}/dashboard/orders/${order.id}`,
        },
      });
    }

    return updatedOrder;
  }

  async addTrackingEvent(
    actorUserId: string,
    orderId: string,
    input: {
      eventType: DeliveryTrackingEventType;
      description: string;
      location?: string;
      internalNotes?: string;
      isPublic?: boolean;
    }
  ) {
    const order = await prisma.cafeOrder.findUnique({ where: { id: orderId }, include: { cafe: true } });
    if (!order) throw new AppError('Order not found', 404);
    await this.verifyOwnerAccess(actorUserId, order.cafeId);

    const actor = await prisma.user.findUnique({
      where: { id: actorUserId },
      select: { id: true, name: true },
    });

    const ev = await prisma.cafeOrderTrackingEvent.create({
      data: {
        orderId: order.id,
        eventType: input.eventType,
        description: sanitizePlainText(input.description),
        location: input.location ? sanitizePlainText(input.location) : null,
        internalNotes: input.internalNotes ? sanitizePlainText(input.internalNotes) : null,
        actorUserId,
        actorName: actor?.name || 'Cafe Staff',
        isPublic: input.isPublic ?? true,
      },
    });

    await auditService.log({
      actorUserId,
      action: 'TRACKING_EVENT_ADDED',
      entityType: 'CafeOrder',
      entityId: order.id,
      details: { eventType: input.eventType, isPublic: ev.isPublic },
    });

    return ev;
  }

  // =========================================================================
  // 5. OWNER FULFILLMENT DASHBOARD QUEUES
  // =========================================================================

  async getOwnerFulfillmentQueue(
    ownerUserId: string,
    cafeId: string,
    filters?: {
      queue?:
        | 'ALL'
        | 'NEW_ORDERS'
        | 'PREPARING'
        | 'PICKUP_READY'
        | 'DELIVERY_DISPATCH'
        | 'IN_TRANSIT'
        | 'COMPLETED'
        | 'FAILED';
      fulfillmentStatus?: FulfillmentStatus;
      fulfillmentMethod?: FulfillmentMethod;
      search?: string;
      page?: number;
      limit?: number;
    }
  ) {
    await this.verifyOwnerAccess(ownerUserId, cafeId);

    const page = Math.max(1, filters?.page || 1);
    const limit = Math.min(50, Math.max(1, filters?.limit || 20));
    const skip = (page - 1) * limit;

    const where: Prisma.CafeOrderWhereInput = { cafeId };
    if (filters?.fulfillmentStatus) where.fulfillmentStatus = filters.fulfillmentStatus;
    if (filters?.fulfillmentMethod) where.fulfillmentMethod = filters.fulfillmentMethod;
    if (filters?.search) {
      where.OR = [
        { orderNumber: { contains: filters.search, mode: 'insensitive' } },
        { customerName: { contains: filters.search, mode: 'insensitive' } },
        { customerEmail: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    if (filters?.queue && filters.queue !== 'ALL') {
      switch (filters.queue) {
        case 'NEW_ORDERS':
          where.fulfillmentStatus = FulfillmentStatus.UNFULFILLED;
          where.status = { not: CafeOrderStatus.CANCELLED };
          break;
        case 'PREPARING':
          where.fulfillmentStatus = FulfillmentStatus.PREPARING;
          break;
        case 'PICKUP_READY':
          where.fulfillmentMethod = FulfillmentMethod.CAFE_PICKUP;
          where.fulfillmentStatus = { in: [FulfillmentStatus.PREPARING, FulfillmentStatus.READY_FOR_PICKUP] };
          break;
        case 'DELIVERY_DISPATCH':
          where.fulfillmentMethod = { in: [FulfillmentMethod.LOCAL_DELIVERY, FulfillmentMethod.SHIPPING] };
          where.fulfillmentStatus = { in: [FulfillmentStatus.UNFULFILLED, FulfillmentStatus.PREPARING, FulfillmentStatus.READY_FOR_DISPATCH] };
          break;
        case 'IN_TRANSIT':
          where.fulfillmentStatus = { in: [FulfillmentStatus.OUT_FOR_DELIVERY, FulfillmentStatus.SHIPPED] };
          break;
        case 'COMPLETED':
          where.fulfillmentStatus = { in: [FulfillmentStatus.PICKED_UP, FulfillmentStatus.DELIVERED] };
          break;
        case 'FAILED':
          where.fulfillmentStatus = FulfillmentStatus.FULFILLMENT_FAILED;
          break;
      }
    }

    const [orders, total, queueCounts] = await Promise.all([
      prisma.cafeOrder.findMany({
        where,
        include: {
          items: true,
          payments: { orderBy: { createdAt: 'desc' }, take: 1 },
          trackingEvents: { orderBy: { createdAt: 'desc' }, take: 10 },
          returnRequests: { select: { id: true, returnNumber: true, status: true } },
          refunds: { select: { id: true, refundNumber: true, status: true, amount: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.cafeOrder.count({ where }),
      Promise.all([
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentStatus: FulfillmentStatus.UNFULFILLED, status: { not: CafeOrderStatus.CANCELLED } } }),
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentStatus: FulfillmentStatus.PREPARING } }),
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP, fulfillmentStatus: FulfillmentStatus.READY_FOR_PICKUP } }),
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentStatus: FulfillmentStatus.READY_FOR_DISPATCH } }),
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentStatus: { in: [FulfillmentStatus.OUT_FOR_DELIVERY, FulfillmentStatus.SHIPPED] } } }),
        prisma.cafeOrder.count({ where: { cafeId, fulfillmentStatus: FulfillmentStatus.FULFILLMENT_FAILED } }),
        prisma.cafeReturnRequest.count({ where: { cafeId, status: { in: ['REQUESTED', 'UNDER_REVIEW', 'ITEM_RECEIVED', 'INSPECTION_REQUIRED'] } } }),
        prisma.cafeOrderRefund.count({ where: { cafeId, status: { in: ['REQUESTED', 'PENDING_PROVIDER'] } } }),
      ]),
    ]);

    return {
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        fulfillmentStatus: o.fulfillmentStatus,
        fulfillmentMethod: o.fulfillmentMethod,
        paymentStatus: o.paymentStatus,
        paymentMethod: o.paymentMethod,
        subtotal: Number(o.subtotal),
        shippingFee: Number(o.shippingFee),
        deliveryFee: Number(o.deliveryFee),
        totalAmount: Number(o.totalAmount),
        totalRefundedAmount: Number(o.totalRefundedAmount),
        currency: o.currency,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        customerPhone: o.customerPhone,
        shippingAddress: o.shippingAddress,
        shippingCity: o.shippingCity,
        shippingPostalCode: o.shippingPostalCode,
        pickupSlotStart: o.pickupSlotStart,
        pickupSlotEnd: o.pickupSlotEnd,
        pickupTimezone: o.pickupTimezone,
        pickupCodeHint: o.pickupCodeHint,
        pickupVerifiedAt: o.pickupVerifiedAt,
        deliveryZoneName: o.deliveryZoneName,
        deliveryInstructions: o.deliveryInstructions,
        estimatedDeliveryAt: o.estimatedDeliveryAt,
        trackingNumber: o.trackingNumber,
        carrierName: o.carrierName,
        fulfillmentOverdueFlaggedAt: o.fulfillmentOverdueFlaggedAt,
        createdAt: o.createdAt,
        items: o.items.map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          variantName: it.variantName,
          quantity: it.quantity,
          returnedQuantity: it.returnedQuantity,
          unitPrice: Number(it.unitPrice),
          lineTotal: Number(it.lineTotal),
        })),
        trackingEvents: o.trackingEvents,
        returnRequests: o.returnRequests,
        refunds: o.refunds.map((r) => ({ ...r, amount: Number(r.amount) })),
      })),
      counts: {
        newOrders: queueCounts[0],
        preparing: queueCounts[1],
        pickupReady: queueCounts[2],
        awaitingDispatch: queueCounts[3],
        inTransit: queueCounts[4],
        failed: queueCounts[5],
        openReturns: queueCounts[6],
        pendingRefunds: queueCounts[7],
      },
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Decrypts the customer pickup code ONLY when requested by the authorized order owner & pickup is active.
   */
  getCustomerSafePickupCode(order: {
    userId: string | null;
    fulfillmentMethod: FulfillmentMethod;
    fulfillmentStatus: FulfillmentStatus;
    pickupVerifiedAt: Date | null;
    encryptedPickupCode: string | null;
  }, requestingUserId: string): string | null {
    if (!order.encryptedPickupCode || order.userId !== requestingUserId) return null;
    if (order.fulfillmentMethod !== FulfillmentMethod.CAFE_PICKUP) return null;
    if (order.fulfillmentStatus === FulfillmentStatus.CANCELLED) return null;
    try {
      return decryptPickupCode(order.encryptedPickupCode);
    } catch {
      return null;
    }
  }

  // =========================================================================
  // 6. ANALYTICS (Owner & Admin - No Customer PII / Addresses)
  // =========================================================================

  async getFulfillmentAndReturnsAnalytics(cafeId?: string) {
    const orderWhere: Prisma.CafeOrderWhereInput = cafeId ? { cafeId } : {};
    const returnWhere: Prisma.CafeReturnRequestWhereInput = cafeId ? { cafeId } : {};
    const refundWhere: Prisma.CafeOrderRefundWhereInput = cafeId ? { cafeId } : {};

    const [orders, returns, refunds, returnItems] = await Promise.all([
      prisma.cafeOrder.findMany({
        where: orderWhere,
        select: {
          currency: true,
          fulfillmentMethod: true,
          fulfillmentStatus: true,
          status: true,
          paymentStatus: true,
          totalAmount: true,
          createdAt: true,
          completedAt: true,
        },
      }),
      prisma.cafeReturnRequest.findMany({
        where: returnWhere,
        select: { status: true, reason: true },
      }),
      prisma.cafeOrderRefund.findMany({
        where: refundWhere,
        select: { currency: true, status: true, amount: true },
      }),
      prisma.cafeReturnItem.findMany({
        where: cafeId ? { returnRequest: { cafeId } } : {},
        select: { inspectionOutcome: true, inspectedQuantity: true, quantity: true },
      }),
    ]);

    const byMethod = {
      CUSTOMER_PICKUP: 0,
      LOCAL_DELIVERY: 0,
      SHIPPING: 0,
    };

    let pickupTotal = 0;
    let pickupCompleted = 0;
    let deliveryTotal = 0;
    let deliveryCompleted = 0;
    let failedDeliveries = 0;
    let fulfillmentDurationsMs: number[] = [];
    const grossSalesByCurrency: Record<string, number> = {};

    for (const o of orders) {
      if (o.fulfillmentMethod === FulfillmentMethod.CAFE_PICKUP) {
        byMethod.CUSTOMER_PICKUP++;
        pickupTotal++;
        if (o.fulfillmentStatus === FulfillmentStatus.PICKED_UP || o.status === CafeOrderStatus.COMPLETED) {
          pickupCompleted++;
        }
      } else if (o.fulfillmentMethod === FulfillmentMethod.LOCAL_DELIVERY) {
        byMethod.LOCAL_DELIVERY++;
        deliveryTotal++;
        if (o.fulfillmentStatus === FulfillmentStatus.DELIVERED || o.status === CafeOrderStatus.COMPLETED) {
          deliveryCompleted++;
        }
      } else {
        byMethod.SHIPPING++;
        deliveryTotal++;
        if (o.fulfillmentStatus === FulfillmentStatus.DELIVERED || o.status === CafeOrderStatus.COMPLETED) {
          deliveryCompleted++;
        }
      }

      if (o.fulfillmentStatus === FulfillmentStatus.FULFILLMENT_FAILED) {
        failedDeliveries++;
      }

      if (o.completedAt) {
        fulfillmentDurationsMs.push(Math.max(0, o.completedAt.getTime() - o.createdAt.getTime()));
      }

      if (o.paymentStatus === 'PAID' || o.status === CafeOrderStatus.COMPLETED) {
        grossSalesByCurrency[o.currency] =
          (grossSalesByCurrency[o.currency] || 0) + Number(o.totalAmount);
      }
    }

    const totalReturns = returns.length;
    const approvedOrAcceptedReturns = returns.filter((r) =>
      ['APPROVED', 'RETURN_INSTRUCTIONS_SENT', 'ITEM_IN_TRANSIT', 'ITEM_RECEIVED', 'INSPECTION_REQUIRED', 'ACCEPTED', 'REFUND_PENDING', 'REFUNDED', 'COMPLETED'].includes(
        r.status
      )
    ).length;
    const rejectedReturns = returns.filter((r) => r.status === 'REJECTED').length;

    const refundsByCurrency: Record<string, number> = {};
    for (const r of refunds) {
      if (r.status === 'CONFIRMED' || r.status === 'MANUAL_VERIFIED') {
        refundsByCurrency[r.currency] = (refundsByCurrency[r.currency] || 0) + Number(r.amount);
      }
    }

    let restockedUnits = 0;
    let nonRestockableUnits = 0;
    for (const ri of returnItems) {
      if (ri.inspectionOutcome === 'RESTOCKABLE') {
        restockedUnits += ri.inspectedQuantity || ri.quantity;
      } else if (ri.inspectionOutcome === 'NON_RESTOCKABLE') {
        nonRestockableUnits += ri.inspectedQuantity || ri.quantity;
      }
    }

    const avgFulfillmentHours =
      fulfillmentDurationsMs.length > 0
        ? Math.round(
            (fulfillmentDurationsMs.reduce((a, b) => a + b, 0) /
              fulfillmentDurationsMs.length /
              (1000 * 60 * 60)) *
              10
          ) / 10
        : 0;

    return {
      ordersByFulfillmentMethod: byMethod,
      pickupCompletionRate: pickupTotal > 0 ? Math.round((pickupCompleted / pickupTotal) * 1000) / 10 : 0,
      deliveryCompletionRate: deliveryTotal > 0 ? Math.round((deliveryCompleted / deliveryTotal) * 1000) / 10 : 0,
      failedDeliveriesCount: failedDeliveries,
      averageFulfillmentHours: avgFulfillmentHours,
      returnsCount: totalReturns,
      returnApprovalRate: totalReturns > 0 ? Math.round((approvedOrAcceptedReturns / totalReturns) * 1000) / 10 : 0,
      returnRejectionRate: totalReturns > 0 ? Math.round((rejectedReturns / totalReturns) * 1000) / 10 : 0,
      grossSalesByCurrency,
      refundTotalsByCurrency: refundsByCurrency,
      restockedQuantities: restockedUnits,
      nonRestockableQuantities: nonRestockableUnits,
    };
  }
}

export const fulfillmentService = new FulfillmentService();
