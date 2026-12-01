-- Stage 52: Multi-Branch Staff Scheduling, Workforce Management & Branch Operations

-- 1. Branch timezone & OrganizationPolicy workforce/attendance settings
ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila';

ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "allowUnscheduledAttendance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "lateArrivalGraceMinutes" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "earlyDepartureGraceMinutes" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "dailyOvertimeThresholdHours" DECIMAL(4,2) NOT NULL DEFAULT 8.0;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "weeklyOvertimeThresholdHours" DECIMAL(5,2) NOT NULL DEFAULT 40.0;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "geofencingEnabled" BOOLEAN NOT NULL DEFAULT false;

-- 2. Stage 52 Enums (idempotent)
DO $$ BEGIN
  CREATE TYPE "StaffJobTitle" AS ENUM ('BARISTA', 'CASHIER', 'SUPERVISOR', 'BAKER', 'KITCHEN_STAFF', 'ROASTER', 'BRANCH_MANAGER', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ShiftStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "LeaveRequestType" AS ENUM ('SICK', 'VACATION', 'PERSONAL', 'EMERGENCY', 'UNPAID', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "LeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ShiftSwapStatus" AS ENUM ('PENDING_PEER', 'PENDING_MANAGER', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AttendanceStatus" AS ENUM ('CLOCKED_IN', 'ON_BREAK', 'CLOCKED_OUT', 'MISSING_CHECKOUT', 'CORRECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AttendanceCorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ChecklistType" AS ENUM ('OPENING', 'MID_SHIFT', 'CLOSING', 'FOOD_SAFETY', 'SANITATION', 'EQUIPMENT', 'CUSTOM');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ChecklistStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'COMPLETED', 'VERIFIED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "OperationalTaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "OperationalTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "HandoverStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'ACKNOWLEDGED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IncidentCategory" AS ENUM ('EQUIPMENT_FAILURE', 'SAFETY_HAZARD', 'CUSTOMER_INCIDENT', 'INVENTORY_ISSUE', 'FACILITY', 'STAFFING', 'SECURITY', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IncidentSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "MaintenanceTaskStatus" AS ENUM ('SCHEDULED', 'OVERDUE', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "AnnouncementScope" AS ENUM ('ORGANIZATION', 'BRANCH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Stage 52 Tables (idempotent)
CREATE TABLE IF NOT EXISTS "staff_branch_assignments" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "jobTitle" "StaffJobTitle" NOT NULL DEFAULT 'BARISTA',
  "customTitle" VARCHAR(80),
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "effectiveTo" TIMESTAMP(3),
  "notes" TEXT,
  "assignedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_branch_assignments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_availabilities" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "cafeId" TEXT,
  "dayOfWeek" INTEGER NOT NULL,
  "startTimeLocal" VARCHAR(5) NOT NULL,
  "endTimeLocal" VARCHAR(5) NOT NULL,
  "isAvailable" BOOLEAN NOT NULL DEFAULT true,
  "notes" VARCHAR(300),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_availabilities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_leave_requests" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "cafeId" TEXT,
  "leaveType" "LeaveRequestType" NOT NULL,
  "startDate" TIMESTAMP(3) NOT NULL,
  "endDate" TIMESTAMP(3) NOT NULL,
  "reason" TEXT,
  "status" "LeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_leave_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shift_templates" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT,
  "name" VARCHAR(120) NOT NULL,
  "defaultJobTitle" "StaffJobTitle" NOT NULL DEFAULT 'BARISTA',
  "startTimeLocal" VARCHAR(5) NOT NULL,
  "endTimeLocal" VARCHAR(5) NOT NULL,
  "crossesMidnight" BOOLEAN NOT NULL DEFAULT false,
  "defaultBreakMinutes" INTEGER NOT NULL DEFAULT 30,
  "requiredHeadcount" INTEGER NOT NULL DEFAULT 1,
  "notes" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_shifts" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "templateId" TEXT,
  "jobTitle" "StaffJobTitle" NOT NULL DEFAULT 'BARISTA',
  "status" "ShiftStatus" NOT NULL DEFAULT 'DRAFT',
  "shiftDateLocal" VARCHAR(10) NOT NULL,
  "startAtUtc" TIMESTAMP(3) NOT NULL,
  "endAtUtc" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "scheduledBreakMins" INTEGER NOT NULL DEFAULT 30,
  "notes" TEXT,
  "publishedAt" TIMESTAMP(3),
  "publishedById" TEXT,
  "cancelledReason" TEXT,
  "conflictOverrideNote" TEXT,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_shifts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_shift_breaks" (
  "id" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "label" VARCHAR(80) NOT NULL DEFAULT 'Meal / Rest Break',
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "isPaid" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_shift_breaks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shift_swap_requests" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "shiftId" TEXT NOT NULL,
  "fromMemberId" TEXT NOT NULL,
  "toMemberId" TEXT NOT NULL,
  "status" "ShiftSwapStatus" NOT NULL DEFAULT 'PENDING_PEER',
  "reason" TEXT,
  "requestedById" TEXT NOT NULL,
  "peerRespondedById" TEXT,
  "peerRespondedAt" TIMESTAMP(3),
  "peerNote" TEXT,
  "managerReviewedById" TEXT,
  "managerReviewedAt" TIMESTAMP(3),
  "managerNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_swap_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_attendances" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "shiftId" TEXT,
  "status" "AttendanceStatus" NOT NULL DEFAULT 'CLOCKED_IN',
  "clockInAt" TIMESTAMP(3) NOT NULL,
  "clockOutAt" TIMESTAMP(3),
  "isUnscheduled" BOOLEAN NOT NULL DEFAULT false,
  "scheduledStartAt" TIMESTAMP(3),
  "scheduledEndAt" TIMESTAMP(3),
  "lateMinutes" INTEGER NOT NULL DEFAULT 0,
  "earlyLeaveMinutes" INTEGER NOT NULL DEFAULT 0,
  "totalBreakMinutes" INTEGER NOT NULL DEFAULT 0,
  "workedMinutes" INTEGER NOT NULL DEFAULT 0,
  "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
  "clockInNotes" TEXT,
  "clockOutNotes" TEXT,
  "clockInLatitude" DECIMAL(10,7),
  "clockInLongitude" DECIMAL(10,7),
  "clockOutLatitude" DECIMAL(10,7),
  "clockOutLongitude" DECIMAL(10,7),
  "ipAddress" VARCHAR(64),
  "deviceInfo" VARCHAR(250),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_attendances_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "attendance_breaks" (
  "id" TEXT NOT NULL,
  "attendanceId" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endedAt" TIMESTAMP(3),
  "durationMinutes" INTEGER NOT NULL DEFAULT 0,
  "breakType" VARCHAR(40) NOT NULL DEFAULT 'REST',
  "notes" VARCHAR(300),
  CONSTRAINT "attendance_breaks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "attendance_corrections" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "attendanceId" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "requestedById" TEXT NOT NULL,
  "status" "AttendanceCorrectionStatus" NOT NULL DEFAULT 'PENDING',
  "originalClockInAt" TIMESTAMP(3) NOT NULL,
  "originalClockOutAt" TIMESTAMP(3),
  "proposedClockInAt" TIMESTAMP(3) NOT NULL,
  "proposedClockOutAt" TIMESTAMP(3),
  "reason" TEXT NOT NULL,
  "reviewedById" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attendance_corrections_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_checklist_templates" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT,
  "title" VARCHAR(150) NOT NULL,
  "description" TEXT,
  "checklistType" "ChecklistType" NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_checklist_templates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_checklist_template_items" (
  "id" TEXT NOT NULL,
  "templateId" TEXT NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "requiresNote" BOOLEAN NOT NULL DEFAULT false,
  "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_checklist_template_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_checklists" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "templateId" TEXT,
  "title" VARCHAR(150) NOT NULL,
  "checklistType" "ChecklistType" NOT NULL,
  "status" "ChecklistStatus" NOT NULL DEFAULT 'OPEN',
  "targetDateLocal" VARCHAR(10) NOT NULL,
  "dueAt" TIMESTAMP(3),
  "startedById" TEXT,
  "startedAt" TIMESTAMP(3),
  "completedById" TEXT,
  "completedAt" TIMESTAMP(3),
  "verifiedNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_checklists_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_checklist_items" (
  "id" TEXT NOT NULL,
  "checklistId" TEXT NOT NULL,
  "title" VARCHAR(200) NOT NULL,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "requiresNote" BOOLEAN NOT NULL DEFAULT false,
  "requiresPhoto" BOOLEAN NOT NULL DEFAULT false,
  "isCompleted" BOOLEAN NOT NULL DEFAULT false,
  "completedById" TEXT,
  "completedAt" TIMESTAMP(3),
  "completionNotes" TEXT,
  "photoEvidenceUrl" TEXT,
  CONSTRAINT "branch_checklist_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_operational_tasks" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "description" TEXT,
  "priority" "OperationalTaskPriority" NOT NULL DEFAULT 'MEDIUM',
  "status" "OperationalTaskStatus" NOT NULL DEFAULT 'TODO',
  "dueAt" TIMESTAMP(3),
  "assignedMemberId" TEXT,
  "createdById" TEXT,
  "completedById" TEXT,
  "completedAt" TIMESTAMP(3),
  "completionNotes" TEXT,
  "evidenceUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_operational_tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shift_handovers" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "shiftId" TEXT,
  "handoverDateLocal" VARCHAR(10) NOT NULL,
  "shiftLabel" VARCHAR(80) NOT NULL,
  "status" "HandoverStatus" NOT NULL DEFAULT 'DRAFT',
  "summary" TEXT NOT NULL,
  "inventoryIssues" TEXT,
  "equipmentNotes" TEXT,
  "customerFollowUps" TEXT,
  "pendingTasksNote" TEXT,
  "submittedById" TEXT NOT NULL,
  "submittedAt" TIMESTAMP(3),
  "acknowledgedById" TEXT,
  "acknowledgedAt" TIMESTAMP(3),
  "acknowledgementNote" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shift_handovers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "shift_handover_items" (
  "id" TEXT NOT NULL,
  "handoverId" TEXT NOT NULL,
  "category" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  "note" TEXT NOT NULL,
  "isResolved" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "shift_handover_items_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "branch_incident_reports" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "category" "IncidentCategory" NOT NULL,
  "severity" "IncidentSeverity" NOT NULL DEFAULT 'MEDIUM',
  "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
  "isSensitive" BOOLEAN NOT NULL DEFAULT false,
  "title" VARCHAR(180) NOT NULL,
  "description" TEXT NOT NULL,
  "evidenceUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "reportedById" TEXT NOT NULL,
  "assignedToId" TEXT,
  "resolvedById" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolutionNotes" TEXT,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_incident_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "equipment_maintenance_tasks" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "equipmentName" VARCHAR(150) NOT NULL,
  "taskTitle" VARCHAR(180) NOT NULL,
  "description" TEXT,
  "frequencyLabel" VARCHAR(60),
  "status" "MaintenanceTaskStatus" NOT NULL DEFAULT 'SCHEDULED',
  "dueAt" TIMESTAMP(3) NOT NULL,
  "assignedToId" TEXT,
  "completedById" TEXT,
  "completedAt" TIMESTAMP(3),
  "completionNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "equipment_maintenance_tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_announcements" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT,
  "scope" "AnnouncementScope" NOT NULL DEFAULT 'ORGANIZATION',
  "title" VARCHAR(180) NOT NULL,
  "content" TEXT NOT NULL,
  "isPinned" BOOLEAN NOT NULL DEFAULT false,
  "requiresAck" BOOLEAN NOT NULL DEFAULT false,
  "expiresAt" TIMESTAMP(3),
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_announcements_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "staff_announcement_reads" (
  "id" TEXT NOT NULL,
  "announcementId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acknowledgedAt" TIMESTAMP(3),
  CONSTRAINT "staff_announcement_reads_pkey" PRIMARY KEY ("id")
);

-- 4. Indexes
CREATE INDEX IF NOT EXISTS "staff_branch_assignments_organizationId_cafeId_isActive_idx" ON "staff_branch_assignments"("organizationId", "cafeId", "isActive");
CREATE INDEX IF NOT EXISTS "staff_branch_assignments_memberId_isActive_idx" ON "staff_branch_assignments"("memberId", "isActive");
CREATE INDEX IF NOT EXISTS "staff_branch_assignments_cafeId_jobTitle_idx" ON "staff_branch_assignments"("cafeId", "jobTitle");

CREATE INDEX IF NOT EXISTS "staff_availabilities_organizationId_memberId_dayOfWeek_idx" ON "staff_availabilities"("organizationId", "memberId", "dayOfWeek");
CREATE INDEX IF NOT EXISTS "staff_availabilities_cafeId_idx" ON "staff_availabilities"("cafeId");

CREATE INDEX IF NOT EXISTS "staff_leave_requests_organizationId_status_idx" ON "staff_leave_requests"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "staff_leave_requests_memberId_startDate_endDate_idx" ON "staff_leave_requests"("memberId", "startDate", "endDate");
CREATE INDEX IF NOT EXISTS "staff_leave_requests_cafeId_idx" ON "staff_leave_requests"("cafeId");

CREATE INDEX IF NOT EXISTS "shift_templates_organizationId_isActive_idx" ON "shift_templates"("organizationId", "isActive");
CREATE INDEX IF NOT EXISTS "shift_templates_cafeId_idx" ON "shift_templates"("cafeId");

CREATE INDEX IF NOT EXISTS "staff_shifts_organizationId_cafeId_startAtUtc_idx" ON "staff_shifts"("organizationId", "cafeId", "startAtUtc");
CREATE INDEX IF NOT EXISTS "staff_shifts_memberId_startAtUtc_endAtUtc_idx" ON "staff_shifts"("memberId", "startAtUtc", "endAtUtc");
CREATE INDEX IF NOT EXISTS "staff_shifts_cafeId_status_shiftDateLocal_idx" ON "staff_shifts"("cafeId", "status", "shiftDateLocal");

CREATE INDEX IF NOT EXISTS "staff_shift_breaks_shiftId_idx" ON "staff_shift_breaks"("shiftId");

CREATE INDEX IF NOT EXISTS "shift_swap_requests_organizationId_cafeId_status_idx" ON "shift_swap_requests"("organizationId", "cafeId", "status");
CREATE INDEX IF NOT EXISTS "shift_swap_requests_fromMemberId_status_idx" ON "shift_swap_requests"("fromMemberId", "status");
CREATE INDEX IF NOT EXISTS "shift_swap_requests_toMemberId_status_idx" ON "shift_swap_requests"("toMemberId", "status");
CREATE INDEX IF NOT EXISTS "shift_swap_requests_shiftId_idx" ON "shift_swap_requests"("shiftId");

CREATE INDEX IF NOT EXISTS "staff_attendances_organizationId_cafeId_clockInAt_idx" ON "staff_attendances"("organizationId", "cafeId", "clockInAt");
CREATE INDEX IF NOT EXISTS "staff_attendances_memberId_clockInAt_idx" ON "staff_attendances"("memberId", "clockInAt");
CREATE INDEX IF NOT EXISTS "staff_attendances_shiftId_idx" ON "staff_attendances"("shiftId");
CREATE INDEX IF NOT EXISTS "staff_attendances_status_idx" ON "staff_attendances"("status");

CREATE INDEX IF NOT EXISTS "attendance_breaks_attendanceId_idx" ON "attendance_breaks"("attendanceId");

CREATE INDEX IF NOT EXISTS "attendance_corrections_organizationId_status_idx" ON "attendance_corrections"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "attendance_corrections_attendanceId_idx" ON "attendance_corrections"("attendanceId");
CREATE INDEX IF NOT EXISTS "attendance_corrections_memberId_idx" ON "attendance_corrections"("memberId");

CREATE INDEX IF NOT EXISTS "branch_checklist_templates_organizationId_checklistType_isActive_idx" ON "branch_checklist_templates"("organizationId", "checklistType", "isActive");
CREATE INDEX IF NOT EXISTS "branch_checklist_templates_cafeId_idx" ON "branch_checklist_templates"("cafeId");
CREATE INDEX IF NOT EXISTS "branch_checklist_template_items_templateId_sortOrder_idx" ON "branch_checklist_template_items"("templateId", "sortOrder");

CREATE INDEX IF NOT EXISTS "branch_checklists_organizationId_cafeId_targetDateLocal_idx" ON "branch_checklists"("organizationId", "cafeId", "targetDateLocal");
CREATE INDEX IF NOT EXISTS "branch_checklists_cafeId_status_idx" ON "branch_checklists"("cafeId", "status");
CREATE INDEX IF NOT EXISTS "branch_checklist_items_checklistId_sortOrder_idx" ON "branch_checklist_items"("checklistId", "sortOrder");

CREATE INDEX IF NOT EXISTS "branch_operational_tasks_organizationId_cafeId_status_idx" ON "branch_operational_tasks"("organizationId", "cafeId", "status");
CREATE INDEX IF NOT EXISTS "branch_operational_tasks_assignedMemberId_status_idx" ON "branch_operational_tasks"("assignedMemberId", "status");
CREATE INDEX IF NOT EXISTS "branch_operational_tasks_dueAt_idx" ON "branch_operational_tasks"("dueAt");

CREATE INDEX IF NOT EXISTS "shift_handovers_organizationId_cafeId_handoverDateLocal_idx" ON "shift_handovers"("organizationId", "cafeId", "handoverDateLocal");
CREATE INDEX IF NOT EXISTS "shift_handovers_status_idx" ON "shift_handovers"("status");
CREATE INDEX IF NOT EXISTS "shift_handover_items_handoverId_idx" ON "shift_handover_items"("handoverId");

CREATE INDEX IF NOT EXISTS "branch_incident_reports_organizationId_cafeId_status_idx" ON "branch_incident_reports"("organizationId", "cafeId", "status");
CREATE INDEX IF NOT EXISTS "branch_incident_reports_severity_status_idx" ON "branch_incident_reports"("severity", "status");
CREATE INDEX IF NOT EXISTS "branch_incident_reports_isSensitive_idx" ON "branch_incident_reports"("isSensitive");

CREATE INDEX IF NOT EXISTS "equipment_maintenance_tasks_organizationId_cafeId_status_idx" ON "equipment_maintenance_tasks"("organizationId", "cafeId", "status");
CREATE INDEX IF NOT EXISTS "equipment_maintenance_tasks_dueAt_idx" ON "equipment_maintenance_tasks"("dueAt");

CREATE INDEX IF NOT EXISTS "staff_announcements_organizationId_scope_createdAt_idx" ON "staff_announcements"("organizationId", "scope", "createdAt");
CREATE INDEX IF NOT EXISTS "staff_announcements_cafeId_idx" ON "staff_announcements"("cafeId");

CREATE UNIQUE INDEX IF NOT EXISTS "staff_announcement_reads_announcementId_userId_key" ON "staff_announcement_reads"("announcementId", "userId");
CREATE INDEX IF NOT EXISTS "staff_announcement_reads_userId_idx" ON "staff_announcement_reads"("userId");

-- 5. Foreign Keys (idempotent)
DO $$ BEGIN
  ALTER TABLE "staff_branch_assignments" ADD CONSTRAINT "staff_branch_assignments_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_branch_assignments" ADD CONSTRAINT "staff_branch_assignments_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_branch_assignments" ADD CONSTRAINT "staff_branch_assignments_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_branch_assignments" ADD CONSTRAINT "staff_branch_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_availabilities" ADD CONSTRAINT "staff_availabilities_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_availabilities" ADD CONSTRAINT "staff_availabilities_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_availabilities" ADD CONSTRAINT "staff_availabilities_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_leave_requests" ADD CONSTRAINT "staff_leave_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_leave_requests" ADD CONSTRAINT "staff_leave_requests_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_leave_requests" ADD CONSTRAINT "staff_leave_requests_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_leave_requests" ADD CONSTRAINT "staff_leave_requests_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shift_templates" ADD CONSTRAINT "shift_templates_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_templates" ADD CONSTRAINT "shift_templates_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_templates" ADD CONSTRAINT "shift_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "shift_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_shifts" ADD CONSTRAINT "staff_shifts_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_shift_breaks" ADD CONSTRAINT "staff_shift_breaks_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_fromMemberId_fkey" FOREIGN KEY ("fromMemberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_toMemberId_fkey" FOREIGN KEY ("toMemberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_peerRespondedById_fkey" FOREIGN KEY ("peerRespondedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_swap_requests" ADD CONSTRAINT "shift_swap_requests_managerReviewedById_fkey" FOREIGN KEY ("managerReviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_attendances" ADD CONSTRAINT "staff_attendances_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_attendances" ADD CONSTRAINT "staff_attendances_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_attendances" ADD CONSTRAINT "staff_attendances_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_attendances" ADD CONSTRAINT "staff_attendances_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_breaks" ADD CONSTRAINT "attendance_breaks_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "staff_attendances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "staff_attendances"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "attendance_corrections" ADD CONSTRAINT "attendance_corrections_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_checklist_templates" ADD CONSTRAINT "branch_checklist_templates_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklist_templates" ADD CONSTRAINT "branch_checklist_templates_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklist_templates" ADD CONSTRAINT "branch_checklist_templates_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_checklist_template_items" ADD CONSTRAINT "branch_checklist_template_items_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "branch_checklist_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_checklists" ADD CONSTRAINT "branch_checklists_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklists" ADD CONSTRAINT "branch_checklists_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklists" ADD CONSTRAINT "branch_checklists_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "branch_checklist_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklists" ADD CONSTRAINT "branch_checklists_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklists" ADD CONSTRAINT "branch_checklists_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_checklist_items" ADD CONSTRAINT "branch_checklist_items_checklistId_fkey" FOREIGN KEY ("checklistId") REFERENCES "branch_checklists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_checklist_items" ADD CONSTRAINT "branch_checklist_items_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_operational_tasks" ADD CONSTRAINT "branch_operational_tasks_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_operational_tasks" ADD CONSTRAINT "branch_operational_tasks_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_operational_tasks" ADD CONSTRAINT "branch_operational_tasks_assignedMemberId_fkey" FOREIGN KEY ("assignedMemberId") REFERENCES "organization_members"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_operational_tasks" ADD CONSTRAINT "branch_operational_tasks_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_operational_tasks" ADD CONSTRAINT "branch_operational_tasks_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "shift_handovers" ADD CONSTRAINT "shift_handovers_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shift_handover_items" ADD CONSTRAINT "shift_handover_items_handoverId_fkey" FOREIGN KEY ("handoverId") REFERENCES "shift_handovers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_incident_reports" ADD CONSTRAINT "branch_incident_reports_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_incident_reports" ADD CONSTRAINT "branch_incident_reports_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_incident_reports" ADD CONSTRAINT "branch_incident_reports_reportedById_fkey" FOREIGN KEY ("reportedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_incident_reports" ADD CONSTRAINT "branch_incident_reports_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "branch_incident_reports" ADD CONSTRAINT "branch_incident_reports_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "equipment_maintenance_tasks" ADD CONSTRAINT "equipment_maintenance_tasks_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "equipment_maintenance_tasks" ADD CONSTRAINT "equipment_maintenance_tasks_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "equipment_maintenance_tasks" ADD CONSTRAINT "equipment_maintenance_tasks_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "equipment_maintenance_tasks" ADD CONSTRAINT "equipment_maintenance_tasks_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_announcements" ADD CONSTRAINT "staff_announcements_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_announcements" ADD CONSTRAINT "staff_announcements_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_announcements" ADD CONSTRAINT "staff_announcements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "staff_announcement_reads" ADD CONSTRAINT "staff_announcement_reads_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "staff_announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "staff_announcement_reads" ADD CONSTRAINT "staff_announcement_reads_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
