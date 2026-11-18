import { Router } from 'express';
import { storeController } from '../controllers/storeController.js';
import { fulfillmentController } from '../controllers/fulfillmentController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { uploadReturnPhoto } from '../middleware/uploadMiddleware.js';
import { submissionRateLimit } from '../config/security.js';

const router = Router();

// =========================================================================
// Public Catalog & Store Discovery
// =========================================================================

router.get('/products', optionalAuth, storeController.getPublicProducts);
router.get('/products/:slug', optionalAuth, storeController.getPublicProductBySlug);
router.get('/categories', optionalAuth, storeController.getCategories);
router.get('/cafes/:cafeId/settings', optionalAuth, storeController.getStoreSettings);
router.get('/cafes/:cafeId/pickup-slots', optionalAuth, fulfillmentController.getPickupSlots);
router.post('/cafes/:cafeId/delivery/validate', optionalAuth, fulfillmentController.validateDelivery);

// =========================================================================
// Authenticated Customer Shopping Cart
// =========================================================================

router.get('/cart', requireAuth, storeController.getCart);
router.post('/cart/items', requireAuth, storeController.addToCart);
router.patch('/cart/items/:cartItemId', requireAuth, storeController.updateCartItem);
router.delete('/cart/items/:cartItemId', requireAuth, storeController.removeCartItem);

// =========================================================================
// Customer Checkout, Orders & Returns
// =========================================================================

router.post('/checkout', requireAuth, submissionRateLimit, storeController.checkout);
router.get('/orders', requireAuth, storeController.getCustomerOrders);
router.get('/orders/:orderId', requireAuth, storeController.getCustomerOrderDetails);
router.post('/orders/:orderId/payment-proof', requireAuth, submissionRateLimit, storeController.submitPaymentProof);
router.post('/orders/:orderId/cancel', requireAuth, storeController.cancelCustomerOrder);

router.post('/returns/upload-photo', requireAuth, submissionRateLimit, uploadReturnPhoto.single('image'), fulfillmentController.uploadReturnPhoto);
router.post('/orders/:orderId/returns', requireAuth, submissionRateLimit, fulfillmentController.createReturnRequest);
router.post('/returns/:returnId/cancel', requireAuth, fulfillmentController.cancelCustomerReturn);
router.post('/returns/:returnId/tracking', requireAuth, fulfillmentController.submitCustomerReturnTracking);

export default router;

