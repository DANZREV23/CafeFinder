import path from 'path';
import fs from 'fs';

export const UPLOAD_DIR = path.join(process.cwd(), 'uploads');
export const REVIEW_UPLOAD_DIR = path.join(UPLOAD_DIR, 'reviews');
export const SUBMISSION_UPLOAD_DIR = path.join(UPLOAD_DIR, 'submissions');
export const OWNER_UPLOAD_DIR = path.join(UPLOAD_DIR, 'cafes');
export const AVATAR_UPLOAD_DIR = path.join(UPLOAD_DIR, 'avatars');
export const MEDIA_UPLOAD_DIR = path.join(UPLOAD_DIR, 'media');
export const RETURN_UPLOAD_DIR = path.join(UPLOAD_DIR, 'returns');

// Stage 47: Private storage outside /uploads so evidence is NEVER exposed via express.static
export const PRIVATE_STORAGE_DIR = path.join(process.cwd(), 'storage');
export const SUPPORT_UPLOAD_DIR = path.join(PRIVATE_STORAGE_DIR, 'support-attachments');
export const WORKFORCE_EVIDENCE_DIR = path.join(PRIVATE_STORAGE_DIR, 'workforce-evidence');
export const PROCUREMENT_DOCS_DIR = path.join(PRIVATE_STORAGE_DIR, 'procurement-documents');

// Ensure directories exist
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(REVIEW_UPLOAD_DIR)) {
  fs.mkdirSync(REVIEW_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(SUBMISSION_UPLOAD_DIR)) {
  fs.mkdirSync(SUBMISSION_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(OWNER_UPLOAD_DIR)) {
  fs.mkdirSync(OWNER_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(AVATAR_UPLOAD_DIR)) {
  fs.mkdirSync(AVATAR_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(MEDIA_UPLOAD_DIR)) {
  fs.mkdirSync(MEDIA_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(RETURN_UPLOAD_DIR)) {
  fs.mkdirSync(RETURN_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(SUPPORT_UPLOAD_DIR)) {
  fs.mkdirSync(SUPPORT_UPLOAD_DIR, { recursive: true });
}

if (!fs.existsSync(WORKFORCE_EVIDENCE_DIR)) {
  fs.mkdirSync(WORKFORCE_EVIDENCE_DIR, { recursive: true });
}

if (!fs.existsSync(PROCUREMENT_DOCS_DIR)) {
  fs.mkdirSync(PROCUREMENT_DOCS_DIR, { recursive: true });
}

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
export const SUPPORT_ATTACHMENT_MAX_MB = Math.max(1, Number(process.env.SUPPORT_ATTACHMENT_MAX_MB) || 5);
export const SUPPORT_ATTACHMENT_MAX_SIZE = SUPPORT_ATTACHMENT_MAX_MB * 1024 * 1024;
export const MAX_SUPPORT_ATTACHMENTS_PER_CASE = 10;
export const MAX_REVIEW_PHOTOS = 5;
export const MAX_SUBMISSION_PHOTOS = 5;
export const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const PROCUREMENT_DOCUMENT_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
