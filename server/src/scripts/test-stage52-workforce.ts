import '../loadEnv.js';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {
  AnnouncementScope,
  AttendanceCorrectionStatus,
  AttendanceStatus,
  ChecklistStatus,
  ChecklistType,
  HandoverStatus,
  IncidentCategory,
  IncidentSeverity,
  IncidentStatus,
  LeaveRequestStatus,
  LeaveRequestType,
  MaintenanceTaskStatus,
  OperationalTaskPriority,
  OperationalTaskStatus,
  OrganizationMemberStatus,
  OrganizationRole,
  OrganizationStatus,
  Role,
  ShiftStatus,
  ShiftSwapStatus,
  StaffJobTitle,
} from '@prisma/client';
import { connectWithRetry, prisma } from '../config/database.js';
import { WORKFORCE_EVIDENCE_DIR } from '../config/upload.js';
import { createApp } from '../app.js';
import { generateToken, hashToken } from '../utils/auth.js';
import { organizationService } from '../services/organizationService.js';
import { organizationOperationsService } from '../services/organizationOperationsService.js';
import { computeShiftUtcWindow, workforceService } from '../services/workforceService.js';
import { attendanceService } from '../services/attendanceService.js';
import { branchOperationsService } from '../services/branchOperationsService.js';

function assert(cond: unknown, message: string): asserts cond {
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
    if (expectedStatus !== undefined && err?.statusCode !== undefined) {
      assert(
        err.statusCode === expectedStatus,
        `${label}: expected HTTP ${expectedStatus}, got ${err.statusCode} (${err.message})`
      );
    }
    console.log(`[PASS] ${label}: "${err?.message || err}"`);
  }
}

async function ensureStage52SchemaIfEmbedded() {
  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "business_organizations" LIMIT 1`);
  } catch {
    const s51Path = path.resolve(
      process.cwd(),
      'prisma/migrations/20261124000000_stage51_multi_branch_organizations/migration.sql'
    );
    await prisma.$executeRawUnsafe(fs.readFileSync(s51Path, 'utf-8'));
  }

  try {
    await prisma.$queryRawUnsafe(`SELECT 1 FROM "staff_branch_assignments" LIMIT 1`);
  } catch {
    console.log('[Stage52 Test] Applying Stage 52 migration SQL...');
    const s52Path = path.resolve(
      process.cwd(),
      'prisma/migrations/20261125000000_stage52_workforce_operations/migration.sql'
    );
    await prisma.$executeRawUnsafe(fs.readFileSync(s52Path, 'utf-8'));
  }
}

async function createSessionToken(userId: string): Promise<string> {
  const raw = generateToken();
  await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(raw),
      expiresAt: new Date(Date.now() + 2 * 3600 * 1000),
    },
  });
  return raw;
}

// Valid minimal 1x1 PNG bytes (magic bytes + IHDR + IDAT + IEND)
const SAMPLE_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);

async function apiJson(
  baseUrl: string,
  method: string,
  urlPath: string,
  token: string,
  orgId?: string,
  body?: unknown
): Promise<{ status: number; json: any; text: string; headers: Headers }> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (orgId) headers['x-organization-id'] = orgId;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    // plain text or CSV
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function runStage52Tests() {
  console.log('===================================================================');
  console.log('   Stage 52: Multi-Branch Workforce, Scheduling & Branch Ops Tests  ');
  console.log('===================================================================');

  await connectWithRetry();
  await ensureStage52SchemaIfEmbedded();

  const ts = Date.now();
  const cleanup = {
    userIds: [] as string[],
    cafeIds: [] as string[],
    orgIds: [] as string[],
    evidenceFiles: [] as string[],
  };

  let httpServer: http.Server | null = null;

  try {
    const app = await createApp();
    httpServer = http.createServer(app);
    await new Promise<void>((resolve) => httpServer!.listen(0, '127.0.0.1', () => resolve()));
    const addr = httpServer.address();
    assert(addr && typeof addr === 'object', 'Failed to bind ephemeral HTTP test server');
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    // -----------------------------------------------------------------------
    // SEED USERS & ORGANIZATION WITH 2 BRANCHES
    // -----------------------------------------------------------------------
    const [ownerUser, adminUser, branch1MgrUser, staffAUser, staffBUser] = await Promise.all([
      prisma.user.create({
        data: {
          email: `s52-owner-${ts}@example.com`,
          passwordHash: 'hash',
          name: 'Stage52 Owner',
          role: Role.OWNER,
          status: 'ACTIVE',
        },
      }),
      prisma.user.create({
        data: {
          email: `s52-admin-${ts}@example.com`,
          passwordHash: 'hash',
          name: 'Stage52 Admin',
          role: Role.ADMIN,
          status: 'ACTIVE',
        },
      }),
      prisma.user.create({
        data: {
          email: `s52-bm1-${ts}@example.com`,
          passwordHash: 'hash',
          name: 'Stage52 Branch1 Manager',
          role: Role.USER,
          status: 'ACTIVE',
        },
      }),
      prisma.user.create({
        data: {
          email: `s52-staff-a-${ts}@example.com`,
          passwordHash: 'hash',
          name: 'Stage52 Staff A',
          role: Role.USER,
          status: 'ACTIVE',
        },
      }),
      prisma.user.create({
        data: {
          email: `s52-staff-b-${ts}@example.com`,
          passwordHash: 'hash',
          name: 'Stage52 Staff B',
          role: Role.USER,
          status: 'ACTIVE',
        },
      }),
    ]);
    cleanup.userIds.push(ownerUser.id, adminUser.id, branch1MgrUser.id, staffAUser.id, staffBUser.id);

    const [ownerToken, bm1Token, staffAToken, staffBToken] = await Promise.all([
      createSessionToken(ownerUser.id),
      createSessionToken(branch1MgrUser.id),
      createSessionToken(staffAUser.id),
      createSessionToken(staffBUser.id),
    ]);

    const org = await organizationService.createOrganization(ownerUser.id, {
      name: `Roast Ops Group ${ts}`,
      legalName: 'Roast Ops Coffee Inc.',
      city: 'Makati',
      defaultCurrency: 'PHP',
      defaultTimezone: 'Asia/Manila',
    });
    cleanup.orgIds.push(org.id);
    await organizationService.adminApproveOrganization(org.id, adminUser.id);

    const branch1 = await organizationOperationsService.createBranch(org.id, ownerUser.id, {
      name: `Roast Ops BGC ${ts}`,
      branchCode: 'BGC-01',
      address: '10 High St',
      city: 'Taguig',
      publishImmediately: true,
    });
    const branch2 = await organizationOperationsService.createBranch(org.id, ownerUser.id, {
      name: `Roast Ops NYC ${ts}`,
      branchCode: 'NYC-02',
      address: '200 Broadway',
      city: 'New York',
      publishImmediately: true,
    });
    cleanup.cafeIds.push(branch1.id, branch2.id);

    await prisma.cafe.update({
      where: { id: branch2.id },
      data: { timezone: 'America/New_York' },
    });

    // Add org members: branch1Mgr (BRANCH_MANAGER scoped to branch1 ONLY), staffA (STAFF, branch1), staffB (STAFF, branch1)
    const bm1Member = await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: branch1MgrUser.id,
        role: OrganizationRole.BRANCH_MANAGER,
        status: OrganizationMemberStatus.ACTIVE,
        allBranchesAccess: false,
        branchAccess: {
          create: {
            cafeId: branch1.id,
            canManageBranch: true,
            canManageProducts: true,
            canManageInventory: true,
            canManageOrders: true,
            canManageReservations: true,
            canManageEvents: true,
            canManageMarketing: false,
            canViewAnalytics: true,
          },
        },
      },
    });
    const staffAMember = await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: staffAUser.id,
        role: OrganizationRole.STAFF,
        status: OrganizationMemberStatus.ACTIVE,
        allBranchesAccess: false,
        branchAccess: {
          create: {
            cafeId: branch1.id,
            canManageOrders: true,
            canManageInventory: true,
            canManageReservations: true,
          },
        },
      },
    });
    const staffBMember = await prisma.organizationMember.create({
      data: {
        organizationId: org.id,
        userId: staffBUser.id,
        role: OrganizationRole.STAFF,
        status: OrganizationMemberStatus.ACTIVE,
        allBranchesAccess: false,
        branchAccess: {
          create: {
            cafeId: branch1.id,
            canManageOrders: true,
            canManageInventory: true,
            canManageReservations: true,
          },
        },
      },
    });

    // -----------------------------------------------------------------------
    // TEST 1: StaffJobTitle (BRANCH_MANAGER) never escalates OrganizationRole
    // -----------------------------------------------------------------------
    const assignA = await workforceService.assignStaffToBranch(org.id, ownerUser.id, {
      memberId: staffAMember.id,
      cafeId: branch1.id,
      jobTitle: StaffJobTitle.BRANCH_MANAGER,
      customTitle: 'Floor Shift Lead',
      isPrimary: true,
    });
    assert(assignA.jobTitle === StaffJobTitle.BRANCH_MANAGER, 'Operational job title assigned cleanly');

    const reloadedStaffA = await prisma.organizationMember.findUnique({ where: { id: staffAMember.id } });
    assert(reloadedStaffA?.role === OrganizationRole.STAFF, 'OrganizationRole remains STAFF despite BRANCH_MANAGER jobTitle');

    const forbiddenAssignRes = await apiJson(baseUrl, 'POST', '/api/organization/staff/assign', staffAToken, org.id, {
      memberId: staffBMember.id,
      cafeId: branch1.id,
      jobTitle: StaffJobTitle.BARISTA,
    });
    assert(forbiddenAssignRes.status === 403, `STAFF with BRANCH_MANAGER title blocked from org management (got ${forbiddenAssignRes.status})`);

    const forbiddenMaintRes = await apiJson(
      baseUrl,
      'POST',
      '/api/organization/operations/maintenance',
      staffAToken,
      org.id,
      { cafeId: branch1.id, equipmentName: 'La Marzocco', taskTitle: 'Descaling', dueAt: new Date().toISOString() }
    );
    assert(forbiddenMaintRes.status === 403, `STAFF blocked from maintenance creation (got ${forbiddenMaintRes.status})`);
    console.log('[PASS] 1. Strict separation between StaffJobTitle and OrganizationRole verified');

    // -----------------------------------------------------------------------
    // TEST 2: Staff Branch Transfer preserves history & PATCH assignment works
    // -----------------------------------------------------------------------
    await workforceService.assignStaffToBranch(org.id, ownerUser.id, {
      memberId: staffBMember.id,
      cafeId: branch1.id,
      jobTitle: StaffJobTitle.BARISTA,
      isPrimary: true,
    });

    const transferRes = await workforceService.transferStaffBranch(org.id, ownerUser.id, {
      memberId: staffBMember.id,
      fromCafeId: branch1.id,
      toCafeId: branch2.id,
      jobTitle: StaffJobTitle.ROASTER,
      isPrimary: true,
      revokeOldBranchAccess: true,
      notes: 'Supporting NYC opening',
    });
    assert(!transferRes.previousAssignment.isActive && transferRes.previousAssignment.effectiveTo !== null, 'Old assignment preserved with isActive=false & effectiveTo');
    assert(transferRes.newAssignment.isActive && transferRes.newAssignment.cafeId === branch2.id, 'New active assignment created at branch2');

    const transferAudit = await prisma.organizationAuditEvent.findFirst({
      where: { organizationId: org.id, action: 'ORG_STAFF_TRANSFERRED', entityId: transferRes.newAssignment.id },
    });
    assert(Boolean(transferAudit), 'Transfer recorded in organization audit log');

    const patchAssign = await apiJson(
      baseUrl,
      'PATCH',
      `/api/organization/staff/assignments/${transferRes.newAssignment.id}`,
      ownerToken,
      org.id,
      { customTitle: 'Head Roaster NYC', notes: 'Updated title note' }
    );
    assert(patchAssign.status === 200 && patchAssign.json?.data?.customTitle === 'Head Roaster NYC', 'PATCH assignment metadata update succeeded');
    console.log('[PASS] 2. Branch transfer history preservation & assignment update verified');

    // -----------------------------------------------------------------------
    // TEST 3: Shift template + single shift + recurring shifts + duplicate schedule
    // -----------------------------------------------------------------------
    const tmpl = await workforceService.createShiftTemplate(org.id, ownerUser.id, {
      cafeId: branch1.id,
      name: 'Morning Espresso Bar',
      defaultJobTitle: StaffJobTitle.BARISTA,
      startTimeLocal: '07:00',
      endTimeLocal: '15:00',
      defaultBreakMinutes: 30,
      requiredHeadcount: 2,
    });
    assert(tmpl.requiredHeadcount === 2, 'Shift template created');

    const singleShift = await workforceService.createShift(org.id, ownerUser.id, {
      cafeId: branch1.id,
      memberId: staffAMember.id,
      templateId: tmpl.id,
      jobTitle: StaffJobTitle.BARISTA,
      shiftDateLocal: '2026-12-07',
      startTimeLocal: '07:00',
      endTimeLocal: '15:00',
      publishImmediately: false,
    });
    assert(singleShift.shift.status === ShiftStatus.DRAFT, 'Initial shift starts as DRAFT');

    const recRes = await apiJson(baseUrl, 'POST', '/api/organization/schedules/recurring', ownerToken, org.id, {
      cafeId: branch1.id,
      memberIds: [staffAMember.id],
      templateId: tmpl.id,
      jobTitle: StaffJobTitle.BARISTA,
      startDate: '2026-12-08',
      endDate: '2026-12-10',
      daysOfWeek: [2, 3, 4], // Tue, Wed, Thu
      startTimeLocal: '07:00',
      endTimeLocal: '15:00',
      publishImmediately: false,
    });
    assert(recRes.status === 201 && recRes.json?.data?.createdCount === 3, `Recurring shifts created 3 shifts (got ${recRes.json?.data?.createdCount})`);

    const dupRes = await apiJson(baseUrl, 'POST', '/api/organization/schedules/duplicate', ownerToken, org.id, {
      cafeId: branch1.id,
      sourceFromDate: '2026-12-07',
      sourceToDate: '2026-12-10',
      targetFromDate: '2026-12-14',
    });
    assert(dupRes.status === 201 && dupRes.json?.data?.createdCount === 4, `Duplicated 4 shifts cleanly (got ${dupRes.json?.data?.createdCount})`);
    console.log('[PASS] 3. Shift template, single, recurring & duplicate schedule verified');

    // -----------------------------------------------------------------------
    // TEST 4: DRAFT shift visibility & publish flow + notifications
    // -----------------------------------------------------------------------
    const draftScheduleRes = await apiJson(baseUrl, 'GET', '/api/staff/me/schedule', staffAToken, org.id);
    assert(draftScheduleRes.status === 200 && draftScheduleRes.json.data.shifts.length === 0, 'DRAFT shifts strictly hidden from staff schedule');

    const pubRes = await apiJson(baseUrl, 'POST', '/api/organization/schedules/publish', ownerToken, org.id, {
      shiftIds: [singleShift.shift.id],
    });
    assert(pubRes.status === 200 && pubRes.json.data.publishedCount === 1, 'Publish endpoint published shift');

    const publishedScheduleRes = await apiJson(baseUrl, 'GET', '/api/staff/me/schedule', staffAToken, org.id);
    assert(publishedScheduleRes.json.data.shifts.length === 1, 'Published shift visible to staff');

    const shiftNotif = await prisma.notification.findFirst({
      where: { userId: staffAUser.id, type: 'WORKFORCE_SHIFT' },
    });
    assert(Boolean(shiftNotif), 'Shift publish created notification for staff');
    console.log('[PASS] 4. DRAFT shift isolation & schedule publish notifications verified');

    // -----------------------------------------------------------------------
    // TEST 5: Hard overlap block (409 SHIFT_OVERLAP) across branches
    // -----------------------------------------------------------------------
    await expectError(
      () =>
        workforceService.createShift(org.id, ownerUser.id, {
          cafeId: branch2.id,
          memberId: staffAMember.id,
          shiftDateLocal: '2026-12-07',
          startTimeLocal: '00:00',
          endTimeLocal: '05:00', // Overlaps 07:00-15:00 Asia/Manila (23:00-07:00 UTC prev day -> 04:00 UTC..10:00 UTC?) Wait: Manila 07:00 = 23:00Z Dec 6 .. 07:00Z Dec 7; NY 00:00 = 05:00Z Dec 7 .. 10:00Z Dec 7 -> overlaps 05:00Z-07:00Z!
        }),
      'Cross-branch overlapping shift blocked',
      409
    );
    console.log('[PASS] 5. Cross-branch overlap block (409 SHIFT_OVERLAP) verified');

    // -----------------------------------------------------------------------
    // TEST 6: Overnight cross-midnight shift + IANA timezone & DST math
    // -----------------------------------------------------------------------
    const springDst = computeShiftUtcWindow('2026-03-08', '01:00', '05:00', 'America/New_York');
    assert(!springDst.crossesMidnight, 'Same-day early morning shift');
    assert(
      Math.round((springDst.endAtUtc.getTime() - springDst.startAtUtc.getTime()) / 60000) === 180,
      'America/New_York DST spring-forward 01:00->05:00 is 180 real minutes'
    );

    const overnightWin = computeShiftUtcWindow('2026-12-11', '22:00', '06:00', 'America/New_York');
    assert(overnightWin.crossesMidnight, 'Overnight window detects crossesMidnight=true');
    assert(
      Math.round((overnightWin.endAtUtc.getTime() - overnightWin.startAtUtc.getTime()) / 60000) === 480,
      'Overnight shift spans 480 minutes across midnight'
    );

    const overnightShift = await workforceService.createShift(org.id, ownerUser.id, {
      cafeId: branch2.id,
      memberId: staffBMember.id,
      jobTitle: StaffJobTitle.ROASTER,
      shiftDateLocal: '2026-12-11',
      startTimeLocal: '22:00',
      endTimeLocal: '06:00',
      publishImmediately: true,
    });
    assert(overnightShift.shift.endAtUtc > overnightShift.shift.startAtUtc, 'Overnight shift stored with valid UTC range');
    console.log('[PASS] 6. Overnight shift & DST timezone conversion verified');

    // -----------------------------------------------------------------------
    // TEST 7: Approved leave conflict, override, availability warning & shortfall alert
    // -----------------------------------------------------------------------
    await workforceService.replaceMyAvailability(staffAUser.id, org.id, [
      { cafeId: branch1.id, dayOfWeek: 5, startTimeLocal: '08:00', endTimeLocal: '12:00', isAvailable: true }, // Friday only 08-12
    ]);

    const leaveReq = await workforceService.createMyLeaveRequest(staffAUser.id, org.id, {
      cafeId: branch1.id,
      leaveType: LeaveRequestType.VACATION,
      startDate: '2026-12-18T00:00:00Z',
      endDate: '2026-12-18T23:59:59Z',
      reason: 'Family trip',
    });
    await workforceService.reviewLeaveRequest(org.id, leaveReq.id, ownerUser.id, { approve: true, reviewerNotes: 'Approved' });

    await expectError(
      () =>
        workforceService.createShift(org.id, ownerUser.id, {
          cafeId: branch1.id,
          memberId: staffAMember.id,
          shiftDateLocal: '2026-12-18',
          startTimeLocal: '14:00',
          endTimeLocal: '18:00',
        }),
      'Approved leave blocks shift without override',
      409
    );

    const overrideShift = await workforceService.createShift(org.id, ownerUser.id, {
      cafeId: branch1.id,
      memberId: staffAMember.id,
      shiftDateLocal: '2026-12-18',
      startTimeLocal: '14:00',
      endTimeLocal: '18:00',
      allowConflictOverride: true,
      conflictOverrideNote: 'Emergency holiday coverage',
    });
    assert(overrideShift.warnings.length >= 2, 'Warnings include both leave override & availability mismatch');

    const scheduleCheck = await workforceService.listOrgShifts(org.id, ownerUser.id, {
      cafeId: branch1.id,
      fromDate: '2026-12-07',
      toDate: '2026-12-07',
    });
    assert(scheduleCheck.staffingAlerts.some((a) => a.templateId === tmpl.id && a.shortfall === 1), 'Staffing shortfall alert detected for headcount 2 vs 1 scheduled');
    console.log('[PASS] 7. Leave conflict, override, availability warning & shortfall alert verified');

    // -----------------------------------------------------------------------
    // TEST 8: Two-step shift swap (peer -> manager) & cross-branch / overlap guards
    // -----------------------------------------------------------------------
    // Re-add branch1 access for staffB? Currently staffB has branch2 access ONLY -> swap must fail 403!
    await expectError(
      () =>
        workforceService.createMyShiftSwap(staffAUser.id, org.id, {
          shiftId: singleShift.shift.id,
          toMemberId: staffBMember.id,
          reason: 'Should fail cross-branch',
        }),
      'Cross-branch shift swap target blocked',
      403
    );

    // Assign staffB to branch1 temporarily and test overlap + valid two-step swap
    await workforceService.assignStaffToBranch(org.id, ownerUser.id, {
      memberId: staffBMember.id,
      cafeId: branch1.id,
      jobTitle: StaffJobTitle.BARISTA,
    });

    const overlapShiftForB = await workforceService.createShift(org.id, ownerUser.id, {
      cafeId: branch1.id,
      memberId: staffBMember.id,
      shiftDateLocal: '2026-12-21',
      startTimeLocal: '07:00',
      endTimeLocal: '12:00',
      publishImmediately: true,
    });
    const shiftToSwapConflict = await workforceService.createShift(org.id, ownerUser.id, {
      cafeId: branch1.id,
      memberId: staffAMember.id,
      shiftDateLocal: '2026-12-21',
      startTimeLocal: '08:00',
      endTimeLocal: '13:00',
      publishImmediately: true,
    });
    await expectError(
      () =>
        workforceService.createMyShiftSwap(staffAUser.id, org.id, {
          shiftId: shiftToSwapConflict.shift.id,
          toMemberId: staffBMember.id,
        }),
      'Overlapping shift swap target blocked',
      409
    );

    // Valid swap on singleShift (Dec 7)
    const swapRes = await apiJson(baseUrl, 'POST', '/api/staff/me/shift-swaps', staffAToken, org.id, {
      shiftId: singleShift.shift.id,
      toMemberId: staffBMember.id,
      reason: 'Doctor appointment',
    });
    assert(swapRes.status === 201 && swapRes.json.data.status === ShiftSwapStatus.PENDING_PEER, 'Swap created in PENDING_PEER');
    const swapId = swapRes.json.data.id;

    // Manager cannot approve before peer accepts
    await expectError(
      () => workforceService.reviewShiftSwapManager(org.id, swapId, ownerUser.id, true),
      'Manager cannot approve swap before peer accepts',
      400
    );

    const peerAcceptRes = await apiJson(
      baseUrl,
      'POST',
      `/api/staff/me/shift-swaps/${swapId}/respond`,
      staffBToken,
      org.id,
      { accept: true, note: 'Happy to cover' }
    );
    assert(peerAcceptRes.status === 200 && peerAcceptRes.json.data.status === ShiftSwapStatus.PENDING_MANAGER, 'Peer accept moves swap to PENDING_MANAGER');

    const mgrApproveRes = await apiJson(
      baseUrl,
      'POST',
      `/api/organization/shift-swaps/${swapId}/review`,
      ownerToken,
      org.id,
      { approve: true, managerNote: 'Approved swap' }
    );
    assert(mgrApproveRes.status === 200 && mgrApproveRes.json.data.status === ShiftSwapStatus.APPROVED, 'Manager approved swap');

    const swappedShift = await prisma.staffShift.findUnique({ where: { id: singleShift.shift.id } });
    assert(swappedShift?.memberId === staffBMember.id, 'Shift reassigned to target peer upon manager approval');
    void overlapShiftForB;
    console.log('[PASS] 8. Two-step shift swap & peer/branch/overlap guards verified');

    // -----------------------------------------------------------------------
    // TEST 9 & 10: Unscheduled policy toggle + transactional concurrent clock-in + break lock
    // -----------------------------------------------------------------------
    const blockedClockIn = await apiJson(baseUrl, 'POST', '/api/staff/me/attendance/clock-in', staffAToken, org.id, {
      cafeId: branch1.id,
      notes: 'Unscheduled attempt',
    });
    assert(blockedClockIn.status === 403, `Unscheduled clock-in blocked when policy disabled (got ${blockedClockIn.status})`);

    await prisma.organizationPolicy.update({
      where: { organizationId: org.id },
      data: { allowUnscheduledAttendance: true },
    });

    const concurrentClockIns = await Promise.allSettled([
      attendanceService.clockIn(staffAUser.id, org.id, { cafeId: branch1.id, notes: 'Concurrent 1' }),
      attendanceService.clockIn(staffAUser.id, org.id, { cafeId: branch1.id, notes: 'Concurrent 2' }),
    ]);
    const fulfilledCount = concurrentClockIns.filter((r) => r.status === 'fulfilled').length;
    const rejectedCount = concurrentClockIns.filter((r) => r.status === 'rejected').length;
    assert(fulfilledCount === 1 && rejectedCount === 1, `Concurrent clock-in allowed 1 and rejected 1 (got ${fulfilledCount}/${rejectedCount})`);

    const attId = (concurrentClockIns.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>).value.id;

    const brk1 = await attendanceService.startBreak(staffAUser.id, attId, { breakType: 'MEAL' }, org.id);
    assert(brk1.attendance.status === AttendanceStatus.ON_BREAK, 'Status moved to ON_BREAK');

    await expectError(
      () => attendanceService.startBreak(staffAUser.id, attId, { breakType: 'REST' }, org.id),
      'Second concurrent break blocked while ON_BREAK',
      409
    );

    const endBrk = await attendanceService.endBreak(staffAUser.id, attId, org.id);
    assert(endBrk.status === AttendanceStatus.CLOCKED_IN, 'Status returned to CLOCKED_IN after endBreak');

    const clockedOut = await attendanceService.clockOut(staffAUser.id, attId, org.id, {
      notes: '=CMD|\'/C calc\'!A0', // CSV injection payload for Test 18
    });
    assert(clockedOut.status === AttendanceStatus.CLOCKED_OUT, 'Clock out succeeded');
    console.log('[PASS] 9 & 10. Unscheduled toggle, concurrent clock-in lock & break lock verified');

    // -----------------------------------------------------------------------
    // TEST 11 & 12: Late/overtime metrics + correction preserving originals + missing checkout
    // -----------------------------------------------------------------------
    const schedStart = new Date(Date.now() - 10 * 3600 * 1000);
    const schedEnd = new Date(Date.now() - 2 * 3600 * 1000);
    const seededAtt = await prisma.staffAttendance.create({
      data: {
        organizationId: org.id,
        cafeId: branch1.id,
        memberId: staffAMember.id,
        status: AttendanceStatus.CLOCKED_OUT,
        clockInAt: new Date(schedStart.getTime() + 25 * 60000), // 25m late
        clockOutAt: new Date(schedEnd.getTime() + 65 * 60000),
        scheduledStartAt: schedStart,
        scheduledEndAt: schedEnd,
        totalBreakMinutes: 30,
        lateMinutes: 25,
        workedMinutes: 490,
        overtimeMinutes: 10,
      },
    });

    const newIn = new Date(schedStart.getTime() + 30 * 60000); // 30m late (> 10m grace)
    const newOut = new Date(schedStart.getTime() + 10 * 3600 * 1000); // 10h span - 30m break = 570 worked mins -> 90 overtime mins
    const corrReq = await attendanceService.requestCorrection(staffAUser.id, seededAtt.id, org.id, {
      proposedClockInAt: newIn.toISOString(),
      proposedClockOutAt: newOut.toISOString(),
      reason: 'Forgot badge at start',
    });
    assert(corrReq.status === AttendanceCorrectionStatus.PENDING, 'Correction created PENDING');

    const approvedCorr = await attendanceService.reviewCorrection(org.id, corrReq.id, ownerUser.id, {
      approve: true,
      reviewerNotes: 'Verified with camera log',
    });
    assert(approvedCorr.status === AttendanceCorrectionStatus.APPROVED, 'Correction approved');
    assert(
      approvedCorr.originalClockInAt.getTime() === seededAtt.clockInAt.getTime(),
      'Immutable originalClockInAt preserved on correction record'
    );

    const correctedAtt = await prisma.staffAttendance.findUnique({ where: { id: seededAtt.id } });
    assert(
      correctedAtt?.status === AttendanceStatus.CORRECTED &&
        correctedAtt.lateMinutes === 30 &&
        correctedAtt.workedMinutes === 540 &&
        correctedAtt.overtimeMinutes === 60,
      `Late/worked/overtime recalculated cleanly (late=${correctedAtt?.lateMinutes}, worked=${correctedAtt?.workedMinutes}, ot=${correctedAtt?.overtimeMinutes})`
    );

    // Missing checkout flag test
    const staleAtt = await prisma.staffAttendance.create({
      data: {
        organizationId: org.id,
        cafeId: branch1.id,
        memberId: staffBMember.id,
        status: AttendanceStatus.CLOCKED_IN,
        clockInAt: new Date(Date.now() - 22 * 3600 * 1000),
        isUnscheduled: true,
      },
    });
    const flaggedRes = await attendanceService.flagMissingCheckouts(org.id, ownerUser.id, branch1.id, 16);
    assert(flaggedRes.flaggedCount >= 1, 'Stale unclosed clock-in flagged as MISSING_CHECKOUT');
    const reloadedStale = await prisma.staffAttendance.findUnique({ where: { id: staleAtt.id } });
    assert(reloadedStale?.status === AttendanceStatus.MISSING_CHECKOUT, 'Status updated to MISSING_CHECKOUT');
    console.log('[PASS] 11 & 12. Correction math, immutable originals & missing checkout flagging verified');

    // -----------------------------------------------------------------------
    // TEST 13 & 14: Checklists (requiresNote/Photo + immutable guard + verify), tasks, handovers, maintenance
    // -----------------------------------------------------------------------
    const presets = await branchOperationsService.seedDefaultCafePresets(org.id, ownerUser.id, branch1.id);
    assert(presets.length >= 3, 'Default cafe presets seeded');

    const customTmpl = await branchOperationsService.createChecklistTemplate(org.id, ownerUser.id, {
      cafeId: branch1.id,
      title: 'Closing Evidence Check',
      checklistType: ChecklistType.CLOSING,
      items: [
        { title: 'Wipe bar & record sanitizer ppm', requiresNote: true, requiresPhoto: true },
      ],
    });
    const checklist = await branchOperationsService.instantiateChecklist(org.id, ownerUser.id, {
      cafeId: branch1.id,
      templateId: customTmpl.id,
    });
    const cItem = checklist.items[0];

    await expectError(
      () =>
        branchOperationsService.completeChecklistItem(
          staffAUser.id,
          checklist.id,
          cItem.id,
          { isCompleted: true },
          org.id
        ),
      'Checklist item blocks completion without required note',
      400
    );
    await expectError(
      () =>
        branchOperationsService.completeChecklistItem(
          staffAUser.id,
          checklist.id,
          cItem.id,
          { isCompleted: true, completionNotes: '200ppm quat' },
          org.id
        ),
      'Checklist item blocks completion without required photo',
      400
    );

    // Upload private PNG evidence via HTTP first (Test 16 prep)
    const form = new FormData();
    form.append('file', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'evidence.png');
    const uploadHttp = await fetch(`${baseUrl}/api/staff/me/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffAToken}`, 'x-organization-id': org.id },
      body: form,
    });
    const uploadJson = await uploadHttp.json();
    assert(uploadHttp.status === 201 && uploadJson.data?.filename, `Private evidence uploaded (status=${uploadHttp.status})`);
    const evidenceFilename = uploadJson.data.filename as string;
    const evidenceUrl = uploadJson.data.url as string;
    cleanup.evidenceFiles.push(evidenceFilename);

    const completedChecklist = await branchOperationsService.completeChecklistItem(
      staffAUser.id,
      checklist.id,
      cItem.id,
      { isCompleted: true, completionNotes: '200ppm verified', photoEvidenceUrl: evidenceUrl },
      org.id
    );
    assert(completedChecklist.status === ChecklistStatus.COMPLETED, 'Checklist auto-completed once all items finished');

    const delImmutable = await apiJson(
      baseUrl,
      'DELETE',
      `/api/organization/operations/checklists/${checklist.id}`,
      ownerToken,
      org.id
    );
    assert(delImmutable.status === 409, `Completed checklist delete blocked with 409 (got ${delImmutable.status})`);

    const verifiedChecklist = await branchOperationsService.verifyChecklist(org.id, checklist.id, ownerUser.id, 'Looks spotless');
    assert(verifiedChecklist.status === ChecklistStatus.VERIFIED, 'Checklist verified by manager');

    // Operational Task + Handover + Maintenance
    const opTask = await branchOperationsService.createTask(org.id, ownerUser.id, {
      cafeId: branch1.id,
      title: 'Restock oat milk bar',
      priority: OperationalTaskPriority.HIGH,
      assignedMemberId: staffAMember.id,
    });
    const opTaskDone = await branchOperationsService.updateTaskStatus(
      staffAUser.id,
      opTask.id,
      { status: OperationalTaskStatus.COMPLETED, completionNotes: '12 cartons stocked' },
      { organizationId: org.id }
    );
    assert(opTaskDone.status === OperationalTaskStatus.COMPLETED, 'Operational task completed');

    const handover = await branchOperationsService.createHandover(
      staffAUser.id,
      {
        cafeId: branch1.id,
        shiftLabel: 'Morning -> Afternoon',
        summary: 'Smooth rush; grinder #2 dialed at 18g/36g.',
        submitNow: true,
        items: [{ category: 'INVENTORY', note: 'Low vanilla syrup' }],
      },
      { organizationId: org.id }
    );
    assert(handover.status === HandoverStatus.SUBMITTED, 'Handover submitted');
    const ackedHandover = await branchOperationsService.acknowledgeHandover(
      branch1MgrUser.id,
      handover.id,
      'Noted for evening order',
      { managerOrgId: org.id }
    );
    assert(ackedHandover.status === HandoverStatus.ACKNOWLEDGED, 'Handover acknowledged');

    const maint = await branchOperationsService.createMaintenanceTask(org.id, ownerUser.id, {
      cafeId: branch1.id,
      equipmentName: 'Victoria Arduino Eagle One',
      taskTitle: 'Group gasket replacement',
      dueAt: new Date(Date.now() + 86400_000).toISOString(),
    });
    const maintDone = await branchOperationsService.completeMaintenanceTask(org.id, maint.id, ownerUser.id, 'Replaced gaskets');
    assert(maintDone.status === MaintenanceTaskStatus.COMPLETED, 'Maintenance task completed');
    console.log('[PASS] 13 & 14. Checklists, tasks, handovers & equipment maintenance verified');

    // -----------------------------------------------------------------------
    // TEST 15 & 16: Sensitive incident privacy + private evidence authorized download + traversal guard
    // -----------------------------------------------------------------------
    const sensitiveIncident = await branchOperationsService.createIncidentReport(
      staffAUser.id,
      {
        cafeId: branch1.id,
        category: IncidentCategory.SECURITY,
        severity: IncidentSeverity.HIGH,
        isSensitive: true,
        title: 'Cash drawer discrepancy',
        description: 'End of morning drawer off by PHP 850.',
        evidenceUrls: [evidenceUrl],
      },
      { organizationId: org.id }
    );
    assert(sensitiveIncident.isSensitive, 'Sensitive incident created');

    const staffAListInc = await apiJson(baseUrl, 'GET', '/api/staff/me/incidents', staffAToken, org.id);
    const staffBListInc = await apiJson(baseUrl, 'GET', '/api/staff/me/incidents', staffBToken, org.id);
    const mgrListInc = await apiJson(baseUrl, 'GET', '/api/organization/operations/incidents', bm1Token, org.id);

    assert(staffAListInc.json.data.incidents.some((i: any) => i.id === sensitiveIncident.id), 'Reporter staffA can view own sensitive incident');
    assert(!staffBListInc.json.data.incidents.some((i: any) => i.id === sensitiveIncident.id), 'Peer staffB cannot view sensitive incident');
    assert(mgrListInc.json.data.incidents.some((i: any) => i.id === sensitiveIncident.id), 'Branch manager can view sensitive incident');

    // Evidence access via HTTP
    // Create a second sensitive-only evidence file so checklistItem doesn't match (test pure sensitive incident access)
    const form2 = new FormData();
    form2.append('file', new Blob([SAMPLE_PNG_BUFFER], { type: 'image/png' }), 'sensitive.png');
    const uploadHttp2 = await fetch(`${baseUrl}/api/staff/me/evidence`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffAToken}`, 'x-organization-id': org.id },
      body: form2,
    });
    const uploadJson2 = await uploadHttp2.json();
    const sensFile = uploadJson2.data.filename as string;
    const sensUrl = uploadJson2.data.url as string;
    cleanup.evidenceFiles.push(sensFile);

    await branchOperationsService.createIncidentReport(
      staffAUser.id,
      {
        cafeId: branch1.id,
        category: IncidentCategory.SECURITY,
        severity: IncidentSeverity.CRITICAL,
        isSensitive: true,
        title: 'Confidential HR safety report',
        description: 'Private attachment test',
        evidenceUrls: [sensUrl],
      },
      { organizationId: org.id }
    );

    const staffADl = await fetch(`${baseUrl}/api/staff/me/evidence/${sensFile}`, {
      headers: { Authorization: `Bearer ${staffAToken}`, 'x-organization-id': org.id },
    });
    assert(staffADl.status === 200, `Reporter staffA downloaded sensitive evidence (got ${staffADl.status})`);

    const mgrDl = await fetch(`${baseUrl}/api/organization/operations/evidence/${sensFile}`, {
      headers: { Authorization: `Bearer ${bm1Token}`, 'x-organization-id': org.id },
    });
    assert(mgrDl.status === 200, `Authorized manager downloaded sensitive evidence (got ${mgrDl.status})`);

    const staffBDl = await fetch(`${baseUrl}/api/staff/me/evidence/${sensFile}`, {
      headers: { Authorization: `Bearer ${staffBToken}`, 'x-organization-id': org.id },
    });
    assert(staffBDl.status === 403, `Unauthorized peer staffB blocked from sensitive evidence (got ${staffBDl.status})`);

    const traversalDl = await fetch(`${baseUrl}/api/staff/me/evidence/..%2F..%2Fpackage.json`, {
      headers: { Authorization: `Bearer ${staffAToken}`, 'x-organization-id': org.id },
    });
    assert(traversalDl.status === 400 || traversalDl.status === 403, `Path traversal rejected (got ${traversalDl.status})`);
    console.log('[PASS] 15 & 16. Sensitive incident privacy, private evidence access & path traversal protection verified');

    // -----------------------------------------------------------------------
    // TEST 17: Scoped announcements & acknowledgements
    // -----------------------------------------------------------------------
    const orgAnn = await branchOperationsService.createAnnouncement(org.id, ownerUser.id, {
      scope: AnnouncementScope.ORGANIZATION,
      title: 'Holiday Hours Policy',
      content: 'All branches open 08:00 Dec 24.',
      isPinned: true,
      requiresAck: true,
    });
    const branch2Ann = await branchOperationsService.createAnnouncement(org.id, ownerUser.id, {
      scope: AnnouncementScope.BRANCH,
      cafeId: branch2.id,
      title: 'NYC Roaster Calibration',
      content: 'NYC roaster team only.',
    });

    const staffAAnns = await apiJson(baseUrl, 'GET', '/api/staff/me/announcements', staffAToken, org.id);
    assert(staffAAnns.json.data.announcements.some((a: any) => a.id === orgAnn.id), 'ORG announcement visible to staffA');
    assert(!staffAAnns.json.data.announcements.some((a: any) => a.id === branch2Ann.id), 'Branch2 announcement hidden from branch1 staffA');

    const crossBranchAck = await apiJson(
      baseUrl,
      'POST',
      `/api/staff/me/announcements/${branch2Ann.id}/read`,
      staffAToken,
      org.id,
      { acknowledge: true }
    );
    assert(crossBranchAck.status === 403, 'Out-of-scope branch announcement acknowledge rejected with 403');

    const ackOrgAnn = await apiJson(
      baseUrl,
      'POST',
      `/api/staff/me/announcements/${orgAnn.id}/read`,
      staffAToken,
      org.id,
      { acknowledge: true }
    );
    assert(ackOrgAnn.status === 200 && Boolean(ackOrgAnn.json.data.acknowledgedAt), 'Announcement read & acknowledged cleanly');
    console.log('[PASS] 17. Scoped announcements & read/ack tracking verified');

    // -----------------------------------------------------------------------
    // TEST 18: Workforce analytics KPIs + CSV formula sanitization + EXPORT_ATTENDANCE policy toggle
    // -----------------------------------------------------------------------
    const analytics = await attendanceService.getWorkforceAnalytics(org.id, ownerUser.id, {
      from: '2026-01-01T00:00:00Z',
      to: '2026-12-31T23:59:59Z',
    });
    assert(analytics.totals.attendanceRecordsCount >= 3, 'Analytics counts real attendance records');
    assert(analytics.byBranch.length === 2, 'Analytics breaks down per branch');

    const bm1ExportBlocked = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/attendance/export?cafeId=${branch1.id}`,
      bm1Token,
      org.id
    );
    assert(bm1ExportBlocked.status === 403, `BRANCH_MANAGER blocked from attendance CSV export when policy=false (got ${bm1ExportBlocked.status})`);

    await prisma.organizationPolicy.update({
      where: { organizationId: org.id },
      data: { allowBranchManagersExportAnalytics: true },
    });

    const bm1ExportAllowed = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/attendance/export?cafeId=${branch1.id}`,
      bm1Token,
      org.id
    );
    assert(bm1ExportAllowed.status === 200, `BRANCH_MANAGER allowed attendance CSV export when policy=true (got ${bm1ExportAllowed.status})`);
    assert(
      bm1ExportAllowed.text.includes("'=CMD|'/C calc'!A0"),
      'Attendance CSV neutralized formula-injection payload with leading apostrophe'
    );
    console.log('[PASS] 18. Workforce analytics, CSV formula neutralization & policy export gate verified');

    // -----------------------------------------------------------------------
    // TEST 19: Cross-branch BRANCH_MANAGER isolation across all modules
    // -----------------------------------------------------------------------
    const bm1CrossShift = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/schedules?cafeId=${branch2.id}`,
      bm1Token,
      org.id
    );
    assert(bm1CrossShift.status === 403, 'Branch1 manager blocked from branch2 schedules');

    const bm1CrossAtt = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/attendance?cafeId=${branch2.id}`,
      bm1Token,
      org.id
    );
    assert(bm1CrossAtt.status === 403, 'Branch1 manager blocked from branch2 attendance');

    const bm1CrossCheck = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/operations/checklists?cafeId=${branch2.id}`,
      bm1Token,
      org.id
    );
    assert(bm1CrossCheck.status === 403, 'Branch1 manager blocked from branch2 checklists');

    const bm1CrossInc = await apiJson(
      baseUrl,
      'GET',
      `/api/organization/operations/incidents?cafeId=${branch2.id}`,
      bm1Token,
      org.id
    );
    assert(bm1CrossInc.status === 403, 'Branch1 manager blocked from branch2 incidents');
    void bm1Member;
    console.log('[PASS] 19. Cross-branch BRANCH_MANAGER isolation (403) verified');

    console.log('===================================================================');
    console.log('   ALL STAGE 52 WORKFORCE & BRANCH OPS TESTS PASSED! (19/19)       ');
    console.log('===================================================================');
  } finally {
    if (httpServer) {
      httpServer.closeAllConnections?.();
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 1000);
        httpServer!.close(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }
    for (const file of cleanup.evidenceFiles) {
      const target = path.resolve(WORKFORCE_EVIDENCE_DIR, path.basename(file));
      if (fs.existsSync(target)) {
        try {
          fs.unlinkSync(target);
        } catch {
          // ignore cleanup unlink errors
        }
      }
    }
    if (cleanup.orgIds.length > 0) {
      await prisma.staffAnnouncementRead.deleteMany({
        where: { announcement: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.staffAnnouncement.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.equipmentMaintenanceTask.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.branchIncidentReport.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.shiftHandoverItem.deleteMany({
        where: { handover: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.shiftHandover.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.branchOperationalTask.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.branchChecklistItem.deleteMany({
        where: { checklist: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.branchChecklist.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.branchChecklistTemplateItem.deleteMany({
        where: { template: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.branchChecklistTemplate.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.attendanceCorrection.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.attendanceBreak.deleteMany({
        where: { attendance: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.staffAttendance.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.shiftSwapRequest.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.staffShiftBreak.deleteMany({
        where: { shift: { organizationId: { in: cleanup.orgIds } } },
      });
      await prisma.staffShift.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.shiftTemplate.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.staffLeaveRequest.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.staffAvailability.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
      await prisma.staffBranchAssignment.deleteMany({ where: { organizationId: { in: cleanup.orgIds } } });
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
      await prisma.session.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.emailJob.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.activityLog.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.notification.deleteMany({ where: { userId: { in: cleanup.userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: cleanup.userIds } } });
    }
    await prisma.$disconnect();
  }
}

runStage52Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Stage 52 Test Failure:', err);
    process.exit(1);
  });
