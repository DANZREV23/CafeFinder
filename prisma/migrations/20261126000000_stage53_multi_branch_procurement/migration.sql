-- Stage 53: Multi-Branch Procurement, Supplier Management & Purchase Orders

-- 1. OrganizationPolicy Procurement Governance Settings
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "requirePurchaseRequestApproval" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "requirePurchaseOrderApproval" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "preventSelfApproveProcurement" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "allowBranchManagersApprovePo" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "branchManagerPoApprovalLimit" DECIMAL(14,2) NOT NULL DEFAULT 25000.00;
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "financeManagerPoApprovalLimit" DECIMAL(14,2);
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "operationsManagerPoApprovalLimit" DECIMAL(14,2);
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "procurementDefaultCurrency" VARCHAR(3) NOT NULL DEFAULT 'PHP';
ALTER TABLE "organization_policies" ADD COLUMN IF NOT EXISTS "autoFlagOverDelivery" BOOLEAN NOT NULL DEFAULT true;

-- 2. Stage 53 Enums (idempotent)
DO $$ BEGIN
  CREATE TYPE "SupplierStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseRequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'CANCELLED', 'CONVERTED_TO_PURCHASE_ORDER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CANCELLED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseOrderAllocationMode" AS ENUM ('SINGLE_BRANCH', 'MULTI_BRANCH');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PurchaseOrderApprovalDecision" AS ENUM ('APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "GoodsReceiptStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "SupplierCommunicationChannel" AS ENUM ('MANUAL_LOG', 'EMAIL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Suppliers
CREATE TABLE IF NOT EXISTS "suppliers" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierCode" VARCHAR(48) NOT NULL,
  "companyName" VARCHAR(180) NOT NULL,
  "normalizedCompanyName" VARCHAR(180) NOT NULL,
  "contactPerson" VARCHAR(120),
  "email" VARCHAR(160),
  "normalizedEmail" VARCHAR(160),
  "phone" VARCHAR(48),
  "normalizedPhone" VARCHAR(48),
  "website" TEXT,
  "address" VARCHAR(250),
  "city" VARCHAR(100),
  "region" VARCHAR(100),
  "country" VARCHAR(80) NOT NULL DEFAULT 'Philippines',
  "taxIdentificationNumber" VARCHAR(80),
  "paymentTerms" VARCHAR(80) NOT NULL DEFAULT 'NET_30',
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "notes" TEXT,
  "status" "SupplierStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdByUserId" TEXT,
  "archivedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "suppliers_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "suppliers_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "suppliers_organizationId_supplierCode_key" ON "suppliers"("organizationId", "supplierCode");
CREATE INDEX IF NOT EXISTS "suppliers_organizationId_status_idx" ON "suppliers"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "suppliers_organizationId_normalizedCompanyName_idx" ON "suppliers"("organizationId", "normalizedCompanyName");
CREATE INDEX IF NOT EXISTS "suppliers_organizationId_normalizedEmail_idx" ON "suppliers"("organizationId", "normalizedEmail");
CREATE INDEX IF NOT EXISTS "suppliers_organizationId_normalizedPhone_idx" ON "suppliers"("organizationId", "normalizedPhone");

-- 4. Supplier Product Catalog & Price History
CREATE TABLE IF NOT EXISTS "supplier_products" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "cafeProductId" TEXT,
  "orgCatalogProductId" TEXT,
  "supplierProductCode" VARCHAR(64) NOT NULL,
  "supplierProductName" VARCHAR(180) NOT NULL,
  "description" TEXT,
  "unitOfMeasure" VARCHAR(40) NOT NULL DEFAULT 'UNIT',
  "purchaseUnitPrice" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "minimumOrderQuantity" INTEGER NOT NULL DEFAULT 1,
  "leadTimeDays" INTEGER NOT NULL DEFAULT 3,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_products_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_products_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "supplier_products_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "supplier_products_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "supplier_products_orgCatalogProductId_fkey" FOREIGN KEY ("orgCatalogProductId") REFERENCES "organization_catalog_products"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "supplier_products_supplierId_supplierProductCode_key" ON "supplier_products"("supplierId", "supplierProductCode");
CREATE INDEX IF NOT EXISTS "supplier_products_organizationId_supplierId_idx" ON "supplier_products"("organizationId", "supplierId");
CREATE INDEX IF NOT EXISTS "supplier_products_cafeProductId_idx" ON "supplier_products"("cafeProductId");
CREATE INDEX IF NOT EXISTS "supplier_products_orgCatalogProductId_idx" ON "supplier_products"("orgCatalogProductId");
CREATE INDEX IF NOT EXISTS "supplier_products_isActive_idx" ON "supplier_products"("isActive");

CREATE TABLE IF NOT EXISTS "supplier_product_price_history" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierProductId" TEXT NOT NULL,
  "previousPrice" DECIMAL(12,2),
  "newPrice" DECIMAL(12,2) NOT NULL,
  "currency" VARCHAR(3) NOT NULL,
  "reason" VARCHAR(255),
  "changedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_product_price_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_product_price_history_supplierProductId_fkey" FOREIGN KEY ("supplierProductId") REFERENCES "supplier_products"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "supplier_product_price_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "supplier_product_price_history_supplierProductId_createdAt_idx" ON "supplier_product_price_history"("supplierProductId", "createdAt");
CREATE INDEX IF NOT EXISTS "supplier_product_price_history_organizationId_idx" ON "supplier_product_price_history"("organizationId");

-- 5. Purchase Orders (defined before PurchaseRequest FK reference)
CREATE TABLE IF NOT EXISTS "purchase_orders" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "destinationCafeId" TEXT,
  "allocationMode" "PurchaseOrderAllocationMode" NOT NULL DEFAULT 'SINGLE_BRANCH',
  "poNumber" VARCHAR(48) NOT NULL,
  "purchaseRequestId" TEXT,
  "orderDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expectedDeliveryDate" TIMESTAMP(3),
  "currency" VARCHAR(3) NOT NULL DEFAULT 'PHP',
  "paymentTerms" VARCHAR(80) NOT NULL DEFAULT 'NET_30',
  "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "discountAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "taxRatePercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "taxAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "shippingCost" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "grandTotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "supplierMessage" TEXT,
  "rejectionReason" TEXT,
  "cancellationReason" TEXT,
  "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "createdByUserId" TEXT NOT NULL,
  "submittedByUserId" TEXT,
  "submittedAt" TIMESTAMP(3),
  "approvedByUserId" TEXT,
  "approvedAt" TIMESTAMP(3),
  "rejectedByUserId" TEXT,
  "rejectedAt" TIMESTAMP(3),
  "sentByUserId" TEXT,
  "sentAt" TIMESTAMP(3),
  "emailSentAt" TIMESTAMP(3),
  "closedByUserId" TEXT,
  "closedAt" TIMESTAMP(3),
  "cancelledByUserId" TEXT,
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_orders_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_destinationCafeId_fkey" FOREIGN KEY ("destinationCafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_rejectedByUserId_fkey" FOREIGN KEY ("rejectedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_sentByUserId_fkey" FOREIGN KEY ("sentByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_closedByUserId_fkey" FOREIGN KEY ("closedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_orders_cancelledByUserId_fkey" FOREIGN KEY ("cancelledByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "purchase_orders_organizationId_poNumber_key" ON "purchase_orders"("organizationId", "poNumber");
CREATE INDEX IF NOT EXISTS "purchase_orders_organizationId_status_idx" ON "purchase_orders"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "purchase_orders_supplierId_status_idx" ON "purchase_orders"("supplierId", "status");
CREATE INDEX IF NOT EXISTS "purchase_orders_destinationCafeId_idx" ON "purchase_orders"("destinationCafeId");
CREATE INDEX IF NOT EXISTS "purchase_orders_orderDate_idx" ON "purchase_orders"("orderDate");

-- 6. Purchase Requests & Items
CREATE TABLE IF NOT EXISTS "purchase_requests" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "requestedByUserId" TEXT NOT NULL,
  "requestNumber" VARCHAR(48) NOT NULL,
  "requestedDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "requiredDate" TIMESTAMP(3),
  "reason" TEXT NOT NULL,
  "status" "PurchaseRequestStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "rejectionReason" TEXT,
  "approvedByUserId" TEXT,
  "approvedAt" TIMESTAMP(3),
  "rejectedByUserId" TEXT,
  "rejectedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "convertedAt" TIMESTAMP(3),
  "convertedPurchaseOrderId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_requests_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_requests_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_requests_requestedByUserId_fkey" FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_requests_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_requests_rejectedByUserId_fkey" FOREIGN KEY ("rejectedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_requests_convertedPurchaseOrderId_fkey" FOREIGN KEY ("convertedPurchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "purchase_requests_organizationId_requestNumber_key" ON "purchase_requests"("organizationId", "requestNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "purchase_requests_convertedPurchaseOrderId_key" ON "purchase_requests"("convertedPurchaseOrderId");
CREATE INDEX IF NOT EXISTS "purchase_requests_organizationId_status_idx" ON "purchase_requests"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "purchase_requests_cafeId_status_idx" ON "purchase_requests"("cafeId", "status");
CREATE INDEX IF NOT EXISTS "purchase_requests_requestedByUserId_idx" ON "purchase_requests"("requestedByUserId");

CREATE TABLE IF NOT EXISTS "purchase_request_items" (
  "id" TEXT NOT NULL,
  "purchaseRequestId" TEXT NOT NULL,
  "cafeProductId" TEXT,
  "supplierProductId" TEXT,
  "suggestedSupplierId" TEXT,
  "productNameSnapshot" VARCHAR(180) NOT NULL,
  "requestedQuantity" INTEGER NOT NULL,
  "unitOfMeasure" VARCHAR(40) NOT NULL DEFAULT 'UNIT',
  "estimatedUnitPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  CONSTRAINT "purchase_request_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_request_items_purchaseRequestId_fkey" FOREIGN KEY ("purchaseRequestId") REFERENCES "purchase_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_request_items_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_request_items_supplierProductId_fkey" FOREIGN KEY ("supplierProductId") REFERENCES "supplier_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_request_items_suggestedSupplierId_fkey" FOREIGN KEY ("suggestedSupplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "purchase_request_items_purchaseRequestId_idx" ON "purchase_request_items"("purchaseRequestId");
CREATE INDEX IF NOT EXISTS "purchase_request_items_cafeProductId_idx" ON "purchase_request_items"("cafeProductId");
CREATE INDEX IF NOT EXISTS "purchase_request_items_supplierProductId_idx" ON "purchase_request_items"("supplierProductId");

-- 7. Purchase Order Items, Multi-Branch Allocations, Approvals, Status History & Supplier Communications
CREATE TABLE IF NOT EXISTS "purchase_order_items" (
  "id" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "supplierProductId" TEXT,
  "cafeProductId" TEXT,
  "orgCatalogProductId" TEXT,
  "supplierProductCodeSnapshot" VARCHAR(64) NOT NULL,
  "supplierProductNameSnapshot" VARCHAR(180) NOT NULL,
  "descriptionSnapshot" TEXT,
  "unitOfMeasure" VARCHAR(40) NOT NULL DEFAULT 'UNIT',
  "unitPrice" DECIMAL(12,2) NOT NULL,
  "orderedQuantity" INTEGER NOT NULL,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "damagedQuantity" INTEGER NOT NULL DEFAULT 0,
  "rejectedQuantity" INTEGER NOT NULL DEFAULT 0,
  "missingQuantity" INTEGER NOT NULL DEFAULT 0,
  "lineTotal" DECIMAL(14,2) NOT NULL,
  "notes" TEXT,
  CONSTRAINT "purchase_order_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_items_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_items_supplierProductId_fkey" FOREIGN KEY ("supplierProductId") REFERENCES "supplier_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_items_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_items_orgCatalogProductId_fkey" FOREIGN KEY ("orgCatalogProductId") REFERENCES "organization_catalog_products"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "purchase_order_items_purchaseOrderId_idx" ON "purchase_order_items"("purchaseOrderId");
CREATE INDEX IF NOT EXISTS "purchase_order_items_supplierProductId_idx" ON "purchase_order_items"("supplierProductId");
CREATE INDEX IF NOT EXISTS "purchase_order_items_cafeProductId_idx" ON "purchase_order_items"("cafeProductId");

CREATE TABLE IF NOT EXISTS "purchase_order_branch_allocations" (
  "id" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "purchaseOrderItemId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "cafeProductId" TEXT NOT NULL,
  "allocatedQuantity" INTEGER NOT NULL,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "damagedQuantity" INTEGER NOT NULL DEFAULT 0,
  "rejectedQuantity" INTEGER NOT NULL DEFAULT 0,
  "missingQuantity" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "purchase_order_branch_allocations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_branch_allocations_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_branch_allocations_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "purchase_order_items"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_branch_allocations_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_branch_allocations_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "purchase_order_branch_allocations_purchaseOrderItemId_cafeId_key" ON "purchase_order_branch_allocations"("purchaseOrderItemId", "cafeId");
CREATE INDEX IF NOT EXISTS "purchase_order_branch_allocations_purchaseOrderId_cafeId_idx" ON "purchase_order_branch_allocations"("purchaseOrderId", "cafeId");
CREATE INDEX IF NOT EXISTS "purchase_order_branch_allocations_cafeProductId_idx" ON "purchase_order_branch_allocations"("cafeProductId");

CREATE TABLE IF NOT EXISTS "purchase_order_approvals" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "approverUserId" TEXT NOT NULL,
  "approverRoleSnapshot" VARCHAR(48) NOT NULL,
  "approvalLimitSnapshot" DECIMAL(14,2),
  "poTotalSnapshot" DECIMAL(14,2) NOT NULL,
  "decision" "PurchaseOrderApprovalDecision" NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_order_approvals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_approvals_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_approvals_approverUserId_fkey" FOREIGN KEY ("approverUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "purchase_order_approvals_purchaseOrderId_idx" ON "purchase_order_approvals"("purchaseOrderId");
CREATE INDEX IF NOT EXISTS "purchase_order_approvals_organizationId_createdAt_idx" ON "purchase_order_approvals"("organizationId", "createdAt");

CREATE TABLE IF NOT EXISTS "purchase_order_status_history" (
  "id" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "fromStatus" "PurchaseOrderStatus",
  "toStatus" "PurchaseOrderStatus" NOT NULL,
  "changedByUserId" TEXT,
  "reason" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "purchase_order_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "purchase_order_status_history_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "purchase_order_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "purchase_order_status_history_purchaseOrderId_createdAt_idx" ON "purchase_order_status_history"("purchaseOrderId", "createdAt");

CREATE TABLE IF NOT EXISTS "supplier_communication_events" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "purchaseOrderId" TEXT,
  "channel" "SupplierCommunicationChannel" NOT NULL DEFAULT 'MANUAL_LOG',
  "recipientEmail" VARCHAR(160),
  "subject" VARCHAR(200) NOT NULL,
  "notes" TEXT,
  "sentByUserId" TEXT,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_communication_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_communication_events_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "supplier_communication_events_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "supplier_communication_events_sentByUserId_fkey" FOREIGN KEY ("sentByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "supplier_communication_events_organizationId_supplierId_idx" ON "supplier_communication_events"("organizationId", "supplierId");
CREATE INDEX IF NOT EXISTS "supplier_communication_events_purchaseOrderId_idx" ON "supplier_communication_events"("purchaseOrderId");

-- 8. Goods Receiving & Delivery Verification
CREATE TABLE IF NOT EXISTS "goods_receipts" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "receiptNumber" VARCHAR(48) NOT NULL,
  "supplierDeliveryRef" VARCHAR(120),
  "deliveryDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "receivedByUserId" TEXT NOT NULL,
  "status" "GoodsReceiptStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "documentUrls" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "hasOverDeliveryWarning" BOOLEAN NOT NULL DEFAULT false,
  "hasDiscrepancy" BOOLEAN NOT NULL DEFAULT false,
  "idempotencyKey" VARCHAR(128),
  "confirmedByUserId" TEXT,
  "confirmedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "goods_receipts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goods_receipts_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "goods_receipts_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "goods_receipts_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "goods_receipts_receivedByUserId_fkey" FOREIGN KEY ("receivedByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "goods_receipts_confirmedByUserId_fkey" FOREIGN KEY ("confirmedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "goods_receipts_organizationId_receiptNumber_key" ON "goods_receipts"("organizationId", "receiptNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "goods_receipts_idempotencyKey_key" ON "goods_receipts"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "goods_receipts_organizationId_status_idx" ON "goods_receipts"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "goods_receipts_purchaseOrderId_idx" ON "goods_receipts"("purchaseOrderId");
CREATE INDEX IF NOT EXISTS "goods_receipts_cafeId_idx" ON "goods_receipts"("cafeId");

CREATE TABLE IF NOT EXISTS "goods_receipt_items" (
  "id" TEXT NOT NULL,
  "goodsReceiptId" TEXT NOT NULL,
  "purchaseOrderItemId" TEXT NOT NULL,
  "branchAllocationId" TEXT,
  "cafeProductId" TEXT,
  "productNameSnapshot" VARCHAR(180) NOT NULL,
  "expectedRemainingQuantity" INTEGER NOT NULL DEFAULT 0,
  "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
  "damagedQuantity" INTEGER NOT NULL DEFAULT 0,
  "rejectedQuantity" INTEGER NOT NULL DEFAULT 0,
  "missingQuantity" INTEGER NOT NULL DEFAULT 0,
  "overDeliveryQuantity" INTEGER NOT NULL DEFAULT 0,
  "batchNumber" VARCHAR(80),
  "expirationDate" TIMESTAMP(3),
  "notes" TEXT,
  CONSTRAINT "goods_receipt_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goods_receipt_items_goodsReceiptId_fkey" FOREIGN KEY ("goodsReceiptId") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "goods_receipt_items_purchaseOrderItemId_fkey" FOREIGN KEY ("purchaseOrderItemId") REFERENCES "purchase_order_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "goods_receipt_items_branchAllocationId_fkey" FOREIGN KEY ("branchAllocationId") REFERENCES "purchase_order_branch_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "goods_receipt_items_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "goods_receipt_items_goodsReceiptId_idx" ON "goods_receipt_items"("goodsReceiptId");
CREATE INDEX IF NOT EXISTS "goods_receipt_items_purchaseOrderItemId_idx" ON "goods_receipt_items"("purchaseOrderItemId");
CREATE INDEX IF NOT EXISTS "goods_receipt_items_branchAllocationId_idx" ON "goods_receipt_items"("branchAllocationId");

CREATE TABLE IF NOT EXISTS "goods_receipt_status_history" (
  "id" TEXT NOT NULL,
  "goodsReceiptId" TEXT NOT NULL,
  "fromStatus" "GoodsReceiptStatus",
  "toStatus" "GoodsReceiptStatus" NOT NULL,
  "changedByUserId" TEXT,
  "reason" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "goods_receipt_status_history_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goods_receipt_status_history_goodsReceiptId_fkey" FOREIGN KEY ("goodsReceiptId") REFERENCES "goods_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "goods_receipt_status_history_changedByUserId_fkey" FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "goods_receipt_status_history_goodsReceiptId_createdAt_idx" ON "goods_receipt_status_history"("goodsReceiptId", "createdAt");

-- 9. Branch Inventory Reorder Configuration
CREATE TABLE IF NOT EXISTS "branch_inventory_reorder_configs" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "cafeId" TEXT NOT NULL,
  "cafeProductId" TEXT NOT NULL,
  "minimumStockLevel" INTEGER NOT NULL DEFAULT 5,
  "reorderPoint" INTEGER NOT NULL DEFAULT 10,
  "targetStockLevel" INTEGER NOT NULL DEFAULT 25,
  "preferredSupplierId" TEXT,
  "preferredSupplierProductId" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "branch_inventory_reorder_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "branch_inventory_reorder_configs_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "business_organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "branch_inventory_reorder_configs_cafeId_fkey" FOREIGN KEY ("cafeId") REFERENCES "cafes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "branch_inventory_reorder_configs_cafeProductId_fkey" FOREIGN KEY ("cafeProductId") REFERENCES "cafe_products"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "branch_inventory_reorder_configs_preferredSupplierId_fkey" FOREIGN KEY ("preferredSupplierId") REFERENCES "suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "branch_inventory_reorder_configs_preferredSupplierProductId_fkey" FOREIGN KEY ("preferredSupplierProductId") REFERENCES "supplier_products"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "branch_inventory_reorder_configs_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "branch_inventory_reorder_configs_cafeProductId_key" ON "branch_inventory_reorder_configs"("cafeProductId");
CREATE INDEX IF NOT EXISTS "branch_inventory_reorder_configs_organizationId_cafeId_idx" ON "branch_inventory_reorder_configs"("organizationId", "cafeId");
