-- Stage 50: Cafe Business Intelligence, Advanced Analytics & Executive Reporting (Additive PostgreSQL Migration)

DO $$ BEGIN
  CREATE TYPE "BiReportScope" AS ENUM ('PLATFORM', 'CAFE');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiReportCategory" AS ENUM (
    'EXECUTIVE',
    'OVERVIEW',
    'SALES',
    'PRODUCTS',
    'CUSTOMERS',
    'DISCOVERY',
    'REVIEWS',
    'RESERVATIONS',
    'MARKETING',
    'LOYALTY',
    'DATA_QUALITY'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiExportFormat" AS ENUM ('CSV', 'XLSX', 'PDF');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiReportStatus" AS ENUM ('COMPLETED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiScheduleFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiScheduleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'DISABLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiSnapshotGranularity" AS ENUM ('DAY', 'MONTH');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiDataQualitySeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BiDataQualityStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "analytics_report_schedules" (
  "id" TEXT NOT NULL,
  "scope" "BiReportScope" NOT NULL,
  "category" "BiReportCategory" NOT NULL,
  "format" "BiExportFormat" NOT NULL DEFAULT 'CSV',
  "frequency" "BiScheduleFrequency" NOT NULL DEFAULT 'WEEKLY',
  "status" "BiScheduleStatus" NOT NULL DEFAULT 'ACTIVE',
  "cafeId" TEXT,
  "ownerUserId" TEXT NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "recipientUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "respectPreferences" BOOLEAN NOT NULL DEFAULT true,
  "includeComparison" BOOLEAN NOT NULL DEFAULT true,
  "lastRunAt" TIMESTAMP(3),
  "nextRunAt" TIMESTAMP(3) NOT NULL,
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "analytics_report_schedules_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analytics_report_schedules_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analytics_report_schedules_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "analytics_report_schedules_scope_cafeId_idx" ON "analytics_report_schedules"("scope", "cafeId");
CREATE INDEX IF NOT EXISTS "analytics_report_schedules_ownerUserId_idx" ON "analytics_report_schedules"("ownerUserId");
CREATE INDEX IF NOT EXISTS "analytics_report_schedules_status_nextRunAt_idx" ON "analytics_report_schedules"("status", "nextRunAt");

CREATE TABLE IF NOT EXISTS "analytics_reports" (
  "id" TEXT NOT NULL,
  "scope" "BiReportScope" NOT NULL,
  "category" "BiReportCategory" NOT NULL,
  "format" "BiExportFormat" NOT NULL,
  "status" "BiReportStatus" NOT NULL DEFAULT 'COMPLETED',
  "cafeId" TEXT,
  "createdById" TEXT NOT NULL,
  "scheduleId" TEXT,
  "title" VARCHAR(180) NOT NULL,
  "filename" VARCHAR(200) NOT NULL,
  "mimeType" VARCHAR(120) NOT NULL,
  "storagePath" TEXT,
  "fileSizeBytes" INTEGER NOT NULL DEFAULT 0,
  "rowCount" INTEGER NOT NULL DEFAULT 0,
  "checksumSha256" VARCHAR(64),
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "datePreset" VARCHAR(40),
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "parametersJson" JSONB,
  "includesPii" BOOLEAN NOT NULL DEFAULT false,
  "errorMessage" TEXT,
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "analytics_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analytics_reports_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analytics_reports_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analytics_reports_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "analytics_report_schedules"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "analytics_reports_scope_cafeId_idx" ON "analytics_reports"("scope", "cafeId");
CREATE INDEX IF NOT EXISTS "analytics_reports_createdById_idx" ON "analytics_reports"("createdById");
CREATE INDEX IF NOT EXISTS "analytics_reports_category_idx" ON "analytics_reports"("category");
CREATE INDEX IF NOT EXISTS "analytics_reports_createdAt_idx" ON "analytics_reports"("createdAt");

CREATE TABLE IF NOT EXISTS "analytics_report_runs" (
  "id" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "periodKey" VARCHAR(64) NOT NULL,
  "status" VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
  "reportId" TEXT,
  "recipientsNotified" INTEGER NOT NULL DEFAULT 0,
  "recipientsSkipped" INTEGER NOT NULL DEFAULT 0,
  "summaryJson" JSONB,
  "errorMessage" TEXT,
  "executedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "analytics_report_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analytics_report_runs_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "analytics_report_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analytics_report_runs_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "analytics_reports"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "analytics_report_runs_scheduleId_periodKey_key" ON "analytics_report_runs"("scheduleId", "periodKey");
CREATE INDEX IF NOT EXISTS "analytics_report_runs_scheduleId_idx" ON "analytics_report_runs"("scheduleId");
CREATE INDEX IF NOT EXISTS "analytics_report_runs_executedAt_idx" ON "analytics_report_runs"("executedAt");

CREATE TABLE IF NOT EXISTS "analytics_aggregation_snapshots" (
  "id" TEXT NOT NULL,
  "scope" "BiReportScope" NOT NULL,
  "scopeKey" VARCHAR(80) NOT NULL,
  "cafeId" TEXT,
  "granularity" "BiSnapshotGranularity" NOT NULL DEFAULT 'DAY',
  "periodKey" VARCHAR(32) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "periodStart" TIMESTAMP(3) NOT NULL,
  "periodEnd" TIMESTAMP(3) NOT NULL,
  "metricsJson" JSONB NOT NULL,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "analytics_aggregation_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analytics_aggregation_snapshots_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "analytics_aggregation_snapshots_scopeKey_granularity_periodKey_key" ON "analytics_aggregation_snapshots"("scopeKey", "granularity", "periodKey");
CREATE INDEX IF NOT EXISTS "analytics_aggregation_snapshots_scope_cafeId_idx" ON "analytics_aggregation_snapshots"("scope", "cafeId");
CREATE INDEX IF NOT EXISTS "analytics_aggregation_snapshots_periodKey_idx" ON "analytics_aggregation_snapshots"("periodKey");

CREATE TABLE IF NOT EXISTS "analytics_data_quality_issues" (
  "id" TEXT NOT NULL,
  "issueCode" VARCHAR(64) NOT NULL,
  "severity" "BiDataQualitySeverity" NOT NULL DEFAULT 'MEDIUM',
  "status" "BiDataQualityStatus" NOT NULL DEFAULT 'OPEN',
  "entityType" VARCHAR(64) NOT NULL,
  "entityId" VARCHAR(120) NOT NULL,
  "cafeId" TEXT,
  "title" VARCHAR(180) NOT NULL,
  "description" TEXT NOT NULL,
  "metadataJson" JSONB,
  "recommendedAction" VARCHAR(80),
  "fingerprint" VARCHAR(160) NOT NULL,
  "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  "resolvedById" TEXT,
  "resolutionNotes" TEXT,
  CONSTRAINT "analytics_data_quality_issues_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "analytics_data_quality_issues_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "analytics_data_quality_issues_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "analytics_data_quality_issues_fingerprint_key" ON "analytics_data_quality_issues"("fingerprint");
CREATE INDEX IF NOT EXISTS "analytics_data_quality_issues_status_severity_idx" ON "analytics_data_quality_issues"("status", "severity");
CREATE INDEX IF NOT EXISTS "analytics_data_quality_issues_issueCode_idx" ON "analytics_data_quality_issues"("issueCode");
CREATE INDEX IF NOT EXISTS "analytics_data_quality_issues_cafeId_idx" ON "analytics_data_quality_issues"("cafeId");
CREATE INDEX IF NOT EXISTS "analytics_data_quality_issues_detectedAt_idx" ON "analytics_data_quality_issues"("detectedAt");
