import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { supportController } from '../controllers/supportController.js';
import { uploadSupportAttachment } from '../middleware/uploadMiddleware.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

router.use(requireAuth);

// Customer support routes
router.get('/linkable-records', supportController.getCustomerLinkableRecords);
router.get('/cases', supportController.listCustomerCases);
router.post('/cases', submissionRateLimit, supportController.createCustomerCase);
router.get('/cases/:caseId', supportController.getCustomerCaseById);
router.post('/cases/:caseId/messages', submissionRateLimit, supportController.addCustomerMessage);
router.post('/cases/:caseId/transition', submissionRateLimit, supportController.customerTransitionCase);

// Participant-authorized private attachment routes
router.post(
  '/cases/:caseId/attachments',
  submissionRateLimit,
  uploadSupportAttachment.single('file'),
  supportController.uploadAttachment
);
router.get('/attachments/:attachmentId', supportController.downloadAttachment);
router.delete('/attachments/:attachmentId', supportController.deleteAttachment);

export default router;
