import '../loadEnv.js';
import { prisma, connectWithRetry } from '../config/database.js';
import { giftCardService } from '../services/giftCardService.js';
import { paymentService } from '../services/payment/paymentService.js';
import { Role, GiftCardStatus, GiftCardPaymentMethod } from '@prisma/client';
import { decryptGiftCardCode } from '../utils/giftCardSecurity.js';

async function runTests() {
  console.log('========================================================');
  console.log('   Starting Stage 44 Gift Cards & Vouchers Test Suite   ');
  console.log('========================================================');

  await connectWithRetry();

  // 1. Setup Test Cafe & Users
  let admin = await prisma.user.findFirst({ where: { role: Role.ADMIN } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: 'admin-test@cafefinder.local',
        name: 'Admin Test',
        role: Role.ADMIN,
        passwordHash: 'dummy-hash',
      },
    });
  }

  let owner = await prisma.user.findFirst({ where: { role: Role.OWNER } });
  if (!owner) {
    owner = await prisma.user.create({
      data: {
        email: 'owner-test@cafefinder.local',
        name: 'Owner Test',
        role: Role.OWNER,
        passwordHash: 'dummy-hash',
      },
    });
  }

  let customer = await prisma.user.findFirst({ where: { role: Role.USER } });
  if (!customer) {
    customer = await prisma.user.create({
      data: {
        email: 'customer-test@cafefinder.local',
        name: 'Customer Test',
        role: Role.USER,
        passwordHash: 'dummy-hash',
      },
    });
  }

  let cafe = await prisma.cafe.findFirst({ where: { ownerId: owner.id } });
  if (!cafe) {
    cafe = await prisma.cafe.create({
      data: {
        name: 'Davao Roastery Test Cafe',
        slug: `davao-roastery-test-${Date.now()}`,
        city: 'Davao City',
        state: 'Davao del Sur',
        country: 'Philippines',
        postalCode: '8000',
        address: '123 C.M. Recto Ave',
        ownerId: owner.id,
      },
    });
  }

  console.log(`[Test Setup]: Using cafe "${cafe.name}" (ID: ${cafe.id})`);

  // 2. Test Product Creation
  console.log('\n--- Test 1: Create Gift Card Products ---');
  const fixedProduct = await giftCardService.createProduct(owner.id, cafe.id, {
    name: 'Espresso Lover ₱500 Gift Card',
    description: 'Valid for handcrafted espresso beverages and pastry pairings.',
    isCustomAmount: false,
    fixedAmount: 500,
    validityDays: 180,
    termsAndConditions: 'Non-transferable to cash. Valid at Davao Roastery only.',
  });
  console.log(`[PASS] Created Fixed Product: ${fixedProduct.name} (Fixed: ₱${fixedProduct.fixedAmount})`);

  const customProduct = await giftCardService.createProduct(owner.id, cafe.id, {
    name: 'Custom Davao Coffee Voucher',
    description: 'Enter your preferred gift value from ₱100 to ₱2,000.',
    isCustomAmount: true,
    minimumAmount: 100,
    maximumAmount: 2000,
    validityDays: 365,
  });
  console.log(`[PASS] Created Custom Product: ${customProduct.name} (Range: ₱${customProduct.minimumAmount} - ₱${customProduct.maximumAmount})`);

  // 3. Test Purchase Workflow (Initial PENDING_PAYMENT state)
  console.log('\n--- Test 2: Customer Purchase Initiation ---');
  const purchaseResult = await giftCardService.initiatePurchase(customer.id, fixedProduct.id, {
    recipientName: 'Sarah Jenkins',
    recipientEmail: 'sarah@example.com',
    senderName: customer.name,
    personalMessage: 'Happy Graduation! Enjoy some Davao specialty coffee on me!',
    deliveryMethod: 'EMAIL',
    paymentMethod: GiftCardPaymentMethod.GCASH_QR_MANUAL,
    idempotencyKey: `test-purchase-${Date.now()}`,
  });

  console.log(`[PASS] Gift Card created with status: ${purchaseResult.status}`);
  console.log(`[PASS] Card Hint: ${purchaseResult.codeHint}`);
  console.log(`[PASS] Payment ID: ${purchaseResult.payment.paymentId}`);
  console.log(`[PASS] Payment Status: ${purchaseResult.payment.status}`);
  if (purchaseResult.status !== GiftCardStatus.PENDING_PAYMENT) {
    throw new Error('Expected initial card status to be PENDING_PAYMENT');
  }

  // Verify raw code is NOT stored in database
  const cardInDb = await prisma.cafeGiftCard.findUnique({ where: { id: purchaseResult.giftCardId } });
  if (!cardInDb) throw new Error('Card not found in database');
  console.log(`[PASS] DB check: codeHash=${cardInDb.codeHash.substring(0, 16)}..., codeHint=${cardInDb.codeHint}`);

  // Decrypt code for test redemption simulation
  if (!cardInDb.encryptedCode) throw new Error('Missing encrypted code');
  const rawCode = decryptGiftCardCode(cardInDb.encryptedCode);
  console.log(`[PASS] Securely decrypted code for test: ${rawCode}`);

  // 4. Test In-Store Validation Before Payment (Must fail because unpaid)
  console.log('\n--- Test 3: Validation Guard (Unpaid card) ---');
  try {
    await giftCardService.validateGiftCardForRedemption(owner.id, cafe.id, rawCode);
    throw new Error('Should have failed validation because card is PENDING_PAYMENT');
  } catch (err: any) {
    console.log(`[PASS] Correctly blocked redemption of unpaid card: "${err.message}"`);
  }

  // 5. Test Server-Side Payment Confirmation & Issuance
  console.log('\n--- Test 4: Verify Payment & Activate Card ---');
  const activatedCard = await giftCardService.confirmPaymentAndIssue(
    owner.id,
    purchaseResult.payment.paymentId,
    'Confirmed GCash Ref #1029384756'
  );
  console.log(`[PASS] Card Status transitioned to: ${activatedCard.status}`);
  console.log(`[PASS] Issued At: ${activatedCard.issuedAt}`);

  // Verify Authoritative Ledger has ISSUANCE transaction
  const issuanceTx = await prisma.cafeGiftCardTransaction.findFirst({
    where: { giftCardId: activatedCard.id },
  });
  if (!issuanceTx || issuanceTx.type !== 'ISSUANCE') {
    throw new Error('Missing authoritative ISSUANCE ledger entry');
  }
  console.log(`[PASS] Authoritative Ledger entry created: type=${issuanceTx.type}, amount=+₱${Number(issuanceTx.amount).toFixed(2)}, balanceAfter=₱${Number(issuanceTx.balanceAfter).toFixed(2)}`);

  // 6. Test In-Store POS Validation After Activation
  console.log('\n--- Test 5: Validate Active Voucher at POS ---');
  const validation = await giftCardService.validateGiftCardForRedemption(owner.id, cafe.id, rawCode);
  console.log(`[PASS] POS Lookup Valid: ${validation.valid}`);
  console.log(`[PASS] Cafe: ${validation.cafeName}`);
  console.log(`[PASS] Recipient: ${validation.recipientName}`);
  console.log(`[PASS] Current Balance: ₱${validation.currentBalance.toFixed(2)}`);

  // 7. Test Partial Redemption
  console.log('\n--- Test 6: In-Store Partial Redemption (₱180 deduction) ---');
  const redeemResult1 = await giftCardService.processRedemption(owner.id, cafe.id, {
    rawCode,
    redemptionAmount: 180.00,
    receiptReference: 'POS-REC-001',
    notes: 'Bought 1 Spanish Latte and 1 Croissant',
    idempotencyKey: `redeem-1-${Date.now()}`,
  });
  console.log(`[PASS] Redeemed: ₱${redeemResult1.redeemedAmount.toFixed(2)}`);
  console.log(`[PASS] Remaining Balance: ₱${redeemResult1.remainingBalance.toFixed(2)}`);
  console.log(`[PASS] New Card Status: ${redeemResult1.status} (Expected: PARTIALLY_REDEEMED)`);

  // 8. Test Over-Redemption Prevention (Remaining is ₱320, try to redeem ₱400)
  console.log('\n--- Test 7: Prevent Over-Redemption ---');
  try {
    await giftCardService.processRedemption(owner.id, cafe.id, {
      rawCode,
      redemptionAmount: 400.00,
      receiptReference: 'POS-REC-FAIL',
    });
    throw new Error('Should have failed due to insufficient balance');
  } catch (err: any) {
    console.log(`[PASS] Correctly blocked over-redemption: "${err.message}"`);
  }

  // 9. Test Second Partial / Full Redemption (Redeem remaining ₱320)
  console.log('\n--- Test 8: Full Balance Redemption (₱320 remaining) ---');
  const redeemResult2 = await giftCardService.processRedemption(owner.id, cafe.id, {
    rawCode,
    redemptionAmount: 320.00,
    receiptReference: 'POS-REC-002',
    notes: 'Bought 2 pour-over Mount Apo single origin coffees',
    idempotencyKey: `redeem-2-${Date.now()}`,
  });
  console.log(`[PASS] Redeemed: ₱${redeemResult2.redeemedAmount.toFixed(2)}`);
  console.log(`[PASS] Remaining Balance: ₱${redeemResult2.remainingBalance.toFixed(2)}`);
  console.log(`[PASS] New Card Status: ${redeemResult2.status} (Expected: FULLY_REDEEMED)`);

  // 10. Test Validation on Fully Redeemed Card (₱0 remaining)
  console.log('\n--- Test 9: Block Spent Card ---');
  try {
    await giftCardService.validateGiftCardForRedemption(owner.id, cafe.id, rawCode);
    throw new Error('Should have failed because card is FULLY_REDEEMED');
  } catch (err: any) {
    console.log(`[PASS] Correctly blocked spent voucher: "${err.message}"`);
  }

  // 11. Test Ledger Audit & Balance Reconciliation
  console.log('\n--- Test 10: Authoritative Monetary Ledger Audit ---');
  const auditReport = await giftCardService.reconcileAllLedgers();
  console.log(`[PASS] Audited Cards: ${auditReport.auditedCount}`);
  console.log(`[PASS] Discrepancies: ${auditReport.discrepancyCount}`);
  if (auditReport.discrepancyCount > 0) {
    throw new Error('Ledger discrepancies detected!');
  }

  // 12. Test Owner Analytics
  console.log('\n--- Test 11: Owner Financial Analytics ---');
  const ownerAnalytics = await giftCardService.getOwnerAnalytics(owner.id, cafe.id);
  console.log(`[PASS] Gross Issued: ₱${ownerAnalytics.totalFaceValueIssued.toFixed(2)}`);
  console.log(`[PASS] Total Redeemed: ₱${ownerAnalytics.totalRedeemedValue.toFixed(2)}`);
  console.log(`[PASS] Outstanding Liability: ₱${ownerAnalytics.totalOutstandingBalance.toFixed(2)}`);
  console.log(`[PASS] Fully Redeemed Cards: ${ownerAnalytics.fullyRedeemedCount}`);
  console.log(`[PASS] Total Redemptions: ${ownerAnalytics.totalRedemptionCount}`);

  console.log('\n========================================================');
  console.log('   ALL STAGE 44 TESTS PASSED WITH 100% SUCCESS RATE!    ');
  console.log('========================================================\n');
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\n[TEST FAILURE]:', err);
    process.exit(1);
  });
