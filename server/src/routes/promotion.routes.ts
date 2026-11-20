import { Router } from 'express';
import { optionalAuth, requireAuth } from '../middleware/authMiddleware.js';
import { promotionMarketingController } from '../controllers/promotionMarketingController.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

// Public promotional discovery
router.get('/', promotionMarketingController.listPublicPromotions);
router.get('/:slug', promotionMarketingController.getPublicPromotionBySlug);
router.post('/track', optionalAuth, promotionMarketingController.trackEvent);

// Authenticated customer checkout quote & validation
router.post('/validate', requireAuth, submissionRateLimit, promotionMarketingController.validateCheckoutPromotion);

// Explicit marketing unsubscribe link endpoint
router.post('/unsubscribe/:token', promotionMarketingController.unsubscribeByToken);

export default router;
