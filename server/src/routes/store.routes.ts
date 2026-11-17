import { Router } from 'express';
import { storeController } from '../controllers/storeController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

// =========================================================================
// Public Catalog & Store Discovery
// =========================================================================

router.get('/products', optionalAuth, storeController.getPublicProducts);
router.get('/products/:slug', optionalAuth, storeController.getPublicProductBySlug);
router.get('/categories', optionalAuth, storeController.getCategories);
router.get('/cafes/:cafeId/settings', optionalAuth, storeController.getStoreSettings);

// =========================================================================
// Authenticated Customer Shopping Cart
// =========================================================================

router.get('/cart', requireAuth, storeController.getCart);
router.post('/cart/items', requireAuth, storeController.addToCart);
router.patch('/cart/items/:cartItemId', requireAuth, storeController.updateCartItem);
router.delete('/cart/items/:cartItemId', requireAuth, storeController.removeCartItem);

// =========================================================================
// Customer Checkout & Orders
// =========================================================================

router.post('/checkout', requireAuth, submissionRateLimit, storeController.checkout);
router.get('/orders', requireAuth, storeController.getCustomerOrders);
router.get('/orders/:orderId', requireAuth, storeController.getCustomerOrderDetails);
router.post('/orders/:orderId/payment-proof', requireAuth, submissionRateLimit, storeController.submitPaymentProof);
router.post('/orders/:orderId/cancel', requireAuth, storeController.cancelCustomerOrder);

export default router;
