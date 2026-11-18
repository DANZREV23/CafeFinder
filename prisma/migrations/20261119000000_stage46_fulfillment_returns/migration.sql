-- Stage 46: Advanced Order Fulfillment, Delivery Tracking & Customer Returns

-- 1. Create Stage 46 Enums
DO $$ BEGIN
  CREATE TYPE "FulfillmentStatus" AS ENUM (
    'UNFULFILLED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'READY_FOR_DISPATCH',
    'OUT_FOR_DELIVERY',
    'SHIPPED',
    'DELIVERED',
    'PICKED_UP',
    'FULFILLMENT_FAILED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryTrackingEventType" AS ENUM (
    'ORDER_PREPARING',
    'READY_FOR_DISPATCH',
    'DRIVER_ASSIGNED',
    'PICKED_UP_BY_DRIVER',
    'OUT_FOR_DELIVERY',
    'DELIVERY_ATTEMPTED',
    'DELIVERED',
    'DELIVERY_FAILED',
    'RETURNED_TO_CAFE',
    'PICKUP_SCHEDULED',
    'READY_FOR_PICKUP',
    'PICKED_UP',
    'CARRIER_SHIPPED',
    'FULFILLMENT_CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnStatus" AS ENUM (
    'REQUESTED',
    'UNDER_REVIEW',
    'APPROVED',
    'REJECTED',
    'RETURN_INSTRUCTIONS_SENT',
    'ITEM_IN_TRANSIT',
    'ITEM_RECEIVED',
    'INSPECTION_REQUIRED',
    'ACCEPTED',
    'REFUND_PENDING',
    'REFUNDED',
    'COMPLETED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnReason" AS ENUM (
    'DAMAGED_ITEM',
    'DEFECTIVE_PRODUCT',
    'WRONG_ITEM',
    'MISSING_ITEM',
    'INCORRECT_DESCRIPTION',
    'QUALITY_ISSUE',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnInspectionOutcome" AS ENUM (
    'PENDING',
    'RESTOCKABLE',
    'NON_RESTOCKABLE'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "RefundStatus" AS ENUM (
    'REQUESTED',
    'PENDING_PROVIDER',
    'CONFIRMED',
    'MANUAL_VERIFIED',
    'FAILED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "RefundType" AS ENUM (
    'FULL',
    'PARTIAL',
    'ITEM_LEVEL',
    'DELIVERY_FEE_ONLY'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "WebhookProcessingStatus" AS ENUM (
    'RECEIVED',
    'PROCESSED',
    'IGNORED',
    'FAILED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- 2. Extend Existing Tables
ALTER TABLE "cafe_inventory_transactions" ADD COLUMN IF NOT EXISTS "idempotencyKey" VARCHAR(128);
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_inventory_transactions_idempotencyKey_key" ON "cafe_inventory_transactions"("idempotencyKey");

ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "pickupSchedulingEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "pickupPrepMinutes" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "pickupSlotDurationMinutes" INTEGER NOT NULL DEFAULT 30;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "maxPickupsPerSlot" INTEGER;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "pickupAdvanceDays" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "pickupTimezone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Manila';
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryRadiusKm" DECIMAL(8,2);
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "freeDeliveryThreshold" DECIMAL(12,2);
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryEstimatedMinutes" INTEGER;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryInstructions" TEXT;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryScheduleJson" JSONB;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryProviderType" VARCHAR(40) NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "deliveryWebhookSecret" VARCHAR(255);
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "returnsEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "returnWindowDays" INTEGER NOT NULL DEFAULT 7;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "returnPolicyText" TEXT;
ALTER TABLE "cafe_store_settings" ADD COLUMN IF NOT EXISTS "allowDeliveryFeeRefund" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "fulfillmentStatus" "FulfillmentStatus" NOT NULL DEFAULT 'UNFULFILLED';
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryFee" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "totalRefundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupSlotStart" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupSlotEnd" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupTimezone" VARCHAR(64);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupInstructionsNote" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupCodeHash" VARCHAR(128);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupCodeHint" VARCHAR(16);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "encryptedPickupCode" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupVerifiedAt" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupVerifiedByUserId" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupVerifyAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupVerifyLockedUntil" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "pickupAbandonedAt" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryZoneId" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryZoneName" VARCHAR(120);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryAddressSnapshot" JSONB;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryLat" DECIMAL(10,7);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryLng" DECIMAL(10,7);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "estimatedDeliveryAt" TIMESTAMP(3);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryInstructions" TEXT;
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryProvider" VARCHAR(50);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "deliveryProviderRef" VARCHAR(120);
ALTER TABLE "cafe_orders" ADD COLUMN IF NOT EXISTS "fulfillmentOverdueFlaggedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "cafe_orders_fulfillmentStatus_idx" ON "cafe_orders"("fulfillmentStatus");
CREATE INDEX IF NOT EXISTS "cafe_orders_pickupSlotStart_idx" ON "cafe_orders"("pickupSlotStart");

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_pickupVerifiedByUserId_fkey" FOREIGN KEY ("pickupVerifiedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

ALTER TABLE "cafe_order_items" ADD COLUMN IF NOT EXISTS "returnedQuantity" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "cafe_order_items" ADD COLUMN IF NOT EXISTS "refundedQuantity" INTEGER NOT NULL DEFAULT 0;

-- 3. Create New Stage 46 Tables
CREATE TABLE IF NOT EXISTS "cafe_delivery_zones" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "cities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "barangays" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "postalCodes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "freeDeliveryThreshold" DECIMAL(12,2),
  "minOrderAmount" DECIMAL(12,2),
  "maxRadiusKm" DECIMAL(8,2),
  "estimatedMinutes" INTEGER,
  "scheduleJson" JSONB,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_delivery_zones_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_delivery_zones_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cafe_delivery_zones_cafeId_idx" ON "cafe_delivery_zones"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_delivery_zones_active_idx" ON "cafe_delivery_zones"("active");

CREATE TABLE IF NOT EXISTS "cafe_pickup_windows" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "dayOfWeek" INTEGER NOT NULL,
  "startTime" VARCHAR(10) NOT NULL,
  "endTime" VARCHAR(10) NOT NULL,
  "maxOrders" INTEGER,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_pickup_windows_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_pickup_windows_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cafe_pickup_windows_cafeId_idx" ON "cafe_pickup_windows"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_pickup_windows_dayOfWeek_idx" ON "cafe_pickup_windows"("dayOfWeek");
CREATE INDEX IF NOT EXISTS "cafe_pickup_windows_active_idx" ON "cafe_pickup_windows"("active");

CREATE TABLE IF NOT EXISTS "cafe_order_tracking_events" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "eventType" "DeliveryTrackingEventType" NOT NULL,
  "description" TEXT NOT NULL,
  "location" VARCHAR(200),
  "internalNotes" TEXT,
  "actorUserId" TEXT,
  "actorName" VARCHAR(120),
  "isPublic" BOOLEAN NOT NULL DEFAULT true,
  "externalEventId" VARCHAR(128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_order_tracking_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_order_tracking_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_tracking_events_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cafe_order_tracking_events_orderId_idx" ON "cafe_order_tracking_events"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_order_tracking_events_eventType_idx" ON "cafe_order_tracking_events"("eventType");
CREATE INDEX IF NOT EXISTS "cafe_order_tracking_events_createdAt_idx" ON "cafe_order_tracking_events"("createdAt");

CREATE TABLE IF NOT EXISTS "cafe_return_requests" (
  "id" TEXT NOT NULL,
  "returnNumber" VARCHAR(32) NOT NULL,
  "orderId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "status" "ReturnStatus" NOT NULL DEFAULT 'REQUESTED',
  "reason" "ReturnReason" NOT NULL,
  "description" TEXT NOT NULL,
  "photoUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "returnInstructions" TEXT,
  "customerTrackingInfo" VARCHAR(200),
  "adminDisputeNotes" TEXT,
  "internalNotes" TEXT,
  "reviewedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "receivedByUserId" TEXT,
  "receivedAt" TIMESTAMP(3),
  "inspectedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "idempotencyKey" VARCHAR(128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_return_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_return_requests_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_requests_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_requests_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_requests_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_requests_receivedByUserId_fkey" FOREIGN KEY ("receivedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_return_requests_returnNumber_key" ON "cafe_return_requests"("returnNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_return_requests_idempotencyKey_key" ON "cafe_return_requests"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_orderId_idx" ON "cafe_return_requests"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_cafeId_idx" ON "cafe_return_requests"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_userId_idx" ON "cafe_return_requests"("userId");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_status_idx" ON "cafe_return_requests"("status");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_reason_idx" ON "cafe_return_requests"("reason");
CREATE INDEX IF NOT EXISTS "cafe_return_requests_createdAt_idx" ON "cafe_return_requests"("createdAt");

CREATE TABLE IF NOT EXISTS "cafe_return_items" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "unitPriceSnapshot" DECIMAL(12,2) NOT NULL,
  "inspectionOutcome" "ReturnInspectionOutcome" NOT NULL DEFAULT 'PENDING',
  "inspectedQuantity" INTEGER NOT NULL DEFAULT 0,
  "conditionNotes" TEXT,
  "nonRestockableReason" TEXT,
  "restockedAt" TIMESTAMP(3),
  "restockIdempotencyKey" VARCHAR(128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_return_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_return_items_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "cafe_return_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_items_orderItemId_fkey" FOREIGN KEY ("orderItemId") REFERENCES "cafe_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_return_items_restockIdempotencyKey_key" ON "cafe_return_items"("restockIdempotencyKey");
CREATE INDEX IF NOT EXISTS "cafe_return_items_returnRequestId_idx" ON "cafe_return_items"("returnRequestId");
CREATE INDEX IF NOT EXISTS "cafe_return_items_orderItemId_idx" ON "cafe_return_items"("orderItemId");

CREATE TABLE IF NOT EXISTS "cafe_return_status_history" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "fromStatus" "ReturnStatus",
  "toStatus" "ReturnStatus" NOT NULL,
  "notes" TEXT,
  "internalOnly" BOOLEAN NOT NULL DEFAULT false,
  "changedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_return_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_return_status_history_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "cafe_return_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_return_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cafe_return_status_history_returnRequestId_idx" ON "cafe_return_status_history"("returnRequestId");
CREATE INDEX IF NOT EXISTS "cafe_return_status_history_createdAt_idx" ON "cafe_return_status_history"("createdAt");

CREATE TABLE IF NOT EXISTS "cafe_order_refunds" (
  "id" TEXT NOT NULL,
  "refundNumber" VARCHAR(32) NOT NULL,
  "orderId" TEXT NOT NULL,
  "orderPaymentId" TEXT,
  "returnRequestId" TEXT,
  "cafeId" TEXT NOT NULL,
  "refundType" "RefundType" NOT NULL DEFAULT 'PARTIAL',
  "status" "RefundStatus" NOT NULL DEFAULT 'REQUESTED',
  "amount" DECIMAL(12,2) NOT NULL,
  "deliveryFeeRefunded" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "reason" TEXT NOT NULL,
  "paymentMethod" "OrderPaymentMethod" NOT NULL,
  "externalRefundRef" VARCHAR(120),
  "providerPayload" JSONB,
  "idempotencyKey" VARCHAR(128),
  "requestedByUserId" TEXT,
  "approvedByUserId" TEXT,
  "processedByUserId" TEXT,
  "failureReason" TEXT,
  "processedAt" TIMESTAMP(3),
  "confirmedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_order_refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_order_refunds_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_orderPaymentId_fkey" FOREIGN KEY ("orderPaymentId") REFERENCES "cafe_order_payments"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_returnRequestId_fkey" FOREIGN KEY ("returnRequestId") REFERENCES "cafe_return_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refunds_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_order_refunds_refundNumber_key" ON "cafe_order_refunds"("refundNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_order_refunds_idempotencyKey_key" ON "cafe_order_refunds"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "cafe_order_refunds_orderId_idx" ON "cafe_order_refunds"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_order_refunds_cafeId_idx" ON "cafe_order_refunds"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_order_refunds_returnRequestId_idx" ON "cafe_order_refunds"("returnRequestId");
CREATE INDEX IF NOT EXISTS "cafe_order_refunds_status_idx" ON "cafe_order_refunds"("status");
CREATE INDEX IF NOT EXISTS "cafe_order_refunds_createdAt_idx" ON "cafe_order_refunds"("createdAt");

CREATE TABLE IF NOT EXISTS "cafe_order_refund_history" (
  "id" TEXT NOT NULL,
  "refundId" TEXT NOT NULL,
  "fromStatus" "RefundStatus",
  "toStatus" "RefundStatus" NOT NULL,
  "notes" TEXT,
  "changedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_order_refund_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cafe_order_refund_history_refundId_fkey" FOREIGN KEY ("refundId") REFERENCES "cafe_order_refunds"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "cafe_order_refund_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "cafe_order_refund_history_refundId_idx" ON "cafe_order_refund_history"("refundId");
CREATE INDEX IF NOT EXISTS "cafe_order_refund_history_createdAt_idx" ON "cafe_order_refund_history"("createdAt");

CREATE TABLE IF NOT EXISTS "delivery_provider_webhook_events" (
  "id" TEXT NOT NULL,
  "provider" VARCHAR(50) NOT NULL,
  "externalEventId" VARCHAR(128) NOT NULL,
  "eventType" VARCHAR(100) NOT NULL,
  "payloadHash" VARCHAR(128) NOT NULL,
  "status" "WebhookProcessingStatus" NOT NULL DEFAULT 'RECEIVED',
  "errorMessage" TEXT,
  "orderId" TEXT,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_provider_webhook_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "delivery_provider_webhook_events_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "delivery_provider_webhook_events_provider_externalEventId_key" ON "delivery_provider_webhook_events"("provider", "externalEventId");
CREATE INDEX IF NOT EXISTS "delivery_provider_webhook_events_provider_idx" ON "delivery_provider_webhook_events"("provider");
CREATE INDEX IF NOT EXISTS "delivery_provider_webhook_events_orderId_idx" ON "delivery_provider_webhook_events"("orderId");
CREATE INDEX IF NOT EXISTS "delivery_provider_webhook_events_status_idx" ON "delivery_provider_webhook_events"("status");

CREATE TABLE IF NOT EXISTS "notification_deduplications" (
  "id" TEXT NOT NULL,
  "idempotencyKey" VARCHAR(191) NOT NULL,
  "channel" VARCHAR(40) NOT NULL,
  "recipient" VARCHAR(191) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notification_deduplications_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "notification_deduplications_idempotencyKey_key" ON "notification_deduplications"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "notification_deduplications_createdAt_idx" ON "notification_deduplications"("createdAt");
