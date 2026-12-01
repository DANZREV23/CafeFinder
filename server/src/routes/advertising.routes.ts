import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { optionalAuth } from '../middleware/authMiddleware.js';
import { advertisingController } from '../controllers/advertisingController.js';

const router = Router();

// Dedicated anti-abuse rate limiter for public impression/click/conversion endpoints
const adEventRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    success: false,
    error: { message: 'Ad interaction rate limit exceeded' },
  },
});

router.get('/placements', advertisingController.getPublicPlacements);
router.get('/serve', optionalAuth, advertisingController.serveAds);
router.post('/events/impression', adEventRateLimit, optionalAuth, advertisingController.recordImpression);
router.post('/events/click', adEventRateLimit, optionalAuth, advertisingController.recordClick);
router.post('/events/conversion', adEventRateLimit, optionalAuth, advertisingController.recordConversion);

export default router;
