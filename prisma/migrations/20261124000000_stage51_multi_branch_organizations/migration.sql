-- Stage 51: Multi-Branch Management, Franchise Operations & Centralized Business Control (Additive PostgreSQL Migration)

-- CreateEnum OrganizationStatus
DO $$ BEGIN
  CREATE TYPE "OrganizationStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrganizationRole
DO $$ BEGIN
  CREATE TYPE "OrganizationRole" AS ENUM (
    'ORGANIZATION_OWNER',
    'ORGANIZATION_ADMIN',
    'OPERATIONS_MANAGER',
    'FINANCE_MANAGER',
    'MARKETING_MANAGER',
    'BRANCH_MANAGER',
    'STAFF'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrganizationMemberStatus
DO $$ BEGIN
  CREATE TYPE "OrganizationMemberStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrganizationInvitationStatus
DO $$ BEGIN
  CREATE TYPE "OrganizationInvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum InventoryTransferStatus
DO $$ BEGIN
  CREATE TYPE "InventoryTransferStatus" AS ENUM ('REQUESTED', 'APPROVED', 'REJECTED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrganizationLoyaltyScope
DO $$ BEGIN
  CREATE TYPE "OrganizationLoyaltyScope" AS ENUM ('BRANCH_ONLY', 'SELECTED_BRANCHES', 'ORGANIZATION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum LoyaltyProgramScope
DO $$ BEGIN
  CREATE TYPE "LoyaltyProgramScope" AS ENUM ('CAFE', 'ORGANIZATION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- AlterEnum InventoryTransactionType
DO $$ BEGIN
  ALTER TYPE "InventoryTransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER_OUT';
EXCEPTION WHEN others THEN null; END $$;

DO $$ BEGIN
  ALTER TYPE "InventoryTransactionType" ADD VALUE IF NOT EXISTS 'TRANSFER_IN';
EXCEPTION WHEN others THEN null; END $$;

-- AlterEnum CampaignScope
DO $$ BEGIN
  ALTER TYPE "CampaignScope" ADD VALUE IF NOT EXISTS 'ORGANIZATION';
EXCEPTION WHEN others THEN null; END $$;

-- CreateTable business_organizations
CREATE TABLE IF NOT EXISTS "business_organizations" (
  "id" TEXT NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "legalName" VARCHAR(180),
  "description" TEXT,
  "logoUrl" TEXT,
  "email" VARCHAR(160),
  "phone" VARCHAR(48),
  "website" TEXT,
  "address" VARCHAR(250),
  "city" VARCHAR(100),
  "country" VARCHAR(80) NOT NULL DEFAULT 'Philippines',
  "defaultCurrency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "defaultTimezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila',
  "status" "OrganizationStatus" NOT NULL DEFAULT 'PENDING',
  "suspensionReason" TEXT,
  "suspendedAt" TIMESTAMP(3),
  "suspendedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "approvedById" TEXT,
  "archivedAt" TIMESTAMP(3),
  "ownerId" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_organizations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "business_organizations_slug_key" ON "business_organizations"("slug");
CREATE INDEX IF NOT EXISTS "business_organizations_ownerId_idx" ON "business_organizations"("ownerId");
CREATE INDEX IF NOT EXISTS "business_organizations_status_idx" ON "business_organizations"("status");
CREATE INDEX IF NOT EXISTS "business_organizations_createdAt_idx" ON "business_organizations"("createdAt");

-- CreateTable organization_policies
CREATE TABLE IF NOT EXISTS "organization_policies" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "catalogSharingEnabled" BOOLEAN NOT NULL DEFAULT true,
  "branchPriceOverrideAllowed" BOOLEAN NOT NULL DEFAULT true,
  "consolidatedInventoryVisible" BOOLEAN NOT NULL DEFAULT true,
  "crossBranchTransfersEnabled" BOOLEAN NOT NULL DEFAULT true,
  "requireTransferApproval" BOOLEAN NOT NULL DEFAULT true,
  "allowOrgWidePromotions" BOOLEAN NOT NULL DEFAULT true,
  "loyaltyScope" "OrganizationLoyaltyScope" NOT NULL DEFAULT 'BRANCH_ONLY',
  "allowBranchManagersInvite" BOOLEAN NOT NULL DEFAULT false,
  "allowBranchManagersExportAnalytics" BOOLEAN NOT NULL DEFAULT false,
  "allowStaffViewInventory" BOOLEAN NOT NULL DEFAULT true,
  "defaultLowStockThreshold" INTEGER NOT NULL DEFAULT 5,
  "publicRestrictionsNotes" TEXT,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_policies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_policies_organizationId_key" ON "organization_policies"("organizationId");

-- CreateTable organization_members
CREATE TABLE IF NOT EXISTS "organization_members" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "OrganizationRole" NOT NULL,
  "status" "OrganizationMemberStatus" NOT NULL DEFAULT 'ACTIVE',
  "allBranchesAccess" BOOLEAN NOT NULL DEFAULT false,
  "permissionsJson" JSONB,
  "invitedById" TEXT,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_members_organizationId_userId_key" ON "organization_members"("organizationId", "userId");
CREATE INDEX IF NOT EXISTS "organization_members_organizationId_status_idx" ON "organization_members"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "organization_members_userId_status_idx" ON "organization_members"("userId", "status");

-- CreateTable organization_member_branch_access
CREATE TABLE IF NOT EXISTS "organization_member_branch_access" (
  "id" TEXT NOT NULL,
  "memberId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "canManageBranch" BOOLEAN NOT NULL DEFAULT true,
  "canManageProducts" BOOLEAN NOT NULL DEFAULT true,
  "canManageInventory" BOOLEAN NOT NULL DEFAULT true,
  "canManageOrders" BOOLEAN NOT NULL DEFAULT true,
  "canManageReservations" BOOLEAN NOT NULL DEFAULT true,
  "canManageEvents" BOOLEAN NOT NULL DEFAULT true,
  "canManageMarketing" BOOLEAN NOT NULL DEFAULT false,
  "canViewAnalytics" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_member_branch_access_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_member_branch_access_memberId_cafeId_key" ON "organization_member_branch_access"("memberId", "cafeId");
CREATE INDEX IF NOT EXISTS "organization_member_branch_access_cafeId_idx" ON "organization_member_branch_access"("cafeId");

-- CreateTable organization_invitations
CREATE TABLE IF NOT EXISTS "organization_invitations" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "email" VARCHAR(180) NOT NULL,
  "role" "OrganizationRole" NOT NULL,
  "allBranchesAccess" BOOLEAN NOT NULL DEFAULT false,
  "branchIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "tokenHash" VARCHAR(128) NOT NULL,
  "invitedById" TEXT NOT NULL,
  "status" "OrganizationInvitationStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "acceptedById" TEXT,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "declinedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_invitations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_invitations_tokenHash_key" ON "organization_invitations"("tokenHash");
CREATE INDEX IF NOT EXISTS "organization_invitations_organizationId_status_idx" ON "organization_invitations"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "organization_invitations_email_idx" ON "organization_invitations"("email");
CREATE INDEX IF NOT EXISTS "organization_invitations_expiresAt_idx" ON "organization_invitations"("expiresAt");

-- CreateTable organization_catalog_products
CREATE TABLE IF NOT EXISTS "organization_catalog_products" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "shortDescription" TEXT,
  "description" TEXT,
  "categoryName" VARCHAR(100),
  "baseSku" VARCHAR(60),
  "defaultPrice" DECIMAL(12,2) NOT NULL,
  "defaultCompareAtPrice" DECIMAL(12,2),
  "defaultCurrency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "weightGrams" INTEGER,
  "dimensions" VARCHAR(80),
  "defaultRequiresShipping" BOOLEAN NOT NULL DEFAULT true,
  "defaultAvailableForPickup" BOOLEAN NOT NULL DEFAULT true,
  "defaultTrackInventory" BOOLEAN NOT NULL DEFAULT true,
  "defaultLowStockThreshold" INTEGER NOT NULL DEFAULT 5,
  "coverImageUrl" TEXT,
  "imageUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "attributesJson" JSONB,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_catalog_products_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_catalog_products_organizationId_slug_key" ON "organization_catalog_products"("organizationId", "slug");
CREATE INDEX IF NOT EXISTS "organization_catalog_products_organizationId_isActive_idx" ON "organization_catalog_products"("organizationId", "isActive");

-- CreateTable branch_product_configurations
CREATE TABLE IF NOT EXISTS "branch_product_configurations" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "catalogProductId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "cafeProductId" TEXT NOT NULL,
  "isAvailable" BOOLEAN NOT NULL DEFAULT true,
  "useCustomPrice" BOOLEAN NOT NULL DEFAULT false,
  "overridePrice" DECIMAL(12,2),
  "overrideCompareAtPrice" DECIMAL(12,2),
  "useCustomSku" BOOLEAN NOT NULL DEFAULT false,
  "overrideSku" VARCHAR(60),
  "overrideRequiresShipping" BOOLEAN,
  "overrideAvailableForPickup" BOOLEAN,
  "overrideLowStockThreshold" INTEGER,
  "lockFromCatalogSync" BOOLEAN NOT NULL DEFAULT false,
  "lastSyncedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_product_configurations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "branch_product_configurations_cafeProductId_key" ON "branch_product_configurations"("cafeProductId");
CREATE UNIQUE INDEX IF NOT EXISTS "branch_product_configurations_catalogProductId_cafeId_key" ON "branch_product_configurations"("catalogProductId", "cafeId");
CREATE INDEX IF NOT EXISTS "branch_product_configurations_organizationId_idx" ON "branch_product_configurations"("organizationId");
CREATE INDEX IF NOT EXISTS "branch_product_configurations_cafeId_idx" ON "branch_product_configurations"("cafeId");

-- CreateTable inventory_transfers
CREATE TABLE IF NOT EXISTS "inventory_transfers" (
  "id" TEXT NOT NULL,
  "transferNumber" VARCHAR(48) NOT NULL,
  "organizationId" TEXT NOT NULL,
  "sourceCafeId" TEXT NOT NULL,
  "destinationCafeId" TEXT NOT NULL,
  "status" "InventoryTransferStatus" NOT NULL DEFAULT 'REQUESTED',
  "idempotencyKey" VARCHAR(128),
  "notes" TEXT,
  "rejectionReason" TEXT,
  "cancellationReason" TEXT,
  "requestedById" TEXT NOT NULL,
  "approvedById" TEXT,
  "approvedAt" TIMESTAMP(3),
  "dispatchedById" TEXT,
  "dispatchedAt" TIMESTAMP(3),
  "receivedById" TEXT,
  "receivedAt" TIMESTAMP(3),
  "rejectedById" TEXT,
  "rejectedAt" TIMESTAMP(3),
  "cancelledById" TEXT,
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_transfers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "inventory_transfers_transferNumber_key" ON "inventory_transfers"("transferNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_transfers_idempotencyKey_key" ON "inventory_transfers"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "inventory_transfers_organizationId_status_idx" ON "inventory_transfers"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "inventory_transfers_sourceCafeId_idx" ON "inventory_transfers"("sourceCafeId");
CREATE INDEX IF NOT EXISTS "inventory_transfers_destinationCafeId_idx" ON "inventory_transfers"("destinationCafeId");
CREATE INDEX IF NOT EXISTS "inventory_transfers_createdAt_idx" ON "inventory_transfers"("createdAt");

-- CreateTable inventory_transfer_items
CREATE TABLE IF NOT EXISTS "inventory_transfer_items" (
  "id" TEXT NOT NULL,
  "transferId" TEXT NOT NULL,
  "sourceProductId" TEXT NOT NULL,
  "sourceVariantId" TEXT,
  "destinationProductId" TEXT,
  "destinationVariantId" TEXT,
  "productNameSnapshot" VARCHAR(160) NOT NULL,
  "skuSnapshot" VARCHAR(60),
  "requestedQuantity" INTEGER NOT NULL,
  "dispatchedQuantity" INTEGER NOT NULL DEFAULT 0,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "notes" TEXT,
  CONSTRAINT "inventory_transfer_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "inventory_transfer_items_transferId_idx" ON "inventory_transfer_items"("transferId");
CREATE INDEX IF NOT EXISTS "inventory_transfer_items_sourceProductId_idx" ON "inventory_transfer_items"("sourceProductId");

-- CreateTable promotional_campaign_branches
CREATE TABLE IF NOT EXISTS "promotional_campaign_branches" (
  "id" TEXT NOT NULL,
  "campaignId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "isEligible" BOOLEAN NOT NULL DEFAULT true,
  "branchBudgetCap" DECIMAL(12,2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "promotional_campaign_branches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "promotional_campaign_branches_campaignId_cafeId_key" ON "promotional_campaign_branches"("campaignId", "cafeId");
CREATE INDEX IF NOT EXISTS "promotional_campaign_branches_cafeId_idx" ON "promotional_campaign_branches"("cafeId");

-- CreateTable loyalty_program_branches
CREATE TABLE IF NOT EXISTS "loyalty_program_branches" (
  "id" TEXT NOT NULL,
  "programId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "canEarn" BOOLEAN NOT NULL DEFAULT true,
  "canRedeem" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "loyalty_program_branches_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "loyalty_program_branches_programId_cafeId_key" ON "loyalty_program_branches"("programId", "cafeId");
CREATE INDEX IF NOT EXISTS "loyalty_program_branches_cafeId_idx" ON "loyalty_program_branches"("cafeId");

-- CreateTable organization_audit_events
CREATE TABLE IF NOT EXISTS "organization_audit_events" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "cafeId" TEXT,
  "action" VARCHAR(100) NOT NULL,
  "entityType" VARCHAR(80) NOT NULL,
  "entityId" VARCHAR(120),
  "description" TEXT,
  "detailsJson" JSONB,
  "ipAddress" VARCHAR(64),
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_audit_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "organization_audit_events_organizationId_createdAt_idx" ON "organization_audit_events"("organizationId", "createdAt");
CREATE INDEX IF NOT EXISTS "organization_audit_events_actorUserId_idx" ON "organization_audit_events"("actorUserId");
CREATE INDEX IF NOT EXISTS "organization_audit_events_cafeId_idx" ON "organization_audit_events"("cafeId");
CREATE INDEX IF NOT EXISTS "organization_audit_events_action_idx" ON "organization_audit_events"("action");

-- Additive Columns on Existing Tables
ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "branchCode" VARCHAR(40);
ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "isFlagship" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "cafes" ADD COLUMN IF NOT EXISTS "branchStatusNotes" TEXT;
CREATE INDEX IF NOT EXISTS "cafes_organizationId_idx" ON "cafes"("organizationId");

ALTER TABLE "cafe_products" ADD COLUMN IF NOT EXISTS "orgCatalogProductId" TEXT;
CREATE INDEX IF NOT EXISTS "cafe_products_orgCatalogProductId_idx" ON "cafe_products"("orgCatalogProductId");

ALTER TABLE "promotional_campaigns" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
CREATE INDEX IF NOT EXISTS "promotional_campaigns_organizationId_idx" ON "promotional_campaigns"("organizationId");

ALTER TABLE "promotional_coupons" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
CREATE INDEX IF NOT EXISTS "promotional_coupons_organizationId_idx" ON "promotional_coupons"("organizationId");

ALTER TABLE "advertising_campaigns" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "advertising_campaigns" ADD COLUMN IF NOT EXISTS "isOrganizationCampaign" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "advertising_campaigns_organizationId_idx" ON "advertising_campaigns"("organizationId");

ALTER TABLE "cafe_loyalty_programs" ADD COLUMN IF NOT EXISTS "organizationId" TEXT;
ALTER TABLE "cafe_loyalty_programs" ADD COLUMN IF NOT EXISTS "scope" "LoyaltyProgramScope" NOT NULL DEFAULT 'CAFE';
CREATE INDEX IF NOT EXISTS "cafe_loyalty_programs_organizationId_idx" ON "cafe_loyalty_programs"("organizationId");

ALTER TABLE "cafe_loyalty_transactions" ADD COLUMN IF NOT EXISTS "branchCafeId" TEXT;
CREATE INDEX IF NOT EXISTS "cafe_loyalty_transactions_branchCafeId_idx" ON "cafe_loyalty_transactions"("branchCafeId");

ALTER TABLE "cafe_reward_redemptions" ADD COLUMN IF NOT EXISTS "branchCafeId" TEXT;
CREATE INDEX IF NOT EXISTS "cafe_reward_redemptions_branchCafeId_idx" ON "cafe_reward_redemptions"("branchCafeId");

ALTER TABLE "cafe_visit_check_ins" ADD COLUMN IF NOT EXISTS "branchCafeId" TEXT;
CREATE INDEX IF NOT EXISTS "cafe_visit_check_ins_branchCafeId_idx" ON "cafe_visit_check_ins"("branchCafeId");

-- Foreign Keys (idempotent guards)
DO $$ BEGIN
  ALTER TABLE "business_organizations" ADD CONSTRAINT "business_organizations_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "business_organizations" ADD CONSTRAINT "business_organizations_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "business_organizations" ADD CONSTRAINT "business_organizations_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "business_organizations" ADD CONSTRAINT "business_organizations_suspendedById_fkey" FOREIGN KEY ("suspendedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_policies" ADD CONSTRAINT "organization_policies_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_policies" ADD CONSTRAINT "organization_policies_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_member_branch_access" ADD CONSTRAINT "organization_member_branch_access_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "organization_members"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_member_branch_access" ADD CONSTRAINT "organization_member_branch_access_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_invitations" ADD CONSTRAINT "organization_invitations_acceptedById_fkey" FOREIGN KEY ("acceptedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_catalog_products" ADD CONSTRAINT "organization_catalog_products_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_catalog_products" ADD CONSTRAINT "organization_catalog_products_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_product_configurations" ADD CONSTRAINT "branch_product_configurations_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_product_configurations" ADD CONSTRAINT "branch_product_configurations_catalogProductId_fkey" FOREIGN KEY ("catalogProductId") REFERENCES "organization_catalog_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_product_configurations" ADD CONSTRAINT "branch_product_configurations_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "branch_product_configurations" ADD CONSTRAINT "branch_product_configurations_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_sourceCafeId_fkey" FOREIGN KEY ("sourceCafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_destinationCafeId_fkey" FOREIGN KEY ("destinationCafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_dispatchedById_fkey" FOREIGN KEY ("dispatchedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_receivedById_fkey" FOREIGN KEY ("receivedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_rejectedById_fkey" FOREIGN KEY ("rejectedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfers" ADD CONSTRAINT "inventory_transfers_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfer_items" ADD CONSTRAINT "inventory_transfer_items_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "inventory_transfers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfer_items" ADD CONSTRAINT "inventory_transfer_items_sourceProductId_fkey" FOREIGN KEY ("sourceProductId") REFERENCES "cafe_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "inventory_transfer_items" ADD CONSTRAINT "inventory_transfer_items_destinationProductId_fkey" FOREIGN KEY ("destinationProductId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "promotional_campaign_branches" ADD CONSTRAINT "promotional_campaign_branches_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "promotional_campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "promotional_campaign_branches" ADD CONSTRAINT "promotional_campaign_branches_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "loyalty_program_branches" ADD CONSTRAINT "loyalty_program_branches_programId_fkey" FOREIGN KEY ("programId") REFERENCES "cafe_loyalty_programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "loyalty_program_branches" ADD CONSTRAINT "loyalty_program_branches_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_audit_events" ADD CONSTRAINT "organization_audit_events_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_audit_events" ADD CONSTRAINT "organization_audit_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "organization_audit_events" ADD CONSTRAINT "organization_audit_events_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafes" ADD CONSTRAINT "cafes_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_products" ADD CONSTRAINT "cafe_products_orgCatalogProductId_fkey" FOREIGN KEY ("orgCatalogProductId") REFERENCES "organization_catalog_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "promotional_campaigns" ADD CONSTRAINT "promotional_campaigns_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "promotional_coupons" ADD CONSTRAINT "promotional_coupons_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "advertising_campaigns" ADD CONSTRAINT "advertising_campaigns_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_loyalty_programs" ADD CONSTRAINT "cafe_loyalty_programs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_loyalty_transactions" ADD CONSTRAINT "cafe_loyalty_transactions_branchCafeId_fkey" FOREIGN KEY ("branchCafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_reward_redemptions" ADD CONSTRAINT "cafe_reward_redemptions_branchCafeId_fkey" FOREIGN KEY ("branchCafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_visit_check_ins" ADD CONSTRAINT "cafe_visit_check_ins_branchCafeId_fkey" FOREIGN KEY ("branchCafeId") REFERENCES "cafes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
