import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError.js';

export function toCents(value: number | string | Prisma.Decimal | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const dec = new Prisma.Decimal(value);
  if (!dec.isFinite()) {
    throw new AppError('Invalid monetary amount', 400, 'INVALID_DECIMAL');
  }
  return dec.mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
}

export function fromCents(cents: number): Prisma.Decimal {
  return new Prisma.Decimal(Math.trunc(cents)).div(100).toDecimalPlaces(2);
}

export function decimalToNumber(value: Prisma.Decimal | number | string | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return Number(new Prisma.Decimal(value).toFixed(2));
}

export function validateIsoCurrency(code?: string, fallback = 'PHP'): string {
  const clean = (code || fallback).trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(clean)) {
    throw new AppError('Currency must be a valid 3-letter ISO 4217 code (e.g. PHP, USD)', 400, 'INVALID_CURRENCY');
  }
  return clean;
}

export function normalizeCompanyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.,'"/&()_-]+/g, ' ')
    .replace(/\b(inc|incorporated|corp|corporation|llc|ltd|limited|co|company|opc)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeEmail(email?: string | null): string | null {
  if (!email || !email.trim()) return null;
  return email.trim().toLowerCase();
}

export function normalizePhone(phone?: string | null): string | null {
  if (!phone || !phone.trim()) return null;
  const digits = phone.replace(/\D+/g, '');
  if (!digits) return null;
  // Normalize leading country code differences while retaining core subscriber digits
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function generateProcurementCode(prefix: 'SUP' | 'PR' | 'PO' | 'GR'): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${suffix}`;
}

export interface ComputedPoLineInput {
  unitPrice: number | string | Prisma.Decimal;
  orderedQuantity: number;
}

export interface ComputedPoTotals {
  lineTotals: Prisma.Decimal[];
  subtotal: Prisma.Decimal;
  discountAmount: Prisma.Decimal;
  taxRatePercent: Prisma.Decimal;
  taxAmount: Prisma.Decimal;
  shippingCost: Prisma.Decimal;
  grandTotal: Prisma.Decimal;
}

export function computePoTotals(params: {
  items: ComputedPoLineInput[];
  discountAmount?: number;
  taxRatePercent?: number;
  shippingCost?: number;
}): ComputedPoTotals {
  if (!params.items || params.items.length === 0) {
    throw new AppError('At least one line item is required', 400, 'EMPTY_LINE_ITEMS');
  }

  let subtotalCents = 0;
  const lineTotals: Prisma.Decimal[] = [];

  for (const item of params.items) {
    if (!Number.isInteger(item.orderedQuantity) || item.orderedQuantity <= 0) {
      throw new AppError('Line item ordered quantity must be a positive integer', 400, 'INVALID_QUANTITY');
    }
    const unitCents = toCents(item.unitPrice);
    if (unitCents < 0) {
      throw new AppError('Line item unit price cannot be negative', 400, 'INVALID_PRICE');
    }
    const lineCents = unitCents * item.orderedQuantity;
    subtotalCents += lineCents;
    lineTotals.push(fromCents(lineCents));
  }

  const discountCents = toCents(params.discountAmount ?? 0);
  if (discountCents < 0) {
    throw new AppError('Discount amount cannot be negative', 400, 'INVALID_DISCOUNT');
  }
  if (discountCents > subtotalCents) {
    throw new AppError('Discount amount cannot exceed purchase order subtotal', 400, 'DISCOUNT_EXCEEDS_SUBTOTAL');
  }

  const taxRate = new Prisma.Decimal(params.taxRatePercent ?? 0);
  if (!taxRate.isFinite() || taxRate.lt(0) || taxRate.gt(100)) {
    throw new AppError('Tax rate percentage must be between 0 and 100', 400, 'INVALID_TAX_RATE');
  }

  const shippingCents = toCents(params.shippingCost ?? 0);
  if (shippingCents < 0) {
    throw new AppError('Shipping cost cannot be negative', 400, 'INVALID_SHIPPING_COST');
  }

  const taxableBaseCents = subtotalCents - discountCents;
  const taxCents = new Prisma.Decimal(taxableBaseCents)
    .mul(taxRate)
    .div(100)
    .toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP)
    .toNumber();

  const grandTotalCents = taxableBaseCents + taxCents + shippingCents;

  return {
    lineTotals,
    subtotal: fromCents(subtotalCents),
    discountAmount: fromCents(discountCents),
    taxRatePercent: taxRate.toDecimalPlaces(2),
    taxAmount: fromCents(taxCents),
    shippingCost: fromCents(shippingCents),
    grandTotal: fromCents(grandTotalCents),
  };
}
