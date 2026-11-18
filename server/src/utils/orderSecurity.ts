import crypto from 'crypto';

const CODE_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generates a cryptographically secure pickup verification code (e.g. PK-4F9K-2M8W).
 */
export function generatePickupCode(): string {
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += CODE_CHARSET[bytes[i] % CODE_CHARSET.length];
  }
  return `PK-${code.slice(0, 4)}-${code.slice(4, 8)}`;
}

export function normalizePickupCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashPickupCode(rawCode: string): string {
  const normalized = normalizePickupCode(rawCode);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function getPickupCodeHint(rawCode: string): string {
  const normalized = normalizePickupCode(rawCode);
  return `****-${normalized.slice(-4)}`;
}

function getPickupEncryptionKey(): Buffer {
  const secret =
    process.env.ORDER_PICKUP_ENCRYPTION_KEY ||
    process.env.GIFT_CARD_ENCRYPTION_KEY ||
    process.env.JWT_SECRET ||
    'cafefinder-stage46-pickup-encryption-key-dev';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptPickupCode(rawCode: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getPickupEncryptionKey(), iv);
  let encrypted = cipher.update(rawCode, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${tag}:${encrypted}`;
}

export function decryptPickupCode(encryptedPayload: string): string {
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted pickup code payload');
  }
  const [ivHex, tagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getPickupEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

export function secureCompareHashes(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length === 0 || bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Verifies an HMAC-SHA256 webhook signature (supports "sha256=<hex>" or raw "<hex>").
 */
export function verifyHmacSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  secret: string | undefined | null
): boolean {
  if (!signatureHeader || !secret) return false;
  try {
    const cleanSig = signatureHeader.trim().replace(/^sha256=/i, '');
    const expected = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    return secureCompareHashes(cleanSig, expected);
  } catch {
    return false;
  }
}

export function generateReturnNumber(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CF-RET-${dateStr}-${rand}`;
}

export function generateRefundNumber(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `CF-RFD-${dateStr}-${rand}`;
}

export function hashPayload(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
