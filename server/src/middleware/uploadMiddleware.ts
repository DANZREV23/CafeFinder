import multer from 'multer';
import path from 'path';
import crypto from 'crypto';
import {
  AVATAR_UPLOAD_DIR,
  OWNER_UPLOAD_DIR,
  REVIEW_UPLOAD_DIR,
  SUBMISSION_UPLOAD_DIR,
  MEDIA_UPLOAD_DIR,
  RETURN_UPLOAD_DIR,
  SUPPORT_UPLOAD_DIR,
  WORKFORCE_EVIDENCE_DIR,
  PROCUREMENT_DOCS_DIR,
  MAX_FILE_SIZE,
  SUPPORT_ATTACHMENT_MAX_SIZE,
  ALLOWED_MIME_TYPES,
  PROCUREMENT_DOCUMENT_MIME_TYPES,
} from '../config/upload.js';

function createStorage(destination: string, prefix = '') {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, destination);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      const uniqueName = `${prefix}${crypto.randomUUID()}${ext}`;
      cb(null, uniqueName);
    },
  });
}

function fileFilter(_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid file type. Allowed types: ${ALLOWED_MIME_TYPES.join(', ')}`));
  }
}

export const uploadAvatar = multer({
  storage: createStorage(AVATAR_UPLOAD_DIR),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadOwnerPhoto = multer({
  storage: createStorage(OWNER_UPLOAD_DIR),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadReviewPhoto = multer({
  storage: createStorage(REVIEW_UPLOAD_DIR),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadSubmissionPhoto = multer({
  storage: createStorage(SUBMISSION_UPLOAD_DIR),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadMedia = multer({
  storage: createStorage(MEDIA_UPLOAD_DIR),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadReturnPhoto = multer({
  storage: createStorage(RETURN_UPLOAD_DIR, 'temp-ret-'),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter,
});

export const uploadSupportAttachment = multer({
  storage: createStorage(SUPPORT_UPLOAD_DIR, 'sup-'),
  limits: { fileSize: SUPPORT_ATTACHMENT_MAX_SIZE },
  fileFilter,
});

export const uploadWorkforceEvidence = multer({
  storage: createStorage(WORKFORCE_EVIDENCE_DIR, 'wf-'),
  limits: { fileSize: SUPPORT_ATTACHMENT_MAX_SIZE },
  fileFilter,
});

function procurementFileFilter(_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) {
  if (PROCUREMENT_DOCUMENT_MIME_TYPES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error(`Invalid document type. Allowed types: ${PROCUREMENT_DOCUMENT_MIME_TYPES.join(', ')}`));
  }
}

export const uploadProcurementDocument = multer({
  storage: createStorage(PROCUREMENT_DOCS_DIR, 'po-doc-'),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: procurementFileFilter,
});
