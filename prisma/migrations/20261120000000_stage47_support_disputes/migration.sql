-- Stage 47: Customer Support, Order Disputes & Resolution Center (Additive PostgreSQL Migration)

DO $$ BEGIN
  CREATE TYPE "SupportCategory" AS ENUM (
    'ORDER_ISSUE',
    'PAYMENT_ISSUE',
    'REFUND_ISSUE',
    'RETURN_ISSUE',
    'DELIVERY_ISSUE',
    'PICKUP_ISSUE',
    'PRODUCT_ISSUE',
    'CAFE_SERVICE',
    'ACCOUNT_ISSUE',
    'LOYALTY_ISSUE',
    'GIFT_CARD_ISSUE',
    'RESERVATION_ISSUE',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SupportCaseStatus" AS ENUM (
    'OPEN',
    'ASSIGNED',
    'IN_PROGRESS',
    'WAITING_FOR_CUSTOMER',
    'WAITING_FOR_CAFE',
    'ESCALATED',
    'RESOLVED',
    'CLOSED',
    'REOPENED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SupportPriority" AS ENUM (
    'LOW',
    'NORMAL',
    'HIGH',
    'URGENT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SupportMessageType" AS ENUM (
    'CUSTOMER_MESSAGE',
    'SUPPORT_MESSAGE',
    'CAFE_OWNER_MESSAGE',
    'SYSTEM_EVENT',
    'INTERNAL_NOTE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SupportMessageVisibility" AS ENUM (
    'PUBLIC',
    'OWNER_AND_ADMIN',
    'ADMIN_ONLY'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "SupportResolutionOutcome" AS ENUM (
    'INFORMATION_PROVIDED',
    'REPLACEMENT_APPROVED',
    'RETURN_APPROVED',
    'REFUND_APPROVED',
    'PARTIAL_REFUND_APPROVED',
    'CAFE_ACTION_REQUIRED',
    'CUSTOMER_ACTION_REQUIRED',
    'NO_ACTION_REQUIRED',
    'ESCALATED_TO_MANAGEMENT'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "support_cases" (
  "id" TEXT NOT NULL,
  "caseNumber" VARCHAR(32) NOT NULL,
  "customerId" TEXT NOT NULL,
  "cafeId" TEXT,
  "orderId" TEXT,
  "returnRequestId" TEXT,
  "refundId" TEXT,
  "inquiryId" TEXT,
  "referenceType" VARCHAR(50),
  "referenceId" VARCHAR(100),
  "category" "SupportCategory" NOT NULL,
  "subject" VARCHAR(200) NOT NULL,
  "description" TEXT NOT NULL,
  "status" "SupportCaseStatus" NOT NULL DEFAULT 'OPEN',
  "priority" "SupportPriority" NOT NULL DEFAULT 'NORMAL',
  "assignedAdminId" TEXT,
  "assignedOwnerId" TEXT,
  "resolutionSummary" TEXT,
  "firstResponseAt" TIMESTAMP(3),
  "firstResponseDueAt" TIMESTAMP(3),
  "resolutionDueAt" TIMESTAMP(3),
  "escalatedAt" TIMESTAMP(3),
  "escalationReason" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "closedAt" TIMESTAMP(3),
  "reopenedAt" TIMESTAMP(3),
  "reopenCount" INTEGER NOT NULL DEFAULT 0,
  "cancelledAt" TIMESTAMP(3),
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_cases_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_cases_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_cases_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "cafe_return_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "cafe_order_refunds"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_inquiryId_fkey" FOREIGN KEY ("inquiryId") REFERENCES "cafe_inquiries"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_assignedAdminId_fkey" FOREIGN KEY ("assignedAdminId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_cases_assignedOwnerId_fkey" FOREIGN KEY ("assignedOwnerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "support_cases_caseNumber_key" ON "support_cases"("caseNumber");
CREATE INDEX IF NOT EXISTS "support_cases_customerId_idx" ON "support_cases"("customerId");
CREATE INDEX IF NOT EXISTS "support_cases_cafeId_idx" ON "support_cases"("cafeId");
CREATE INDEX IF NOT EXISTS "support_cases_orderId_idx" ON "support_cases"("orderId");
CREATE INDEX IF NOT EXISTS "support_cases_returnRequestId_idx" ON "support_cases"("returnRequestId");
CREATE INDEX IF NOT EXISTS "support_cases_refundId_idx" ON "support_cases"("refundId");
CREATE INDEX IF NOT EXISTS "support_cases_inquiryId_idx" ON "support_cases"("inquiryId");
CREATE INDEX IF NOT EXISTS "support_cases_category_idx" ON "support_cases"("category");
CREATE INDEX IF NOT EXISTS "support_cases_status_idx" ON "support_cases"("status");
CREATE INDEX IF NOT EXISTS "support_cases_priority_idx" ON "support_cases"("priority");
CREATE INDEX IF NOT EXISTS "support_cases_assignedAdminId_idx" ON "support_cases"("assignedAdminId");
CREATE INDEX IF NOT EXISTS "support_cases_assignedOwnerId_idx" ON "support_cases"("assignedOwnerId");
CREATE INDEX IF NOT EXISTS "support_cases_createdAt_idx" ON "support_cases"("createdAt");
CREATE INDEX IF NOT EXISTS "support_cases_resolvedAt_idx" ON "support_cases"("resolvedAt");
CREATE INDEX IF NOT EXISTS "support_cases_firstResponseDueAt_idx" ON "support_cases"("firstResponseDueAt");
CREATE INDEX IF NOT EXISTS "support_cases_resolutionDueAt_idx" ON "support_cases"("resolutionDueAt");

CREATE TABLE IF NOT EXISTS "support_case_messages" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "authorUserId" TEXT,
  "authorRole" VARCHAR(20) NOT NULL,
  "authorName" VARCHAR(120) NOT NULL,
  "messageType" "SupportMessageType" NOT NULL,
  "visibilityScope" "SupportMessageVisibility" NOT NULL DEFAULT 'PUBLIC',
  "body" TEXT NOT NULL,
  "isEditable" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_messages_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_case_messages_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "support_case_messages_caseId_idx" ON "support_case_messages"("caseId");
CREATE INDEX IF NOT EXISTS "support_case_messages_authorUserId_idx" ON "support_case_messages"("authorUserId");
CREATE INDEX IF NOT EXISTS "support_case_messages_messageType_idx" ON "support_case_messages"("messageType");
CREATE INDEX IF NOT EXISTS "support_case_messages_visibilityScope_idx" ON "support_case_messages"("visibilityScope");
CREATE INDEX IF NOT EXISTS "support_case_messages_createdAt_idx" ON "support_case_messages"("createdAt");

CREATE TABLE IF NOT EXISTS "support_case_attachments" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "messageId" TEXT,
  "uploadedByUserId" TEXT,
  "originalFilename" VARCHAR(255) NOT NULL,
  "storageKey" VARCHAR(255) NOT NULL,
  "mimeType" VARCHAR(80) NOT NULL,
  "sizeBytes" INTEGER NOT NULL,
  "visibilityScope" "SupportMessageVisibility" NOT NULL DEFAULT 'PUBLIC',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_attachments_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_case_attachments_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "support_case_messages"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_case_attachments_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "support_case_attachments_storageKey_key" ON "support_case_attachments"("storageKey");
CREATE INDEX IF NOT EXISTS "support_case_attachments_caseId_idx" ON "support_case_attachments"("caseId");
CREATE INDEX IF NOT EXISTS "support_case_attachments_messageId_idx" ON "support_case_attachments"("messageId");
CREATE INDEX IF NOT EXISTS "support_case_attachments_uploadedByUserId_idx" ON "support_case_attachments"("uploadedByUserId");
CREATE INDEX IF NOT EXISTS "support_case_attachments_createdAt_idx" ON "support_case_attachments"("createdAt");

CREATE TABLE IF NOT EXISTS "support_case_assignments" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "assigneeType" VARCHAR(20) NOT NULL,
  "assignedToUserId" TEXT,
  "assignedByUserId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_assignments_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_case_assignments_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_case_assignments_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "support_case_assignments_caseId_idx" ON "support_case_assignments"("caseId");
CREATE INDEX IF NOT EXISTS "support_case_assignments_assignedToUserId_idx" ON "support_case_assignments"("assignedToUserId");
CREATE INDEX IF NOT EXISTS "support_case_assignments_createdAt_idx" ON "support_case_assignments"("createdAt");

CREATE TABLE IF NOT EXISTS "support_case_status_history" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "fromStatus" "SupportCaseStatus",
  "toStatus" "SupportCaseStatus" NOT NULL,
  "reason" TEXT,
  "changedByUserId" TEXT,
  "changedByRole" VARCHAR(20),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_status_history_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_case_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "support_case_status_history_caseId_idx" ON "support_case_status_history"("caseId");
CREATE INDEX IF NOT EXISTS "support_case_status_history_createdAt_idx" ON "support_case_status_history"("createdAt");

CREATE TABLE IF NOT EXISTS "support_case_resolutions" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "outcome" "SupportResolutionOutcome" NOT NULL,
  "summary" TEXT NOT NULL,
  "investigationNotes" TEXT,
  "customerVisibleNotes" TEXT,
  "recommendedRefundAmount" DECIMAL(12, 2),
  "approvedRefundAmount" DECIMAL(12, 2),
  "linkedOrderId" TEXT,
  "linkedReturnId" TEXT,
  "linkedRefundId" TEXT,
  "resolvedByUserId" TEXT,
  "resolvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_resolutions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_resolutions_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "support_case_resolutions_linkedOrderId_fkey" FOREIGN KEY ("linkedOrderId") REFERENCES "cafe_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_case_resolutions_linkedReturnId_fkey" FOREIGN KEY ("linkedReturnId") REFERENCES "cafe_return_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_case_resolutions_linkedRefundId_fkey" FOREIGN KEY ("linkedRefundId") REFERENCES "cafe_order_refunds"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "support_case_resolutions_resolvedByUserId_fkey" FOREIGN KEY ("resolvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "support_case_resolutions_caseId_key" ON "support_case_resolutions"("caseId");
CREATE INDEX IF NOT EXISTS "support_case_resolutions_outcome_idx" ON "support_case_resolutions"("outcome");
CREATE INDEX IF NOT EXISTS "support_case_resolutions_resolvedAt_idx" ON "support_case_resolutions"("resolvedAt");

CREATE TABLE IF NOT EXISTS "support_case_sla_configurations" (
  "id" TEXT NOT NULL,
  "priority" "SupportPriority" NOT NULL,
  "firstResponseTargetMinutes" INTEGER NOT NULL,
  "resolutionTargetMinutes" INTEGER NOT NULL,
  "isBusinessHoursTarget" BOOLEAN NOT NULL DEFAULT false,
  "businessHoursStart" VARCHAR(10) NOT NULL DEFAULT '09:00',
  "businessHoursEnd" VARCHAR(10) NOT NULL DEFAULT '18:00',
  "businessTimezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_sla_configurations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "support_case_sla_configurations_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "support_case_sla_configurations_priority_key" ON "support_case_sla_configurations"("priority");
