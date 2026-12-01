-- Stage 49: Cafe Advertising, Sponsored Listings & Promotion Marketplace (Additive PostgreSQL Migration)

DO $$ BEGIN
  CREATE TYPE "AdCampaignType" AS ENUM (
    'SPONSORED_CAFE',
    'SPONSORED_PRODUCT',
    'FEATURED_CAFE',
    'SEARCH_SPONSORED_RESULT',
    'HOMEPAGE_BANNER',
    'CATEGORY_SPONSORED_LISTING',
    'LOCATION_SPONSORED_LISTING'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdPlacementType" AS ENUM (
    'HOMEPAGE_FEATURED',
    'EXPLORE_SPONSORED',
    'SEARCH_SPONSORED',
    'CATEGORY_SPONSORED',
    'LOCATION_SPONSORED',
    'PRODUCT_DISCOVERY',
    'CAFE_PROFILE_PROMO'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdPricingModel" AS ENUM (
    'FIXED_DURATION',
    'FIXED_PLACEMENT',
    'COST_PER_CLICK',
    'COST_PER_THOUSAND_IMPRESSIONS'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdCampaignStatus" AS ENUM (
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'SCHEDULED',
    'ACTIVE',
    'PAUSED',
    'COMPLETED',
    'REJECTED',
    'CANCELLED',
    'EXPIRED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdModerationStatus" AS ENUM (
    'PENDING_REVIEW',
    'APPROVED',
    'REJECTED',
    'CHANGES_REQUESTED',
    'SUSPENDED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdPaymentStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'PAID',
    'FAILED',
    'REFUNDED',
    'PARTIALLY_REFUNDED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdCreativeFormat" AS ENUM (
    'IMAGE_BANNER',
    'CAFE_CARD',
    'PRODUCT_CARD',
    'TEXT_SPONSORED_LISTING'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdCreativeStatus" AS ENUM (
    'DRAFT',
    'PENDING_REVIEW',
    'APPROVED',
    'REJECTED',
    'ARCHIVED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdEventType" AS ENUM (
    'IMPRESSION',
    'CLICK'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdConversionType" AS ENUM (
    'CAFE_PROFILE_VISIT',
    'WEBSITE_CLICK',
    'PHONE_CLICK',
    'DIRECTIONS_CLICK',
    'PRODUCT_VIEW',
    'ADD_TO_CART',
    'COMPLETED_PAID_ORDER',
    'RESERVATION_REQUEST'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdConversionStatus" AS ENUM (
    'RECORDED',
    'CONFIRMED',
    'REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdLedgerEntryType" AS ENUM (
    'CAMPAIGN_FUNDING',
    'INVOICE_PAYMENT',
    'CPC_DEBIT',
    'CPM_DEBIT',
    'FIXED_CHARGE',
    'ADJUSTMENT',
    'REFUND'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdInvoiceStatus" AS ENUM (
    'ISSUED',
    'PAID',
    'VOID',
    'REFUNDED',
    'PARTIALLY_REFUNDED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AdAdvertiserStatus" AS ENUM (
    'ACTIVE',
    'SUSPENDED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "advertising_placements" (
  "id" TEXT NOT NULL,
  "key" "AdPlacementType" NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "allowedCampaignTypes" "AdCampaignType"[] NOT NULL DEFAULT ARRAY[]::"AdCampaignType"[],
  "allowedCreativeFormats" "AdCreativeFormat"[] NOT NULL DEFAULT ARRAY[]::"AdCreativeFormat"[],
  "supportedPricingModels" "AdPricingModel"[] NOT NULL DEFAULT ARRAY[]::"AdPricingModel"[],
  "defaultPricingModel" "AdPricingModel" NOT NULL DEFAULT 'FIXED_DURATION',
  "maxSlotsPerPage" INTEGER NOT NULL DEFAULT 2,
  "maxDailyDurationDays" INTEGER NOT NULL DEFAULT 30,
  "fixedDailyRate" DECIMAL(12,2) NOT NULL DEFAULT 199,
  "fixedPlacementRate" DECIMAL(12,2) NOT NULL DEFAULT 999,
  "cpcRate" DECIMAL(12,2) NOT NULL DEFAULT 5,
  "cpmRate" DECIMAL(12,2) NOT NULL DEFAULT 45,
  "minBudget" DECIMAL(12,2) NOT NULL DEFAULT 200,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "attributionWindowDays" INTEGER NOT NULL DEFAULT 7,
  "defaultFreqCapPerSession" INTEGER NOT NULL DEFAULT 4,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_placements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_placements_key_key" ON "advertising_placements"("key");
CREATE INDEX IF NOT EXISTS "advertising_placements_isActive_idx" ON "advertising_placements"("isActive");
CREATE INDEX IF NOT EXISTS "advertising_placements_sortOrder_idx" ON "advertising_placements"("sortOrder");

CREATE TABLE IF NOT EXISTS "advertising_advertiser_settings" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "status" "AdAdvertiserStatus" NOT NULL DEFAULT 'ACTIVE',
  "suspensionReason" TEXT,
  "suspendedAt" TIMESTAMP(3),
  "suspendedByUserId" TEXT,
  "maxActiveCampaigns" INTEGER NOT NULL DEFAULT 5,
  "dailySpendLimitCap" DECIMAL(12,2),
  "notes" TEXT,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_advertiser_settings_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_advertiser_settings_cafeId_key" ON "advertising_advertiser_settings"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_advertiser_settings_status_idx" ON "advertising_advertiser_settings"("status");

CREATE TABLE IF NOT EXISTS "advertising_campaigns" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "productId" TEXT,
  "placementId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "description" TEXT,
  "campaignType" "AdCampaignType" NOT NULL,
  "placementType" "AdPlacementType" NOT NULL,
  "pricingModel" "AdPricingModel" NOT NULL,
  "status" "AdCampaignStatus" NOT NULL DEFAULT 'DRAFT',
  "moderationStatus" "AdModerationStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "paymentStatus" "AdPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "moderationNotes" TEXT,
  "rejectionReason" TEXT,
  "moderatedById" TEXT,
  "moderatedAt" TIMESTAMP(3),
  "adminCompApproved" BOOLEAN NOT NULL DEFAULT false,
  "adminCompReason" TEXT,
  "adminCompApprovedById" TEXT,
  "adminCompApprovedAt" TIMESTAMP(3),
  "startAt" TIMESTAMP(3) NOT NULL,
  "endAt" TIMESTAMP(3) NOT NULL,
  "timezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "targetCities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "targetCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "targetKeywords" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "budgetAmount" DECIMAL(12,2) NOT NULL,
  "spentAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "dailyBudgetCap" DECIMAL(12,2),
  "unitRateSnapshot" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "priority" INTEGER NOT NULL DEFAULT 0,
  "frequencyCapPerSession" INTEGER NOT NULL DEFAULT 4,
  "impressionCount" INTEGER NOT NULL DEFAULT 0,
  "uniqueImpressionCount" INTEGER NOT NULL DEFAULT 0,
  "clickCount" INTEGER NOT NULL DEFAULT 0,
  "conversionCount" INTEGER NOT NULL DEFAULT 0,
  "flaggedEventCount" INTEGER NOT NULL DEFAULT 0,
  "budgetAlert80SentAt" TIMESTAMP(3),
  "lastServedAt" TIMESTAMP(3),
  "pausedAt" TIMESTAMP(3),
  "activatedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_campaigns_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_campaigns_slug_key" ON "advertising_campaigns"("slug");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_cafeId_idx" ON "advertising_campaigns"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_productId_idx" ON "advertising_campaigns"("productId");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_placementId_idx" ON "advertising_campaigns"("placementId");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_placementType_idx" ON "advertising_campaigns"("placementType");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_status_idx" ON "advertising_campaigns"("status");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_moderationStatus_idx" ON "advertising_campaigns"("moderationStatus");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_paymentStatus_idx" ON "advertising_campaigns"("paymentStatus");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_startAt_idx" ON "advertising_campaigns"("startAt");
CREATE INDEX IF NOT EXISTS "advertising_campaigns_endAt_idx" ON "advertising_campaigns"("endAt");

CREATE TABLE IF NOT EXISTS "advertising_creatives" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "format" "AdCreativeFormat" NOT NULL,
  "status" "AdCreativeStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "headline" VARCHAR(120) NOT NULL,
  "subheadline" VARCHAR(180),
  "bodyText" VARCHAR(400),
  "ctaText" VARCHAR(40) NOT NULL DEFAULT 'Explore Cafe',
  "imageUrl" TEXT,
  "mobileImageUrl" TEXT,
  "altText" VARCHAR(160),
  "destinationUrl" TEXT NOT NULL,
  "badgeText" VARCHAR(40) NOT NULL DEFAULT 'Sponsored',
  "moderationNotes" TEXT,
  "rejectionReason" TEXT,
  "moderatedById" TEXT,
  "moderatedAt" TIMESTAMP(3),
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_creatives_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "advertising_creatives_campaignId_idx" ON "advertising_creatives"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_creatives_status_idx" ON "advertising_creatives"("status");
CREATE INDEX IF NOT EXISTS "advertising_creatives_isActive_idx" ON "advertising_creatives"("isActive");

CREATE TABLE IF NOT EXISTS "advertising_invoices" (
  "id" TEXT NOT NULL,
  "invoiceNumber" VARCHAR(36) NOT NULL,
  "campaignId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "status" "AdInvoiceStatus" NOT NULL DEFAULT 'ISSUED',
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "subtotal" DECIMAL(12,2) NOT NULL,
  "taxAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(12,2) NOT NULL,
  "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "lineItemsJson" JSONB NOT NULL,
  "notes" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dueAt" TIMESTAMP(3),
  "paidAt" TIMESTAMP(3),
  "voidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_invoices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_invoices_invoiceNumber_key" ON "advertising_invoices"("invoiceNumber");
CREATE INDEX IF NOT EXISTS "advertising_invoices_campaignId_idx" ON "advertising_invoices"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_invoices_cafeId_idx" ON "advertising_invoices"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_invoices_status_idx" ON "advertising_invoices"("status");
CREATE INDEX IF NOT EXISTS "advertising_invoices_issuedAt_idx" ON "advertising_invoices"("issuedAt");

CREATE TABLE IF NOT EXISTS "advertising_payments" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "submittedByUserId" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "paymentMethod" "OrderPaymentMethod" NOT NULL DEFAULT 'GCASH_QR_MANUAL',
  "status" "AdPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "idempotencyKey" VARCHAR(128),
  "providerReference" VARCHAR(120),
  "paymentProofUrl" TEXT,
  "customerNotes" TEXT,
  "verifiedByUserId" TEXT,
  "verifiedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "refundReason" TEXT,
  "refundedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_payments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_payments_idempotencyKey_key" ON "advertising_payments"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "advertising_payments_invoiceId_idx" ON "advertising_payments"("invoiceId");
CREATE INDEX IF NOT EXISTS "advertising_payments_campaignId_idx" ON "advertising_payments"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_payments_cafeId_idx" ON "advertising_payments"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_payments_status_idx" ON "advertising_payments"("status");
CREATE INDEX IF NOT EXISTS "advertising_payments_createdAt_idx" ON "advertising_payments"("createdAt");

CREATE TABLE IF NOT EXISTS "advertising_budget_ledger" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "invoiceId" TEXT,
  "paymentId" TEXT,
  "entryType" "AdLedgerEntryType" NOT NULL,
  "amount" DECIMAL(12,4) NOT NULL,
  "balanceAfter" DECIMAL(12,4) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "referenceType" VARCHAR(60),
  "referenceId" VARCHAR(120),
  "description" TEXT NOT NULL,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_budget_ledger_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "advertising_budget_ledger_campaignId_idx" ON "advertising_budget_ledger"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_budget_ledger_cafeId_idx" ON "advertising_budget_ledger"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_budget_ledger_entryType_idx" ON "advertising_budget_ledger"("entryType");
CREATE INDEX IF NOT EXISTS "advertising_budget_ledger_createdAt_idx" ON "advertising_budget_ledger"("createdAt");

CREATE TABLE IF NOT EXISTS "advertising_events" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "creativeId" TEXT NOT NULL,
  "placementId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "eventType" "AdEventType" NOT NULL,
  "placementType" "AdPlacementType" NOT NULL,
  "sessionKey" VARCHAR(128) NOT NULL,
  "visitorHash" VARCHAR(96) NOT NULL,
  "dedupeBucket" VARCHAR(180) NOT NULL,
  "isValid" BOOLEAN NOT NULL DEFAULT true,
  "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
  "isSuspicious" BOOLEAN NOT NULL DEFAULT false,
  "suspiciousReason" VARCHAR(255),
  "visibilityRatio" DECIMAL(4,2),
  "visibleDurationMs" INTEGER,
  "chargedAmount" DECIMAL(12,4) NOT NULL DEFAULT 0,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "pagePath" VARCHAR(255),
  "referrerPath" VARCHAR(255),
  "metadataJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "advertising_events_campaignId_idx" ON "advertising_events"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_events_creativeId_idx" ON "advertising_events"("creativeId");
CREATE INDEX IF NOT EXISTS "advertising_events_placementId_idx" ON "advertising_events"("placementId");
CREATE INDEX IF NOT EXISTS "advertising_events_cafeId_idx" ON "advertising_events"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_events_eventType_idx" ON "advertising_events"("eventType");
CREATE INDEX IF NOT EXISTS "advertising_events_dedupeBucket_idx" ON "advertising_events"("dedupeBucket");
CREATE INDEX IF NOT EXISTS "advertising_events_visitorHash_idx" ON "advertising_events"("visitorHash");
CREATE INDEX IF NOT EXISTS "advertising_events_isSuspicious_idx" ON "advertising_events"("isSuspicious");
CREATE INDEX IF NOT EXISTS "advertising_events_createdAt_idx" ON "advertising_events"("createdAt");

CREATE TABLE IF NOT EXISTS "advertising_conversions" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "creativeId" TEXT,
  "clickEventId" TEXT,
  "cafeId" TEXT NOT NULL,
  "productId" TEXT,
  "orderId" TEXT,
  "userId" TEXT,
  "conversionType" "AdConversionType" NOT NULL,
  "status" "AdConversionStatus" NOT NULL DEFAULT 'RECORDED',
  "isPaidOrder" BOOLEAN NOT NULL DEFAULT false,
  "visitorHash" VARCHAR(96) NOT NULL,
  "sessionKey" VARCHAR(128),
  "conversionValue" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "attributionWindowHours" INTEGER NOT NULL DEFAULT 168,
  "idempotencyKey" VARCHAR(128),
  "reversedAt" TIMESTAMP(3),
  "reversalReason" TEXT,
  "metadataJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "advertising_conversions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "advertising_conversions_idempotencyKey_key" ON "advertising_conversions"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "advertising_conversions_campaignId_idx" ON "advertising_conversions"("campaignId");
CREATE INDEX IF NOT EXISTS "advertising_conversions_cafeId_idx" ON "advertising_conversions"("cafeId");
CREATE INDEX IF NOT EXISTS "advertising_conversions_orderId_idx" ON "advertising_conversions"("orderId");
CREATE INDEX IF NOT EXISTS "advertising_conversions_conversionType_idx" ON "advertising_conversions"("conversionType");
CREATE INDEX IF NOT EXISTS "advertising_conversions_status_idx" ON "advertising_conversions"("status");
CREATE INDEX IF NOT EXISTS "advertising_conversions_visitorHash_idx" ON "advertising_conversions"("visitorHash");
CREATE INDEX IF NOT EXISTS "advertising_conversions_createdAt_idx" ON "advertising_conversions"("createdAt");

-- Foreign Keys (Idempotent Guards)
DO $$ BEGIN
  ALTER TABLE "advertising_placements" ADD CONSTRAINT "advertising_placements_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_advertiser_settings" ADD CONSTRAINT "advertising_advertiser_settings_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_advertiser_settings" ADD CONSTRAINT "advertising_advertiser_settings_suspendedByUserId_fkey" FOREIGN KEY ("suspendedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_advertiser_settings" ADD CONSTRAINT "advertising_advertiser_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "advertising_placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_adminCompApprovedById_fkey" FOREIGN KEY ("adminCompApprovedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_creatives" ADD CONSTRAINT "advertising_creatives_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_creatives" ADD CONSTRAINT "advertising_creatives_moderatedById_fkey" FOREIGN KEY ("moderatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_invoices" ADD CONSTRAINT "advertising_invoices_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_invoices" ADD CONSTRAINT "advertising_invoices_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_payments" ADD CONSTRAINT "advertising_payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "advertising_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_payments" ADD CONSTRAINT "advertising_payments_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_payments" ADD CONSTRAINT "advertising_payments_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_payments" ADD CONSTRAINT "advertising_payments_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_payments" ADD CONSTRAINT "advertising_payments_verifiedByUserId_fkey" FOREIGN KEY ("verifiedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_budget_ledger" ADD CONSTRAINT "advertising_budget_ledger_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_budget_ledger" ADD CONSTRAINT "advertising_budget_ledger_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_budget_ledger" ADD CONSTRAINT "advertising_budget_ledger_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "advertising_invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_budget_ledger" ADD CONSTRAINT "advertising_budget_ledger_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "advertising_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_budget_ledger" ADD CONSTRAINT "advertising_budget_ledger_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_events" ADD CONSTRAINT "advertising_events_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_events" ADD CONSTRAINT "advertising_events_creativeId_fkey" FOREIGN KEY ("creativeId") REFERENCES "advertising_creatives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_events" ADD CONSTRAINT "advertising_events_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "advertising_placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_events" ADD CONSTRAINT "advertising_events_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "advertising_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_creativeId_fkey" FOREIGN KEY ("creativeId") REFERENCES "advertising_creatives"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_clickEventId_fkey" FOREIGN KEY ("clickEventId") REFERENCES "advertising_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN
  ALTER TABLE "advertising_conversions" ADD CONSTRAINT "advertising_conversions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
