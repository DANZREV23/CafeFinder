import { Router } from 'express';
import { AdminController } from '../controllers/adminController.js';
import { requireAuth, requireRole } from '../middleware/authMiddleware.js';
import { ClaimController } from '../controllers/claimController.js';
import { ChangeRequestController } from '../controllers/changeRequestController.js';
import { BlogPostController } from '../controllers/blogController.js';
import { CuratedListController } from '../controllers/listController.js';
import { MediaController } from '../controllers/mediaController.js';
import { EditorialController } from '../controllers/editorialController.js';
import { RedirectController } from '../controllers/redirectController.js';
import { TestimonialController } from '../controllers/testimonialController.js';
import { InquiryController } from '../controllers/inquiryController.js';
import { uploadMedia } from '../middleware/uploadMiddleware.js';
import { sandboxPaymentController } from '../controllers/sandboxPaymentController.js';

const router = Router();
const adminController = new AdminController();
const claimController = new ClaimController();
const changeRequestController = new ChangeRequestController();
const blogController = new BlogPostController();
const listController = new CuratedListController();
const mediaController = new MediaController();
const editorialController = new EditorialController();
const redirectController = new RedirectController();
const testimonialController = new TestimonialController();
const inquiryController = new InquiryController();

// All admin routes require authentication and ADMIN role
router.use(requireAuth);
router.use(requireRole('ADMIN'));

router.get('/inquiries', inquiryController.getAdminInquiries);
router.get('/inquiries/:id', inquiryController.getOwnerInquiryById);
router.patch('/inquiries/:id', inquiryController.updateOwnerInquiry);
router.post('/inquiries/:id/respond', inquiryController.respondToInquiry);

router.get('/claims', claimController.getAdminClaims);
router.get('/claims/:id', claimController.getAdminClaim);
router.post('/claims/:id/approve', claimController.approveClaim);
router.post('/claims/:id/reject', claimController.rejectClaim);
router.post('/claims/:id/reopen', claimController.reopenClaim);
router.get('/change-requests', changeRequestController.list);
router.get('/change-requests/:id', changeRequestController.get);
router.post('/change-requests/:id/approve', changeRequestController.approve);
router.post('/change-requests/:id/reject', changeRequestController.reject);

// Dashboard
router.get('/dashboard', adminController.getDashboardStats);
router.get('/overview', adminController.getDashboardStats);

// Cafe Submissions
router.get('/cafe-submissions', adminController.getSubmissions);
router.get('/submissions', adminController.getSubmissions);
router.get('/cafe-submissions/:id', adminController.getSubmissionById);
router.get('/submissions/:id', adminController.getSubmissionById);
router.post('/cafe-submissions/:id/approve', adminController.approveSubmission);
router.post('/submissions/:id/approve', adminController.approveSubmission);
router.post('/cafe-submissions/:id/reject', adminController.rejectSubmission);
router.post('/submissions/:id/reject', adminController.rejectSubmission);
router.post('/cafe-submissions/:id/reopen', adminController.reopenSubmission);
router.post('/submissions/:id/reopen', adminController.reopenSubmission);

// Reviews
router.get('/reviews', adminController.getReviews);
router.get('/reviews/:id', adminController.getReviewById);
router.post('/reviews/:id/approve', adminController.approveReview);
router.post('/reviews/:id/reject', adminController.rejectReview);
router.post('/reviews/:id/hide', adminController.hideReview);
router.post('/reviews/:id/restore', adminController.restoreReview);
router.post('/reviews/:id/remove', adminController.removeReview);
router.delete('/reviews/:reviewId/photos/:photoId', adminController.deleteReviewPhoto);

// Community Moderation: Reports, Photos, Responses, Integrity
router.get('/review-reports', adminController.getReviewReports);
router.post('/review-reports/:id/resolve', adminController.resolveReviewReport);
router.post('/review-reports/:id/dismiss', adminController.dismissReviewReport);

router.get('/review-photos', adminController.getReviewPhotos);
router.patch('/review-photos/:photoId/status', adminController.updateReviewPhotoStatus);

router.get('/review-responses', adminController.getReviewResponses);
router.patch('/review-responses/:responseId/status', adminController.updateReviewResponseStatus);

router.get('/integrity/ratings', adminController.checkRatingsIntegrity);
router.post('/integrity/ratings/repair', adminController.repairRatings);

router.get('/community/stats', adminController.getCommunityStats);

// Cafes
router.get('/cafes', adminController.getCafes);
router.get('/cafes/:id', adminController.getCafeById);
router.patch('/cafes/:id/status', adminController.updateCafeStatus);
router.patch('/cafes/:id/toggle-flag', adminController.toggleCafeFlag);
router.patch('/cafes/:id/payment-modes', adminController.updateCafePaymentModes);
router.put('/cafes/:id/payment-modes', adminController.updateCafePaymentModes);
router.patch('/cafes/:id/owner', adminController.updateCafeOwner);

// Users
router.get('/users', adminController.getUsers);
router.post('/users', adminController.createUser);
router.get('/users/:id', adminController.getUserById);
router.patch('/users/:id', adminController.updateUser);
router.put('/users/:id', adminController.updateUser);
router.patch('/users/:id/status', adminController.updateUserStatus);

// Collections
router.get('/collections', adminController.getCollections);
router.get('/collections/:id', adminController.getCollectionById);
router.delete('/collections/:id', adminController.deleteCollection);
router.patch('/collections/:id/visibility', adminController.updateCollectionVisibility);

// Activity Logs
router.get('/activity-logs', adminController.getActivityLogs);

// System Status
router.get('/system/status', adminController.getSystemStatus);
router.get('/system/diagnostics', adminController.getDiagnostics);
router.get('/system/security', adminController.getSecurityOverview);
router.get('/system/deployments', adminController.getDeployments);
router.get('/system/release', adminController.getReleaseMetadata);
router.get('/system/changelog', adminController.getChangelog);
router.post('/system/version/bump', adminController.bumpVersion);
router.post('/system/maintenance', adminController.toggleMaintenanceMode);
router.post('/system/metrics/reset', adminController.resetMetrics);
router.post('/system/backup', adminController.runBackup);
router.post('/system/cleanup', adminController.runCleanup);

// Operational Alerts
router.get('/system/alerts', adminController.getAlerts);
router.post('/system/alerts/:id/acknowledge', adminController.acknowledgeAlert);
router.post('/system/alerts/:id/resolve', adminController.resolveAlert);

// Maintenance Jobs
router.get('/system/jobs', adminController.getMaintenanceJobs);
router.get('/system/jobs/runs', adminController.getJobRuns);
router.post('/system/jobs/:jobName/run', adminController.runJob);

router.get('/system/data-integrity', adminController.getDataIntegrityReport);
router.get('/system/cafes/duplicates', adminController.findDuplicateCafes);
router.get('/system/cafes/find-duplicates', adminController.findDuplicateCafes);

// Blog Management
router.get('/blog', blogController.getAdminPosts);
router.get('/blog/:id', blogController.getById);
router.post('/blog', blogController.create);
router.patch('/blog/:id', blogController.update);
router.delete('/blog/:id', blogController.delete);
router.patch('/blog/:id/status', blogController.updateStatus);

// Curated List Management
router.get('/lists', listController.getAdminLists);
router.get('/lists/:id', listController.getById);
router.post('/lists', listController.create);
router.patch('/lists/:id', listController.update);
router.delete('/lists/:id', listController.delete);
router.patch('/lists/:id/status', listController.updateStatus);

// Testimonial Management
router.get('/testimonials', testimonialController.list);
router.get('/testimonials/:id', testimonialController.getById);
router.post('/testimonials', testimonialController.create);
router.patch('/testimonials/:id', testimonialController.update);
router.delete('/testimonials/:id', testimonialController.delete);

// Media Management
router.post('/media/upload', uploadMedia.fields([{ name: 'file', maxCount: 1 }, { name: 'image', maxCount: 1 }]), mediaController.upload);
router.post('/media', uploadMedia.fields([{ name: 'file', maxCount: 1 }, { name: 'image', maxCount: 1 }]), mediaController.upload);
router.get('/media', mediaController.list);
router.get('/media/orphans', mediaController.listOrphans);
router.get('/media/:id', mediaController.getById);
router.patch('/media/:id', mediaController.update);
router.delete('/media/:id', mediaController.delete);

// Editorial & Quality
router.get('/editorial/quality', editorialController.runQualityChecks);
router.get('/quality', editorialController.runQualityChecks);
router.post('/editorial/publish-scheduled', editorialController.triggerScheduledPublishing);
router.get('/editorial/revisions/:entityType/:entityId', editorialController.getRevisions);
router.post('/editorial/revisions/:revisionId/restore', editorialController.restoreRevision);

// Redirects
router.get('/redirects', redirectController.list);
router.post('/redirects', redirectController.create);
router.patch('/redirects/:id', redirectController.update);
router.delete('/redirects/:id', redirectController.delete);

// List Cafe Management
router.post('/lists/:id/cafes', listController.addCafe);
router.patch('/lists/:id/cafes/:cafeId', listController.updateCafe);
router.delete('/lists/:id/cafes/:cafeId', listController.removeCafe);

// Stage 43 Admin Loyalty Oversight
import { LoyaltyController } from '../controllers/loyaltyController.js';
const loyaltyController = new LoyaltyController();
router.get('/loyalty', loyaltyController.getAdminLoyaltyOverview);
router.get('/loyalty/audit', loyaltyController.getAdminLoyaltyOverview);
router.patch('/loyalty/programs/:programId/status', loyaltyController.adminUpdateProgramStatus);
router.patch('/loyalty/accounts/:accountId/status', loyaltyController.adminUpdateAccountStatus);
router.post('/loyalty/reconcile', loyaltyController.adminReconcileLedgers);

// Stage 44 Admin Gift Cards & Monetary Ledger Oversight
import { giftCardController } from '../controllers/giftCardController.js';
router.get('/gift-cards/audit', giftCardController.reconcileLedgers);
router.post('/gift-cards/reconcile', giftCardController.reconcileLedgers);
router.post('/gift-cards/expire', giftCardController.expireStaleCards);

// Stage 45 Admin Merchandise & Online Store Moderation
import { storeController } from '../controllers/storeController.js';
router.get('/store/products', storeController.getAdminProducts);
router.patch('/store/products/:productId/status', storeController.adminUpdateProductStatus);

// Admin Sandbox Payment Setup & Simulation per Enabled Cafe Payment Method
router.get('/sandbox-payments', sandboxPaymentController.listOverview);
router.patch('/sandbox-payments/:paymentId/status', sandboxPaymentController.updatePaymentStatus);
router.get('/cafes/:id/sandbox-payments', sandboxPaymentController.getCafeOverview);
router.put('/cafes/:id/sandbox-payments/configs/:method', sandboxPaymentController.upsertConfig);
router.delete('/cafes/:id/sandbox-payments/configs/:method', sandboxPaymentController.deleteConfig);
router.post('/cafes/:id/sandbox-payments/configs/generate', sandboxPaymentController.generateConfigs);
router.post('/cafes/:id/sandbox-payments/generate', sandboxPaymentController.generatePayment);

// Stage 46 Admin Order, Fulfillment, Returns & Dispute Oversight
import { fulfillmentController } from '../controllers/fulfillmentController.js';
router.get('/orders/analytics/summary', fulfillmentController.getAdminFulfillmentAnalytics);
router.get('/orders', fulfillmentController.getAdminOrders);
router.get('/orders/:orderId', fulfillmentController.getAdminOrderDetail);
router.post('/orders/:orderId/fulfillment/transition', fulfillmentController.transitionFulfillmentStatus);
router.patch('/returns/:returnId/dispute', fulfillmentController.adminOverrideReturnDispute);
router.post('/orders/:orderId/refunds', fulfillmentController.initiateRefund);
router.post('/refunds/:refundId/verify', fulfillmentController.confirmManualRefund);

// Stage 47 Admin Customer Support, Order Disputes & Resolution Center
import { supportController } from '../controllers/supportController.js';
router.get('/support/analytics', supportController.getAdminAnalytics);
router.get('/support/sla', supportController.getSlaConfigurations);
router.put('/support/sla/:priority', supportController.updateSlaConfiguration);
router.get('/support/cases', supportController.listAdminCases);
router.get('/support/cases/:caseId', supportController.getAdminCaseById);
router.post('/support/cases/:caseId/assign', supportController.assignAdminCase);
router.post('/support/cases/:caseId/messages', supportController.addAdminMessage);
router.patch('/support/cases/:caseId', supportController.adminUpdateCase);
router.post('/support/cases/:caseId/resolve', supportController.recordResolution);
router.delete('/support/cases/:caseId', supportController.deleteSupportCase);

// Stage 48 Admin Promotional Campaigns, Coupons, Stacking Policies & Redemptions
import { promotionMarketingController } from '../controllers/promotionMarketingController.js';
router.get('/promotions/campaigns', promotionMarketingController.getAdminCampaigns);
router.post('/promotions/campaigns', promotionMarketingController.createPlatformCampaign);
router.patch('/promotions/campaigns/:campaignId/moderate', promotionMarketingController.moderateCampaign);
router.get('/promotions/coupons', promotionMarketingController.getAdminCoupons);
router.patch('/promotions/coupons/:couponId/status', promotionMarketingController.adminUpdateCouponStatus);
router.get('/promotions/policies', promotionMarketingController.getPromotionPolicies);
router.put('/promotions/policies', promotionMarketingController.updatePromotionPolicies);
router.get('/promotions/redemptions', promotionMarketingController.getAdminRedemptions);

// Stage 49 Admin Cafe Advertising, Sponsored Listings & Billing Governance
import { advertisingController } from '../controllers/advertisingController.js';
router.get('/advertising/overview', advertisingController.getAdminOverview);
router.patch('/advertising/placements/:placementId', advertisingController.updatePlacementConfig);
router.patch('/advertising/campaigns/:campaignId/moderate', advertisingController.moderateCampaign);
router.post('/advertising/payments/:paymentId/verify', advertisingController.verifyPayment);
router.post('/advertising/payments/:paymentId/refund', advertisingController.refundPayment);
router.put('/advertising/advertisers/:cafeId', advertisingController.updateAdvertiserSettings);
router.patch('/advertising/events/:eventId/review', advertisingController.reviewSuspiciousEvent);

// Stage 50 Admin Business Intelligence, Executive Reporting & Data Quality
import { biAnalyticsController } from '../controllers/biAnalyticsController.js';
router.get('/analytics/executive', biAnalyticsController.getAdminExecutive);
router.get('/analytics/platform', biAnalyticsController.getAdminPlatformOperations);
router.post('/analytics/snapshot', biAnalyticsController.generateSnapshots);
router.get('/analytics/data-quality', biAnalyticsController.getDataQualityDiagnostics);
router.post('/analytics/data-quality/scan', biAnalyticsController.runDataQualityScan);
router.patch('/analytics/data-quality/:issueId', biAnalyticsController.updateDataQualityIssue);
router.post('/analytics/data-quality/repair', biAnalyticsController.executeDataQualityRepair);

// Stage 51 Admin Multi-Branch Organizations Governance
import { organizationController } from '../controllers/organizationController.js';
router.get('/organizations', organizationController.adminListOrganizations);
router.get('/organizations/:orgId', organizationController.adminGetOrganizationDetail);
router.post('/organizations/:orgId/approve', organizationController.adminApproveOrganization);
router.post('/organizations/:orgId/suspend', organizationController.adminSuspendOrganization);
router.post('/organizations/:orgId/restore', organizationController.adminRestoreOrganization);

export default router;


