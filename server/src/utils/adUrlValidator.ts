import { AppError } from '../utils/AppError.js';

const BLOCKED_SCHEMES = ['javascript:', 'data:', 'vbscript:', 'file:', 'about:', 'blob:'];
const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^::1$/,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
];

/**
 * Validates and normalizes an advertising creative destination URL or image URL.
 * Allows safe internal app-relative paths (`/cafes/...`, `/shop/...`, `/uploads/...`)
 * or explicit `https:` / `http:` URLs without embedded credentials or XSS protocols.
 */
export function validateSafeAdUrl(
  rawUrl: string | undefined | null,
  options: { allowRelative?: boolean; requireForExternal?: boolean; fieldName?: string } = {}
): string | null {
  const { allowRelative = true, fieldName = 'URL' } = options;
  if (!rawUrl || !String(rawUrl).trim()) return null;

  const trimmed = String(rawUrl).trim();
  if (/[\r\n\t\x00-\x1f\x7f]/.test(trimmed)) {
    throw new AppError(`${fieldName} contains invalid control characters`, 400);
  }
  if (trimmed.length > 1000) {
    throw new AppError(`${fieldName} exceeds maximum allowed length`, 400);
  }

  const lower = trimmed.toLowerCase();
  for (const scheme of BLOCKED_SCHEMES) {
    if (lower.startsWith(scheme) || lower.includes(scheme)) {
      throw new AppError(`${fieldName} uses an unsafe URL scheme`, 400);
    }
  }

  // Relative route inside CafeFinder SPA (e.g. /cafes/slug, /shop/products/slug, /uploads/ads/...)
  if (trimmed.startsWith('/')) {
    if (!allowRelative) {
      throw new AppError(`${fieldName} must be a full http(s) URL`, 400);
    }
    // Disallow protocol-relative //evil.com
    if (trimmed.startsWith('//')) {
      throw new AppError(`${fieldName} cannot be protocol-relative`, 400);
    }
    return trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new AppError(`${fieldName} must be a valid relative path (/...) or http(s) URL`, 400);
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new AppError(`${fieldName} must use http or https protocol`, 400);
  }

  if (parsed.username || parsed.password) {
    throw new AppError(`${fieldName} cannot contain embedded credentials`, 400);
  }

  for (const pat of PRIVATE_HOST_PATTERNS) {
    if (pat.test(parsed.hostname)) {
      throw new AppError(`${fieldName} cannot point to a private network address`, 400);
    }
  }

  return parsed.toString();
}

export function validateSafeDestinationUrl(rawUrl: string): string {
  const validated = validateSafeAdUrl(rawUrl, { allowRelative: true, fieldName: 'Destination URL' });
  if (!validated) {
    throw new AppError('Destination URL is required for advertising creative', 400);
  }
  return validated;
}

export function validateSafeMediaUrl(rawUrl?: string | null, fieldName = 'Creative image URL'): string | null {
  if (!rawUrl || !String(rawUrl).trim()) return null;
  return validateSafeAdUrl(rawUrl, { allowRelative: true, fieldName });
}
