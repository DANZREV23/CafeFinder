-- Stage 44: Cafe Gift Cards, Digital Vouchers & Monetary Ledger

-- CreateEnum GiftCardProductStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardProductStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardStatus" AS ENUM ('PENDING_PAYMENT', 'PENDING_ISSUANCE', 'ACTIVE', 'PARTIALLY_REDEEMED', 'FULLY_REDEEMED', 'EXPIRED', 'CANCELLED', 'REFUNDED', 'SUSPENDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardTransactionType
DO $$ BEGIN
  CREATE TYPE "GiftCardTransactionType" AS ENUM ('ISSUANCE', 'REDEMPTION', 'REFUND', 'ADJUSTMENT', 'REVERSAL', 'EXPIRATION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardPaymentStatus
DO $$ BEGIN
  CREATE TYPE "GiftCardPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum GiftCardPaymentMethod
DO $$ BEGIN
  CREATE TYPE "GiftCardPaymentMethod" AS ENUM ('MANUAL_OVER_THE_COUNTER', 'BANK_TRANSFER_VERIFIED', 'GCASH_QR_MANUAL', 'PROVIDER_CHECKOUT');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- AlterEnum CafeAnalyticsEventType
DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'GIFT_CARD_PURCHASED';
EXCEPTION WHEN others THEN null; END $$;

DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'GIFT_CARD_REDEEMED';
EXCEPTION WHEN others THEN null; END $$;

-- CreateTable cafe_gift_card_products
CREATE TABLE IF NOT EXISTS "cafe_gift_card_products" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "description" TEXT,
  "imageUrl" TEXT,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "isCustomAmount" BOOLEAN NOT NULL DEFAULT false,
  "fixedAmount" DECIMAL(12, 2),
  "minimumAmount" DECIMAL(12, 2),
  "maximumAmount" DECIMAL(12, 2),
  "status" "GiftCardProductStatus" NOT NULL DEFAULT 'DRAFT',
  "termsAndConditions" TEXT,
  "validityDays" INTEGER,
  "startsAt" TIMESTAMP(3),
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_cards
CREATE TABLE IF NOT EXISTS "cafe_gift_cards" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "purchaserUserId" TEXT,
  "recipientUserId" TEXT,
  "recipientName" VARCHAR(100) NOT NULL,
  "recipientEmail" VARCHAR(191) NOT NULL,
  "senderName" VARCHAR(100) NOT NULL,
  "personalMessage" TEXT,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "originalAmount" DECIMAL(12, 2) NOT NULL,
  "currentBalance" DECIMAL(12, 2) NOT NULL,
  "status" "GiftCardStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "codeHash" VARCHAR(128) NOT NULL,
  "codeHint" VARCHAR(16) NOT NULL,
  "encryptedCode" TEXT,
  "claimTokenHash" VARCHAR(128),
  "deliveryMethod" VARCHAR(20) NOT NULL DEFAULT 'EMAIL',
  "deliveryStatus" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "deliveredAt" TIMESTAMP(3),
  "issuedAt" TIMESTAMP(3),
  "activatedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "cancelReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_card_transactions
CREATE TABLE IF NOT EXISTS "cafe_gift_card_transactions" (
  "id" TEXT NOT NULL,
  "giftCardId" TEXT NOT NULL,
  "type" "GiftCardTransactionType" NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "balanceAfter" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "referenceType" VARCHAR(50),
  "referenceId" VARCHAR(100),
  "idempotencyKey" VARCHAR(128),
  "description" VARCHAR(255),
  "notes" TEXT,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_gift_card_payments
CREATE TABLE IF NOT EXISTS "cafe_gift_card_payments" (
  "id" TEXT NOT NULL,
  "giftCardId" TEXT NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "paymentMethod" "GiftCardPaymentMethod" NOT NULL DEFAULT 'MANUAL_OVER_THE_COUNTER',
  "status" "GiftCardPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "providerReference" VARCHAR(100),
  "paymentProofUrl" TEXT,
  "idempotencyKey" VARCHAR(128),
  "customerNotes" TEXT,
  "confirmedByUserId" TEXT,
  "confirmedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "refundedAmount" DECIMAL(12, 2),
  "refundReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_gift_card_payments_pkey" PRIMARY KEY ("id")
);

-- Unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_cards_codeHash_key" ON "cafe_gift_cards"("codeHash");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_cards_claimTokenHash_key" ON "cafe_gift_cards"("claimTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_card_transactions_idempotencyKey_key" ON "cafe_gift_card_transactions"("idempotencyKey");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_gift_card_payments_idempotencyKey_key" ON "cafe_gift_card_payments"("idempotencyKey");

-- Indexes for performance & query optimization
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_cafeId_idx" ON "cafe_gift_card_products"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_status_idx" ON "cafe_gift_card_products"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_products_startsAt_endsAt_idx" ON "cafe_gift_card_products"("startsAt", "endsAt");

CREATE INDEX IF NOT EXISTS "cafe_gift_cards_cafeId_idx" ON "cafe_gift_cards"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_purchaserUserId_idx" ON "cafe_gift_cards"("purchaserUserId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_recipientUserId_idx" ON "cafe_gift_cards"("recipientUserId");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_recipientEmail_idx" ON "cafe_gift_cards"("recipientEmail");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_status_idx" ON "cafe_gift_cards"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_expiresAt_idx" ON "cafe_gift_cards"("expiresAt");
CREATE INDEX IF NOT EXISTS "cafe_gift_cards_codeHint_idx" ON "cafe_gift_cards"("codeHint");

CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_giftCardId_idx" ON "cafe_gift_card_transactions"("giftCardId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_type_idx" ON "cafe_gift_card_transactions"("type");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_createdAt_idx" ON "cafe_gift_card_transactions"("createdAt");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_transactions_ref_idx" ON "cafe_gift_card_transactions"("referenceType", "referenceId");

CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_giftCardId_idx" ON "cafe_gift_card_payments"("giftCardId");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_status_idx" ON "cafe_gift_card_payments"("status");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_method_idx" ON "cafe_gift_card_payments"("paymentMethod");
CREATE INDEX IF NOT EXISTS "cafe_gift_card_payments_providerRef_idx" ON "cafe_gift_card_payments"("providerReference");

-- Foreign key constraints
DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_products" ADD CONSTRAINT "cafe_gift_card_products_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "cafe_gift_card_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_purchaserUserId_fkey"
    FOREIGN KEY ("purchaserUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_cards" ADD CONSTRAINT "cafe_gift_cards_recipientUserId_fkey"
    FOREIGN KEY ("recipientUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_transactions" ADD CONSTRAINT "cafe_gift_card_transactions_giftCardId_fkey"
    FOREIGN KEY ("giftCardId") REFERENCES "cafe_gift_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_transactions" ADD CONSTRAINT "cafe_gift_card_transactions_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_payments" ADD CONSTRAINT "cafe_gift_card_payments_giftCardId_fkey"
    FOREIGN KEY ("giftCardId") REFERENCES "cafe_gift_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_gift_card_payments" ADD CONSTRAINT "cafe_gift_card_payments_confirmedByUserId_fkey"
    FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
