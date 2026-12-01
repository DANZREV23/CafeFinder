import '../loadEnv.js';
import fs from 'fs';
import path from 'path';
import { prisma, connectWithRetry } from '../config/database.js';
import { adServingService } from '../services/adServingService.js';
import { advertisingService } from '../services/advertisingService.js';
import { validateSafeDestinationUrl, validateSafeMediaUrl } from '../utils/adUrlValidator.js';
import {
  AdAdvertiserStatus,
  AdCampaignStatus,
  AdCampaignType,
  AdConversionStatus,
  AdConversionType,
  AdCreativeFormat,
  AdPaymentStatus,
  AdPlacementType,
  AdPricingModel,
  CafeStatus,
  FulfillmentMethod,
  OrderPaymentMethod,
  OrderPaymentStatus,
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

async function ensureStage49SchemaIfEmbedded() {
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "advertising_placements" LIMIT 1`);
  } catch {
    console.log('[Stage49 Test] Applying Stage 49 migration SQL...');
    const migPath = path.resolve(
      process.cwd(),
      'prisma/migrations/20261122000000_stage49_cafe_advertising/migration.sql'
    );
    const sql = fs.readFileSync(migPath, 'utf-8');
    await prisma.$executeRawUnsafe(sql);
  }
}

async function runStage49Tests() {
  console.log('===================================================================');
  console.log('   Stage 49: Cafe Advertising, Sponsored Listings & Marketplace    ');
  console.log('===================================================================');

  await connectWithRetry();
  await ensureStage49SchemaIfEmbedded();
  await adServingService.ensureDefaultPlacements();

  const ts = Date.now();

  // Setup isolated test actors
  const admin = await prisma.user.upsert({
    where: { email: 'admin-st49@cafefinder.local' },
    update: { role: Role.ADMIN, status: 'ACTIVE' },
    create: {
      email: 'admin-st49@cafefinder.local',
      name: 'Stage 49 Admin',
      role: Role.ADMIN,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerA = await prisma.user.upsert({
    where: { email: 'ownera-st49@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownera-st49@cafefinder.local',
      name: 'Stage 49 Owner A',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerB = await prisma.user.upsert({
    where: { email: 'ownerb-st49@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownerb-st49@cafefinder.local',
      name: 'Stage 49 Owner B',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer-st49@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'customer-st49@cafefinder.local',
      name: 'Stage 49 Customer',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const cafeA = await prisma.cafe.create({
    data: {
      name: `Roastery Alpha St49 ${ts}`,
      slug: `roastery-alpha-st49-${ts}`,
      description: 'Specialty pour-over cafe in Davao',
      address: '123 Bonifacio St',
      city: 'Davao City',
      state: 'Davao del Sur',
      postalCode: '8000',
      country: 'Philippines',
      status: CafeStatus.PUBLISHED,
      ownerId: ownerA.id,
      priceRange: 2,
      ratingAverage: 4.8,
      reviewCount: 24,
      verified: true,
    },
  });

  const cafeB = await prisma.cafe.create({
    data: {
      name: `Brew Studio Beta St49 ${ts}`,
      slug: `brew-studio-beta-st49-${ts}`,
      description: 'Matcha & espresso lounge',
      address: '456 Torres St',
      city: 'Davao City',
      state: 'Davao del Sur',
      postalCode: '8000',
      country: 'Philippines',
      status: CafeStatus.PUBLISHED,
      ownerId: ownerB.id,
      priceRange: 3,
      ratingAverage: 4.7,
      reviewCount: 15,
      verified: true,
    },
  });

  const prodA = await prisma.cafeProduct.create({
    data: {
      cafeId: cafeA.id,
      name: `Mount Apo Single Origin ${ts}`,
      slug: `mount-apo-st49-${ts}`,
      price: 420,
      currency: 'PHP',
      status: ProductStatus.PUBLISHED,
      stockQuantity: 25,
    },
  });

  // -------------------------------------------------------------------------
  // 1. Unsafe URL validation & PHP currency enforcement
  // -------------------------------------------------------------------------
  await expectError(async () => validateSafeDestinationUrl('javascript:alert(1)'), 'Block javascript: destination URL');
  await expectError(async () => validateSafeDestinationUrl('data:text/html,<script>'), 'Block data: destination URL');
  await expectError(async () => validateSafeDestinationUrl('http://127.0.0.1:8080/internal'), 'Block localhost SSRF URL');
  await expectError(async () => validateSafeDestinationUrl('http://192.168.1.10/admin'), 'Block RFC1918 SSRF URL');
  await expectError(async () => validateSafeMediaUrl('//evil.com/banner.png', 'Image'), 'Block protocol-relative URL');
  assert(validateSafeDestinationUrl(`/cafes/${cafeA.slug}`) === `/cafes/${cafeA.slug}`, 'Valid relative destination accepted');

  // -------------------------------------------------------------------------
  // 2. Pricing quote validation & PHP currency check
  // -------------------------------------------------------------------------
  const homepagePlacement = await prisma.advertisingPlacement.findUniqueOrThrow({
    where: { key: AdPlacementType.HOMEPAGE_FEATURED },
  });
  const now = new Date();
  const in5Days = new Date(now.getTime() + 5 * 86400_000);
  const fixedQuote = advertisingService.calculateCampaignQuote({
    placement: homepagePlacement,
    campaignType: AdCampaignType.FEATURED_CAFE,
    pricingModel: AdPricingModel.FIXED_DURATION,
    creativeFormat: AdCreativeFormat.CAFE_CARD,
    startAt: now,
    endAt: in5Days,
  });
  assert(fixedQuote.durationDays === 5, 'Fixed duration days computed');
  assert(
    fixedQuote.totalAmount.toNumber() === Number(homepagePlacement.fixedDailyRate) * 5,
    'Fixed duration quote multiplies daily rate by days'
  );

  // -------------------------------------------------------------------------
  // 3. Campaign creation + strict payment/moderation activation gate
  // -------------------------------------------------------------------------
  const createdA = await advertisingService.createOwnerCampaign(ownerA.id, {
    cafeId: cafeA.id,
    placementKey: AdPlacementType.HOMEPAGE_FEATURED,
    campaignType: AdCampaignType.FEATURED_CAFE,
    pricingModel: AdPricingModel.FIXED_DURATION,
    name: `Homepage Spotlight ${ts}`,
    startAt: new Date(now.getTime() - 60_000),
    endAt: in5Days,
    timezone: 'Asia/Manila',
    targetCities: ['Davao City'],
    creative: {
      format: AdCreativeFormat.CAFE_CARD,
      headline: 'Mount Apo Reserve Pour-Over',
      subheadline: 'Fresh morning roast in Davao City',
      ctaText: 'Visit Cafe',
      destinationUrl: `/cafes/${cafeA.slug}`,
      imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800',
    },
  });

  // Unpaid & unapproved campaign must NEVER serve
  let servedBeforeApproval = await adServingService.serveAds({
    placementKey: AdPlacementType.HOMEPAGE_FEATURED,
    sessionKey: `s49-check-${ts}`,
  });
  assert(
    !servedBeforeApproval.ads.some((a) => a.campaignId === createdA.campaign.id),
    'Pending/unpaid campaign must NOT serve'
  );

  // Approve creatively first -> still unpaid -> must remain APPROVED (NOT ACTIVE) and NOT serve
  const modApproved = await advertisingService.moderateCampaign(admin.id, createdA.campaign.id, {
    decision: 'APPROVE',
    notes: 'Creative verified',
  });
  assert(modApproved.status === AdCampaignStatus.APPROVED, 'Approved unpaid campaign waits on payment');
  servedBeforeApproval = await adServingService.serveAds({
    placementKey: AdPlacementType.HOMEPAGE_FEATURED,
    sessionKey: `s49-check2-${ts}`,
  });
  assert(
    !servedBeforeApproval.ads.some((a) => a.campaignId === createdA.campaign.id),
    'Approved-but-unpaid campaign must NOT serve without payment or admin comp'
  );

  // Submit manual payment proof with idempotency, then verify payment as admin -> promotes to ACTIVE!
  const proofRes1 = await advertisingService.submitManualPaymentProof(ownerA.id, createdA.payment.id, {
    paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
    providerReference: `GCASH-ST49-${ts}`,
    idempotencyKey: `idem-st49-${ts}`,
  });
  assert(proofRes1.status === AdPaymentStatus.PROCESSING, 'Payment transitions to PROCESSING');
  const verifiedPay = await advertisingService.verifyAdvertisingPayment(admin.id, createdA.payment.id, {
    approved: true,
    providerReference: `GCASH-ST49-${ts}`,
  });
  assert(verifiedPay.status === AdPaymentStatus.PAID, 'Admin verification marks payment PAID');

  const campAfterPay = await prisma.advertisingCampaign.findUniqueOrThrow({ where: { id: createdA.campaign.id } });
  assert(campAfterPay.status === AdCampaignStatus.ACTIVE, 'Paid + Approved active-window campaign auto-activates');

  // Verify ad now serves with transparent Sponsored label!
  const servedActive = await adServingService.serveAds({
    placementKey: AdPlacementType.HOMEPAGE_FEATURED,
    sessionKey: `s49-live-${ts}`,
  });
  const adA = servedActive.ads.find((a) => a.campaignId === createdA.campaign.id);
  assert(Boolean(adA), 'Paid + Approved active campaign serves on HOMEPAGE_FEATURED');
  assert(adA!.isSponsored === true && adA!.sponsoredLabel === 'Sponsored', 'Sponsored label & flag enforced');

  // Confirm serving alone does NOT fabricate impressions
  const campCountAfterServeOnly = await prisma.advertisingCampaign.findUniqueOrThrow({
    where: { id: createdA.campaign.id },
  });
  assert(campCountAfterServeOnly.impressionCount === 0, 'Serving an ad NEVER increments impressionCount');

  // -------------------------------------------------------------------------
  // 4. Genuine Viewability & 15-min Impression Deduplication + Fraud Burst
  // -------------------------------------------------------------------------
  const lowViewImp = await advertisingService.recordImpression({
    campaignId: createdA.campaign.id,
    creativeId: createdA.creative.id,
    visibilityRatio: 0.25,
    visibleDurationMs: 1200,
    sessionKey: `s49-viewer1-${ts}`,
    visitorIp: '10.1.1.1',
    visitorUa: 'Mozilla/5.0',
  });
  assert(!lowViewImp.valid && lowViewImp.reason === 'BELOW_VIEWABILITY_THRESHOLD', 'Low visibility impression rejected');

  const shortDwellImp = await advertisingService.recordImpression({
    campaignId: createdA.campaign.id,
    creativeId: createdA.creative.id,
    visibilityRatio: 0.9,
    visibleDurationMs: 400,
    sessionKey: `s49-viewer1-${ts}`,
    visitorIp: '10.1.1.1',
    visitorUa: 'Mozilla/5.0',
  });
  assert(!shortDwellImp.valid && shortDwellImp.reason === 'BELOW_VIEWABILITY_THRESHOLD', 'Short dwell impression rejected');

  const validImp1 = await advertisingService.recordImpression({
    campaignId: createdA.campaign.id,
    creativeId: createdA.creative.id,
    visibilityRatio: 0.85,
    visibleDurationMs: 1400,
    sessionKey: `s49-viewer1-${ts}`,
    visitorIp: '10.1.1.1',
    visitorUa: 'Mozilla/5.0',
    pagePath: '/',
  });
  assert(validImp1.valid === true, 'Genuine visible impression recorded as valid');

  const dupImp = await advertisingService.recordImpression({
    campaignId: createdA.campaign.id,
    creativeId: createdA.creative.id,
    visibilityRatio: 0.85,
    visibleDurationMs: 1400,
    sessionKey: `s49-viewer1-${ts}`,
    visitorIp: '10.1.1.1',
    visitorUa: 'Mozilla/5.0',
    pagePath: '/',
  });
  assert(!dupImp.valid && dupImp.duplicate === true, 'Duplicate impression within 15m window deduped');

  // -------------------------------------------------------------------------
  // 5. CPC Budget Cap, Daily Spend Cap & Parallel Concurrent Click Race Test
  // -------------------------------------------------------------------------
  const explorePlacement = await prisma.advertisingPlacement.findUniqueOrThrow({
    where: { key: AdPlacementType.EXPLORE_SPONSORED },
  });
  const cpcRate = Number(explorePlacement.cpcRate); // e.g., 12 PHP
  const cpcBudget = Math.max(Number(explorePlacement.minBudget), cpcRate * 3); // enough for fixed budget test
  // Let's set exact unitRate * 2 budget if minBudget allows or adjust placement temporarily?
  // Better: test with minBudget and verify total spent never exceeds budgetAmount!
  const createdCpc = await advertisingService.createOwnerCampaign(ownerB.id, {
    cafeId: cafeB.id,
    placementKey: AdPlacementType.EXPLORE_SPONSORED,
    campaignType: AdCampaignType.SPONSORED_CAFE,
    pricingModel: AdPricingModel.COST_PER_CLICK,
    name: `CPC Race Test ${ts}`,
    startAt: new Date(now.getTime() - 60_000),
    endAt: in5Days,
    budgetAmount: cpcBudget,
    creative: {
      format: AdCreativeFormat.CAFE_CARD,
      headline: 'Late-Night Matcha & Espresso Bar',
      ctaText: 'View Cafe',
      destinationUrl: `/cafes/${cafeB.slug}`,
      imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800',
    },
  });

  // Approve with Audited Admin Comp Override
  const compApproved = await advertisingService.moderateCampaign(admin.id, createdCpc.campaign.id, {
    decision: 'APPROVE',
    adminCompApproved: true,
    adminCompReason: 'Stage 49 QA verification grant',
  });
  assert(compApproved.status === AdCampaignStatus.ACTIVE, 'Admin comp override activates approved campaign cleanly');

  // Click burst fraud test from SAME visitor hash (> 5 clicks in 2 minutes)
  const fraudResults: any[] = [];
  for (let i = 0; i < 6; i++) {
    fraudResults.push(
      await advertisingService.recordClick({
        campaignId: createdCpc.campaign.id,
        creativeId: createdCpc.creative.id,
        sessionKey: `fraud-sess-${ts}`,
        visitorIp: '203.1.2.3',
        visitorUa: 'BotAgent/1.0',
      })
    );
  }
  assert(fraudResults[0].valid === true, 'First valid click billed');
  assert(fraudResults[1].duplicate === true && fraudResults[1].chargedAmount === 0, '5-min duplicate click not billed');
  assert(fraudResults[5].suspicious === true && fraudResults[5].chargedAmount === 0, 'Burst 6th click flagged suspicious & excluded from billing');

  // Concurrent distinct visitor clicks — ensure spend NEVER exceeds budgetAmount!
  const parallelClicks = Array.from({ length: 10 }, (_, idx) =>
    advertisingService
      .recordClick({
        campaignId: createdCpc.campaign.id,
        creativeId: createdCpc.creative.id,
        sessionKey: `conc-sess-${idx}-${ts}`,
        visitorIp: `198.51.100.${idx + 10}`,
        visitorUa: `Browser/${idx}`,
      })
      .catch((e) => ({ error: e.message }))
  );
  await Promise.all(parallelClicks);

  const cpcAfterRace = await prisma.advertisingCampaign.findUniqueOrThrow({ where: { id: createdCpc.campaign.id } });
  assert(
    Number(cpcAfterRace.spentAmount) <= Number(cpcAfterRace.budgetAmount),
    `CPC concurrent spend (${cpcAfterRace.spentAmount}) must NEVER exceed budget (${cpcAfterRace.budgetAmount})`
  );

  // -------------------------------------------------------------------------
  // 6. Conversion Attribution (Paid Order vs Unpaid + Cancellation/Refund Reversal)
  // -------------------------------------------------------------------------
  const createdProdAd = await advertisingService.createOwnerCampaign(ownerA.id, {
    cafeId: cafeA.id,
    productId: prodA.id,
    placementKey: AdPlacementType.PRODUCT_DISCOVERY,
    campaignType: AdCampaignType.SPONSORED_PRODUCT,
    pricingModel: AdPricingModel.FIXED_DURATION,
    name: `Product Promo ${ts}`,
    startAt: new Date(now.getTime() - 60_000),
    endAt: in5Days,
    creative: {
      format: AdCreativeFormat.PRODUCT_CARD,
      headline: `Fresh Roast: ${prodA.name}`,
      ctaText: 'Shop Roast',
      destinationUrl: `/shop/${prodA.slug}`,
      imageUrl: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800',
    },
  });

  await advertisingService.moderateCampaign(admin.id, createdProdAd.campaign.id, {
    decision: 'APPROVE',
    adminCompApproved: true,
    adminCompReason: 'Product promo QA verification',
  });

  const buyerSess = `buyer-sess-${ts}`;
  const prodClick = await advertisingService.recordClick({
    campaignId: createdProdAd.campaign.id,
    creativeId: createdProdAd.creative.id,
    sessionKey: buyerSess,
    visitorIp: '172.16.5.5',
    visitorUa: 'BuyerBrowser/1.0',
    userId: customer.id,
  });
  assert(prodClick.valid === true, 'Product ad click recorded');

  // Record WEBSITE_CLICK conversion
  const webConv = await advertisingService.attributeConversion({
    cafeId: cafeA.id,
    conversionType: AdConversionType.WEBSITE_CLICK,
    sessionKey: buyerSess,
    visitorIp: '172.16.5.5',
    visitorUa: 'BuyerBrowser/1.0',
    userId: customer.id,
  });
  assert(webConv.attributed === true, 'WEBSITE_CLICK conversion attributed to recent click');

  // Create real order and verify order conversion attribution + paid confirmation + reversal
  const mockOrder = await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST49-${ts}`,
      cafeId: cafeA.id,
      userId: customer.id,
      customerName: customer.name,
      customerEmail: customer.email,
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
      paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
      paymentStatus: OrderPaymentStatus.PENDING,
      subtotal: 420,
      shippingFee: 0,
      totalAmount: 420,
      currency: 'PHP',
    },
  });

  const unpaidOrderConv = await advertisingService.attributeConversion({
    cafeId: cafeA.id,
    productId: prodA.id,
    orderId: mockOrder.id,
    conversionType: AdConversionType.COMPLETED_PAID_ORDER,
    conversionValue: 420,
    isPaidOrder: false,
    sessionKey: buyerSess,
    visitorIp: '172.16.5.5',
    visitorUa: 'BuyerBrowser/1.0',
    userId: customer.id,
  });
  assert(unpaidOrderConv.attributed === true && unpaidOrderConv.conversion?.isPaidOrder === false, 'Unpaid order attributed cleanly without inflating paid revenue');

  await advertisingService.confirmPaidOrderConversion(mockOrder.id);
  const confirmedRow = await prisma.advertisingConversion.findFirstOrThrow({ where: { orderId: mockOrder.id } });
  assert(confirmedRow.isPaidOrder === true, 'confirmPaidOrderConversion updates conversion to paid');

  await advertisingService.reverseOrderConversions(mockOrder.id, 'Full customer refund');
  const reversedRow = await prisma.advertisingConversion.findFirstOrThrow({ where: { orderId: mockOrder.id } });
  assert(reversedRow.status === AdConversionStatus.REVERSED, 'Order cancellation/refund reverses attributed conversion');

  // -------------------------------------------------------------------------
  // 7. Scheduled Lifecycle Activation & Expiration + Zero Visitor PII Analytics
  // -------------------------------------------------------------------------
  const schedCreated = await advertisingService.createOwnerCampaign(ownerA.id, {
    cafeId: cafeA.id,
    placementKey: AdPlacementType.LOCATION_SPONSORED,
    campaignType: AdCampaignType.LOCATION_SPONSORED_LISTING,
    pricingModel: AdPricingModel.FIXED_DURATION,
    name: `Scheduled Campaign ${ts}`,
    startAt: new Date(Date.now() + 2 * 3600_000),
    endAt: new Date(Date.now() + 48 * 3600_000),
    targetCities: ['Davao City'],
    creative: {
      format: AdCreativeFormat.CAFE_CARD,
      headline: 'Scheduled Davao City Featured Roast',
      ctaText: 'Visit',
      destinationUrl: `/cafes/${cafeA.slug}`,
    },
  });
  const modSched = await advertisingService.moderateCampaign(admin.id, schedCreated.campaign.id, {
    decision: 'APPROVE',
    adminCompApproved: true,
    adminCompReason: 'Schedule test',
  });
  assert(modSched.status === AdCampaignStatus.SCHEDULED, 'Future approved campaign starts as SCHEDULED');

  // Backdate startAt to now and run scheduler maintenance
  await prisma.advertisingCampaign.update({
    where: { id: schedCreated.campaign.id },
    data: { startAt: new Date(Date.now() - 5000) },
  });
  const maintStats = await advertisingService.runAdvertisingMaintenanceJobs();
  assert(maintStats.activatedCount >= 1, 'Maintenance job activates due SCHEDULED campaigns');

  // Owner analytics privacy audit: ensure ZERO visitorIp/email/PII fields appear
  const analytics = await advertisingService.getCampaignAnalytics(ownerA.id, createdProdAd.campaign.id);
  const serialized = JSON.stringify(analytics);
  assert(!serialized.includes('172.16.5.5') && !serialized.includes(customer.email), 'Owner analytics contains ZERO visitor PII');

  // -------------------------------------------------------------------------
  // 8. Admin Refund Cancels Paid Campaign & Advertiser Suspension Stops Serving
  // -------------------------------------------------------------------------
  await advertisingService.refundAdvertisingPayment(admin.id, createdA.payment.id, {
    amount: Number(createdA.payment.amount),
    reason: 'Stage 49 full refund test',
  });
  const campAfterRefund = await prisma.advertisingCampaign.findUniqueOrThrow({ where: { id: createdA.campaign.id } });
  assert(
    campAfterRefund.status === AdCampaignStatus.CANCELLED && campAfterRefund.paymentStatus === AdPaymentStatus.REFUNDED,
    'Full refund cancels campaign and updates payment status'
  );

  // Suspend cafeA advertiser account
  await advertisingService.updateAdvertiserSettings(admin.id, cafeA.id, {
    status: AdAdvertiserStatus.SUSPENDED,
    suspensionReason: 'QA suspension test',
  });
  const servedAfterSuspend = await adServingService.serveAds({
    placementKey: AdPlacementType.PRODUCT_DISCOVERY,
    sessionKey: `s49-post-suspend-${ts}`,
  });
  assert(
    !servedAfterSuspend.ads.some((a) => a.cafe.id === cafeA.id),
    'Suspended advertiser campaigns stop serving immediately'
  );

  console.log('-------------------------------------------------------------------');
  console.log('   ALL STAGE 49 ADVERTISING TESTS PASSED SUCCESSFULLY!');
  console.log('-------------------------------------------------------------------');
}

runStage49Tests()
  .catch((err) => {
    console.error('Stage 49 Test Failure:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
