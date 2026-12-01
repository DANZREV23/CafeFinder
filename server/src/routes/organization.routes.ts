import { Router } from 'express';
import { requireAuth } from '../middleware/authMiddleware.js';
import { organizationController } from '../controllers/organizationController.js';

const router = Router();

router.use(requireAuth);

// User's organizations, pending invitations & standalone cafes
router.get('/my', organizationController.listMyOrganizations);
router.post('/', organizationController.createOrganization);

// Invitation acceptance (by secure token or pending invite id matching user email)
router.post('/invitations/accept', organizationController.acceptInvitationByToken);
router.post('/invitations/:invitationId/accept', organizationController.acceptInvitationById);

// Organization-scoped endpoints (authorization & branch scoping enforced per request)
router.get('/:orgId', organizationController.getOrganizationDetail);
router.patch('/:orgId', organizationController.updateOrganizationProfile);
router.put('/:orgId/policies', organizationController.updateOrganizationPolicy);

// Members, invitations & ownership transfer
router.get('/:orgId/members', organizationController.listMembers);
router.post('/:orgId/invitations', organizationController.inviteMember);
router.post('/:orgId/invitations/:invitationId/revoke', organizationController.revokeInvitation);
router.patch('/:orgId/members/:memberId', organizationController.updateMember);
router.delete('/:orgId/members/:memberId', organizationController.revokeMember);
router.post('/:orgId/transfer-ownership', organizationController.transferOwnership);

// Audit logs
router.get('/:orgId/audit-logs', organizationController.listAuditEvents);

// Branches
router.get('/:orgId/branches', organizationController.listBranches);
router.post('/:orgId/branches', organizationController.createBranch);
router.post('/:orgId/branches/link', organizationController.linkBranch);
router.patch('/:orgId/branches/:cafeId', organizationController.updateBranch);
router.delete('/:orgId/branches/:cafeId', organizationController.unlinkBranch);

// Shared Product Catalog & Branch Overrides
router.get('/:orgId/catalog', organizationController.listCatalog);
router.post('/:orgId/catalog', organizationController.createCatalogProduct);
router.patch('/:orgId/catalog/:catalogProductId', organizationController.updateCatalogProduct);
router.post('/:orgId/catalog/:catalogProductId/assign', organizationController.assignCatalogToBranches);
router.put(
  '/:orgId/branches/:cafeId/products/:productId/override',
  organizationController.updateBranchProductOverride
);

// Inventory & Transactional Transfers
router.get('/:orgId/inventory', organizationController.getInventory);
router.post('/:orgId/branches/:cafeId/inventory/:productId/adjust', organizationController.adjustInventory);
router.get('/:orgId/transfers', organizationController.listTransfers);
router.post('/:orgId/transfers', organizationController.createTransfer);
router.post('/:orgId/transfers/:transferId/approve', organizationController.approveTransfer);
router.post('/:orgId/transfers/:transferId/reject', organizationController.rejectTransfer);
router.post('/:orgId/transfers/:transferId/dispatch', organizationController.dispatchTransfer);
router.post('/:orgId/transfers/:transferId/receive', organizationController.receiveTransfer);
router.post('/:orgId/transfers/:transferId/cancel', organizationController.cancelTransfer);

// Multi-Branch Orders, Reservations & Events
router.get('/:orgId/orders', organizationController.listOrders);
router.get('/:orgId/reservations-events', organizationController.listReservationsAndEvents);
router.post('/:orgId/events', organizationController.createBranchEvent);

// Organization Marketing, Promotions, Advertising & Loyalty
router.get('/:orgId/marketing', organizationController.listMarketing);
router.post('/:orgId/marketing/campaigns', organizationController.createPromotionalCampaign);
router.put('/:orgId/loyalty/configure', organizationController.configureLoyalty);

// Centralized Analytics & Exports
router.get('/:orgId/analytics', organizationController.getAnalytics);
router.get('/:orgId/analytics/export', organizationController.exportAnalytics);

export default router;
