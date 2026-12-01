# Stage 52 — Multi-Branch Staff Scheduling, Workforce Management & Branch Operations

## Overview
Stage 52 extends **CafeFinder**'s Stage 51 `BusinessOrganization` and `OrganizationMember` architecture with multi-branch workforce management, timezone/DST-aware shift scheduling, transactional timeclock & attendance governance, and branch operational execution portals (`/organization/staff*`, `/organization/operations*`, `/staff/*`). All features reuse existing `User`, `Cafe`, `BusinessOrganization`, `OrganizationMember`, `OrganizationPolicy`, `OrganizationAuditEvent`, `Notification`, and `EmailJob` infrastructure while keeping standalone single-owner cafes untouched.

## Architecture & Data Model (`/prisma/schema.prisma`)
- **Staff Assignments & Scheduling**:
  - `StaffBranchAssignment`: Assigns existing `OrganizationMember` records to one or more branches with operational `StaffJobTitle` (`BARISTA`, `CASHIER`, `SUPERVISOR`, `BAKER`, `KITCHEN_STAFF`, `ROASTER`, `BRANCH_MANAGER`, `OTHER`), `isPrimary`, `isActive`, `effectiveFrom`/`effectiveTo`, and `assignedById`. Transfers deactivate prior assignment records (`isActive = false`, `effectiveTo`) to preserve assignment history. Operational job titles never escalate `OrganizationRole` permissions.
  - `StaffAvailability`: Day-of-week (`0`–`6`) `HH:mm` recurring availability windows optionally scoped per branch (`cafeId`).
  - `StaffLeaveRequest`: Time-off requests (`SICK`, `VACATION`, `PERSONAL`, `EMERGENCY`, `UNPAID`, `OTHER`) with approval lifecycle (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`).
  - `ShiftTemplate`: Reusable shift templates (`startTimeLocal`, `endTimeLocal`, `crossesMidnight`, `defaultBreakMinutes`, `requiredHeadcount`).
  - `StaffShift` & `StaffShiftBreak`: Individual/recurring/duplicated shifts storing branch IANA `timezone`, local calendar `shiftDateLocal`, exact `startAtUtc`/`endAtUtc` instants, status (`DRAFT`, `PUBLISHED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`), `conflictOverrideNote`, and break blocks.
  - `ShiftSwapRequest`: Two-step peer-to-manager swap workflow (`PENDING_PEER -> PENDING_MANAGER -> APPROVED | REJECTED | CANCELLED`), enforcing same-organization, target-branch assignment, and overlap prevention on approval.
- **Timeclock, Attendance & Policies**:
  - `StaffAttendance` & `AttendanceBreak`: Row-locked (`SELECT ... FOR UPDATE` on `organization_members` / `staff_attendances`) clock-in, break start/end, and clock-out tracking (`CLOCKED_IN`, `ON_BREAK`, `CLOCKED_OUT`, `MISSING_CHECKOUT`, `CORRECTED`), calculating `lateMinutes`, `earlyLeaveMinutes`, `totalBreakMinutes`, `workedMinutes`, and `overtimeMinutes` against `OrganizationPolicy` (`allowUnscheduledAttendance`, `lateArrivalGraceMinutes`, `earlyDepartureGraceMinutes`, `dailyOvertimeThresholdHours`, `weeklyOvertimeThresholdHours`, `geofencingEnabled`).
  - `AttendanceCorrection`: Staff-submitted clock correction requests preserving immutable `originalClockInAt` / `originalClockOutAt` timestamps and recalculating attendance metrics on approval.
- **Branch Operations & Communications**:
  - `BranchChecklistTemplate`, `BranchChecklistTemplateItem`, `BranchChecklist`, `BranchChecklistItem`: Opening, mid-shift, closing, food safety, sanitation, and equipment checklists supporting required notes (`requiresNote`), private photo evidence (`requiresPhoto`), verification (`OPEN -> IN_PROGRESS -> COMPLETED -> VERIFIED`), and immutable audit protection (`409` delete guard once `COMPLETED`/`VERIFIED`).
  - `BranchOperationalTask`: Branch-scoped task queue (`LOW`, `MEDIUM`, `HIGH`, `URGENT`; `TODO`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`).
  - `ShiftHandover` & `ShiftHandoverItem`: Structured shift-to-shift operational handovers (`DRAFT -> SUBMITTED -> ACKNOWLEDGED`).
  - `BranchIncidentReport`: Branch incident reporting with `isSensitive` privacy isolation (visible only to reporter, `BRANCH_MANAGER` of that branch, or org-wide `VIEW_SENSITIVE_INCIDENTS` roles) and private evidence URLs.
  - `EquipmentMaintenanceTask`: Scheduled equipment upkeep tracking (`SCHEDULED`, `OVERDUE`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`).
  - `StaffAnnouncement` & `StaffAnnouncementRead`: Scoped `ORGANIZATION` or `BRANCH` operational announcements with pin/expiry and read/acknowledgement tracking.

## Security, RBAC & Privacy Controls
- **Organization RBAC (`server/src/services/organizationAuthService.ts`)**: Added Stage 52 permissions (`VIEW_STAFF`, `MANAGE_STAFF_ASSIGNMENTS`, `VIEW_SCHEDULES`, `MANAGE_SCHEDULES`, `PUBLISH_SCHEDULES`, `APPROVE_LEAVE`, `APPROVE_SHIFT_SWAPS`, `VIEW_ATTENDANCE`, `APPROVE_ATTENDANCE_CORRECTIONS`, `EXPORT_ATTENDANCE`, `MANAGE_BRANCH_OPERATIONS`, `VIEW_SENSITIVE_INCIDENTS`) with branch-level isolation (`BRANCH_MANAGER` restricted to assigned branches) and policy gating for `EXPORT_ATTENDANCE`.
- **Private Evidence Storage (`server/src/config/upload.ts`, `server/src/middleware/uploadMiddleware.ts`)**: Workforce photos (`uploadWorkforceEvidence`) are stored under private `storage/workforce-evidence` (`WORKFORCE_EVIDENCE_DIR`) outside `/uploads`, served exclusively through authenticated/authorized endpoints (`/api/organization/operations/evidence/:filename` and `/api/staff/me/evidence/:filename`) with strict `wf-<uuid>.<ext>` filename validation (`400`) and sensitive-incident authorization checks (`403`).
- **CSV Export Neutralization (`server/src/services/attendanceService.ts`)**: Attendance CSV exports neutralize formula prefixes via `escapeCsvField`.

## Backend Services, Controllers & APIs
- Services: `server/src/services/workforceService.ts` (assignments, transfers, templates, UTC/DST window conversion via `computeShiftUtcWindow`, recurring/duplicate scheduling, conflict/leave/availability checks, shift swaps, leave, availability), `server/src/services/attendanceService.ts` (timeclock, breaks, corrections, stale missing-checkout flagging, workforce analytics, CSV export), `server/src/services/branchOperationsService.ts` (checklists, presets, tasks, handovers, incidents, maintenance, announcements, authorized evidence download).
- Controller & Routes: `server/src/controllers/workforceController.ts` mounted at `/api/organization` (`server/src/routes/workforceOrg.routes.ts`) and `/api/staff/me` (`server/src/routes/staffMe.routes.ts`).

## Frontend Portals (`/client/src`)
- Shared Types, Client Service & UI Shell: `client/src/types/workforce.ts`, `client/src/services/workforceService.ts`, `client/src/components/workforce/OrgWorkforceSubnav.tsx`, `client/src/components/workforce/StaffShell.tsx`, `client/src/components/workforce/ProtectedEvidenceImage.tsx`.
- Organization Workforce & Operations Routes (`/organization/staff/*`, `/organization/operations/*`): `OrganizationStaffPage`, `OrganizationStaffSchedulePage`, `OrganizationStaffAttendancePage`, `OrganizationStaffAvailabilityPage`, `OrganizationStaffLeavePage`, `OrganizationStaffSwapsPage`, `OrganizationOperationsPage`, `OrganizationChecklistsPage`, `OrganizationHandoversPage`, `OrganizationIncidentsPage`.
- Staff Self-Service Portal (`/staff/*`): `StaffDashboardPage`, `StaffSchedulePage`, `StaffAttendancePage`, `StaffAvailabilityPage`, `StaffLeaveRequestsPage`, `StaffShiftSwapsPage`, `StaffTasksPage`, `StaffHandoversPage`, `StaffAnnouncementsPage`.

## Verification
- Stage 52 integration suite (19 end-to-end tests across HTTP & services): `npx tsx server/src/scripts/test-stage52-workforce.ts`
- Regression suites: `npx tsx server/src/scripts/test-stage51-organizations.ts`, `npx tsx server/src/scripts/test-stage50-bi.ts`, `npm run test:smoke`
- Type check & build: `npm run lint` (`tsc --noEmit`) and `npm run build`
