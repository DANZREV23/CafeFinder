import fs from 'fs';
import path from 'path';

export type VerifiedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';

/**
 * Inspects file magic bytes to confirm actual JPEG, PNG, or WebP file content
 * regardless of file extension or client-supplied MIME header.
 */
export function detectImageMimeFromBuffer(buf: Buffer): VerifiedImageMime | null {
  if (!buf || buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export async function verifyImageMagicBytes(filePath: string): Promise<VerifiedImageMime | null> {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const header = Buffer.alloc(16);
    const { bytesRead } = await handle.read(header, 0, 16, 0);
    if (bytesRead < 12) return null;
    return detectImageMimeFromBuffer(header.subarray(0, bytesRead));
  } finally {
    await handle.close();
  }
}

export function sanitizeDisplayFilename(rawName: string): string {
  const base = path.basename(rawName || 'attachment');
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_{2,}/g, '_');
  return cleaned.slice(0, 180) || 'attachment';
}

export function resolveSafeStoragePath(baseDir: string, storageKey: string): string {
  if (!storageKey || storageKey.includes('..') || storageKey.includes('/') || storageKey.includes('\\')) {
    throw new Error('Invalid storage key');
  }
  const safeBase = path.resolve(baseDir);
  const resolved = path.resolve(safeBase, path.basename(storageKey));
  if (!resolved.startsWith(safeBase + path.sep)) {
    throw new Error('Path traversal attempt rejected');
  }
  return resolved;
}
