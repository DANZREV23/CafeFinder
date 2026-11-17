-- Cafe Sandbox Payment Configurations & Test Transactions

CREATE TABLE IF NOT EXISTS "cafe_sandbox_payment_configs" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "method" VARCHAR(40) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "providerName" VARCHAR(120) NOT NULL,
  "merchantId" VARCHAR(120) NOT NULL,
  "publicKey" VARCHAR(255) NOT NULL,
  "secretKey" VARCHAR(255) NOT NULL,
  "accountLabel" VARCHAR(150) NOT NULL,
  "accountNumber" VARCHAR(150) NOT NULL,
  "webhookSecret" VARCHAR(255),
  "callbackUrl" TEXT,
  "instructions" TEXT,
  "autoApproveTestPayments" BOOLEAN NOT NULL DEFAULT false,
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_sandbox_payment_configs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "cafe_sandbox_payments" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "configId" TEXT,
  "method" VARCHAR(40) NOT NULL,
  "referenceCode" VARCHAR(64) NOT NULL,
  "checkoutToken" VARCHAR(120) NOT NULL,
  "qrOrAuthPayload" TEXT,
  "amount" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING',
  "customerName" VARCHAR(120),
  "customerEmail" VARCHAR(191),
  "description" TEXT,
  "failureReason" TEXT,
  "simulatedByUserId" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_sandbox_payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_cafeId_method_key" ON "cafe_sandbox_payment_configs"("cafeId", "method");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_cafeId_idx" ON "cafe_sandbox_payment_configs"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payment_configs_method_idx" ON "cafe_sandbox_payment_configs"("method");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_sandbox_payments_referenceCode_key" ON "cafe_sandbox_payments"("referenceCode");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_cafeId_idx" ON "cafe_sandbox_payments"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_configId_idx" ON "cafe_sandbox_payments"("configId");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_method_idx" ON "cafe_sandbox_payments"("method");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_status_idx" ON "cafe_sandbox_payments"("status");
CREATE INDEX IF NOT EXISTS "cafe_sandbox_payments_createdAt_idx" ON "cafe_sandbox_payments"("createdAt");

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payment_configs" ADD CONSTRAINT "cafe_sandbox_payment_configs_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payments" ADD CONSTRAINT "cafe_sandbox_payments_cafeId_fkey"
    FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_sandbox_payments" ADD CONSTRAINT "cafe_sandbox_payments_configId_fkey"
    FOREIGN KEY ("configId") REFERENCES "cafe_sandbox_payment_configs"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
