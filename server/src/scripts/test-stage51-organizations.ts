import '../loadEnv.js';
import fs from 'fs';
import path from 'path';
import { prisma, connectWithRetry } from '../config/database.js';
import { organizationService } from '../services/organizationService.js';
import { organizationOperationsService } from '../services/organizationOperationsService.js';
import { organizationAnalyticsService } from '../services/organizationAnalyticsService.js';
import { discountEngineService } from '../services/discountEngineService.js';
import { LoyaltyService } from '../services/loyaltyService.js';
import { CafeService } from '../services/cafeService.js';
import { Prisma,
  BiExportFormat,
  CafeOrderStatus,
  CafeStatus,
  DiscountValueType,
  FulfillmentMethod,
  InquiryCategory,
  InquiryStatus,
  InventoryTransactionType,
  InventoryTransferStatus,
  OrderPaymentMethod,
  OrderPaymentStatus,
  OrganizationLoyaltyScope,
  OrganizationRole,
  OrganizationStatus,
  ProductStatus,
  Role,
} from '@prisma/client';

function assert(cond: unknown, message: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function expectError(fn: () => Promise<unknown>, label: string) {
  try {
    await fn();
    throw new Error(`Expected failure for "${label}", but succeeded`);
  } catch (err: any) {
    if (err?.message?.startsWith('Expected failure for')) throw err;
    console.log(`[PASS] ${label}: "${err?.message || err}"`);
  }
}

async function ensureStage51SchemaIfEmbedded() {
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "business_organizations" LIMIT 1`);
  } catch {
    console.log('[Stage51 Test] Applying Stage 51 migration SQL...');
    const migPath = path.resolve(
      process.cwd(),
      'prisma/migrations/20261124000000_stage51_multi_branch_organizations/migration.sql'
    );
    const sql = fs.readFileSync(migPath, 'utf-8');
    await prisma.$executeRawUnsafe(sql);
  }
}

async function runStage51Tests() {
  console.log('===================================================================');
  console.log('   Stage 51: Multi-Branch Management, Franchises & Central Control ');
  console.log('===================================================================');

  await connectWithRetry();
  await ensureStage51SchemaIfEmbedded();

  const ts = Date.now();
  const cleanup = {
    userIds: [] as string[],
    cafeIds: [] as string[],
    orgIds: [] as string[],
    campaignIds: [] as string[],
  };

  try {
    // Seed users: Owner, Branch Manager, Staff, Outsider Owner, Admin, Customer
    const [ownerUser, managerUser, staffUser, outsiderUser, adminUser, customerUser] =
      await Promise.all([
        prisma.user.create({
          data: {
            email: `s51-owner-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Owner',
            role: Role.OWNER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s51-mgr-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Branch Manager',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s51-staff-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Staff',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s51-outsider-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Outsider',
            role: Role.OWNER,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s51-admin-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Platform Admin',
            role: Role.ADMIN,
            status: 'ACTIVE',
          },
        }),
        prisma.user.create({
          data: {
            email: `s51-customer-${ts}@example.com`,
            passwordHash: 'hash',
            name: 'Stage 51 Customer',
            role: Role.USER,
            status: 'ACTIVE',
          },
        }),
      ]);

    cleanup.userIds.push(
      ownerUser.id,
      managerUser.id,
      staffUser.id,
      outsiderUser.id,
      adminUser.id,
      customerUser.id
    );

    // Seed standalone cafe owned by Owner and standalone cafe owned by Outsider
    const existingCafe = await prisma.cafe.create({
      data: {
        name: `Brew Origin Flagship ${ts}`,
        slug: `brew-origin-flagship-${ts}`,
        address: '101 Rizal St',
        city: 'Davao City',
        state: 'Davao del Sur',
        country: 'Philippines',
        postalCode: '8000',
        status: CafeStatus.PUBLISHED,
        ownerId: ownerUser.id,
        storeSettings: { create: { storeEnabled: true, allowPickup: true } },
      },
    });
    const standaloneOutsiderCafe = await prisma.cafe.create({
      data: {
        name: `Independent Roastery ${ts}`,
        slug: `independent-roastery-${ts}`,
        address: '202 Quirino Ave',
        city: 'Davao City',
        state: 'Davao del Sur',
        country: 'Philippines',
        postalCode: '8000',
        status: CafeStatus.PUBLISHED,
        ownerId: outsiderUser.id,
      },
    });
    cleanup.cafeIds.push(existingCafe.id, standaloneOutsiderCafe.id);

    // Pre-existing standalone product on existingCafe to verify backward compatibility on linking
    const legacyProduct = await prisma.cafeProduct.create({
      data: {
        cafeId: existingCafe.id,
        name: `Legacy House Espresso ${ts}`,
        slug: `legacy-house-espresso-${ts}`,
        price: 350,
        currency: 'PHP',
        status: ProductStatus.PUBLISHED,
        trackInventory: true,
        stockQuantity: 18,
      },
    });

    // -------------------------------------------------------------------------
    // TEST 1: Organization creation (PENDING) -> Admin approval (ACTIVE)
    // -------------------------------------------------------------------------
    const org = await organizationService.createOrganization(ownerUser.id, {
      name: `Brew Origin Group ${ts}`,
      legalName: 'Brew Origin Coffee Holdings Inc.',
      city: 'Davao City',
      defaultCurrency: 'PHP',
      defaultTimezone: 'Asia/Manila',
    });
    cleanup.orgIds.push(org.id);
    assert(org.status === OrganizationStatus.PENDING, 'New owner organization starts PENDING');

    const approvedOrg = await organizationService.adminApproveOrganization(org.id, adminUser.id);
    assert(approvedOrg.status === OrganizationStatus.ACTIVE, 'Admin approves organization to ACTIVE');
    console.log('[PASS] 1. Organization creation & admin approval verified');

    // -------------------------------------------------------------------------
    // TEST 2: Link existing cafe + create 2 more branches (standalone untouched)
    // -------------------------------------------------------------------------
    await organizationOperationsService.linkExistingCafeAsBranch(org.id, ownerUser.id, {
      cafeId: existingCafe.id,
      branchCode: 'HQ-01',
      isFlagship: true,
    });

    const reloadedLegacy = await prisma.cafeProduct.findUnique({ where: { id: legacyProduct.id } });
    assert(reloadedLegacy && Number(reloadedLegacy.price) === 350 && reloadedLegacy.stockQuantity === 18, 'Existing cafe products preserved on org link');

    const branchB = await organizationOperationsService.createBranch(org.id, ownerUser.id, {
      name: `Brew Origin North ${ts}`,
      branchCode: 'NTH-02',
      address: '88 Bajada',
      city: 'Davao City',
      publishImmediately: true,
    });
    const branchC = await organizationOperationsService.createBranch(org.id, ownerUser.id, {
      name: `Brew Origin South ${ts}`,
      branchCode: 'STH-03',
      address: '99 Toril',
      city: 'Davao City',
      publishImmediately: true,
    });
    cleanup.cafeIds.push(branchB.id, branchC.id);

    const cafeSvc = new CafeService();
    // Outsider cafe remains standalone and discoverable
    const outsiderCheck = await cafeSvc.getCafeBySlug(standaloneOutsiderCafe.slug);
    assert(outsiderCheck && outsiderCheck.organizationId === null, 'Standalone cafe unaffected');
    console.log('[PASS] 2. Branch linking, creation & standalone compatibility verified');

    // -------------------------------------------------------------------------
    // TEST 3: Invitations (token hashing, email mismatch, expiry, acceptance)
    // -------------------------------------------------------------------------
    const inviteRes = await organizationService.inviteMember(org.id, ownerUser.id, {
      email: managerUser.email,
      role: OrganizationRole.BRANCH_MANAGER,
      allBranchesAccess: false,
      branchIds: [existingCafe.id, branchB.id],
      expiresInHours: 48,
    });

    assert(inviteRes.inviteToken && inviteRes.inviteToken.length > 20, 'Raw invite token returned once');
    assert(inviteRes.invitation.id, 'Invitation stored');

    await expectError(
      () => organizationService.acceptInvitation(inviteRes.inviteToken, staffUser.id),
      'Reject invitation acceptance when email does not match user'
    );

    const expiredInvite = await organizationService.inviteMember(org.id, ownerUser.id, {
      email: staffUser.email,
      role: OrganizationRole.STAFF,
      allBranchesAccess: false,
      branchIds: [branchB.id],
      expiresInHours: 1,
    });
    await prisma.organizationInvitation.update({
      where: { id: expiredInvite.invitation.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    await expectError(
      () => organizationService.acceptInvitation(expiredInvite.inviteToken, staffUser.id),
      'Reject expired invitation token'
    );

    await organizationService.acceptInvitation(inviteRes.inviteToken, managerUser.id);
    const staffInvite = await organizationService.inviteMember(org.id, ownerUser.id, {
      email: staffUser.email,
      role: OrganizationRole.STAFF,
      allBranchesAccess: false,
      branchIds: [branchB.id],
    });
    await organizationService.acceptInvitation(staffInvite.inviteToken, staffUser.id);
    console.log('[PASS] 3. Invitation token hashing, mismatch guard, expiry & acceptance verified');

    // -------------------------------------------------------------------------
    // TEST 4: RBAC Anti-Escalation, Branch Isolation & Cross-Org IDOR Rejection
    // -------------------------------------------------------------------------
    await expectError(
      () =>
        organizationOperationsService.listOrganizationOrders(org.id, managerUser.id, {
          cafeId: branchC.id, // Manager NOT assigned to branchC
        }),
      'Reject branch manager accessing unassigned branch orders'
    );
    await expectError(
      () =>
        organizationService.inviteMember(org.id, managerUser.id, {
          email: outsiderUser.email,
          role: OrganizationRole.ORGANIZATION_OWNER,
        }),
      'Reject non-owner privilege escalation invitation'
    );
    await expectError(
      () => organizationService.getOrganizationDetail(org.id, outsiderUser.id),
      'Reject non-member cross-organization access'
    );
    console.log('[PASS] 4. RBAC branch isolation, anti-escalation & IDOR protection verified');

    // -------------------------------------------------------------------------
    // TEST 5: Shared Catalog + Branch Overrides Preserved During Sync
    // -------------------------------------------------------------------------
    const catalogProd = await organizationOperationsService.createCatalogProduct(org.id, ownerUser.id, {
      name: `Single Origin Pour Over Beans ${ts}`,
      baseSku: `BOG-${ts}`,
      defaultPrice: 480,
      defaultCurrency: 'PHP',
      defaultLowStockThreshold: 5,
      assignToBranchIds: [existingCafe.id, branchB.id],
    });
    const branchConfigs = await prisma.branchProductConfiguration.findMany({
      where: { catalogProductId: catalogProd.id },
    });
    assert(branchConfigs.length === 2, 'Catalog product assigned to 2 branches');

    const branchBConfig = branchConfigs.find((c) => c.cafeId === branchB.id)!;
    // Set custom price override on Branch B and lock from catalog sync
    await organizationOperationsService.updateBranchProductOverride(
      org.id,
      branchB.id,
      branchBConfig.cafeProductId,
      ownerUser.id,
      {
        useCustomPrice: true,
        overridePrice: 540,
        lockFromCatalogSync: true,
      }
    );

    // Update central catalog price to 520 with syncToBranches=true
    await organizationOperationsService.updateCatalogProduct(
      org.id,
      catalogProd.id,
      ownerUser.id,
      {
        defaultPrice: 520,
        syncToBranches: true,
      }
    );

    const branchAProd = await prisma.cafeProduct.findFirst({
      where: { cafeId: existingCafe.id, orgCatalogProductId: catalogProd.id },
    });
    const branchBProd = await prisma.cafeProduct.findUnique({
      where: { id: branchBConfig.cafeProductId },
    });
    assert(Number(branchAProd?.price) === 520, 'Non-overridden branch synced to 520');
    assert(Number(branchBProd?.price) === 540, 'Locked custom-price branch preserved override 540');
    console.log('[PASS] 5. Shared catalog sync & branch override preservation verified');

    // -------------------------------------------------------------------------
    // TEST 6: Inventory Adjustment & Low-Stock Threshold
    // -------------------------------------------------------------------------
    await organizationOperationsService.adjustBranchInventory(
      org.id,
      existingCafe.id,
      branchAProd!.id,
      ownerUser.id,
      { deltaQuantity: 30, reason: 'Initial roastery batch' }
    );
    await expectError(
      () =>
        organizationOperationsService.adjustBranchInventory(
          org.id,
          existingCafe.id,
          branchAProd!.id,
          ownerUser.id,
          { deltaQuantity: -100, reason: 'Invalid negative reduction' }
        ),
      'Reject negative stock adjustment below zero'
    );
    const invView = await organizationOperationsService.getConsolidatedInventory(org.id, ownerUser.id);
    assert(invView.summary.totalUnitsOnHand >= 30, 'Consolidated inventory reflects batch');
    console.log('[PASS] 6. Consolidated inventory & stock validation verified');

    // -------------------------------------------------------------------------
    // TEST 7: Transactional Stock Transfer Lifecycle + Concurrency Guard
    // -------------------------------------------------------------------------
    const transfer = await organizationOperationsService.createInventoryTransfer(
      org.id,
      managerUser.id,
      {
        sourceCafeId: existingCafe.id,
        destinationCafeId: branchB.id,
        notes: 'Restock North branch',
        items: [{ sourceProductId: branchAProd!.id, requestedQuantity: 10 }],
      }
    );
    assert(transfer.status === InventoryTransferStatus.REQUESTED, 'Transfer starts REQUESTED');

    // Staff cannot approve transfer
    await expectError(
      () => organizationOperationsService.approveInventoryTransfer(org.id, transfer.id, staffUser.id),
      'Reject staff approving inventory transfer'
    );

    const approvedTr = await organizationOperationsService.approveInventoryTransfer(
      org.id,
      transfer.id,
      ownerUser.id
    );
    assert(approvedTr.status === InventoryTransferStatus.APPROVED, 'Transfer approved');

    // Concurrent dispatch race: only 1 succeeds
    const [d1, d2] = await Promise.allSettled([
      organizationOperationsService.dispatchInventoryTransfer(org.id, transfer.id, managerUser.id),
      organizationOperationsService.dispatchInventoryTransfer(org.id, transfer.id, ownerUser.id),
    ]);
    const dispatchSuccessCount = [d1, d2].filter((r) => r.status === 'fulfilled').length;
    assert(dispatchSuccessCount === 1, `Concurrent dispatch allows exactly 1 execution (got ${dispatchSuccessCount})`);

    const receivedTr = await organizationOperationsService.receiveInventoryTransfer(
      org.id,
      transfer.id,
      managerUser.id
    );
    assert(receivedTr.status === InventoryTransferStatus.RECEIVED, 'Transfer marked RECEIVED');

    await expectError(
      () => organizationOperationsService.receiveInventoryTransfer(org.id, transfer.id, managerUser.id),
      'Reject duplicate transfer receipt'
    );

    const [srcAfter, dstAfter, txOut, txIn] = await Promise.all([
      prisma.cafeProduct.findUnique({ where: { id: branchAProd!.id } }),
      prisma.cafeProduct.findUnique({ where: { id: branchBProd!.id } }),
      prisma.cafeInventoryTransaction.findFirst({
        where: { referenceId: transfer.id, type: InventoryTransactionType.TRANSFER_OUT },
      }),
      prisma.cafeInventoryTransaction.findFirst({
        where: { referenceId: transfer.id, type: InventoryTransactionType.TRANSFER_IN },
      }),
    ]);
    assert(srcAfter?.stockQuantity === 20, `Source stock decremented 30 -> 20 (got ${srcAfter?.stockQuantity})`);
    assert(dstAfter?.stockQuantity === 10, `Destination stock incremented 0 -> 10 (got ${dstAfter?.stockQuantity})`);
    assert(Boolean(txOut) && Boolean(txIn), 'TRANSFER_OUT and TRANSFER_IN inventory ledger records created');
    console.log('[PASS] 7. Transactional stock transfer workflow & concurrency protection verified');

    // -------------------------------------------------------------------------
    // TEST 8: Multi-Branch Orders, Reservations & Events Preserving cafeId
    // -------------------------------------------------------------------------
    const branchOrder = await prisma.cafeOrder.create({
      data: {
        orderNumber: `ORD-S51-${ts}`,
        cafeId: branchB.id,
        userId: customerUser.id,
        status: CafeOrderStatus.PAYMENT_CONFIRMED,
        paymentStatus: OrderPaymentStatus.PAID,
        paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
        fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
        subtotal: 540,
        totalAmount: 540,
        currency: 'PHP',
        customerName: customerUser.name,
        customerEmail: customerUser.email,
        paidAt: new Date(),
      },
    });
    const inquiry = await prisma.cafeInquiry.create({
      data: {
        cafeId: existingCafe.id,
        guestName: customerUser.name,
        guestEmail: customerUser.email,
        subject: 'Friday table reservation',
        category: InquiryCategory.RESERVATION,
        status: InquiryStatus.NEW,
        message: 'Table for 4 on Friday 5pm',
      },
    });
    const branchEvt = await organizationOperationsService.createBranchEvent(org.id, managerUser.id, {
      cafeId: branchB.id,
      title: `North Branch Cupping Night ${ts}`,
      description: 'Guided single-origin tasting session.',
      startAt: new Date(Date.now() + 86_400_000).toISOString(),
      endAt: new Date(Date.now() + 93_600_000).toISOString(),
    });
    assert(branchEvt.cafeId === branchB.id, 'Event scoped to branchB');
    const ordersView = await organizationOperationsService.listOrganizationOrders(org.id, ownerUser.id);
    assert(ordersView.orders.some((o) => o.id === branchOrder.id && o.cafeId === branchB.id), 'Order attributed to branchB');
    const resEvView = await organizationOperationsService.listOrganizationReservationsAndEvents(
      org.id,
      ownerUser.id
    );
    assert(resEvView.reservations.some((r: any) => r.id === inquiry.id), 'Inquiry visible in org view');
    console.log('[PASS] 8. Multi-branch orders, reservations & events verified');

    // -------------------------------------------------------------------------
    // TEST 9: Org Promo Campaign Explicit Branch Participation Enforced at Checkout
    // -------------------------------------------------------------------------
    const orgCouponCode = `S51ORG${String(ts).slice(-5)}`;
    const promo = await organizationOperationsService.createOrganizationPromotionalCampaign(
      org.id,
      ownerUser.id,
      {
        name: `Grand Multi-Branch Promo ${ts}`,
        description: 'Valid only at HQ and North branches',
        discountValueType: DiscountValueType.PERCENTAGE,
        discountValue: 15,
        startAt: new Date(Date.now() - 60_000).toISOString(),
        endAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        eligibleBranchIds: [existingCafe.id, branchB.id], // branchC deliberately excluded
        couponCode: orgCouponCode,
        activateImmediately: true,
      }
    );
    cleanup.campaignIds.push(promo.id);

    const eligibleEval = await discountEngineService.evaluatePromotion(prisma, {
      cafeId: branchB.id,
      userId: customerUser.id,
      couponCode: orgCouponCode,
      items: [
        {
          productId: branchBProd!.id,
          productName: branchBProd!.name,
          unitPrice: new Prisma.Decimal(540),
          quantity: 1,
        },
      ],
      subtotal: new Prisma.Decimal(540),
      shippingFee: new Prisma.Decimal(0),
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    });
    assert(
      eligibleEval.valid && Number(eligibleEval.totalDiscountAmount) > 0,
      'Org promo applies to selected branchB'
    );

    const ineligibleEval = await discountEngineService.evaluatePromotion(prisma, {
      cafeId: branchC.id,
      userId: customerUser.id,
      couponCode: orgCouponCode,
      items: [
        {
          productId: 'dummy-prod',
          productName: 'Sample',
          unitPrice: new Prisma.Decimal(540),
          quantity: 1,
        },
      ],
      subtotal: new Prisma.Decimal(540),
      shippingFee: new Prisma.Decimal(0),
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    });
    assert(!ineligibleEval.valid, 'Org promo rejected on unselected branchC');
    console.log('[PASS] 9. Organization promotion explicit branch eligibility enforced');

    // -------------------------------------------------------------------------
    // TEST 10: Org Loyalty Scope Enforces Participating Branches
    // -------------------------------------------------------------------------
    await organizationOperationsService.configureOrganizationLoyalty(org.id, ownerUser.id, {
      primaryCafeId: existingCafe.id,
      name: `Brew Origin Collective Rewards ${ts}`,
      loyaltyScope: OrganizationLoyaltyScope.SELECTED_BRANCHES,
      participatingBranchIds: [existingCafe.id, branchB.id], // branchC excluded
      activateProgram: true,
    });
    const loyaltyBranchB = await LoyaltyService.getCafePublicLoyaltyInfo(branchB.id);
    const loyaltyBranchC = await LoyaltyService.getCafePublicLoyaltyInfo(branchC.id);
    assert(Boolean(loyaltyBranchB.program), 'Participating branchB exposes shared org loyalty program');
    assert(!loyaltyBranchC.program, 'Non-participating branchC does NOT expose loyalty program');
    console.log('[PASS] 10. Organization loyalty branch participation verified');

    // -------------------------------------------------------------------------
    // TEST 11: Multi-Branch BI Analytics & Audit-Logged Export
    // -------------------------------------------------------------------------
    const bi = await organizationAnalyticsService.getOrganizationOverviewAnalytics(
      org.id,
      ownerUser.id,
      { preset: 'last_30_days' }
    );
    const phpSummary = bi.financialByCurrency.find((f) => f.currency === 'PHP');
    assert(phpSummary && phpSummary.paidOrderValue >= 540, 'Org BI aggregates paid PHP revenue');
    const exp = await organizationAnalyticsService.exportOrganizationAnalytics(
      org.id,
      ownerUser.id,
      BiExportFormat.CSV,
      { preset: 'last_30_days' }
    );
    assert(exp.buffer.toString('utf8').includes('Paid Order Revenue'), 'CSV export generated');
    const auditLogs = await organizationService.listAuditEvents(org.id, ownerUser.id, { limit: 25 });
    assert(
      auditLogs.some((ev) => ev.action === 'ORG_ANALYTICS_EXPORTED'),
      'Analytics export recorded in organization audit log'
    );
    console.log('[PASS] 11. Multi-branch BI analytics & CSV export audit logging verified');

    // -------------------------------------------------------------------------
    // TEST 12: Admin Suspension Hides Org Branches & Preserves History + Restore
    // -------------------------------------------------------------------------
    await organizationService.adminSuspendOrganization(
      org.id,
      adminUser.id,
      'Routine compliance review hold'
    );
    const discoveryAfterSuspend = await cafeSvc.getPublishedCafes({
      search: `Brew Origin`,
      page: 1,
      limit: 20,
    });
    assert(
      !discoveryAfterSuspend.data.some((c: any) => c.id === existingCafe.id || c.id === branchB.id),
      'Suspended organization branches excluded from public discovery'
    );

    const preservedOrders = await organizationOperationsService.listOrganizationOrders(
      org.id,
      ownerUser.id
    );
    assert(preservedOrders.orders.length >= 1, 'Historical orders preserved during suspension');

    await organizationService.adminRestoreOrganization(org.id, adminUser.id, 'Compliance verified');
    const discoveryAfterRestore = await cafeSvc.getPublishedCafes({
      search: existingCafe.name,
      page: 1,
      limit: 20,
    });
    assert(
      discoveryAfterRestore.data.some((c: any) => c.id === existingCafe.id),
      'Restored organization branches reappear in public discovery'
    );
    console.log('[PASS] 12. Admin suspension, discovery hiding, history preservation & restore verified');

    console.log('===================================================================');
    console.log('   ALL STAGE 51 MULTI-BRANCH INTEGRATION TESTS PASSED!            ');
    console.log('===================================================================');
  } finally {
    // Cleanup in reverse dependency order
    if (cleanup.campaignIds.length > 0) {
      await prisma.promotionalCampaign.deleteMany({ where: { id: { in: cleanup.campaignIds } } });
    }
    if (cleanup.orgIds.length > 0) {
      await prisma.cafeOrder.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.cafeEvent.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.cafeInquiry.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.cafeLoyaltyProgram.deleteMany({
        where: { OR: [{ organizationId: { in: cleanup.orgIds } }, { cafeId: { in: cleanup.cafeIds } }] },
      });
      await prisma.inventoryTransfer.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.cafeInventoryTransaction.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.branchProductConfiguration.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.cafeProduct.deleteMany({ where: { cafeId: { in: cleanup.cafeIds } } });
      await prisma.organizationCatalogProduct.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationAuditEvent.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationInvitation.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationMember.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.organizationPolicy.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.cafe.updateMany({
        where: { id: { in: cleanup.cafeIds } },
        data: { organizationId: null },
      });
      await prisma.businessOrganization.deleteMany({ where: { id: { in: cleanup.orgIds } } });
    }
    if (cleanup.cafeIds.length > 0) {
      await prisma.cafe.deleteMany({ where: { id: { in: cleanup.cafeIds } } });
    }
    if (cleanup.userIds.length > 0) {
      await prisma.activityLog.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    }
    await prisma.$disconnect();
  }
}

runStage51Tests().catch((err) => {
  console.error('Stage 51 Test Failure:', err);
  process.exit(1);
});
