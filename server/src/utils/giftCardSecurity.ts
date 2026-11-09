import crypto from 'crypto';

/**
 * Stage 44 — Cryptographically secure gift card code generation & hashing
 */

// Characters for human-friendly alphanumeric codes (omitting ambiguous characters 0, O, 1, I, L)
const CODE_CHARSET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/**
 * Generates a cryptographically random, high-entropy gift card code.
 * Example format: GC-9X4F-7K2M-B8WV
 */
export function generateGiftCardCode(): string {
  const bytes = crypto.randomBytes(12);
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += CODE_CHARSET[bytes[i] % CODE_CHARSET.length];
  }
  // Format as GC-XXXX-XXXX-XXXX
  return `GC-${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
}

/**
 * Produces a SHA-256 hash of a raw gift card code.
 * Only the hash is stored in the database.
 */
export function hashGiftCardCode(rawCode: string): string {
  const normalized = normalizeGiftCardCode(rawCode);
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Generates a short, non-sensitive masked hint (e.g. '****-B8WV').
 * Safe to display in owner POS lists or email summaries without revealing the full secret.
 */
export function getCodeHint(rawCode: string): string {
  const normalized = normalizeGiftCardCode(rawCode);
  const lastFour = normalized.slice(-4);
  return `****-${lastFour}`;
}

/**
 * Normalizes input codes (stripping spaces, hyphens, and converting to uppercase).
 */
export function normalizeGiftCardCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates a secure random claim token for direct email gifting links.
 */
export function generateClaimToken(): { token: string; hash: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, hash };
}

/**
 * Hashes a claim token for database lookup.
 */
export function hashClaimToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

/**
 * Constant-time comparison between two hash strings to prevent timing attacks.
 */
export function secureCompareHashes(a: string, b: string): boolean {
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/**
 * Derives a 32-byte key for AES-256-GCM.
 */
function getEncryptionKey(): Buffer {
  const secret = process.env.GIFT_CARD_ENCRYPTION_KEY || process.env.JWT_SECRET || 'cafefinder-davao-stage44-giftcard-secret-key-prod-2026';
  return crypto.createHash('sha256').update(secret).digest();
}

/**
 * Encrypts a raw gift card code using AES-256-GCM.
 * Output format: iv:authTag:ciphertext (hex encoded)
 */
export function encryptGiftCardCode(rawCode: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  let encrypted = cipher.update(rawCode, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const tag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${tag}:${encrypted}`;
}

/**
 * Decrypts a gift card code from an AES-256-GCM payload.
 */
export function decryptGiftCardCode(encryptedPayload: string): string {
  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Invalid encrypted payload format');
  }
  const [ivHex, tagHex, encryptedHex] = parts;
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

