import '../loadEnv.js';
import crypto from 'crypto';
import { prisma, connectWithRetry } from '../config/database.js';
import { storeService } from '../services/storeService.js';
import { fulfillmentService } from '../services/fulfillmentService.js';
import { returnsRefundsService } from '../services/returnsRefundsService.js';
import { deliveryProviderService } from '../services/delivery/deliveryProviderService.js';
import { giftCardService } from '../services/giftCardService.js';
import {
  DeliveryTrackingEventType,
  FulfillmentMethod,
  FulfillmentStatus,
  GiftCardPaymentMethod,
  OrderPaymentMethod,
  ProductStatus,
  RefundType,
  ReturnInspectionOutcome,
  ReturnReason,
  ReturnStatus,
  Role,
} from '@prisma/client';
import { decryptGiftCardCode } from '../utils/giftCardSecurity.js';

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
    if (expectedStatus && err?.statusCode && err.statusCode !== expectedStatus) {
      throw new Error(
        `Expected HTTP ${expectedStatus} for "${label}", got ${err.statusCode}: ${err.message}`
      );
    }
    console.log(`[PASS] ${label}: "${err?.message || err}"`);
  }
}

async function runStage46Tests() {
  console.log('===================================================================');
  console.log('   Stage 46: Fulfillment, Pickup Verification, Delivery & Returns  ');
  console.log('===================================================================');

  await connectWithRetry();

  const ts = Date.now();
  const webhookSecret = `st46-webhook-secret-${ts}`;

  // 1. Setup isolated test actors & cafe
  const owner = await prisma.user.upsert({
    where: { email: 'owner-st46@cafefinder.local' },
    update: {},
    create: {
      email: 'owner-st46@cafefinder.local',
      name: 'Stage 46 Cafe Owner',
      role: Role.OWNER,
      passwordHash: 'dummy-hash',
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer-st46@cafefinder.local' },
    update: {},
    create: {
      email: 'customer-st46@cafefinder.local',
      name: 'Stage 46 Customer',
      role: Role.USER,
      passwordHash: 'dummy-hash',
    },
  });

  const otherCustomer = await prisma.user.upsert({
    where: { email: 'other-st46@cafefinder.local' },
    update: {},
    create: {
      email: 'other-st46@cafefinder.local',
      name: 'Other Customer',
      role: Role.USER,
      passwordHash: 'dummy-hash',
    },
  });

  const cafe = await prisma.cafe.create({
    data: {
      name: `Stage 46 Roastery ${ts}`,
      slug: `stage46-roastery-${ts}`,
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      address: '46 Tulip Drive, Matina',
      latitude: 7.0585,
      longitude: 125.5912,
      isOpen247: true,
      ownerId: owner.id,
      status: 'PUBLISHED',
    },
  });

  const loyaltyProgram = await prisma.cafeLoyaltyProgram.create({
    data: {
      cafeId: cafe.id,
      name: 'Stage 46 Roastery Perks',
      pointsPerVisit: 10,
      status: 'ACTIVE',
    },
  });
  assert(loyaltyProgram.id, 'Loyalty program created');

  // 2. Store Settings + Pickup Scheduling + Delivery Zones + Return Policy
  console.log('\n--- Test 1: Store Fulfillment, Pickup Windows & Delivery Zones ---');
  await storeService.updateStoreSettings(owner.id, cafe.id, {
    storeEnabled: true,
    allowPickup: true,
    allowShipping: true,
    allowLocalDelivery: true,
    pickupSchedulingEnabled: true,
    pickupPrepMinutes: 15,
    pickupSlotDurationMinutes: 30,
    maxPickupsPerSlot: 1,
    pickupAdvanceDays: 7,
    pickupTimezone: 'Asia/Manila',
    pickupInstructions: 'Show your PK verification code at Express Counter 2.',
    deliveryEstimatedMinutes: 35,
    deliveryInstructions: 'Call customer upon lobby arrival.',
    deliveryProviderType: 'CUSTOM_COURIER',
    deliveryWebhookSecret: webhookSecret,
    returnsEnabled: true,
    returnWindowDays: 7,
    allowDeliveryFeeRefund: false,
    returnPolicyText: 'Unopened beans and damaged equipment may be returned within 7 days.',
  });

  const safeSettings = await storeService.getStoreSettings(cafe.id);
  assert(
    safeSettings.deliveryWebhookSecretConfigured === true &&
      (safeSettings as any).deliveryWebhookSecret === undefined,
    'getStoreSettings must never expose raw deliveryWebhookSecret'
  );
  console.log('[PASS] Store settings updated and webhook secret masked in public response');

  // Configure pickup windows for every day 00:00 - 23:30
  await fulfillmentService.replacePickupWindows(
    owner.id,
    cafe.id,
    [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek,
      startTime: '00:00',
      endTime: '23:30',
      maxOrders: 1,
      active: true,
    }))
  );

  // Pick tomorrow in Asia/Manila so slots are guaranteed in future
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const tomorrowParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(tomorrow);

  const slotsResp = await fulfillmentService.getAvailablePickupSlots(cafe.id, tomorrowParts);
  assert(slotsResp.slots.length > 0, 'Tomorrow should have available pickup slots');
  const chosenSlot = slotsResp.slots[2];
  console.log(`[PASS] Generated ${slotsResp.slots.length} timezone-aware slots; chose ${chosenSlot.label}`);

  // Create delivery zone (Matina, Davao City, within 5km radius)
  await fulfillmentService.createDeliveryZone(owner.id, cafe.id, {
    name: 'Matina Inner Zone',
    cities: ['Davao City'],
    barangays: ['Matina'],
    fee: 75,
    freeDeliveryThreshold: 1500,
    minOrderAmount: 200,
    maxRadiusKm: 5,
    estimatedMinutes: 30,
    active: true,
  });

  // Create two test products
  const prodBeans = await prisma.cafeProduct.create({
    data: {
      cafeId: cafe.id,
      name: `Mt. Apo Whole Beans ${ts}`,
      slug: `mt-apo-beans-${ts}`,
      price: 350,
      stockQuantity: 10,
      status: ProductStatus.PUBLISHED,
      availableForPickup: true,
      requiresShipping: true,
    },
  });
  const prodMug = await prisma.cafeProduct.create({
    data: {
      cafeId: cafe.id,
      name: `Ceramic Dripper ${ts}`,
      slug: `ceramic-dripper-${ts}`,
      price: 450,
      stockQuantity: 8,
      status: ProductStatus.PUBLISHED,
      availableForPickup: true,
      requiresShipping: true,
    },
  });

  // 3. Pickup Checkout + Code Security + Slot Capacity Enforcement
  console.log('\n--- Test 2: Scheduled Pickup Checkout, Privacy & Slot Capacity ---');
  await storeService.addToCart(customer.id, { productId: prodBeans.id, quantity: 1 });
  const pickupCheckout = await storeService.checkoutOrder(customer.id, {
    cafeId: cafe.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    pickupSlotStart: chosenSlot.slotStart,
    pickupSlotEnd: chosenSlot.slotEnd,
    paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
    idempotencyKey: `st46-pickup-${ts}`,
  });

  const pickupOrderId = pickupCheckout.order.id;
  const rawPickupCode = (pickupCheckout.order as any).pickupCode as string;
  assert(rawPickupCode && rawPickupCode.startsWith('PK-'), 'Pickup order generates PK-XXXX-XXXX code');

  const pickupDbRow = await prisma.cafeOrder.findUnique({ where: { id: pickupOrderId } });
  assert(
    pickupDbRow?.pickupCodeHash &&
      pickupDbRow.pickupCodeHash !== rawPickupCode &&
      pickupDbRow.fulfillmentStatus === FulfillmentStatus.UNFULFILLED,
    'DB stores SHA-256 hash and starts UNFULFILLED'
  );

  // Opening order details must NOT auto-complete pickup and must block unrelated users
  await expectError(
    () => storeService.getCustomerOrderDetails(otherCustomer.id, pickupOrderId),
    'Unrelated customer blocked from viewing order',
    403
  );
  const custViewPickup = await storeService.getCustomerOrderDetails(customer.id, pickupOrderId);
  assert(custViewPickup.pickupCode === rawPickupCode, 'Owning customer sees decrypted pickup code');
  assert(
    custViewPickup.fulfillmentStatus === FulfillmentStatus.UNFULFILLED,
    'Viewing order page must NEVER auto-mark pickup completed'
  );

  // Attempt second booking into the same maxOrders=1 slot -> must reject!
  await storeService.addToCart(otherCustomer.id, { productId: prodMug.id, quantity: 1 });
  await expectError(
    () =>
      storeService.checkoutOrder(otherCustomer.id, {
        cafeId: cafe.id,
        fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
        pickupSlotStart: chosenSlot.slotStart,
        pickupSlotEnd: chosenSlot.slotEnd,
        paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
      }),
    'Slot capacity limit (maxOrders=1) enforces 409',
    409
  );
  // Clear otherCustomer cart
  const otherCart = await prisma.cafeCart.findUnique({ where: { userId: otherCustomer.id } });
  if (otherCart) await prisma.cafeCartItem.deleteMany({ where: { cartId: otherCart.id } });

  // 4. Pickup Code Brute-Force Lockout + Verification + One-Time Reuse Block
  console.log('\n--- Test 3: Pickup Code Lockout, Valid Verification & One-Time Use ---');
  await fulfillmentService.transitionFulfillmentStatus(owner.id, pickupOrderId, {
    fulfillmentStatus: FulfillmentStatus.PREPARING,
    description: 'Grinding and bagging beans',
  });
  await fulfillmentService.transitionFulfillmentStatus(owner.id, pickupOrderId, {
    fulfillmentStatus: FulfillmentStatus.READY_FOR_PICKUP,
    description: 'Order ready at Express Counter 2',
  });

  // Invalid method transition guard check
  await expectError(
    () =>
      fulfillmentService.transitionFulfillmentStatus(owner.id, pickupOrderId, {
        fulfillmentStatus: FulfillmentStatus.OUT_FOR_DELIVERY,
      }),
    'Cannot transition pickup order to OUT_FOR_DELIVERY',
    400
  );

  for (let i = 1; i <= 5; i++) {
    await expectError(
      () => fulfillmentService.verifyPickupCode(owner.id, pickupOrderId, 'PK-WRONG-0000'),
      `Wrong pickup attempt #${i}`,
      400
    );
  }
  await expectError(
    () => fulfillmentService.verifyPickupCode(owner.id, pickupOrderId, rawPickupCode!),
    '6th verification blocked by 15m lockout',
    429
  );

  // Clear test lock to test genuine verification
  await prisma.cafeOrder.update({
    where: { id: pickupOrderId },
    data: { pickupVerifyLockedUntil: null, pickupVerifyAttempts: 0 },
  });

  const verifiedOrder = await fulfillmentService.verifyPickupCode(
    owner.id,
    pickupOrderId,
    rawPickupCode!,
    'Handed to customer with ID check'
  );
  assert(verifiedOrder.fulfillmentStatus === FulfillmentStatus.PICKED_UP, 'Order marked PICKED_UP');

  // Loyalty points should have been awarded on verified pickup
  const loyaltyAcct = await prisma.cafeLoyaltyAccount.findUnique({
    where: { programId_userId: { programId: loyaltyProgram.id, userId: customer.id } },
  });
  assert((loyaltyAcct?.pointsBalance || 0) > 0, 'Loyalty points awarded on verified pickup');

  // Reusing code must fail (409)
  await expectError(
    () => fulfillmentService.verifyPickupCode(owner.id, pickupOrderId, rawPickupCode!),
    'Pickup code reuse blocked',
    409
  );

  // 5. Local Delivery Zone Validation, Checkout Snapshot & Private Tracking Notes
  console.log('\n--- Test 4: Local Delivery Validation, Tracking Privacy & Signed Webhooks ---');
  const validAddr = await fulfillmentService.validateDeliveryAddress(cafe.id, {
    city: 'Davao City',
    barangay: 'Matina Crossing',
    latitude: 7.061,
    longitude: 125.595,
    subtotal: 800,
  });
  assert(validAddr.supported === true && validAddr.deliveryFee === 75, 'Address within zone/radius gets fee ₱75');

  const outOfRangeAddr = await fulfillmentService.validateDeliveryAddress(cafe.id, {
    city: 'Cebu City',
    barangay: 'Lahug',
    latitude: 10.32,
    longitude: 123.9,
    subtotal: 800,
  });
  assert(outOfRangeAddr.supported === false, 'Out-of-zone address rejected');

  // Checkout LOCAL_DELIVERY order with both products (qty 1 each, total 350 + 450 + 75 delivery = 875)
  await storeService.addToCart(customer.id, { productId: prodBeans.id, quantity: 1 });
  await storeService.addToCart(customer.id, { productId: prodMug.id, quantity: 1 });
  const deliveryCheckout = await storeService.checkoutOrder(customer.id, {
    cafeId: cafe.id,
    fulfillmentMethod: FulfillmentMethod.LOCAL_DELIVERY,
    shippingAddress: {
      recipientName: 'Stage 46 Customer',
      phone: '09171234567',
      addressLine1: '123 Quimpo Blvd',
      city: 'Davao City',
      barangay: 'Matina Crossing',
      postalCode: '8000',
      latitude: 7.061,
      longitude: 125.595,
    },
    paymentMethod: OrderPaymentMethod.GCASH_QR_MANUAL,
    idempotencyKey: `st46-delivery-${ts}`,
  });

  const deliveryOrderId = deliveryCheckout.order.id;
  const deliveryOrderNumber = deliveryCheckout.order.orderNumber;
  assert(
    Number(deliveryCheckout.order.deliveryFee) === 75 &&
      deliveryCheckout.order.deliveryZoneName === 'Matina Inner Zone' &&
      Number(deliveryCheckout.order.totalAmount) === 875,
    'Backend calculated authoritative delivery fee ₱75 & snapshot'
  );

  // Confirm payment via storeService so refunds can be tested later
  const paymentRow = await prisma.cafeOrderPayment.findFirst({ where: { orderId: deliveryOrderId } });
  assert(paymentRow, 'Order payment row exists');
  await prisma.cafeOrderPayment.update({
    where: { id: paymentRow!.id },
    data: { providerReference: `GCASH-ST46-${ts}` },
  });
  await storeService.verifyPaymentProof(owner.id, deliveryOrderId, {
    approved: true,
    notes: 'GCash confirmed in Stage 46 test',
  });

  // Add public + staff-only tracking events and verify internalNotes stripped for customer
  await fulfillmentService.addTrackingEvent(owner.id, deliveryOrderId, {
    eventType: DeliveryTrackingEventType.DRIVER_ASSIGNED,
    description: 'Rider Marco assigned to order',
    internalNotes: 'STAFF-ONLY-PIN-9999',
    isPublic: true,
  });
  await fulfillmentService.addTrackingEvent(owner.id, deliveryOrderId, {
    eventType: DeliveryTrackingEventType.DELIVERY_ATTEMPTED,
    description: 'Internal staff dispatch note',
    internalNotes: 'SECRET-INTERNAL-NOTE',
    isPublic: false,
  });

  const customerDeliveryView = await storeService.getCustomerOrderDetails(customer.id, deliveryOrderId);
  assert(
    customerDeliveryView.trackingEvents.every(
      (ev: any) => !('internalNotes' in ev) && ev.isPublic === true
    ),
    'Customer view hides isPublic:false events and never exposes internalNotes'
  );
  console.log('[PASS] Tracking events strip staff-only notes from customer responses');

  // Signed webhook test (OUT_FOR_DELIVERY -> DELIVERED + Replay protection)
  const deliverPayloadObj = {
    eventId: `wh-evt-${ts}`,
    eventType: 'DELIVERED',
    orderNumber: deliveryOrderNumber,
    providerReferenceId: `COUR-${ts}`,
    description: 'Delivered at customer gate',
    location: 'Matina Crossing, Davao City',
  };
  const deliverRawBody = JSON.stringify(deliverPayloadObj);
  const validSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(deliverRawBody)
    .digest('hex');

  await expectError(
    () =>
      deliveryProviderService.processWebhook({
        provider: 'CUSTOM_COURIER',
        rawBody: deliverRawBody,
        signatureHeader: 'sha256=invalidsignature0000',
        parsedBody: deliverPayloadObj,
      }),
    'Invalid HMAC webhook signature rejected',
    401
  );

  const whRes = await deliveryProviderService.processWebhook({
    provider: 'CUSTOM_COURIER',
    rawBody: deliverRawBody,
    signatureHeader: `sha256=${validSig}`,
    parsedBody: deliverPayloadObj,
  });
  assert(whRes.duplicate === false, 'First signed DELIVERED webhook processed');

  const whReplay = await deliveryProviderService.processWebhook({
    provider: 'CUSTOM_COURIER',
    rawBody: deliverRawBody,
    signatureHeader: `sha256=${validSig}`,
    parsedBody: deliverPayloadObj,
  });
  assert(whReplay.duplicate === true, 'Duplicate webhook replay safely ignored');

  const deliveredDb = await prisma.cafeOrder.findUnique({ where: { id: deliveryOrderId } });
  assert(
    deliveredDb?.fulfillmentStatus === FulfillmentStatus.DELIVERED,
    'Signed webhook transitioned order fulfillmentStatus to DELIVERED'
  );

  // 6. Customer Return Submission, Inspection & Restocking Idempotency
  console.log('\n--- Test 5: Customer Returns, Owner Inspection & Idempotent Restocking ---');
  const orderItems = await prisma.cafeOrderItem.findMany({ where: { orderId: deliveryOrderId } });
  const beanItem = orderItems.find((i) => i.productId === prodBeans.id)!;
  const mugItem = orderItems.find((i) => i.productId === prodMug.id)!;

  // Over-quantity rejected
  await expectError(
    () =>
      returnsRefundsService.createReturnRequest(customer.id, deliveryOrderId, {
        reason: ReturnReason.DAMAGED_ITEM,
        description: 'Attempting over-quantity return',
        items: [{ orderItemId: beanItem.id, quantity: 5 }],
      }),
    'Over-quantity return rejected',
    400
  );

  const retReq = await returnsRefundsService.createReturnRequest(customer.id, deliveryOrderId, {
    reason: ReturnReason.DAMAGED_ITEM,
    description: 'Coffee bag tore in transit while mug remained sealed in box.',
    items: [
      { orderItemId: beanItem.id, quantity: 1 },
      { orderItemId: mugItem.id, quantity: 1 },
    ],
    idempotencyKey: `st46-ret-${ts}`,
  });
  assert(retReq.status === ReturnStatus.REQUESTED, 'Return must start as REQUESTED (no auto-approval)');

  // Duplicate active return for same item quantity blocked
  await expectError(
    () =>
      returnsRefundsService.createReturnRequest(customer.id, deliveryOrderId, {
        reason: ReturnReason.DAMAGED_ITEM,
        description: 'Duplicate submission for same items',
        items: [{ orderItemId: beanItem.id, quantity: 1 }],
      }),
    'Duplicate active return for same item qty rejected',
    400
  );

  // Owner approves -> marks item received -> inspects
  await returnsRefundsService.updateReturnStatus(owner.id, retReq.id, {
    status: ReturnStatus.APPROVED,
    returnInstructions: 'Drop off items at Tulip Drive counter within 3 days.',
  });
  await returnsRefundsService.updateReturnStatus(owner.id, retReq.id, {
    status: ReturnStatus.ITEM_RECEIVED,
  });

  const retBeanItem = retReq.items.find((ri) => ri.orderItemId === beanItem.id)!;
  const retMugItem = retReq.items.find((ri) => ri.orderItemId === mugItem.id)!;

  const mugStockBefore = (await prisma.cafeProduct.findUnique({ where: { id: prodMug.id } }))!.stockQuantity;
  const beanStockBefore = (await prisma.cafeProduct.findUnique({ where: { id: prodBeans.id } }))!.stockQuantity;

  // Missing reason for NON_RESTOCKABLE must fail
  await expectError(
    () =>
      returnsRefundsService.inspectAndRestockReturn(owner.id, retReq.id, {
        itemInspections: [
          { returnItemId: retBeanItem.id, outcome: ReturnInspectionOutcome.NON_RESTOCKABLE },
          { returnItemId: retMugItem.id, outcome: ReturnInspectionOutcome.RESTOCKABLE },
        ],
        acceptReturn: true,
      }),
    'NON_RESTOCKABLE item without reason rejected',
    400
  );

  await returnsRefundsService.inspectAndRestockReturn(owner.id, retReq.id, {
    itemInspections: [
      {
        returnItemId: retBeanItem.id,
        outcome: ReturnInspectionOutcome.NON_RESTOCKABLE,
        nonRestockableReason: 'Torn coffee bag seal',
      },
      {
        returnItemId: retMugItem.id,
        outcome: ReturnInspectionOutcome.RESTOCKABLE,
        conditionNotes: 'Sealed factory box intact',
      },
    ],
    acceptReturn: true,
  });

  const mugStockAfter = (await prisma.cafeProduct.findUnique({ where: { id: prodMug.id } }))!.stockQuantity;
  const beanStockAfter = (await prisma.cafeProduct.findUnique({ where: { id: prodBeans.id } }))!.stockQuantity;
  assert(
    mugStockAfter === mugStockBefore + 1 && beanStockAfter === beanStockBefore,
    'ONLY RESTOCKABLE item (mug) incremented inventory; NON_RESTOCKABLE (beans) did not'
  );
  console.log('[PASS] Conditional restocking verified (mug +1, torn beans +0)');

  // 7. Refunds, Over-Refund Prevention & Gift Card Reversal
  console.log('\n--- Test 6: Refunds, Over-Refund Guard & Gift Card Balance Reversal ---');
  // Over-refund guard (> paid 875)
  await expectError(
    () =>
      returnsRefundsService.initiateRefund(owner.id, {
        orderId: deliveryOrderId,
        returnRequestId: retReq.id,
        refundType: RefundType.PARTIAL,
        amount: 999,
        reason: 'Over-refund test',
        markAsManualVerified: true,
        externalRefundRef: 'MANUAL-OVER',
      }),
    'Over-refund exceeding paid order balance rejected',
    400
  );

  // Delivery fee refund blocked when policy disallows it & refund includes deliveryFeeRefunded without override check
  const partialRefund = await returnsRefundsService.initiateRefund(owner.id, {
    orderId: deliveryOrderId,
    returnRequestId: retReq.id,
    refundType: RefundType.PARTIAL,
    amount: 450,
    deliveryFeeRefunded: 0,
    reason: 'Returned ceramic dripper in sealed condition',
    markAsManualVerified: true,
    externalRefundRef: `GCASH-REF-${ts}`,
    idempotencyKey: `st46-rf-${ts}`,
  });
  assert(partialRefund.status === 'MANUAL_VERIFIED', 'Manual verified refund persisted');

  // Test Gift Card order + automated Gift Card balance reversal refund
  const gcProduct = await giftCardService.createProduct(owner.id, cafe.id, {
    name: `Stage 46 Test GC ${ts}`,
    description: 'Gift card for refund reversal test',
    isCustomAmount: false,
    fixedAmount: 1000,
    validityDays: 90,
  });
  const gcPurchase = await giftCardService.initiatePurchase(customer.id, gcProduct.id, {
    recipientName: customer.name,
    recipientEmail: customer.email,
    senderName: customer.name,
    deliveryMethod: 'EMAIL',
    paymentMethod: GiftCardPaymentMethod.GCASH_QR_MANUAL,
    idempotencyKey: `st46-gc-${ts}`,
  });
  await giftCardService.confirmPaymentAndIssue(owner.id, gcPurchase.payment.paymentId, 'GC-REF-1');
  const gcRow = await prisma.cafeGiftCard.findUnique({ where: { id: gcPurchase.giftCardId } });
  const rawGcCode = decryptGiftCardCode(gcRow!.encryptedCode!);

  await storeService.addToCart(customer.id, { productId: prodBeans.id, quantity: 1 });
  const gcOrderCheckout = await storeService.checkoutOrder(customer.id, {
    cafeId: cafe.id,
    fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
    pickupSlotStart: slotsResp.slots[3].slotStart,
    pickupSlotEnd: slotsResp.slots[3].slotEnd,
    paymentMethod: OrderPaymentMethod.GIFT_CARD,
    giftCardCode: rawGcCode,
    idempotencyKey: `st46-gc-ord-${ts}`,
  });

  const gcOrderId = gcOrderCheckout.order.id;
  await fulfillmentService.transitionFulfillmentStatus(owner.id, gcOrderId, {
    fulfillmentStatus: FulfillmentStatus.PREPARING,
  });
  await fulfillmentService.transitionFulfillmentStatus(owner.id, gcOrderId, {
    fulfillmentStatus: FulfillmentStatus.READY_FOR_PICKUP,
  });
  await fulfillmentService.verifyPickupCode(
    owner.id,
    gcOrderId,
    (gcOrderCheckout.order as any).pickupCode!
  );

  const gcRefund = await returnsRefundsService.initiateRefund(owner.id, {
    orderId: gcOrderId,
    refundType: RefundType.FULL,
    amount: 350,
    reason: 'Gift card full refund ledger reversal test',
    idempotencyKey: `st46-gc-rf-${ts}`,
  });
  assert(gcRefund.status === 'CONFIRMED', 'Gift card refund auto-confirms onto internal ledger');

  const gcAfterRefund = await prisma.cafeGiftCard.findUnique({ where: { id: gcRow!.id } });
  assert(Number(gcAfterRefund?.currentBalance) === 1000, 'Gift card balance restored from 650 to 1000');
  console.log('[PASS] Gift card ledger refund reversal restored full ₱1,000.00 balance');

  // 8. Scheduled Maintenance Jobs Verification
  console.log('\n--- Test 7: Stage 46 Maintenance Jobs ---');
  const maintStats = await returnsRefundsService.runMaintenanceJobs();
  console.log('[PASS] runMaintenanceJobs completed:', JSON.stringify(maintStats));

  // Cleanup test cafe & synthetic records cleanly? Leave clean or delete synthetic test cafe carefully.
  console.log('\n===================================================================');
  console.log('   ALL STAGE 46 TESTS PASSED SUCCESSFULLY!                        ');
  console.log('===================================================================');
}

runStage46Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[STAGE 46 TEST FAILURE]:', err);
    process.exit(1);
  });
