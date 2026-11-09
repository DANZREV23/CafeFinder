import { Router } from 'express';
import { giftCardController } from '../controllers/giftCardController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

// Public Discovery
router.get('/products', optionalAuth, giftCardController.getPublicProducts);
router.get('/cafes/:cafeId/products', optionalAuth, giftCardController.getCafeProducts);

// Customer Purchase & Claiming
router.post('/purchase', optionalAuth, submissionRateLimit, giftCardController.purchaseGiftCard);
router.post('/claim', optionalAuth, submissionRateLimit, giftCardController.claimGiftCardByToken);

// Customer Authenticated Wallet & Digital Cards
router.get('/my-cards', requireAuth, giftCardController.getMyGiftCards);
router.get('/:id', requireAuth, giftCardController.getGiftCardDetails);
router.post('/:id/reveal', requireAuth, giftCardController.revealGiftCardCode);
router.post('/payments/:paymentId/proof', requireAuth, submissionRateLimit, giftCardController.submitPaymentProof);

export default router;
