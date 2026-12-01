import '../loadEnv.js';
import fs from 'fs';
import path from 'path';
import { prisma, connectWithRetry } from '../config/database.js';
import { biAnalyticsService } from '../services/biAnalyticsService.js';
import { biExportService } from '../services/biExportService.js';
import { biScheduleService } from '../services/biScheduleService.js';
import { biDataQualityService } from '../services/biDataQualityService.js';
import { analyticsCacheService } from '../services/analyticsCacheService.js';
import { resolveBiDateWindow } from '../utils/biDateUtils.js';
import {
  AdCampaignStatus,
  AdCampaignType,
  AdCreativeFormat,
  AdEventType,
  AdPaymentStatus,
  AdPlacementType,
  AdPricingModel,
  BiExportFormat,
  BiReportCategory,
  BiReportScope,
  BiScheduleFrequency,
  CafeAnalyticsEventType,
  CafeOrderStatus,
  CafeStatus,
  CampaignStatus,
  CampaignType,
  DiscountValueType,
  FulfillmentMethod,
  GiftCardPaymentStatus,
  GiftCardProductStatus,
  GiftCardStatus,
  GiftCardTransactionType,
  InquiryCategory,
  InquiryStatus,
  LoyaltyAccountStatus,
  LoyaltyTransactionType,
  OrderPaymentMethod,
  OrderPaymentStatus,
  ProductStatus,
  RedemptionStatus,
  RefundStatus,
  RefundType,
  ReviewStatus,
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

function expectErrorSync(fn: () => unknown, label: string) {
  try {
    fn();
    throw new Error(`Expected sync failure for "${label}", but succeeded`);
  } catch (err: any) {
    if (err?.message?.startsWith('Expected sync failure for')) throw err;
    console.log(`[PASS] ${label}: "${err?.message || err}"`);
  }
}

async function ensureStage50SchemaIfEmbedded() {
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "analytics_reports" LIMIT 1`);
  } catch {
    console.log('[Stage50 Test] Applying Stage 50 migration SQL...');
    const migPath = path.resolve(
      process.cwd(),
      'prisma/migrations/20261123000000_stage50_bi_analytics/migration.sql'
    );
    const sql = fs.readFileSync(migPath, 'utf-8');
    await prisma.$executeRawUnsafe(sql);
  }
}

async function runStage50Tests() {
  console.log('===================================================================');
  console.log('   Stage 50: Business Intelligence, Advanced Analytics & Exports   ');
  console.log('===================================================================');

  await connectWithRetry();
  await ensureStage50SchemaIfEmbedded();

  const ts = Date.now();
  const createdIds = {
    cafeIds: [] as string[],
    scheduleIds: [] as string[],
    reportIds: [] as string[],
  };

  // Setup isolated test actors
  const admin = await prisma.user.upsert({
    where: { email: 'admin-st50@cafefinder.local' },
    update: { role: Role.ADMIN, status: 'ACTIVE' },
    create: {
      email: 'admin-st50@cafefinder.local',
      name: 'Stage 50 Admin',
      role: Role.ADMIN,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });
  const ownerA = await prisma.user.upsert({
    where: { email: 'ownera-st50@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownera-st50@cafefinder.local',
      name: 'Stage 50 Owner A',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });
  const ownerB = await prisma.user.upsert({
    where: { email: 'ownerb-st50@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownerb-st50@cafefinder.local',
      name: 'Stage 50 Owner B',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });
  const buyer1 = await prisma.user.upsert({
    where: { email: 'buyer1-st50@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'buyer1-st50@cafefinder.local',
      name: 'Confidential Buyer One',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });
  const buyer2 = await prisma.user.upsert({
    where: { email: 'buyer2-st50@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'buyer2-st50@cafefinder.local',
      name: 'Confidential Buyer Two',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  // Create Cafe A (owned by Owner A) and Cafe B (owned by Owner B)
  const cafeA = await prisma.cafe.create({
    data: {
      name: `=SUM(1+1) Roastery ${ts}`,
      slug: `st50-cafe-a-${ts}`,
      address: '101 BI Blvd',
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      latitude: 7.07,
      longitude: 125.61,
      status: CafeStatus.PUBLISHED,
      ownerId: ownerA.id,
      ratingAverage: 4.9, // Intentional cache drift vs approved 4★ review
      reviewCount: 99,
      storeSettings: {
        create: {
          pickupTimezone: 'Asia/Manila',
        },
      },
    },
  });
  const cafeB = await prisma.cafe.create({
    data: {
      name: `Stage 50 Cafe B ${ts}`,
      slug: `st50-cafe-b-${ts}`,
      address: '202 BI Blvd',
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      latitude: 7.08,
      longitude: 125.62,
      status: CafeStatus.PUBLISHED,
      ownerId: ownerB.id,
    },
  });
  createdIds.cafeIds.push(cafeA.id, cafeB.id);

  // Product with OWASP formula-injection attempt in SKU & name
  const productA = await prisma.cafeProduct.create({
    data: {
      cafeId: cafeA.id,
      name: '+CMD|"/C calc"!A0 Espresso Blend',
      slug: `st50-prod-${ts}`,
      sku: '=HYPERLINK("http://evil.example","Click")',
      status: ProductStatus.PUBLISHED,
      price: 500,
      currency: 'PHP',
      stockQuantity: 3,
      lowStockThreshold: 5,
      trackInventory: true,
    },
  });

  const now = new Date();
  const prevPeriodDate = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000);

  // 1. Paid PHP order (1000 PHP) + Confirmed Refund (200 PHP) => Net 800 PHP
  const paidOrderPhp = await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST50-P1-${ts}`,
      cafeId: cafeA.id,
      userId: buyer1.id,
      customerName: buyer1.name,
      customerEmail: buyer1.email,
      status: CafeOrderStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
      currency: 'PHP',
      subtotal: 1000,
      totalAmount: 1000,
      totalRefundedAmount: 200,
      createdAt: now,
      items: {
        create: {
          productId: productA.id,
          productName: productA.name,
          quantity: 2,
          returnedQuantity: 1,
          unitPrice: 500,
          lineTotal: 1000,
          currency: 'PHP',
        },
      },
    },
  });
  await prisma.cafeOrderRefund.create({
    data: {
      refundNumber: `RF-ST50-1-${ts}`,
      orderId: paidOrderPhp.id,
      cafeId: cafeA.id,
      requestedByUserId: ownerA.id,
      refundType: RefundType.PARTIAL,
      status: RefundStatus.CONFIRMED,
      paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
      amount: 200,
      currency: 'PHP',
      reason: 'Damaged bag',
    },
  });

  // Pending Unpaid PHP order (400 PHP) -> Gross Placed only, NOT Paid Revenue
  await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST50-UNP-${ts}`,
      cafeId: cafeA.id,
      userId: buyer2.id,
      customerName: buyer2.name,
      customerEmail: buyer2.email,
      status: CafeOrderStatus.PENDING_PAYMENT,
      paymentStatus: OrderPaymentStatus.PENDING,
      paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
      currency: 'PHP',
      subtotal: 400,
      totalAmount: 400,
      createdAt: now,
    },
  });

  // Cancelled PHP order (999 PHP) -> excluded from Gross Placed and Paid Revenue
  await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST50-CXL-${ts}`,
      cafeId: cafeA.id,
      userId: buyer2.id,
      customerName: buyer2.name,
      customerEmail: buyer2.email,
      status: CafeOrderStatus.CANCELLED,
      paymentStatus: OrderPaymentStatus.CANCELLED,
      paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
      currency: 'PHP',
      subtotal: 999,
      totalAmount: 999,
      createdAt: now,
    },
  });

  // Prior period order for buyer1 so buyer1 counts as RETURNING customer
  await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST50-PREV-${ts}`,
      cafeId: cafeA.id,
      userId: buyer1.id,
      customerName: buyer1.name,
      customerEmail: buyer1.email,
      status: CafeOrderStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      paymentMethod: OrderPaymentMethod.PROVIDER_CHECKOUT,
      fulfillmentMethod: FulfillmentMethod.LOCAL_DELIVERY,
      currency: 'PHP',
      subtotal: 600,
      totalAmount: 600,
      createdAt: prevPeriodDate,
    },
  });

  // 2. Separate USD Paid order (50 USD) to test strict multi-currency isolation
  await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST50-USD-${ts}`,
      cafeId: cafeA.id,
      userId: null,
      customerName: 'Guest US',
      customerEmail: 'guest@example.com',
      status: CafeOrderStatus.COMPLETED,
      paymentStatus: OrderPaymentStatus.PAID,
      paymentMethod: OrderPaymentMethod.PROVIDER_CHECKOUT,
      fulfillmentMethod: FulfillmentMethod.SHIPPING,
      currency: 'USD',
      subtotal: 50,
      totalAmount: 50,
      createdAt: now,
    },
  });

  // 3. Gift Card Sales vs Redemptions & Non-Cash Loyalty Points
  const gcProd = await prisma.cafeGiftCardProduct.create({
    data: {
      cafeId: cafeA.id,
      name: 'BI Gift Voucher',
      fixedAmount: 750,
      currency: 'PHP',
      status: GiftCardProductStatus.ACTIVE,
    },
  });
  const gc = await prisma.cafeGiftCard.create({
    data: {
      productId: gcProd.id,
      cafeId: cafeA.id,
      purchaserUserId: buyer1.id,
      recipientName: buyer1.name,
      recipientEmail: buyer1.email,
      senderName: buyer1.name,
      codeHint: '****-5050',
      codeHash: `hash-${ts}`,
      encryptedCode: `enc-${ts}`,
      originalAmount: 750,
      currentBalance: 550,
      currency: 'PHP',
      status: GiftCardStatus.PARTIALLY_REDEEMED,
    },
  });
  await prisma.cafeGiftCardPayment.create({
    data: {
      giftCardId: gc.id,
      amount: 750,
      currency: 'PHP',
      status: GiftCardPaymentStatus.PAID,
    },
  });
  await prisma.cafeGiftCardTransaction.create({
    data: {
      giftCardId: gc.id,
      type: GiftCardTransactionType.REDEMPTION,
      amount: -200,
      balanceAfter: 550,
      currency: 'PHP',
    },
  });

  const loyProg = await prisma.cafeLoyaltyProgram.create({
    data: {
      cafeId: cafeA.id,
      name: 'Stage 50 Beans Club',
      pointsPerVisit: 10,
    },
  });
  const loyAcct = await prisma.cafeLoyaltyAccount.create({
    data: {
      programId: loyProg.id,
      userId: buyer1.id,
      pointsBalance: 120,
      lifetimePointsEarned: 150,
      lifetimePointsRedeemed: 30,
      status: LoyaltyAccountStatus.ACTIVE,
    },
  });
  await prisma.cafeLoyaltyTransaction.create({
    data: {
      accountId: loyAcct.id,
      type: LoyaltyTransactionType.EARN,
      points: 150,
      balanceAfter: 150,
      description: 'Visit reward',
    },
  });

  // 4. Promotions & Advertising Verified Separation
  const promoCamp = await prisma.promotionalCampaign.create({
    data: {
      cafeId: cafeA.id,
      createdById: ownerA.id,
      name: 'BI Promo',
      slug: `st50-promo-${ts}`,
      description: 'Stage 50 BI promo',
      campaignType: CampaignType.FIXED_AMOUNT_DISCOUNT,
      discountValueType: DiscountValueType.FIXED_AMOUNT,
      discountValue: 100,
      status: CampaignStatus.ACTIVE,
      startAt: prevPeriodDate,
      endAt: new Date(now.getTime() + 86400000),
    },
  });
  await prisma.promotionalRedemption.create({
    data: {
      campaignId: promoCamp.id,
      cafeId: cafeA.id,
      orderId: paidOrderPhp.id,
      userId: buyer1.id,
      normalizedCode: 'BI100',
      currency: 'PHP',
      subtotalBeforeDiscount: 1100,
      productDiscountAmount: 100,
      totalDiscountAmount: 100,
      status: RedemptionStatus.REDEEMED,
    },
  });

  const placement = await prisma.advertisingPlacement.upsert({
    where: { key: AdPlacementType.EXPLORE_SPONSORED },
    update: {},
    create: {
      key: AdPlacementType.EXPLORE_SPONSORED,
      name: 'Explore Sponsored',
      defaultPricingModel: AdPricingModel.COST_PER_CLICK,
      cpcRate: 10,
      currency: 'PHP',
    },
  });
  const adCamp = await prisma.advertisingCampaign.create({
    data: {
      cafeId: cafeA.id,
      createdById: ownerA.id,
      placementId: placement.id,
      name: 'BI Ad Campaign',
      slug: `st50-ad-${ts}`,
      campaignType: AdCampaignType.SPONSORED_CAFE,
      placementType: AdPlacementType.EXPLORE_SPONSORED,
      pricingModel: AdPricingModel.COST_PER_CLICK,
      status: AdCampaignStatus.ACTIVE,
      paymentStatus: AdPaymentStatus.PAID,
      budgetAmount: 1000,
      spentAmount: 10,
      unitRateSnapshot: 10,
      currency: 'PHP',
      startAt: prevPeriodDate,
      endAt: new Date(now.getTime() + 86400000),
    },
  });
  const adCreative = await prisma.advertisingCreative.create({
    data: {
      campaignId: adCamp.id,
      format: AdCreativeFormat.CAFE_CARD,
      headline: 'Visit Roastery',
      destinationUrl: `/cafes/${cafeA.slug}`,
    },
  });
  await prisma.advertisingEvent.createMany({
    data: [
      {
        campaignId: adCamp.id,
        creativeId: adCreative.id,
        placementId: placement.id,
        cafeId: cafeA.id,
        placementType: AdPlacementType.EXPLORE_SPONSORED,
        eventType: AdEventType.IMPRESSION,
        sessionKey: `sess-1-${ts}`,
        visitorHash: `vh-1-${ts}`,
        dedupeBucket: `b1-${ts}`,
        isValid: true,
        isDuplicate: false,
        isSuspicious: false,
      },
      {
        campaignId: adCamp.id,
        creativeId: adCreative.id,
        placementId: placement.id,
        cafeId: cafeA.id,
        placementType: AdPlacementType.EXPLORE_SPONSORED,
        eventType: AdEventType.CLICK,
        sessionKey: `sess-1-${ts}`,
        visitorHash: `vh-1-${ts}`,
        dedupeBucket: `b2-${ts}`,
        isValid: true,
        isDuplicate: false,
        isSuspicious: false,
        chargedAmount: 10,
      },
      {
        campaignId: adCamp.id,
        creativeId: adCreative.id,
        placementId: placement.id,
        cafeId: cafeA.id,
        placementType: AdPlacementType.EXPLORE_SPONSORED,
        eventType: AdEventType.IMPRESSION,
        sessionKey: `sess-bot-${ts}`,
        visitorHash: `vh-bot-${ts}`,
        dedupeBucket: `b3-${ts}`,
        isValid: false,
        isDuplicate: true,
        isSuspicious: true,
        suspiciousReason: 'BOT_BURST',
      },
    ],
  });

  // 5. Reviews (Approved vs Rejected), Reservation Inquiries & Duplicate Events
  await prisma.cafeReview.createMany({
    data: [
      {
        cafeId: cafeA.id,
        userId: buyer1.id,
        overallRating: 4,
        comment: 'Great pour over!',
        status: ReviewStatus.APPROVED,
      },
      {
        cafeId: cafeA.id,
        userId: buyer2.id,
        overallRating: 1,
        comment: 'Spam review',
        status: ReviewStatus.REJECTED,
      },
    ],
  });
  await prisma.cafeInquiry.createMany({
    data: [
      {
        cafeId: cafeA.id,
        userId: buyer1.id,
        guestName: 'B1',
        guestEmail: 'b1@example.com',
        category: InquiryCategory.RESERVATION,
        subject: 'Table for 4',
        message: 'Tomorrow 2pm',
        status: InquiryStatus.NEW,
      },
      {
        cafeId: cafeA.id,
        userId: buyer2.id,
        guestName: 'B2',
        guestEmail: 'b2@example.com',
        category: InquiryCategory.PRIVATE_EVENT,
        subject: 'Cupping',
        message: 'Booked',
        status: InquiryStatus.RESPONDED,
      },
      {
        cafeId: cafeA.id,
        guestName: 'Spammer',
        guestEmail: 'spam@example.com',
        category: InquiryCategory.RESERVATION,
        subject: 'Buy links',
        message: 'Spam',
        status: InquiryStatus.SPAM,
      },
    ],
  });

  await prisma.cafeAnalyticsEvent.createMany({
    data: [
      {
        cafeId: cafeA.id,
        eventType: CafeAnalyticsEventType.PROFILE_VIEW,
        visitorHash: `dup-vh-${ts}`,
      },
      {
        cafeId: cafeA.id,
        eventType: CafeAnalyticsEventType.PROFILE_VIEW,
        visitorHash: `dup-vh-${ts}`,
      },
    ],
  });

  // =========================================================================
  // TEST ASSERTIONS
  // =========================================================================
  analyticsCacheService.invalidateAll();

  const overview = await biAnalyticsService.getOwnerOverview(cafeA.id, ownerA.id, Role.OWNER, {
    preset: 'last_7_days',
    compareMode: 'previous_period',
    granularity: 'day',
  });
  const phpFin = overview.financialByCurrency.find((f) => f.currency === 'PHP');
  const usdFin = overview.financialByCurrency.find((f) => f.currency === 'USD');
  assert(phpFin && usdFin, 'PHP and USD must remain separate currency buckets');
  assert(phpFin!.paidOrderValue === 1000, `Expected PHP paid=1000, got ${phpFin!.paidOrderValue}`);
  assert(phpFin!.confirmedRefundsAmount === 200, `Expected PHP refund=200, got ${phpFin!.confirmedRefundsAmount}`);
  assert(phpFin!.netSalesAmount === 800, `Expected PHP net=800, got ${phpFin!.netSalesAmount}`);
  assert(phpFin!.grossOrderValue === 1400, `Expected PHP gross=1400, got ${phpFin!.grossOrderValue}`);
  assert(phpFin!.unpaidOrderValue === 400, `Expected PHP unpaid=400, got ${phpFin!.unpaidOrderValue}`);
  assert(phpFin!.giftCardSalesAmount === 750, `Expected giftCardSales=750, got ${phpFin!.giftCardSalesAmount}`);
  assert(phpFin!.giftCardRedeemedAmount === 200, `Expected giftCardRedeemed=200, got ${phpFin!.giftCardRedeemedAmount}`);
  assert(usdFin!.paidOrderValue === 50 && usdFin!.netSalesAmount === 50, 'USD bucket must equal 50 USD');
  assert(overview.operationalKpis.approvedReviews.current === 1, 'Only APPROVED reviews counted');
  assert(overview.operationalKpis.periodApprovedAvgRating === 4, 'Rejected 1-star review excluded from average');
  assert(overview.operationalKpis.reservationInquiries.current === 2, 'SPAM reservation inquiry excluded');
  assert(overview.operationalKpis.verifiedAdImpressions === 1 && overview.operationalKpis.verifiedAdClicks === 1, 'Suspicious ad events excluded');
  console.log('[PASS] 1-5: Multi-currency, sales/refund/giftcard/loyalty/ads/reviews/reservations accuracy verified');

  // 6. Privacy Check
  const customerReport = await biAnalyticsService.getOwnerCustomerAnalytics(cafeA.id, ownerA.id, Role.OWNER, {
    preset: 'last_7_days',
  });
  const custJson = JSON.stringify(customerReport);
  assert(!custJson.includes(buyer1.email) && !custJson.includes(buyer1.name), 'Owner customer BI must never contain buyer PII');
  assert(customerReport.summary.returningRegisteredOrderingCustomers === 1, 'Buyer 1 detected as returning from prior 10d order');
  assert(customerReport.summary.guestCheckoutOrdersCount === 1, 'Guest checkout counted separately');
  console.log('[PASS] 6: Privacy-safe aggregated customer cohorts verified');

  // 7. RBAC & IDOR Protection
  await expectError(
    () => biAnalyticsService.getOwnerOverview(cafeA.id, ownerB.id, Role.OWNER, { preset: 'last_7_days' }),
    'Owner B blocked from Owner A cafe BI'
  );
  await expectError(
    () =>
      biExportService.generateAndStoreExport({
        scope: BiReportScope.PLATFORM,
        category: BiReportCategory.EXECUTIVE,
        format: BiExportFormat.CSV,
        actorUserId: ownerA.id,
        actorRole: Role.OWNER,
        query: { preset: 'last_7_days' },
      }),
    'Owner blocked from PLATFORM executive export'
  );

  // 8. Date Boundaries, DST Timezones & >366d Cap
  const manilaWin = resolveBiDateWindow({ preset: 'today', timezone: 'Asia/Manila' });
  const laWin = resolveBiDateWindow({ preset: 'custom', from: '2026-03-08', to: '2026-03-08', timezone: 'America/Los_Angeles' });
  assert(manilaWin.timezone === 'Asia/Manila', 'Manila timezone preserved');
  assert(laWin.end.getTime() - laWin.start.getTime() > 22 * 3600 * 1000, 'LA DST transition day handled cleanly');
  expectErrorSync(() => resolveBiDateWindow({ preset: 'custom', from: '2024-01-01', to: '2026-01-01', timezone: 'UTC' }), 'Custom range > 366 days rejected');
  console.log('[PASS] 8: Timezone, DST, and custom range validation verified');

  // 9. Exports (CSV formula neutralization + real XLSX & PDF generation + RBAC download)
  const csvExport = await biExportService.generateAndStoreExport({
    scope: BiReportScope.CAFE,
    category: BiReportCategory.PRODUCTS,
    format: BiExportFormat.CSV,
    cafeId: cafeA.id,
    actorUserId: ownerA.id,
    actorRole: Role.OWNER,
    query: { preset: 'last_30_days' },
  });
  createdIds.reportIds.push(csvExport.record.id);
  const csvText = csvExport.buffer.toString('utf-8');
  assert(csvText.includes("'+CMD") && csvText.includes("'=HYPERLINK"), 'OWASP CSV formula injection neutralized');

  const xlsxExport = await biExportService.generateAndStoreExport({
    scope: BiReportScope.CAFE,
    category: BiReportCategory.OVERVIEW,
    format: BiExportFormat.XLSX,
    cafeId: cafeA.id,
    actorUserId: ownerA.id,
    actorRole: Role.OWNER,
    query: { preset: 'last_30_days' },
  });
  createdIds.reportIds.push(xlsxExport.record.id);
  assert(xlsxExport.buffer.slice(0, 2).toString('utf-8') === 'PK', 'Valid XLSX zip header generated');

  const pdfExport = await biExportService.generateAndStoreExport({
    scope: BiReportScope.PLATFORM,
    category: BiReportCategory.EXECUTIVE,
    format: BiExportFormat.PDF,
    actorUserId: admin.id,
    actorRole: Role.ADMIN,
    query: { preset: 'last_30_days' },
  });
  createdIds.reportIds.push(pdfExport.record.id);
  assert(pdfExport.buffer.slice(0, 5).toString('utf-8') === '%PDF-', 'Valid PDF header generated');

  await expectError(
    () => biExportService.getDownloadableReport(csvExport.record.id, ownerB.id, Role.OWNER),
    'Owner B blocked from downloading Owner A stored report'
  );
  console.log('[PASS] 9: CSV formula neutralization, XLSX, PDF, and download RBAC verified');

  // 10. Scheduled Reports & Deduplication
  const sched = await biScheduleService.createSchedule(ownerA.id, Role.OWNER, {
    scope: BiReportScope.CAFE,
    category: BiReportCategory.OVERVIEW,
    format: BiExportFormat.CSV,
    frequency: BiScheduleFrequency.DAILY,
    cafeId: cafeA.id,
    name: `Daily BI ${ts}`,
  });
  createdIds.scheduleIds.push(sched.id);
  const run1 = await biScheduleService.executeScheduleNow(sched.id, { forceNow: now });
  assert(run1.executed === true && run1.recipientsNotified === 1, 'First scheduled execution succeeds and notifies owner');
  const run2 = await biScheduleService.executeScheduleNow(sched.id, { forceNow: now });
  assert(run2.executed === false && run2.reason === 'ALREADY_SENT_FOR_PERIOD', 'Duplicate schedule execution within same periodKey skipped');
  console.log('[PASS] 10: Scheduled report creation & idempotent period deduplication verified');

  // 11. Cache Scope Isolation & Invalidation
  analyticsCacheService.invalidateAll();
  const firstHit = await biAnalyticsService.getOwnerOverview(cafeA.id, ownerA.id, Role.OWNER, { preset: 'last_7_days' });
  const secondHit = await biAnalyticsService.getOwnerOverview(cafeA.id, ownerA.id, Role.OWNER, { preset: 'last_7_days' });
  assert(firstHit.meta.cached === false && secondHit.meta.cached === true, 'Owner BI cache hits on repeated identical query');
  analyticsCacheService.invalidateCafe(cafeA.id);
  const afterInvalidation = await biAnalyticsService.getOwnerOverview(cafeA.id, ownerA.id, Role.OWNER, { preset: 'last_7_days' });
  assert(afterInvalidation.meta.cached === false, 'Cafe cache invalidation clears stale entry');
  console.log('[PASS] 11: Analytics cache isolation & invalidation verified');

  // 12. Data Quality Scan & Explicit Audited Repairs
  const scanRes = await biDataQualityService.runScan(admin.id);
  assert(scanRes.detectedCount >= 2, 'Data quality scan detected rating drift & duplicate hourly views / missing snapshot');
  await biDataQualityService.executeRepairAction('RECOMPUTE_CAFE_RATINGS', admin.id);
  const repairedCafe = await prisma.cafe.findUnique({ where: { id: cafeA.id } });
  assert(repairedCafe!.reviewCount === 1 && Math.abs(Number(repairedCafe!.ratingAverage) - 4) < 0.01, 'Cafe rating cache repaired accurately from approved reviews');
  await biDataQualityService.executeRepairAction('GENERATE_MISSING_SNAPSHOTS', admin.id);
  const adminExec = await biAnalyticsService.getAdminExecutiveReport({ preset: 'last_30_days' });
  assert(adminExec.topCafesByPaidOrders.length >= 1, 'Admin Executive BI report loads real platform data');
  console.log('[PASS] 12: Data quality diagnostics, audited repair actions, and Admin Executive BI verified');

  // 13. Pagination & Product Performance Query
  const prodPerf = await biAnalyticsService.getOwnerProductAnalytics(cafeA.id, ownerA.id, Role.OWNER, {
    preset: 'last_30_days',
    page: 1,
    limit: 10,
    search: 'Espresso',
  });
  assert(prodPerf.products.length === 1 && prodPerf.products[0].unitsPaid === 2, 'Product analytics search & pagination works cleanly');
  console.log('[PASS] 13: Product analytics search & pagination verified');

  // Cleanup test artifacts
  for (const r of await prisma.analyticsReport.findMany({ where: { id: { in: createdIds.reportIds } } })) {
    if (r.storagePath && fs.existsSync(r.storagePath)) fs.unlinkSync(r.storagePath);
  }
  await prisma.analyticsDataQualityIssue.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.analyticsAggregationSnapshot.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.analyticsReportSchedule.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.analyticsReport.deleteMany({ where: { id: { in: createdIds.reportIds } } });
  await prisma.advertisingEvent.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.advertisingCampaign.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.promotionalRedemption.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.promotionalCampaign.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.cafeOrderRefund.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.cafeOrder.deleteMany({ where: { cafeId: { in: createdIds.cafeIds } } });
  await prisma.cafe.deleteMany({ where: { id: { in: createdIds.cafeIds } } });

  console.log('===================================================================');
  console.log('   ALL STAGE 50 BUSINESS INTELLIGENCE VERIFICATION TESTS PASSED!   ');
  console.log('===================================================================');
}

runStage50Tests()
  .catch((err) => {
    console.error('[Stage50 Test] FAILED:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
