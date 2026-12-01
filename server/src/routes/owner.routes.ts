import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { OwnerController } from '../controllers/ownerController.js';
import { OwnerAnalyticsController } from '../controllers/ownerAnalyticsController.js';
import { InquiryController } from '../controllers/inquiryController.js';
import { LoyaltyController } from '../controllers/loyaltyController.js';
import { ClaimController } from '../controllers/claimController.js';
import { GiftCardController } from '../controllers/giftCardController.js';
import { storeController } from '../controllers/storeController.js';
import { fulfillmentController } from '../controllers/fulfillmentController.js';
import { supportController } from '../controllers/supportController.js';
import { promotionMarketingController } from '../controllers/promotionMarketingController.js';
import { advertisingController } from '../controllers/advertisingController.js';
import { biAnalyticsController } from '../controllers/biAnalyticsController.js';
import { uploadOwnerPhoto, uploadMedia } from '../middleware/uploadMiddleware.js';
import { submissionRateLimit, ownerActionRateLimit } from '../config/security.js';

const router = Router();
const controller = new OwnerController();
const analyticsController = new OwnerAnalyticsController();
const inquiryController = new InquiryController();
const loyaltyController = new LoyaltyController();
const claimController = new ClaimController();
const giftCardController = new GiftCardController();

router.use(requireAuth, requireRole('OWNER', 'ADMIN'));
router.get('/dashboard', controller.getDashboard);

// Owner Claims management
router.get('/claims', claimController.getMyClaims);
router.get('/claims/:id', claimController.getClaim);

// Customer Inquiries management
router.get('/inquiries', inquiryController.getOwnerInquiries);
router.get('/inquiries/:id', inquiryController.getOwnerInquiryById);
router.patch('/inquiries/:id', inquiryController.updateOwnerInquiry);
router.post('/inquiries/:id/respond', submissionRateLimit, inquiryController.respondToInquiry);
router.get('/cafes', controller.getCafes);
router.get('/cafes/:id', controller.getCafe);
router.get('/cafes/:cafeId/analytics', analyticsController.getAnalytics);
router.patch('/cafes/:id/business', submissionRateLimit, controller.updateBusiness);
router.patch('/cafes/:id/payment-modes', ownerActionRateLimit, controller.updatePaymentModes);
router.put('/cafes/:id/payment-modes', ownerActionRateLimit, controller.updatePaymentModes);
router.put('/cafes/:id/hours', submissionRateLimit, controller.updateHours);
router.put('/cafes/:id/amenities', submissionRateLimit, controller.updateAmenities);
router.get('/cafes/:id/reviews', controller.getReviews);
router.post('/cafes/:id/photos', submissionRateLimit, uploadOwnerPhoto.single('photo'), controller.uploadPhoto);
router.delete('/cafes/:id/photos/:photoId', controller.deletePhoto);
router.patch('/cafes/:id/photos/:photoId', submissionRateLimit, controller.updatePhotoMetadata);
router.post('/cafes/:id/photos/:photoId/cover', controller.setCoverPhoto);
router.get('/cafes/:id/change-requests', controller.getChangeRequests);
router.post('/cafes/:id/change-requests', submissionRateLimit, controller.createChangeRequest);
router.post('/change-requests/:requestId/cancel', controller.cancelChangeRequest);

// Menu management
router.get('/cafes/:id/menus', controller.getMenus);
router.post('/cafes/:id/menus', submissionRateLimit, controller.createMenu);
router.patch('/cafes/:id/menus/:menuId', submissionRateLimit, controller.updateMenu);
router.delete('/cafes/:id/menus/:menuId', controller.deleteMenu);

// Category management
router.post('/cafes/:id/menus/:menuId/categories', submissionRateLimit, controller.createCategory);
router.patch('/cafes/:id/categories/:categoryId', submissionRateLimit, controller.updateCategory);
router.delete('/cafes/:id/categories/:categoryId', controller.deleteCategory);

// Item management
router.post('/cafes/:id/categories/:categoryId/items', submissionRateLimit, controller.createMenuItem);
router.patch('/cafes/:id/items/:itemId', submissionRateLimit, controller.updateMenuItem);
router.delete('/cafes/:id/items/:itemId', controller.deleteMenuItem);

// Event management
router.get('/cafes/:id/events', controller.getEvents);
router.post('/cafes/:id/events', submissionRateLimit, controller.createEvent);
router.post('/cafes/:id/events/:eventId/publish', controller.publishEvent);
router.delete('/cafes/:id/events/:eventId', controller.deleteEvent);

// Special management
router.get('/cafes/:id/specials', controller.getSpecials);
router.post('/cafes/:id/specials', submissionRateLimit, controller.createSpecial);
router.post('/cafes/:id/specials/:specialId/publish', controller.publishSpecial);
router.delete('/cafes/:id/specials/:specialId', controller.deleteSpecial);

// Announcement management
router.get('/cafes/:id/announcements', controller.getAnnouncements);
router.post('/cafes/:id/announcements', submissionRateLimit, controller.createAnnouncement);
router.post('/cafes/:id/announcements/:announcementId/publish', controller.publishAnnouncement);
router.delete('/cafes/:id/announcements/:announcementId', controller.deleteAnnouncement);

router.post('/cafes/:id/notify-menu-update', controller.notifyMenuUpdate);

// Stage 43 Loyalty & Rewards Management
router.get('/loyalty/overview', loyaltyController.getOwnerLoyaltyOverview);
router.put('/loyalty/cafes/:cafeId/program', ownerActionRateLimit, loyaltyController.upsertOwnerProgram);
router.post('/loyalty/cafes/:cafeId/rewards', ownerActionRateLimit, loyaltyController.createOwnerReward);
router.patch('/loyalty/cafes/:cafeId/rewards/:rewardId', ownerActionRateLimit, loyaltyController.updateOwnerReward);
router.delete('/loyalty/cafes/:cafeId/rewards/:rewardId', ownerActionRateLimit, loyaltyController.deleteOwnerReward);
router.get('/loyalty/cafes/:cafeId/customers', loyaltyController.getOwnerCustomers);
router.post('/loyalty/cafes/:cafeId/points', ownerActionRateLimit, loyaltyController.issueOwnerPoints);
router.post('/loyalty/cafes/:cafeId/check-ins/:checkInId/review', ownerActionRateLimit, loyaltyController.reviewVisitCheckIn);
router.post('/loyalty/cafes/:cafeId/redemptions/:redemptionId/process', ownerActionRateLimit, loyaltyController.processOwnerRedemption);

// Stage 44 Gift Cards & Digital Vouchers Management
router.get('/gift-cards/cafes/:cafeId/products', giftCardController.getOwnerProducts);
router.post('/gift-cards/cafes/:cafeId/products', ownerActionRateLimit, giftCardController.createProduct);
router.patch('/gift-cards/products/:productId', ownerActionRateLimit, giftCardController.updateProduct);
router.get('/gift-cards/cafes/:cafeId/cards', giftCardController.getOwnerGiftCards);
router.post('/gift-cards/cafes/:cafeId/validate', ownerActionRateLimit, giftCardController.validateCode);
router.post('/gift-cards/cafes/:cafeId/redeem', ownerActionRateLimit, giftCardController.redeemGiftCard);
router.post('/gift-cards/cafes/:cafeId/issue-otc', ownerActionRateLimit, giftCardController.issueOverTheCounter);
router.post('/gift-cards/payments/:paymentId/confirm', ownerActionRateLimit, giftCardController.confirmPaymentAndIssue);
router.post('/gift-cards/:cardId/cancel', ownerActionRateLimit, giftCardController.cancelPendingCard);
router.post('/gift-cards/:cardId/suspend', ownerActionRateLimit, giftCardController.suspendCard);
router.post('/gift-cards/:cardId/reinstate', ownerActionRateLimit, giftCardController.reinstateCard);
router.get('/gift-cards/cafes/:cafeId/analytics', giftCardController.getOwnerAnalytics);

// Stage 45 Cafe Merchandise & Online Store Management
router.get('/store/cafes/:cafeId/products', storeController.getOwnerProducts);
router.post('/store/cafes/:cafeId/products/images/upload', ownerActionRateLimit, uploadMedia.single('image'), storeController.uploadProductImage);
router.post('/store/cafes/:cafeId/products', ownerActionRateLimit, storeController.createProduct);
router.patch('/store/products/:productId', ownerActionRateLimit, storeController.updateProduct);
router.delete('/store/products/:productId', ownerActionRateLimit, storeController.deleteProduct);
router.post('/store/cafes/:cafeId/products/:productId/inventory', ownerActionRateLimit, storeController.adjustInventory);
router.get('/store/cafes/:cafeId/inventory', storeController.getInventoryTransactions);
router.get('/store/cafes/:cafeId/orders', storeController.getOwnerOrders);
router.patch('/store/orders/:orderId/status', ownerActionRateLimit, storeController.updateOrderStatus);
router.post('/store/orders/:orderId/verify-payment', ownerActionRateLimit, storeController.verifyOrderPayment);
router.get('/store/cafes/:cafeId/settings', storeController.getOwnerStoreSettings);
router.put('/store/cafes/:cafeId/settings', ownerActionRateLimit, storeController.updateOwnerStoreSettings);
router.get('/store/cafes/:cafeId/analytics', storeController.getOwnerStoreAnalytics);
router.post('/store/cafes/:cafeId/categories', ownerActionRateLimit, storeController.createCategory);

// Stage 46 Advanced Order Fulfillment, Pickup Scheduling, Delivery Zones & Customer Returns
router.get('/store/cafes/:cafeId/pickup-windows', fulfillmentController.getPickupWindows);
router.put('/store/cafes/:cafeId/pickup-windows', ownerActionRateLimit, fulfillmentController.replacePickupWindows);
router.get('/store/cafes/:cafeId/delivery-zones', fulfillmentController.getDeliveryZones);
router.post('/store/cafes/:cafeId/delivery-zones', ownerActionRateLimit, fulfillmentController.createDeliveryZone);
router.patch('/store/delivery-zones/:zoneId', ownerActionRateLimit, fulfillmentController.updateDeliveryZone);
router.delete('/store/delivery-zones/:zoneId', ownerActionRateLimit, fulfillmentController.deleteDeliveryZone);

router.get('/store/cafes/:cafeId/fulfillment/queue', fulfillmentController.getFulfillmentQueue);
router.post('/store/orders/:orderId/fulfillment/transition', ownerActionRateLimit, fulfillmentController.transitionFulfillmentStatus);
router.post('/store/orders/:orderId/pickup/verify', ownerActionRateLimit, fulfillmentController.verifyPickupCode);
router.post('/store/orders/:orderId/tracking-events', ownerActionRateLimit, fulfillmentController.addTrackingEvent);

router.get('/store/cafes/:cafeId/returns', fulfillmentController.getOwnerReturns);
router.patch('/store/returns/:returnId/status', ownerActionRateLimit, fulfillmentController.updateReturnStatus);
router.post('/store/returns/:returnId/inspect', ownerActionRateLimit, fulfillmentController.inspectAndRestockReturn);
router.post('/store/orders/:orderId/refunds', ownerActionRateLimit, fulfillmentController.initiateRefund);
router.post('/store/refunds/:refundId/verify', ownerActionRateLimit, fulfillmentController.confirmManualRefund);
router.get('/store/cafes/:cafeId/refunds', fulfillmentController.getOwnerRefunds);

// Stage 47 Owner Support & Dispute Management
router.get('/support/analytics', supportController.getOwnerSupportAnalytics);
router.get('/support/cases', supportController.listOwnerCases);
router.get('/support/cases/:caseId', supportController.getOwnerCaseById);
router.post('/support/cases/:caseId/messages', ownerActionRateLimit, supportController.addOwnerMessage);
router.patch('/support/cases/:caseId/status', ownerActionRateLimit, supportController.ownerUpdateCaseStatus);

// Stage 48 Cafe Marketing, Campaigns, Coupons & Promotional Management
router.get('/marketing/cafes/:cafeId/campaigns', promotionMarketingController.getOwnerCampaigns);
router.post('/marketing/cafes/:cafeId/campaigns', ownerActionRateLimit, promotionMarketingController.createOwnerCampaign);
router.post('/marketing/banners/upload', ownerActionRateLimit, uploadMedia.single('image'), promotionMarketingController.uploadCampaignBanner);
router.patch('/marketing/campaigns/:campaignId', ownerActionRateLimit, promotionMarketingController.updateOwnerCampaign);
router.patch('/marketing/campaigns/:campaignId/status', ownerActionRateLimit, promotionMarketingController.updateOwnerCampaignStatus);
router.get('/marketing/cafes/:cafeId/coupons', promotionMarketingController.getOwnerCoupons);
router.post('/marketing/cafes/:cafeId/coupons', ownerActionRateLimit, promotionMarketingController.createOwnerCoupon);
router.get('/marketing/coupons/generate-code', promotionMarketingController.previewGeneratedCouponCode);
router.patch('/marketing/coupons/:couponId', ownerActionRateLimit, promotionMarketingController.updateOwnerCoupon);
router.patch('/marketing/coupons/:couponId/status', ownerActionRateLimit, promotionMarketingController.updateOwnerCouponStatus);
router.get('/marketing/cafes/:cafeId/analytics', promotionMarketingController.getOwnerMarketingAnalytics);

// Stage 49 Cafe Advertising, Sponsored Listings & Promotion Marketplace
router.get('/advertising/overview', advertisingController.getOwnerOverview);
router.post('/advertising/quote', ownerActionRateLimit, advertisingController.calculateQuote);
router.post('/advertising/creatives/upload', ownerActionRateLimit, uploadMedia.single('image'), advertisingController.uploadCreativeImage);
router.post('/advertising/campaigns', ownerActionRateLimit, advertisingController.createOwnerCampaign);
router.patch('/advertising/campaigns/:campaignId', ownerActionRateLimit, advertisingController.updateOwnerCampaign);
router.post('/advertising/campaigns/:campaignId/state', ownerActionRateLimit, advertisingController.changeOwnerCampaignState);
router.post('/advertising/payments/:paymentId/proof', ownerActionRateLimit, advertisingController.submitPaymentProof);
// Stage 50 Cafe Business Intelligence & Advanced Analytics (Owner Scope)
router.get('/analytics/cafes', biAnalyticsController.getOwnerCafes);
router.get('/analytics/overview', biAnalyticsController.getOwnerOverview);
router.get('/analytics/sales', biAnalyticsController.getOwnerSales);
router.get('/analytics/products', biAnalyticsController.getOwnerProducts);
router.get('/analytics/customers', biAnalyticsController.getOwnerCustomers);
router.get('/analytics/discovery', biAnalyticsController.getOwnerDiscovery);
router.get('/analytics/reviews', biAnalyticsController.getOwnerReviews);
router.get('/analytics/reservations', biAnalyticsController.getOwnerReservations);
router.get('/analytics/marketing', biAnalyticsController.getOwnerMarketing);
router.get('/analytics/loyalty', biAnalyticsController.getOwnerLoyaltyAndSupport);

router.get('/analytics/cafes/:cafeId/overview', biAnalyticsController.getOwnerOverview);
router.get('/analytics/cafes/:cafeId/sales', biAnalyticsController.getOwnerSales);
router.get('/analytics/cafes/:cafeId/products', biAnalyticsController.getOwnerProducts);
router.get('/analytics/cafes/:cafeId/customers', biAnalyticsController.getOwnerCustomers);
router.get('/analytics/cafes/:cafeId/discovery', biAnalyticsController.getOwnerDiscovery);
router.get('/analytics/cafes/:cafeId/reviews', biAnalyticsController.getOwnerReviews);
router.get('/analytics/cafes/:cafeId/reservations', biAnalyticsController.getOwnerReservations);
router.get('/analytics/cafes/:cafeId/marketing', biAnalyticsController.getOwnerMarketing);
router.get('/analytics/cafes/:cafeId/loyalty', biAnalyticsController.getOwnerLoyaltyAndSupport);

export default router;

