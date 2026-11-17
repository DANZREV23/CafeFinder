-- Stage 45: Cafe Merchandise, Online Store & Product Ordering

-- CreateEnum ProductStatus
DO $$ BEGIN
  CREATE TYPE "ProductStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'ARCHIVED', 'OUT_OF_STOCK');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum InventoryTransactionType
DO $$ BEGIN
  CREATE TYPE "InventoryTransactionType" AS ENUM ('STOCK_RECEIVED', 'ORDER_RESERVED', 'ORDER_RELEASED', 'ORDER_FULFILLED', 'MANUAL_ADJUSTMENT', 'RETURNED', 'DAMAGED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum CafeOrderStatus
DO $$ BEGIN
  CREATE TYPE "CafeOrderStatus" AS ENUM ('PENDING_PAYMENT', 'PAYMENT_CONFIRMED', 'PROCESSING', 'READY_FOR_PICKUP', 'READY_TO_SHIP', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrderPaymentStatus
DO $$ BEGIN
  CREATE TYPE "OrderPaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum OrderPaymentMethod
DO $$ BEGIN
  CREATE TYPE "OrderPaymentMethod" AS ENUM ('GCASH_QR_MANUAL', 'BANK_TRANSFER_VERIFIED', 'MANUAL_OVER_THE_COUNTER', 'GIFT_CARD', 'PROVIDER_CHECKOUT');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- CreateEnum FulfillmentMethod
DO $$ BEGIN
  CREATE TYPE "FulfillmentMethod" AS ENUM ('CAFE_PICKUP', 'LOCAL_DELIVERY', 'SHIPPING');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- AlterEnum CafeAnalyticsEventType
DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'PRODUCT_VIEW';
EXCEPTION WHEN others THEN null; END $$;

DO $$ BEGIN
  ALTER TYPE "CafeAnalyticsEventType" ADD VALUE IF NOT EXISTS 'PRODUCT_ORDERED';
EXCEPTION WHEN others THEN null; END $$;

-- CreateTable cafe_product_categories
CREATE TABLE IF NOT EXISTS "cafe_product_categories" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT,
  "name" VARCHAR(100) NOT NULL,
  "slug" VARCHAR(100) NOT NULL,
  "description" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_products
CREATE TABLE IF NOT EXISTS "cafe_products" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "categoryId" TEXT,
  "name" VARCHAR(150) NOT NULL,
  "slug" VARCHAR(180) NOT NULL,
  "shortDescription" TEXT,
  "description" TEXT,
  "sku" VARCHAR(60),
  "price" DECIMAL(12, 2) NOT NULL,
  "compareAtPrice" DECIMAL(12, 2),
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "status" "ProductStatus" NOT NULL DEFAULT 'DRAFT',
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "weightGrams" INTEGER,
  "dimensions" VARCHAR(80),
  "requiresShipping" BOOLEAN NOT NULL DEFAULT true,
  "availableForPickup" BOOLEAN NOT NULL DEFAULT true,
  "trackInventory" BOOLEAN NOT NULL DEFAULT true,
  "stockQuantity" INTEGER NOT NULL DEFAULT 0,
  "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
  "lowStockThreshold" INTEGER NOT NULL DEFAULT 5,
  "coverImageUrl" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_product_variants
CREATE TABLE IF NOT EXISTS "cafe_product_variants" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "sku" VARCHAR(60),
  "price" DECIMAL(12, 2) NOT NULL,
  "compareAtPrice" DECIMAL(12, 2),
  "stockQuantity" INTEGER NOT NULL DEFAULT 0,
  "reservedQuantity" INTEGER NOT NULL DEFAULT 0,
  "attributes" JSONB,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_product_variants_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_product_images
CREATE TABLE IF NOT EXISTS "cafe_product_images" (
  "id" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "altText" VARCHAR(150),
  "isCover" BOOLEAN NOT NULL DEFAULT false,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_inventory_transactions
CREATE TABLE IF NOT EXISTS "cafe_inventory_transactions" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT,
  "type" "InventoryTransactionType" NOT NULL,
  "quantity" INTEGER NOT NULL,
  "quantityBefore" INTEGER NOT NULL,
  "quantityAfter" INTEGER NOT NULL,
  "referenceType" VARCHAR(50),
  "referenceId" VARCHAR(100),
  "reason" TEXT,
  "createdByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_inventory_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_store_settings
CREATE TABLE IF NOT EXISTS "cafe_store_settings" (
  "id" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "storeEnabled" BOOLEAN NOT NULL DEFAULT true,
  "allowPickup" BOOLEAN NOT NULL DEFAULT true,
  "pickupInstructions" TEXT,
  "pickupEstimatedTime" VARCHAR(100),
  "allowShipping" BOOLEAN NOT NULL DEFAULT false,
  "shippingFee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "freeShippingThreshold" DECIMAL(12, 2),
  "shippingEstimatedDays" VARCHAR(100),
  "allowLocalDelivery" BOOLEAN NOT NULL DEFAULT false,
  "localDeliveryFee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "localDeliveryCoverage" TEXT,
  "paymentInstructionsGcash" TEXT,
  "paymentInstructionsBank" TEXT,
  "gcashNumber" VARCHAR(50),
  "bankAccountDetails" TEXT,
  "minimumOrderAmount" DECIMAL(12, 2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_store_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_carts
CREATE TABLE IF NOT EXISTS "cafe_carts" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "sessionKey" VARCHAR(100),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_carts_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_cart_items
CREATE TABLE IF NOT EXISTS "cafe_cart_items" (
  "id" TEXT NOT NULL,
  "cartId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_orders
CREATE TABLE IF NOT EXISTS "cafe_orders" (
  "id" TEXT NOT NULL,
  "orderNumber" VARCHAR(32) NOT NULL,
  "cafeId" TEXT NOT NULL,
  "userId" TEXT,
  "status" "CafeOrderStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "paymentStatus" "OrderPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "paymentMethod" "OrderPaymentMethod" NOT NULL DEFAULT 'GCASH_QR_MANUAL',
  "fulfillmentMethod" "FulfillmentMethod" NOT NULL DEFAULT 'CAFE_PICKUP',
  "subtotal" DECIMAL(12, 2) NOT NULL,
  "shippingFee" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "discountAmount" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  "totalAmount" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "customerName" VARCHAR(100) NOT NULL,
  "customerEmail" VARCHAR(191) NOT NULL,
  "customerPhone" VARCHAR(50),
  "shippingAddress" TEXT,
  "shippingCity" VARCHAR(100),
  "shippingPostalCode" VARCHAR(20),
  "pickupPreference" VARCHAR(100),
  "trackingNumber" VARCHAR(100),
  "carrierName" VARCHAR(100),
  "customerNote" TEXT,
  "ownerNotes" TEXT,
  "cancelReason" TEXT,
  "idempotencyKey" VARCHAR(128),
  "paidAt" TIMESTAMP(3),
  "processedAt" TIMESTAMP(3),
  "readyAt" TIMESTAMP(3),
  "shippedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "processedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_order_items
CREATE TABLE IF NOT EXISTS "cafe_order_items" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT,
  "productName" VARCHAR(150) NOT NULL,
  "productSku" VARCHAR(60),
  "variantName" VARCHAR(100),
  "quantity" INTEGER NOT NULL,
  "unitPrice" DECIMAL(12, 2) NOT NULL,
  "lineTotal" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_order_status_history
CREATE TABLE IF NOT EXISTS "cafe_order_status_history" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "fromStatus" "CafeOrderStatus",
  "toStatus" "CafeOrderStatus" NOT NULL,
  "notes" TEXT,
  "changedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_order_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable cafe_order_payments
CREATE TABLE IF NOT EXISTS "cafe_order_payments" (
  "id" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "amount" DECIMAL(12, 2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "paymentMethod" "OrderPaymentMethod" NOT NULL DEFAULT 'GCASH_QR_MANUAL',
  "status" "OrderPaymentStatus" NOT NULL DEFAULT 'PENDING',
  "providerReference" VARCHAR(100),
  "paymentProofUrl" TEXT,
  "giftCardId" TEXT,
  "idempotencyKey" VARCHAR(128),
  "customerNotes" TEXT,
  "confirmedByUserId" TEXT,
  "confirmedAt" TIMESTAMP(3),
  "failureReason" TEXT,
  "refundedAmount" DECIMAL(12, 2),
  "refundReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cafe_order_payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_product_categories_cafeId_slug_key" ON "cafe_product_categories"("cafeId", "slug");
CREATE INDEX IF NOT EXISTS "cafe_product_categories_cafeId_idx" ON "cafe_product_categories"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_product_categories_active_idx" ON "cafe_product_categories"("active");
CREATE INDEX IF NOT EXISTS "cafe_product_categories_sortOrder_idx" ON "cafe_product_categories"("sortOrder");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_products_cafeId_slug_key" ON "cafe_products"("cafeId", "slug");
CREATE INDEX IF NOT EXISTS "cafe_products_cafeId_idx" ON "cafe_products"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_products_categoryId_idx" ON "cafe_products"("categoryId");
CREATE INDEX IF NOT EXISTS "cafe_products_status_idx" ON "cafe_products"("status");
CREATE INDEX IF NOT EXISTS "cafe_products_featured_idx" ON "cafe_products"("featured");
CREATE INDEX IF NOT EXISTS "cafe_products_price_idx" ON "cafe_products"("price");
CREATE INDEX IF NOT EXISTS "cafe_products_createdAt_idx" ON "cafe_products"("createdAt");

CREATE INDEX IF NOT EXISTS "cafe_product_variants_productId_idx" ON "cafe_product_variants"("productId");
CREATE INDEX IF NOT EXISTS "cafe_product_variants_active_idx" ON "cafe_product_variants"("active");

CREATE INDEX IF NOT EXISTS "cafe_product_images_productId_idx" ON "cafe_product_images"("productId");
CREATE INDEX IF NOT EXISTS "cafe_product_images_sortOrder_idx" ON "cafe_product_images"("sortOrder");

CREATE INDEX IF NOT EXISTS "cafe_inventory_transactions_cafeId_idx" ON "cafe_inventory_transactions"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_inventory_transactions_productId_idx" ON "cafe_inventory_transactions"("productId");
CREATE INDEX IF NOT EXISTS "cafe_inventory_transactions_variantId_idx" ON "cafe_inventory_transactions"("variantId");
CREATE INDEX IF NOT EXISTS "cafe_inventory_transactions_type_idx" ON "cafe_inventory_transactions"("type");
CREATE INDEX IF NOT EXISTS "cafe_inventory_transactions_createdAt_idx" ON "cafe_inventory_transactions"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_store_settings_cafeId_key" ON "cafe_store_settings"("cafeId");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_carts_userId_key" ON "cafe_carts"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_carts_sessionKey_key" ON "cafe_carts"("sessionKey");
CREATE INDEX IF NOT EXISTS "cafe_carts_userId_idx" ON "cafe_carts"("userId");
CREATE INDEX IF NOT EXISTS "cafe_carts_sessionKey_idx" ON "cafe_carts"("sessionKey");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_cart_items_cartId_productId_variantId_key" ON "cafe_cart_items"("cartId", "productId", "variantId");
CREATE INDEX IF NOT EXISTS "cafe_cart_items_cartId_idx" ON "cafe_cart_items"("cartId");
CREATE INDEX IF NOT EXISTS "cafe_cart_items_productId_idx" ON "cafe_cart_items"("productId");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_orders_orderNumber_key" ON "cafe_orders"("orderNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "cafe_orders_idempotencyKey_key" ON "cafe_orders"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "cafe_orders_cafeId_idx" ON "cafe_orders"("cafeId");
CREATE INDEX IF NOT EXISTS "cafe_orders_userId_idx" ON "cafe_orders"("userId");
CREATE INDEX IF NOT EXISTS "cafe_orders_status_idx" ON "cafe_orders"("status");
CREATE INDEX IF NOT EXISTS "cafe_orders_paymentStatus_idx" ON "cafe_orders"("paymentStatus");
CREATE INDEX IF NOT EXISTS "cafe_orders_fulfillmentMethod_idx" ON "cafe_orders"("fulfillmentMethod");
CREATE INDEX IF NOT EXISTS "cafe_orders_createdAt_idx" ON "cafe_orders"("createdAt");
CREATE INDEX IF NOT EXISTS "cafe_orders_orderNumber_idx" ON "cafe_orders"("orderNumber");

CREATE INDEX IF NOT EXISTS "cafe_order_items_orderId_idx" ON "cafe_order_items"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_order_items_productId_idx" ON "cafe_order_items"("productId");

CREATE INDEX IF NOT EXISTS "cafe_order_status_history_orderId_idx" ON "cafe_order_status_history"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_order_status_history_createdAt_idx" ON "cafe_order_status_history"("createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "cafe_order_payments_idempotencyKey_key" ON "cafe_order_payments"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "cafe_order_payments_orderId_idx" ON "cafe_order_payments"("orderId");
CREATE INDEX IF NOT EXISTS "cafe_order_payments_status_idx" ON "cafe_order_payments"("status");
CREATE INDEX IF NOT EXISTS "cafe_order_payments_paymentMethod_idx" ON "cafe_order_payments"("paymentMethod");
CREATE INDEX IF NOT EXISTS "cafe_order_payments_providerReference_idx" ON "cafe_order_payments"("providerReference");

-- Foreign key constraints
DO $$ BEGIN
  ALTER TABLE "cafe_product_categories" ADD CONSTRAINT "cafe_product_categories_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_products" ADD CONSTRAINT "cafe_products_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_products" ADD CONSTRAINT "cafe_products_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "cafe_product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_product_variants" ADD CONSTRAINT "cafe_product_variants_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_product_images" ADD CONSTRAINT "cafe_product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_inventory_transactions" ADD CONSTRAINT "cafe_inventory_transactions_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_inventory_transactions" ADD CONSTRAINT "cafe_inventory_transactions_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_inventory_transactions" ADD CONSTRAINT "cafe_inventory_transactions_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "cafe_product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_inventory_transactions" ADD CONSTRAINT "cafe_inventory_transactions_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_store_settings" ADD CONSTRAINT "cafe_store_settings_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_carts" ADD CONSTRAINT "cafe_carts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_cart_items" ADD CONSTRAINT "cafe_cart_items_cartId_fkey" FOREIGN KEY ("cartId") REFERENCES "cafe_carts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_cart_items" ADD CONSTRAINT "cafe_cart_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_cart_items" ADD CONSTRAINT "cafe_cart_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "cafe_product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_orders" ADD CONSTRAINT "cafe_orders_processedByUserId_fkey" FOREIGN KEY ("processedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_items" ADD CONSTRAINT "cafe_order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_items" ADD CONSTRAINT "cafe_order_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "cafe_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_items" ADD CONSTRAINT "cafe_order_items_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "cafe_product_variants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_status_history" ADD CONSTRAINT "cafe_order_status_history_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_status_history" ADD CONSTRAINT "cafe_order_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_payments" ADD CONSTRAINT "cafe_order_payments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "cafe_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "cafe_order_payments" ADD CONSTRAINT "cafe_order_payments_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
