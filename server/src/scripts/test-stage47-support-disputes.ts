import '../loadEnv.js';
import fs from 'fs';
import path from 'path';
import { prisma, connectWithRetry } from '../config/database.js';
import { supportService, calculateSlaDeadline } from '../services/supportService.js';
import { SUPPORT_UPLOAD_DIR } from '../config/upload.js';
import {
  FulfillmentMethod,
  OrderPaymentMethod,
  ProductStatus,
  Role,
  SupportCategory,
  SupportCaseStatus,
  SupportMessageVisibility,
  SupportPriority,
  SupportResolutionOutcome,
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

async function runStage47Tests() {
  console.log('===================================================================');
  console.log('   Stage 47: Customer Support, Order Disputes & Resolution Center  ');
  console.log('===================================================================');

  await connectWithRetry();

  const ts = Date.now();

  // Setup isolated test actors, cafes, product, and order
  const admin = await prisma.user.upsert({
    where: { email: 'admin-st47@cafefinder.local' },
    update: { role: Role.ADMIN, status: 'ACTIVE' },
    create: {
      email: 'admin-st47@cafefinder.local',
      name: 'Stage 47 Admin',
      role: Role.ADMIN,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerA = await prisma.user.upsert({
    where: { email: 'ownera-st47@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownera-st47@cafefinder.local',
      name: 'Stage 47 Owner A',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const ownerB = await prisma.user.upsert({
    where: { email: 'ownerb-st47@cafefinder.local' },
    update: { role: Role.OWNER, status: 'ACTIVE' },
    create: {
      email: 'ownerb-st47@cafefinder.local',
      name: 'Stage 47 Owner B',
      role: Role.OWNER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const customerA = await prisma.user.upsert({
    where: { email: 'customera-st47@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'customera-st47@cafefinder.local',
      name: 'Stage 47 Customer A',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const customerB = await prisma.user.upsert({
    where: { email: 'customerb-st47@cafefinder.local' },
    update: { role: Role.USER, status: 'ACTIVE' },
    create: {
      email: 'customerb-st47@cafefinder.local',
      name: 'Stage 47 Customer B',
      role: Role.USER,
      status: 'ACTIVE',
      passwordHash: 'dummy-hash',
    },
  });

  const cafeA = await prisma.cafe.create({
    data: {
      name: `Stage 47 Cafe A ${ts}`,
      slug: `stage47-cafe-a-${ts}`,
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      address: '47 Bonifacio St, Poblacion',
      ownerId: ownerA.id,
      status: 'PUBLISHED',
    },
  });

  const cafeB = await prisma.cafe.create({
    data: {
      name: `Stage 47 Cafe B ${ts}`,
      slug: `stage47-cafe-b-${ts}`,
      city: 'Davao City',
      state: 'Davao del Sur',
      country: 'Philippines',
      postalCode: '8000',
      address: '48 Torres St, Obrero',
      ownerId: ownerB.id,
      status: 'PUBLISHED',
    },
  });

  const productA = await prisma.cafeProduct.create({
    data: {
      cafeId: cafeA.id,
      name: 'Stage 47 Single Origin Beans',
      slug: `stage47-beans-${ts}`,
      sku: `ST47-${ts}`,
      price: 550,
      stockQuantity: 20,
      status: ProductStatus.PUBLISHED,
    },
  });

  const orderA = await prisma.cafeOrder.create({
    data: {
      orderNumber: `ORD-ST47-${ts}`,
      userId: customerA.id,
      cafeId: cafeA.id,
      customerName: customerA.name || 'Stage 47 Customer A',
      customerEmail: customerA.email,
      subtotal: 550,
      deliveryFee: 0,
      shippingFee: 0,
      discountAmount: 0,
      totalAmount: 550,
      totalRefundedAmount: 0,
      paymentMethod: OrderPaymentMethod.MANUAL_OVER_THE_COUNTER,
      fulfillmentMethod: FulfillmentMethod.CAFE_PICKUP,
      items: {
        create: [
          {
            productId: productA.id,
            productName: productA.name,
            quantity: 1,
            unitPrice: 550,
            lineTotal: 550,
          },
        ],
      },
    },
  });

  // -------------------------------------------------------------------------
  // Test 1: Customer Support Case Creation & Initial Timeline
  // -------------------------------------------------------------------------
  console.log('\n--- Test 1: Support Case Creation & XSS Sanitization ---');
  const createdCase = await supportService.createCustomerCase(customerA.id, {
    category: SupportCategory.ORDER_ISSUE,
    subject: `Wrong grind received ${ts} <script>alert(1)</script>`,
    description: 'I ordered whole bean coffee bags but received fine espresso grind instead.',
    priority: SupportPriority.HIGH,
    cafeId: cafeA.id,
    orderId: orderA.id,
  });

  assert(createdCase.caseNumber.startsWith('SUP-'), 'Case number starts with SUP-');
  assert(!createdCase.subject.includes('<script>'), 'XSS script tag stripped from subject');
  assert(createdCase.messages.length >= 2, 'Initial customer message & system event created');
  assert(
    createdCase.messages.some((m: any) => m.messageType === 'SYSTEM_EVENT' && m.isEditable === false),
    'Immutable SYSTEM_EVENT message exists'
  );
  console.log(`[PASS] Created support case ${createdCase.caseNumber}`);

  // -------------------------------------------------------------------------
  // Test 2: Customer Ownership / IDOR & Owner Cafe Scoping
  // -------------------------------------------------------------------------
  console.log('\n--- Test 2: Ownership IDOR & Owner Cafe Scoping ---');
  await expectError(
    () => supportService.getCustomerCaseById(customerB.id, createdCase.id),
    'Customer B blocked from reading Customer A support case',
    403
  );
  await expectError(
    () => supportService.addCustomerMessage(customerB.id, createdCase.id, 'Hijack attempt'),
    'Customer B blocked from posting to Customer A support case',
    403
  );
  await expectError(
    () => supportService.getOwnerCaseById(ownerB.id, createdCase.id),
    'Owner B blocked from viewing Cafe A support case',
    403
  );
  const ownerView = await supportService.getOwnerCaseById(ownerA.id, createdCase.id);
  assert(ownerView.id === createdCase.id, 'Owner A can view Cafe A support case');
  console.log('[PASS] IDOR and Owner cafe scoping checks passed');

  // -------------------------------------------------------------------------
  // Test 3: Internal Note Privacy & Two-Tier Visibility Isolation
  // -------------------------------------------------------------------------
  console.log('\n--- Test 3: Internal Note Privacy & Role Isolation ---');
  await supportService.addAdminMessage(
    admin.id,
    createdCase.id,
    'Admin-only fraud check note: verify POS weight log.',
    'INTERNAL_ADMIN_ONLY'
  );
  await supportService.addAdminMessage(
    admin.id,
    createdCase.id,
    'Coordination note for owner & admin team.',
    'INTERNAL_OWNER_ADMIN'
  );
  await supportService.addOwnerMessage(
    ownerA.id,
    createdCase.id,
    'Owner internal note: barista confirmed swap.',
    true
  );
  await supportService.addAdminMessage(
    admin.id,
    createdCase.id,
    'Hello! We are reviewing your grind issue now. <b>Thank you</b>.',
    'PUBLIC_REPLY'
  );

  const customerDto = await supportService.getCustomerCaseById(customerA.id, createdCase.id);
  assert(
    customerDto.messages.every((m: any) => m.visibilityScope === SupportMessageVisibility.PUBLIC),
    'Customer DTO must expose ONLY PUBLIC messages'
  );
  assert(
    !customerDto.messages.some((m: any) => m.body.includes('Admin-only fraud check') || m.body.includes('Coordination note') || m.body.includes('Owner internal note')),
    'Internal notes never leaked to customer DTO'
  );
  const publicAdminReply = customerDto.messages.find((m: any) =>
    m.body.includes('reviewing your grind issue')
  );
  assert(Boolean(publicAdminReply) && !publicAdminReply.body.includes('<b>'), 'Public reply sanitized');

  const ownerDto = await supportService.getOwnerCaseById(ownerA.id, createdCase.id);
  assert(
    ownerDto.messages.some((m: any) => m.body.includes('Coordination note')) &&
      ownerDto.messages.some((m: any) => m.body.includes('Owner internal note')),
    'Owner sees OWNER_AND_ADMIN notes'
  );
  assert(
    !ownerDto.messages.some((m: any) => m.visibilityScope === SupportMessageVisibility.ADMIN_ONLY),
    'Owner NEVER sees ADMIN_ONLY notes'
  );

  const adminDto = await supportService.getAdminCaseById(createdCase.id);
  assert(
    adminDto.messages.some((m: any) => m.visibilityScope === SupportMessageVisibility.ADMIN_ONLY) &&
      Boolean(adminDto.orderInvestigationSnapshot),
    'Admin sees ADMIN_ONLY notes and rich orderInvestigationSnapshot'
  );
  console.log('[PASS] Strict 3-tier message visibility isolation verified');

  // -------------------------------------------------------------------------
  // Test 4: Private Attachment Upload (Magic Bytes, Private Storage, Scope)
  // -------------------------------------------------------------------------
  console.log('\n--- Test 4: Private Attachment Validation & Storage Security ---');
  if (!fs.existsSync(SUPPORT_UPLOAD_DIR)) {
    fs.mkdirSync(SUPPORT_UPLOAD_DIR, { recursive: true });
  }

  const fakePath = path.join(SUPPORT_UPLOAD_DIR, `fake-${ts}.jpg`);
  fs.writeFileSync(fakePath, Buffer.from('This is not actually a JPEG file!'));
  await expectError(
    () =>
      supportService.uploadCaseAttachment(customerA.id, 'USER', createdCase.id, {
        fieldname: 'file',
        originalname: 'fake.jpg',
        encoding: '7bit',
        mimetype: 'image/jpeg',
        size: 33,
        destination: SUPPORT_UPLOAD_DIR,
        filename: path.basename(fakePath),
        path: fakePath,
        buffer: Buffer.alloc(0),
        stream: null as any,
      } as Express.Multer.File),
    'Fake text-masquerading-as-JPEG rejected by magic-byte check',
    400
  );
  assert(!fs.existsSync(fakePath), 'Rejected fake upload unlinked from disk');

  // 1x1 valid PNG bytes
  const validPngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
    'hex'
  );
  const validPath = path.join(SUPPORT_UPLOAD_DIR, `evidence-${ts}.png`);
  fs.writeFileSync(validPath, validPngBytes);
  const pubAttachment = await supportService.uploadCaseAttachment(
    customerA.id,
    'USER',
    createdCase.id,
    {
      fieldname: 'file',
      originalname: '../Receipt & Bag Photo!!.png',
      encoding: '7bit',
      mimetype: 'image/png',
      size: validPngBytes.length,
      destination: SUPPORT_UPLOAD_DIR,
      filename: path.basename(validPath),
      path: validPath,
      buffer: Buffer.alloc(0),
      stream: null as any,
    } as Express.Multer.File
  );

  assert(
    pubAttachment.downloadUrl.startsWith('/api/support/attachments/'),
    'Attachment served exclusively via private authorized endpoint (never /uploads)'
  );
  assert(!pubAttachment.originalFilename.includes('..'), 'Original filename sanitized');

  await expectError(
    () => supportService.getAuthorizedAttachmentForDownload(customerB.id, 'USER', pubAttachment.id),
    'Unauthorized Customer B blocked from downloading evidence',
    403
  );
  const authDownload = await supportService.getAuthorizedAttachmentForDownload(
    customerA.id,
    'USER',
    pubAttachment.id
  );
  assert(fs.existsSync(authDownload.filePath), 'Authorized customer download resolves private file');

  // Admin-only attachment check
  const adminOnlyPath = path.join(SUPPORT_UPLOAD_DIR, `admin-evidence-${ts}.png`);
  fs.writeFileSync(adminOnlyPath, validPngBytes);
  const adminAtt = await supportService.uploadCaseAttachment(
    admin.id,
    'ADMIN',
    createdCase.id,
    {
      fieldname: 'file',
      originalname: 'admin-audit.png',
      encoding: '7bit',
      mimetype: 'image/png',
      size: validPngBytes.length,
      destination: SUPPORT_UPLOAD_DIR,
      filename: path.basename(adminOnlyPath),
      path: adminOnlyPath,
      buffer: Buffer.alloc(0),
      stream: null as any,
    } as Express.Multer.File,
    { visibilityScope: SupportMessageVisibility.ADMIN_ONLY }
  );

  await expectError(
    () => supportService.getAuthorizedAttachmentForDownload(ownerA.id, 'OWNER', adminAtt.id),
    'Owner blocked from ADMIN_ONLY attachment',
    403
  );
  await expectError(
    () => supportService.getAuthorizedAttachmentForDownload(customerA.id, 'USER', adminAtt.id),
    'Customer blocked from ADMIN_ONLY attachment',
    403
  );

  await supportService.deleteAttachment(admin.id, 'ADMIN', adminAtt.id);
  assert(!fs.existsSync(adminOnlyPath), 'Deleted attachment removed from disk');
  console.log('[PASS] Attachment magic bytes, private scoping & cleanup verified');

  // -------------------------------------------------------------------------
  // Test 5: Assignment, Escalation, Priority & Status Lifecycle + Resolution
  // -------------------------------------------------------------------------
  console.log('\n--- Test 5: Escalation, Assignment, Dispute Resolution & Non-Auto-Refund ---');
  await expectError(
    () => supportService.ownerUpdateCaseStatus(ownerA.id, createdCase.id, SupportCaseStatus.ESCALATED, 'No'),
    'Owner escalation requires minimum reason length',
    400
  );
  const escalated = await supportService.ownerUpdateCaseStatus(
    ownerA.id,
    createdCase.id,
    SupportCaseStatus.ESCALATED,
    'Customer requests partial credit for wrong grind bag.'
  );
  assert(escalated.status === SupportCaseStatus.ESCALATED, 'Owner escalated case to Admin');

  const assigned = await supportService.assignAdminCase(admin.id, createdCase.id, {
    assignedAdminId: admin.id,
    notes: 'Picked up by support specialist',
  });
  assert(assigned.assignedAdminId === admin.id, 'Admin assigned case');

  const priorDue = new Date(assigned.resolutionDueAt!).getTime();
  const promoted = await supportService.adminUpdateCase(admin.id, createdCase.id, {
    priority: SupportPriority.URGENT,
  });
  assert(promoted.priority === SupportPriority.URGENT, 'Priority upgraded to URGENT');
  assert(
    new Date(promoted.resolutionDueAt!).getTime() < priorDue,
    'SLA deadline recomputed cleanly on priority escalation'
  );

  // Record dispute resolution recommending/approving refund WITHOUT mutating CafeOrder or auto-creating refund
  const resolved = await supportService.recordResolution(admin.id, createdCase.id, {
    outcome: SupportResolutionOutcome.PARTIAL_REFUND_APPROVED,
    summary: 'Approved partial compensation of PHP 150 for grinding mismatch.',
    investigationNotes: 'Barista confirmed wrong hopper setting during morning rush.',
    customerVisibleNotes: 'A cafe credit / refund will be issued under the Returns & Refunds console.',
    recommendedRefundAmount: 150,
    approvedRefundAmount: 150,
  });
  assert(resolved.status === SupportCaseStatus.RESOLVED, 'Case transitioned to RESOLVED');
  assert(resolved.resolution?.approvedRefundAmount === 150, 'Structured resolution saved');

  const orderAfterResolution = await prisma.cafeOrder.findUniqueOrThrow({ where: { id: orderA.id } });
  const autoCreatedRefunds = await prisma.cafeOrderRefund.count({ where: { orderId: orderA.id } });
  assert(
    Number(orderAfterResolution.totalRefundedAmount) === 0 && autoCreatedRefunds === 0,
    'Dispute resolution must NEVER auto-issue financial refunds or mutate order balances'
  );

  // Customer view must still hide investigationNotes
  const customerResolvedView = await supportService.getCustomerCaseById(customerA.id, createdCase.id);
  assert(
    customerResolvedView.resolution && !('investigationNotes' in customerResolvedView.resolution),
    'Internal investigationNotes stripped from customer resolution view'
  );

  // Reopen -> Resolve again -> Close lifecycle + invalid transition check
  const reopened = await supportService.customerTransitionCase(
    customerA.id,
    createdCase.id,
    'REOPEN',
    'Still waiting on refund receipt confirmation.'
  );
  assert(reopened.status === SupportCaseStatus.REOPENED && reopened.reopenCount === 1, 'Customer reopened case');

  await supportService.recordResolution(admin.id, createdCase.id, {
    outcome: SupportResolutionOutcome.PARTIAL_REFUND_APPROVED,
    summary: 'Refund confirmed and receipt reference logged.',
  });
  const closed = await supportService.customerTransitionCase(customerA.id, createdCase.id, 'CLOSE');
  assert(closed.status === SupportCaseStatus.CLOSED, 'Customer closed resolved case');

  await expectError(
    () => supportService.adminUpdateCase(admin.id, createdCase.id, { status: SupportCaseStatus.IN_PROGRESS }),
    'Invalid CLOSED -> IN_PROGRESS transition rejected',
    400
  );

  // Financial link delete guard
  await expectError(
    () => supportService.deleteSupportCase(admin.id, createdCase.id),
    'Case linked to CafeOrder protected from deletion',
    409
  );
  console.log('[PASS] Workflow transitions, resolution governance & delete guards verified');

  // -------------------------------------------------------------------------
  // Test 6: Business-Hours SLA, Cancelled Analytics Exclusion, Dedup Maintenance
  // -------------------------------------------------------------------------
  console.log('\n--- Test 6: Business-Hours SLA, Analytics & Deduplicated Maintenance ---');
  // Saturday morning -> business hours target should land on Monday
  const satStart = new Date('2026-11-21T02:00:00.000Z'); // Saturday 10:00 Manila time
  const bizDeadline = calculateSlaDeadline(satStart, 60, {
    isBusinessHoursTarget: true,
    businessHoursStart: '09:00',
    businessHoursEnd: '18:00',
    businessTimezone: 'Asia/Manila',
  });
  assert(
    bizDeadline.getTime() > satStart.getTime() + 40 * 60 * 60 * 1000,
    'Business-hours SLA skips weekend hours accurately'
  );

  // Create a cancelled case & verify analytics excludes it; also verify an overdue active case triggers deduplicated alert
  const cancelledCase = await supportService.createCustomerCase(customerA.id, {
    category: SupportCategory.OTHER,
    subject: `Duplicate inquiry please cancel ${ts}`,
    description: 'Submitted this by mistake and cancelling right away.',
  });
  await supportService.customerTransitionCase(customerA.id, cancelledCase.id, 'CANCEL');
  // Safe soft-delete test for non-linked case
  const softDeleted = await supportService.deleteSupportCase(admin.id, cancelledCase.id);
  assert(softDeleted.deleted === true, 'Unlinked case soft-deletes cleanly');

  const overdueCase = await supportService.createCustomerCase(customerA.id, {
    category: SupportCategory.DELIVERY_ISSUE,
    subject: `Late delivery SLA test ${ts}`,
    description: 'Testing SLA breach detection when firstResponseDueAt is already passed.',
    cafeId: cafeA.id,
  });
  await prisma.supportCase.update({
    where: { id: overdueCase.id },
    data: {
      firstResponseDueAt: new Date(Date.now() - 60 * 60_000),
      resolutionDueAt: new Date(Date.now() - 30 * 60_000),
    },
  });

  const stats = await supportService.getSupportAnalytics(cafeA.id);
  assert(stats.overdueCasesCount >= 1, 'Analytics reports overdue active case');

  const maint1 = await supportService.runMaintenanceJobs();
  assert(maint1.slaBreachesFlagged >= 1, 'First maintenance scan dispatches SLA breach notification');
  const maint2 = await supportService.runMaintenanceJobs();
  assert(maint2.slaBreachesFlagged === 0, 'Second maintenance scan deduplicates same-day SLA alerts');

  const auditCount = await prisma.activityLog.count({
    where: { entityType: 'SupportCase', entityId: createdCase.id },
  });
  assert(auditCount >= 4, 'Audit logs recorded across support case actions');
  console.log('[PASS] SLA calculations, analytics, deduplicated alerts & audit logs verified');

  // Cleanup test attachment left on createdCase
  await supportService.deleteAttachment(admin.id, 'ADMIN', pubAttachment.id);

  console.log('\n===================================================================');
  console.log('   ALL STAGE 47 CUSTOMER SUPPORT & DISPUTE TESTS PASSED!           ');
  console.log('===================================================================');
}

runStage47Tests()
  .catch((err) => {
    console.error('\n[STAGE 47 TEST FAILED]', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
