import '../loadEnv.js';
import { prisma, connectWithRetry } from '../config/database.js';
import { marketingCampaignService, generateCryptoCouponCode } from '../services/marketingCampaignService.js';
import { storeService } from '../services/storeService.js';
import { returnsRefundsService } from '../services/returnsRefundsService.js';
import { hashGiftCardCode } from '../utils/giftCardSecurity.js';
import {
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  FulfillmentMethod,
  GiftCardStatus,
  GiftCardTransactionType,
  LoyaltyAccountStatus,
  LoyaltyProgramStatus,
  OrderPaymentMethod,
  OrderPaymentStatus,
  ProductStatus,
  RedemptionStatus,
  RefundType,
  Role,
} from '@prisma/client';

function assert(cond: unknown, message: string) {
  if (!cond) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

async function expectError(fn: () => Promise<unknown>, label: string, expectedStatus?: number) {
  try {
    await fn();
    throw new Error(`Expected failure for "${label}", but succeeded`);
  } catch (err: any) {
    if (err?.message?.startsWith('Expected failure for')) throw err;
    const status = err?.status || err?.statusCode;
    if (expectedStatus && status !== expectedStatus) {
      throw new Error(
        `Expected HTTP ${expectedStatus} for "${label}", got ${status}: ${err?.message}`
      );
    }
    console.log(`[PASS] ${label}: "${err?.message || err}"`);
  }
}

async function runStage48Tests() {
  console.log('===================================================================');
  console.log('   Stage 48: Advanced Cafe Marketing, Campaigns & Coupons Tests    ');
  console.log('===================================================================');

  await connectWithRetry();
  const ts = Date.now();

  // Setup isolated test actors
  const admin = await prisma.user.upsert({
    where: { email: 'admin-st48@cafefinder.local' },
    update: { role: Role.ADMIN, status: 'ACTIVE' },
    create: {
      email: 'admin-st48@cafefinder.local',
      name: 'Stage 48 Admin',
      role: Role.ADMIN,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerA = await prisma.user.upsert({
    where: { email: 'ownera-st48@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownera-st48@cafefinder.local',
      name: 'Stage 48 Owner A',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerB = await prisma.user.upsert({
    where: { email: 'ownerb-st48@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownerb-st48@cafefinder.local',
      name: 'Stage 48 Owner B',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const customerA = await prisma.user.upsert({
    where: { email: 'customera-st48@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'customera-st48@cafefinder.local',
      name: 'Stage 48 Customer A',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const customerB = await prisma.user.upsert({
    where: { email: 'customerb-st48@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'customerb-st48@cafefinder.local',
      name: 'Stage 48 Customer B',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const cafeA = await prisma.cafe.create({
    data: {
      name: `Stage 48 Roasters A ${ts}`,
      slug: `stage48-cafe-a-${ts}`,
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      address: '100 Palma Gil St, Davao City',
      ownerId: ownerA.id,
      status: 'PUBLISHED',
    },
  });

  const cafeB = await prisma.cafe.create({
    data: {
      name: `Stage 48 Espresso B ${ts}`,
      slug: `stage48-cafe-b-${ts}`,
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      address: '200 Matina Crossing, Davao City',
      ownerId: ownerB.id,
      status: 'PUBLISHED',
    },
  });

  await storeService.updateStoreSettings(ownerA.id, cafeA.id, {
    storeEnabled: true,
    pickupEnabled: true,
    allowLocalDelivery: true,
    shippingEnabled: true,
    defaultShippingFee: 120,
    freeShippingThreshold: 2500,
  });

  const beans = await prisma.cafeProduct.create({
    data: {
      cafeId: cafeA.id,
      name: 'Mt. Apo Bourbon Beans 250g',
      slug: `st48-beans-${ts}`,
      sku: `ST48-BEANS-${ts}`,
      price: 500,
      stockQuantity: 30,
      status: ProductStatus.PUBLISHED,
      requiresShipping: true,
      availableForPickup: true,
    },
  });

  const dripper = await prisma.cafeProduct.create({
    data: {
      cafeId: cafeA.id,
      name: 'Ceramic V60 Dripper',
      slug: `st48-dripper-${ts}`,
      sku: `ST48-DRIP-${ts}`,
      price: 300,
      stockQuantity: 30,
      status: ProductStatus.PUBLISHED,
      requiresShipping: true,
      availableForPickup: true,
    },
  });

  const now = new Date();
  const futureEnd = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const pastStart = new Date(Date.now() - 2 * 60 * 60 * 1000);

  // -------------------------------------------------------------------------
  // Test 1: Owner Campaign CRUD, Schedule Validation & Cross-Cafe RBAC
  // -------------------------------------------------------------------------
  console.log('\n--- Test 1: Campaign Creation, Schedule Validation & Cross-Cafe RBAC ---');
  await expectError(
    () =>
      marketingCampaignService.createOwnerCampaign(ownerA.id, cafeB.id, {
        name: 'Cross-Cafe Hijack',
        description: 'Should fail',
        campaignType: CampaignType.PERCENTAGE_DISCOUNT,
        startAt: pastStart.toISOString(),
        endAt: futureEnd.toISOString(),
        discountValueType: DiscountValueType.PERCENTAGE,
        discountValue: 10,
      }),
    'Owner A blocked from creating campaign for Cafe B',
    403
  );

  await expectError(
    () =>
      marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
        name: 'Invalid Window',
        description: 'End before start',
        campaignType: CampaignType.PERCENTAGE_DISCOUNT,
        startAt: futureEnd.toISOString(),
        endAt: pastStart.toISOString(),
        discountValueType: DiscountValueType.PERCENTAGE,
        discountValue: 10,
      }),
    'End date before start date rejected',
    400
  );

  await expectError(
    () =>
      marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
        name: 'Bad Timezone',
        description: 'Invalid TZ',
        campaignType: CampaignType.PERCENTAGE_DISCOUNT,
        startAt: pastStart.toISOString(),
        endAt: futureEnd.toISOString(),
        timezone: 'Mars/Olympus',
        discountValueType: DiscountValueType.PERCENTAGE,
        discountValue: 10,
      }),
    'Invalid timezone rejected',
    400
  );

  const pctCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Summer Roast 20% Off ${ts}`,
    description: 'Save 20% capped at P150 for orders >= P500',
    campaignType: CampaignType.PERCENTAGE_DISCOUNT,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    timezone: 'Asia/Manila',
    discountValueType: DiscountValueType.PERCENTAGE,
    discountValue: 20,
    maxDiscountAmount: 150,
    minOrderAmount: 500,
    usageLimitTotal: 2,
    usageLimitPerCustomer: 1,
    allowStackWithGiftCard: true,
    allowStackWithLoyalty: true,
  });
  assert(pctCamp.status === CampaignStatus.ACTIVE, 'Active campaign created');

  await expectError(
    () => marketingCampaignService.updateOwnerCampaign(ownerB.id, pctCamp.id, { name: 'Stolen' }),
    'Owner B blocked from editing Cafe A campaign',
    403
  );

  // -------------------------------------------------------------------------
  // Test 2: Coupon Normalization, Duplicate Prevention & Cryptographic Generator
  // -------------------------------------------------------------------------
  console.log('\n--- Test 2: Coupon Normalization, Uniqueness & Generator ---');
  const rawCode = `  Summer25_${ts}  `;
  const coupon1 = await marketingCampaignService.createOwnerCoupon(ownerA.id, cafeA.id, {
    campaignId: pctCamp.id,
    code: rawCode,
    description: '20% off capped at 150',
  });
  assert(coupon1.normalizedCode === `SUMMER25_${ts}`, 'Coupon normalized to uppercase without whitespace');

  await expectError(
    () =>
      marketingCampaignService.createOwnerCoupon(ownerA.id, cafeA.id, {
        campaignId: pctCamp.id,
        code: `summer25_${ts}`,
      }),
    'Duplicate normalized coupon rejected with 409',
    409
  );

  const gen1 = generateCryptoCouponCode('DAVAO');
  const gen2 = generateCryptoCouponCode('DAVAO');
  assert(gen1.startsWith('DAVAO-') && gen1 !== gen2, 'Cryptographic coupon generator produces distinct high-entropy codes');
  console.log(`[PASS] Coupon normalization & generator verified (${gen1}, ${gen2})`);

  // -------------------------------------------------------------------------
  // Test 3: Discount Engine Accuracy Across All 5 Discount Types
  // -------------------------------------------------------------------------
  console.log('\n--- Test 3: Authoritative Decimal Math for Percentage, Fixed, Free Delivery, BOGO & Bundle ---');
  // Put 2x beans (P1000) in Customer A cart
  await storeService.addToCart(customerA.id, { productId: beans.id, quantity: 2 });

  // 3a. Percentage (20% of 1000 = 200 -> capped at 150)
  const pctQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: `summer25_${ts}`,
    fulfillmentMethod: FulfillmentMethod.SHIPPING,
    shippingFeeOverride: 120,
  });
  assert(
    pctQuote.valid && pctQuote.productDiscountAmount === 150 && pctQuote.totalPayable === 970,
    `Percentage cap quote exact: discount=150, totalPayable=970 (got disc=${pctQuote.productDiscountAmount}, pay=${pctQuote.totalPayable})`
  );

  // 3b. Fixed Amount Discount
  const fixedCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Fixed 220 Off ${ts}`,
    description: 'Flat 220 pesos discount',
    campaignType: CampaignType.FIXED_AMOUNT_DISCOUNT,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.FIXED_AMOUNT,
    discountValue: 220,
  });
  const fixedQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: fixedCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    shippingFeeOverride: 0,
  });
  assert(
    fixedQuote.valid && fixedQuote.productDiscountAmount === 220 && fixedQuote.totalPayable === 780,
    'Fixed amount discount quote exact'
  );

  // 3c. Free Delivery (blocked on pickup, exact on shipping/delivery)
  const freeDelCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Free Delivery Promo ${ts}`,
    description: 'Waives delivery fee',
    campaignType: CampaignType.FREE_DELIVERY,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.FREE_DELIVERY,
    discountValue: 0,
  });
  const freeDelPickup = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: freeDelCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    shippingFeeOverride: 0,
  });
  assert(!freeDelPickup.valid, 'Free Delivery promotion rejected for Customer Pickup');

  const freeDelShip = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: freeDelCamp.id,
    fulfillmentMethod: FulfillmentMethod.SHIPPING,
    shippingFeeOverride: 120,
  });
  assert(
    freeDelShip.valid && freeDelShip.deliveryDiscountAmount === 120 && freeDelShip.totalPayable === 1000,
    'Free delivery discount zeroes out P120 shipping fee cleanly'
  );

  // 3d. Buy X Get Y (Buy 1 Get 1 at 100% off cheapest item) & Product Bundle
  await storeService.addToCart(customerA.id, { productId: dripper.id, quantity: 1 }); // Cart: 2x500 + 1x300 = 1300
  const bogoCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Buy 2 Get 1 Free ${ts}`,
    description: 'Buy 2 items get 1 cheapest item free',
    campaignType: CampaignType.BUY_X_GET_Y,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.BUY_X_GET_Y,
    discountValue: 0,
    buyQuantity: 2,
    getQuantity: 1,
    getDiscountPercent: 100,
  });
  const bogoQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: bogoCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    bogoQuote.valid && bogoQuote.productDiscountAmount === 300 && bogoQuote.totalPayable === 1000,
    `BOGO discounted cheapest item P300 (got ${bogoQuote.productDiscountAmount})`
  );

  // Bundle Fixed Price: 1 Beans (500) + 1 Dripper (300) = 800 normal -> Bundle price 650 => P150 off!
  const bundleCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Brew Starter Bundle ${ts}`,
    description: 'Beans + V60 Dripper bundle for P650',
    campaignType: CampaignType.PRODUCT_BUNDLE,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.BUNDLE_FIXED_PRICE,
    discountValue: 0,
    bundlePrice: 650,
    bundleRequiredProductIds: [beans.id, dripper.id],
  });
  const bundleQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: bundleCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    bundleQuote.valid && bundleQuote.productDiscountAmount === 150 && bundleQuote.totalPayable === 1150,
    `Bundle fixed price applied P150 off 1 bundle (got disc=${bundleQuote.productDiscountAmount}, total=${bundleQuote.totalPayable})`
  );
  console.log('[PASS] All 5 authoritative discount calculation modes verified');

  // -------------------------------------------------------------------------
  // Test 4: Eligibility (Loyalty & New Customer) + Stacking & Gift Card Order
  // -------------------------------------------------------------------------
  console.log('\n--- Test 4: Eligibility, Stacking Policy & Gift Card Settlement ---');
  const loyaltyCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Loyalty VIP 10% ${ts}`,
    description: 'Only active loyalty members',
    campaignType: CampaignType.LOYALTY_MEMBER_PROMOTION,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.PERCENTAGE,
    discountValue: 10,
    customerEligibility: CustomerEligibilityType.LOYALTY_MEMBERS,
    allowStackWithGiftCard: false,
  });

  const nonLoyaltyQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: loyaltyCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(!nonLoyaltyQuote.valid, 'Non-loyalty customer rejected from loyalty-only campaign');

  // Enroll Customer A in Cafe A loyalty
  const program = await prisma.cafeLoyaltyProgram.create({
    data: { cafeId: cafeA.id, name: 'Roasters Club', status: LoyaltyProgramStatus.ACTIVE },
  });
  await prisma.cafeLoyaltyAccount.create({
    data: {
      programId: program.id,
      userId: customerA.id,
      status: LoyaltyAccountStatus.ACTIVE,
      pointsBalance: 50,
      lifetimePointsEarned: 50,
      lifetimePointsRedeemed: 0,
    },
  });

  const loyaltyQuoteOk = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: loyaltyCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    paymentMethod: 'MANUAL_OVER_THE_COUNTER',
  });
  assert(loyaltyQuoteOk.valid && loyaltyQuoteOk.productDiscountAmount === 130, 'Enrolled loyalty member unlocked VIP 10% promo');

  const blockedGiftCardQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    campaignId: loyaltyCamp.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    paymentMethod: 'GIFT_CARD',
  });
  assert(!blockedGiftCardQuote.valid, 'Campaign disallowing Gift Card stacking blocks GIFT_CARD payment method');

  // Now create a Gift Card Product + Gift Card for Customer A and pay using pctCamp coupon (which DOES allow gift card!)
  const gcProduct = await prisma.cafeGiftCardProduct.create({
    data: {
      cafeId: cafeA.id,
      name: 'Stage 48 Gift Voucher 2000',
      fixedAmount: 2000,
      status: 'ACTIVE',
    },
  });
  const gcRaw = `GC-ST48-${String(ts).slice(-8)}`;
  const gcHash = hashGiftCardCode(gcRaw);
  await prisma.cafeGiftCard.create({
    data: {
      productId: gcProduct.id,
      cafeId: cafeA.id,
      purchaserUserId: customerA.id,
      recipientUserId: customerA.id,
      recipientName: customerA.name || 'Stage 48 Customer A',
      recipientEmail: customerA.email,
      senderName: 'Stage 48 Test',
      codeHash: gcHash,
      codeHint: `****-${gcRaw.slice(-4)}`,
      encryptedCode: gcRaw,
      originalAmount: 2000,
      currentBalance: 2000,
      status: GiftCardStatus.ACTIVE,
      transactions: {
        create: {
          type: GiftCardTransactionType.ISSUANCE,
          amount: 2000,
          balanceAfter: 2000,
          currency: 'PHP',
          description: 'Test gift card issuance',
          createdByUserId: ownerA.id,
        },
      },
    },
  });

  // -------------------------------------------------------------------------
  // Test 5: Full Order Checkout -> RESERVED -> Payment Verified -> REDEEMED -> Full Refund -> REVERSED
  // -------------------------------------------------------------------------
  console.log('\n--- Test 5: Checkout Redemption Lifecycle (Reserve -> Paid/Redeem -> Full Refund/Reverse) ---');
  // Customer A cart currently P1300; pctCamp coupon gives P150 off -> payable = P1150 via Gift Card
  const gcCheckout = await storeService.checkoutOrder(customerA.id, {
    cafeId: cafeA.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    paymentMethod: OrderPaymentMethod.GIFT_CARD,
    giftCardCode: gcRaw,
    couponCode: coupon1.code,
  });
  const ord1 = gcCheckout.order;
  assert(
    Number(ord1.promotionDiscountAmount) === 150 &&
      Number(ord1.totalAmount) === 1150 &&
      ord1.appliedCouponCode === coupon1.code,
    `Checkout applied coupon P150 off -> totalAmount=1150 (got disc=${ord1.promotionDiscountAmount}, total=${ord1.totalAmount})`
  );

  // Verify gift card deducted ONLY P1150 (post-discount amount!) -> remaining 850
  const gcAfter = await prisma.cafeGiftCard.findUniqueOrThrow({ where: { codeHash: gcHash } });
  assert(Number(gcAfter.currentBalance) === 850, `Gift card deducted post-discount P1150 -> balance 850 (got ${gcAfter.currentBalance})`);

  // Gift card orders confirm immediately -> redemption should be REDEEMED!
  const redemption1 = await prisma.promotionalRedemption.findFirstOrThrow({
    where: { orderId: ord1.id },
  });
  assert(redemption1.status === RedemptionStatus.REDEEMED, 'Gift-card paid order confirmed redemption to REDEEMED');

  // Verify Customer A reached usageLimitPerCustomer=1 on coupon1 / pctCamp
  await storeService.addToCart(customerA.id, { productId: beans.id, quantity: 2 });
  await expectError(
    () =>
      storeService.checkoutOrder(customerA.id, {
        cafeId: cafeA.id,
        fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
        paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
        couponCode: coupon1.code,
      }),
    'Per-customer limit=1 blocks Customer A from reusing pctCamp coupon',
    400
  );

  // Clean up Customer A cart & test Customer B checkout with MANUAL_OVER_THE_COUNTER (RESERVED -> Cancel -> RELEASED)
  await storeService.addToCart(customerB.id, { productId: beans.id, quantity: 2 });
  const manualCheckout = await storeService.checkoutOrder(customerB.id, {
    cafeId: cafeA.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
    couponCode: coupon1.code,
  });
  const ord2 = manualCheckout.order;
  const red2Before = await prisma.promotionalRedemption.findFirstOrThrow({ where: { orderId: ord2.id } });
  assert(red2Before.status === RedemptionStatus.RESERVED, 'Unpaid manual order holds coupon as RESERVED');

  // Cancel ord2 -> redemption must become RELEASED and counter decremented so Customer B can use it again!
  await storeService.updateOrderStatus(ownerA.id, ord2.id, {
    status: 'CANCELLED',
    cancelReason: 'Customer changed order',
  });
  const red2After = await prisma.promotionalRedemption.findUniqueOrThrow({ where: { id: red2Before.id } });
  assert(red2After.status === RedemptionStatus.RELEASED, 'Cancelled order releases RESERVED coupon back to RELEASED');

  // Re-checkout Customer B, then owner verifies payment proof -> transitions RESERVED -> REDEEMED
  await storeService.addToCart(customerB.id, { productId: beans.id, quantity: 2 });
  const ord3Res = await storeService.checkoutOrder(customerB.id, {
    cafeId: cafeA.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
    couponCode: coupon1.code,
  });
  const analPending = await marketingCampaignService.getOwnerMarketingAnalytics(ownerA.id, cafeA.id);
  assert(
    analPending.summary.verifiedPaidRevenue === 1150 &&
      analPending.summary.pendingUnpaidOrderValue === 850,
    `Analytics separates verified paid (1150) vs pending unpaid (850): got paid=${analPending.summary.verifiedPaidRevenue}, pending=${analPending.summary.pendingUnpaidOrderValue}`
  );

  await storeService.verifyPaymentProof(ownerA.id, ord3Res.order.id, { approved: true, notes: 'Verified GCash' });
  const red3 = await prisma.promotionalRedemption.findFirstOrThrow({ where: { orderId: ord3Res.order.id } });
  assert(red3.status === RedemptionStatus.REDEEMED, 'Payment verification confirms RESERVED -> REDEEMED');

  // Now full-refund ord1 (Gift card) -> redemption1 becomes REVERSED!
  await returnsRefundsService.initiateRefund(ownerA.id, {
    orderId: ord1.id,
    refundType: RefundType.FULL,
    amount: 1150,
    reason: 'Order refunded in full for test verification',
  });
  const red1Reversed = await prisma.promotionalRedemption.findUniqueOrThrow({ where: { id: redemption1.id } });
  assert(red1Reversed.status === RedemptionStatus.REVERSED, 'Full refund reverses REDEEMED -> REVERSED');

  // Verify Analytics contains ZERO customer PII fields
  const analFinal = await marketingCampaignService.getOwnerMarketingAnalytics(ownerA.id, cafeA.id);
  const firstRed = analFinal.recentRedemptions[0] as any;
  assert(
    !('customerEmail' in firstRed) && !('userId' in firstRed) && !('customerName' in firstRed),
    'Owner analytics redemptions contain zero customer PII'
  );
  console.log('[PASS] Checkout reserve/redeem/release/reverse lifecycle & analytics integrity verified');

  // -------------------------------------------------------------------------
  // Test 6: Admin Platform Campaign, Moderation, Policy, Scheduler & Consent
  // -------------------------------------------------------------------------
  console.log('\n--- Test 6: Admin Governance, Scheduled Maintenance & Unsubscribe Flow ---');
  const platCamp = await marketingCampaignService.createPlatformCampaign(admin.id, {
    name: `Platform Coffee Fest ${ts}`,
    description: 'Platform-wide 50 pesos off',
    campaignType: CampaignType.FIXED_AMOUNT_DISCOUNT,
    status: CampaignStatus.ACTIVE,
    startAt: pastStart.toISOString(),
    endAt: futureEnd.toISOString(),
    discountValueType: DiscountValueType.FIXED_AMOUNT,
    discountValue: 50,
    couponCode: `FEST50_${ts}`,
  });
  assert(platCamp.scope === CampaignScope.PLATFORM, 'Admin launched PLATFORM campaign');

  const updatedPolicy = await marketingCampaignService.updatePromotionPolicies(admin.id, {
    maxCouponsPerOrder: 1,
    allowGiftCardWithPromotions: true,
    maxMarketingEmailsPerWeek: 3,
  });
  assert(updatedPolicy.maxMarketingEmailsPerWeek === 3, 'Platform promotion policy updated');

  // Create a SCHEDULED campaign whose startAt is already in the past to test maintenance activation,
  // and an expired coupon to test maintenance expiration.
  const schedCamp = await prisma.promotionalCampaign.create({
    data: {
      cafeId: cafeA.id,
      scope: CampaignScope.CAFE,
      name: `Auto Activate Camp ${ts}`,
      slug: `auto-activate-${ts}`,
      description: 'Scheduled campaign test',
      campaignType: CampaignType.SEASONAL_PROMOTION,
      status: CampaignStatus.SCHEDULED,
      startAt: new Date(Date.now() - 60_000),
      endAt: futureEnd,
      discountValueType: DiscountValueType.PERCENTAGE,
      discountValue: 10,
      createdById: ownerA.id,
    },
  });
  const expCoupon = await prisma.promotionalCoupon.create({
    data: {
      campaignId: schedCamp.id,
      cafeId: cafeA.id,
      code: `EXP_${ts}`,
      normalizedCode: `EXP_${ts}`,
      status: CouponStatus.ACTIVE,
      endsAt: new Date(Date.now() - 60_000),
      createdById: ownerA.id,
    },
  });

  const maintStats = await marketingCampaignService.runPromotionMaintenanceJobs();
  assert(
    maintStats.activatedCampaigns >= 1 && maintStats.expiredCoupons >= 1,
    `Maintenance job activated scheduled campaign & expired past-due coupon`
  );
  const schedAfter = await prisma.promotionalCampaign.findUniqueOrThrow({ where: { id: schedCamp.id } });
  const expAfter = await prisma.promotionalCoupon.findUniqueOrThrow({ where: { id: expCoupon.id } });
  assert(schedAfter.status === CampaignStatus.ACTIVE && expAfter.status === CouponStatus.EXPIRED, 'Maintenance transitions verified in DB');

  // Marketing Preferences & Token Unsubscribe
  const prefInit = await marketingCampaignService.updateUserMarketingPreferences(customerA.id, {
    emailPromotionsEnabled: true,
    campaignAnnouncementsEnabled: true,
    loyaltyOffersEnabled: true,
  });
  assert(prefInit.emailPromotionsEnabled === true && Boolean(prefInit.unsubscribeToken), 'Customer opted into marketing preferences');

  const unsubRes = await marketingCampaignService.unsubscribeByToken(prefInit.unsubscribeToken);
  assert(unsubRes.unsubscribed === true, 'Token unsubscribe succeeded');
  const prefAfter = await marketingCampaignService.getUserMarketingPreferences(customerA.id);
  assert(
    !prefAfter.emailPromotionsEnabled && !prefAfter.campaignAnnouncementsEnabled && !prefAfter.loyaltyOffersEnabled,
    'All optional marketing emails turned off cleanly via token unsubscribe'
  );

  const adminAuditCount = await prisma.activityLog.count({
    where: { entityType: { in: ['PromotionalCampaign', 'PlatformPromotionPolicy'] } },
  });
  assert(adminAuditCount >= 3, 'Audit logs recorded for promotion & policy mutations');

  // -------------------------------------------------------------------------
  // Test 7: Schedule Diagnostics, Coupon Edit & Immediate Activation
  // -------------------------------------------------------------------------
  console.log('\n--- Test 7: Coupon Schedule Diagnostics, Editing & Immediate Activation ---');
  const futureStart2h = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const futCoupon = await marketingCampaignService.createOwnerCoupon(ownerA.id, cafeA.id, {
    campaignId: fixedCamp.id,
    code: `PARA_FUT_${ts}`,
    startsAt: futureStart2h.toISOString(),
    endsAt: futureEnd.toISOString(),
    description: 'Scheduled 2h in future',
  });

  const futQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: futCoupon.code,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    !futQuote.valid &&
      Boolean(futQuote.reason?.includes('is not active yet')) &&
      Boolean(futQuote.reason?.includes('Asia/Manila')),
    `Future coupon returns clear diagnostic reason with timezone (got: ${futQuote.reason})`
  );

  await expectError(
    () =>
      marketingCampaignService.updateOwnerCoupon(ownerA.id, futCoupon.id, {
        startsAt: futureEnd.toISOString(),
        endsAt: pastStart.toISOString(),
      }),
    'updateOwnerCoupon rejects endsAt <= startsAt',
    400
  );

  const immCoupon = await marketingCampaignService.updateOwnerCouponStatus(
    ownerA.id,
    futCoupon.id,
    CouponStatus.ACTIVE,
    undefined,
    { activateImmediately: true }
  );
  assert(immCoupon.startsAt === null && immCoupon.status === CouponStatus.ACTIVE, 'Activate Now clears future startsAt');

  const immQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: futCoupon.code,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    immQuote.valid && immQuote.productDiscountAmount === 220,
    `Coupon valid immediately after Activate Now (got valid=${immQuote.valid}, reason=${immQuote.reason})`
  );

  const editCoupon = await marketingCampaignService.createOwnerCoupon(ownerA.id, cafeA.id, {
    campaignId: fixedCamp.id,
    code: `PARA_EDIT_${ts}`,
    startsAt: futureStart2h.toISOString(),
    endsAt: futureEnd.toISOString(),
  });
  await marketingCampaignService.updateOwnerCoupon(ownerA.id, editCoupon.id, {
    startsAt: null,
    description: 'Cleared future start schedule via edit',
  });
  const editQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: editCoupon.code,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(editQuote.valid && editQuote.productDiscountAmount === 220, 'Editing coupon startsAt to null enables checkout immediately');

  await expectError(
    () =>
      marketingCampaignService.updateOwnerCouponStatus(
        ownerA.id,
        expCoupon.id,
        CouponStatus.ACTIVE,
        undefined,
        { activateImmediately: true }
      ),
    'Expired coupon cannot be activated without updating expiry',
    400
  );

  const futureCamp = await marketingCampaignService.createOwnerCampaign(ownerA.id, cafeA.id, {
    name: `Future Start Camp ${ts}`,
    description: 'Starts in 2h',
    campaignType: CampaignType.FIXED_AMOUNT_DISCOUNT,
    status: CampaignStatus.ACTIVE,
    startAt: futureStart2h.toISOString(),
    endAt: futureEnd.toISOString(),
    timezone: 'Asia/Manila',
    discountValueType: DiscountValueType.FIXED_AMOUNT,
    discountValue: 100,
  });
  assert(futureCamp.status === CampaignStatus.SCHEDULED, 'Future-dated campaign auto-saved as SCHEDULED');

  const futureCampCoupon = await marketingCampaignService.createOwnerCoupon(ownerA.id, cafeA.id, {
    campaignId: futureCamp.id,
    code: `CAMP_FUT_${ts}`,
  });
  const campFutQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: futureCampCoupon.code,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    !campFutQuote.valid &&
      Boolean(campFutQuote.reason?.includes('has not started yet')) &&
      Boolean(campFutQuote.reason?.includes('Asia/Manila')),
    `Coupon under SCHEDULED campaign rejected with schedule info (got: ${campFutQuote.reason})`
  );

  const campNow = await marketingCampaignService.updateOwnerCampaignStatus(
    ownerA.id,
    futureCamp.id,
    CampaignStatus.ACTIVE,
    { activateImmediately: true }
  );
  assert(
    campNow.status === CampaignStatus.ACTIVE && new Date(campNow.startAt).getTime() <= Date.now(),
    'Campaign Activate Now sets startAt <= now and status ACTIVE'
  );
  const campNowQuote = await marketingCampaignService.validatePromotionForCart(customerA.id, {
    cafeId: cafeA.id,
    couponCode: futureCampCoupon.code,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
  });
  assert(
    campNowQuote.valid && campNowQuote.productDiscountAmount === 100,
    'Coupon under immediately-activated campaign now applies cleanly at checkout'
  );
  console.log('[PASS] Schedule diagnostics, coupon editing, and immediate activation verified');

  console.log('\n===================================================================');
  console.log('   ALL STAGE 48 MARKETING, CAMPAIGNS & COUPONS TESTS PASSED!       ');
  console.log('===================================================================');
}

runStage48Tests()
  .catch((err) => {
    console.error('\n[STAGE 48 TEST FAILED]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
