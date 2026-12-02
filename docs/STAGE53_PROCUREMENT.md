# Stage 53 — Multi-Branch Procurement, Supplier Management & Purchase Orders

This document covers the architecture, database schema, RBAC permissions, server-enforced financial/inventory invariants, API endpoints, and frontend workspace for CafeFinder's **Multi-Branch Procurement, Supplier Management & Purchase Orders** module.

---

## 1. Database Schema & Additive Migration

Migration: `prisma/migrations/20261126000000_stage53_multi_branch_procurement/migration.sql`

### Added Models
- **`Supplier`** (`suppliers`): Organization-scoped vendor master (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `ARCHIVED`) with normalized `normalizedCompanyName`, `normalizedEmail`, `normalizedPhone` for duplicate detection without creating duplicates automatically.
- **`SupplierProduct`** (`supplier_products`) & **`SupplierProductPriceHistory`** (`supplier_product_price_histories`): Supplier-specific SKUs, purchase unit prices (`purchaseUnitPrice`), MOQ, lead times, and immutable historical price changes linked optionally to `CafeProduct` and/or `OrganizationCatalogProduct`. Retail selling prices (`CafeProduct.price`, `OrganizationCatalogProduct.defaultPrice`) are **never** overwritten by supplier cost changes.
- **`PurchaseRequest`** (`purchase_requests`) & **`PurchaseRequestItem`** (`purchase_request_items`): Branch-scoped internal requests (`DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED | REJECTED | CANCELLED -> CONVERTED_TO_PURCHASE_ORDER`) with atomic 1-to-1 `convertedPurchaseOrderId` locking to prevent duplicate PO conversion.
- **`PurchaseOrder`** (`purchase_orders`), **`PurchaseOrderItem`** (`purchase_order_items`), **`PurchaseOrderBranchAllocation`** (`purchase_order_branch_allocations`), **`PurchaseOrderApproval`** (`purchase_order_approvals`), & **`PurchaseOrderStatusHistory`** (`purchase_order_status_history`): Supports both `SINGLE_BRANCH` and `MULTI_BRANCH` procurement, decimal-safe server calculations, snapshot line pricing/descriptions, approval trails, and complete status timelines.
- **`GoodsReceipt`** (`goods_receipts`), **`GoodsReceiptItem`** (`goods_receipt_items`), & **`GoodsReceiptStatusHistory`** (`goods_receipt_status_history`): Delivery verification supporting partial shipments, multiple receipts per PO, damaged/rejected/missing tracking, batch/expiry metadata, over-delivery detection, private delivery document storage (`./storage/procurement-documents`), and `idempotencyKey` + `SELECT ... FOR UPDATE` row locking.
- **`BranchInventoryReorderConfig`** (`branch_inventory_reorder_configs`): Per-branch `minimumStockLevel`, `reorderPoint`, `targetStockLevel`, and preferred supplier/product mapping.
- **`SupplierCommunicationEvent`** (`supplier_communication_events`): Audit log of supplier communications and PO dispatch emails.

### Extended `OrganizationPolicy` Fields
- `requirePurchaseRequestApproval` (default `true`)
- `requirePurchaseOrderApproval` (default `true`)
- `preventSelfApproveProcurement` (default `true`)
- `allowBranchManagersApprovePo` (default `false`)
- `branchManagerPoApprovalLimit`, `financeManagerPoApprovalLimit`, `operationsManagerPoApprovalLimit` (`DECIMAL(12,2)`, nullable)
- `procurementDefaultCurrency` (default `'PHP'`)
- `autoFlagOverDelivery` (default `true`)

---

## 2. Security, RBAC & Accounting Invariants

1. **Permission & Branch Scoping** (`server/src/services/organizationAuthService.ts`):
   - Permissions: `VIEW_PROCUREMENT`, `MANAGE_SUPPLIERS`, `CREATE_PURCHASE_REQUESTS`, `APPROVE_PURCHASE_REQUESTS`, `MANAGE_PURCHASE_ORDERS`, `APPROVE_PURCHASE_ORDERS`, `RECEIVE_GOODS`, `MANAGE_REORDER_SETTINGS`, `EXPORT_PROCUREMENT`.
   - `BRANCH_MANAGER` and `STAFF` access is filtered to authorized `accessibleBranchIds`, and PO approvals/receiving require branch ownership checks across destination or allocated branches.
2. **Server-Side Pricing & Decimal Precision** (`server/src/services/procurement/procurementUtils.ts`):
   - Line totals, discounts, tax, shipping, and grand totals are computed in integer cents on the backend; frontend totals are ignored.
   - Linked `SupplierProduct` line items always source `purchaseUnitPrice` server-side.
3. **Approval Governance**:
   - Enforces `preventSelfApproveProcurement` (`403 SELF_APPROVAL_PROHIBITED`), `allowBranchManagersApprovePo` (`403 APPROVAL_ROLE_FORBIDDEN`), role monetary limits (`403 APPROVAL_LIMIT_EXCEEDED`), and mandatory rejection reasons (`>= 3` characters).
4. **Goods Receiving & Inventory Ledger Guarantees** (`server/src/services/procurement/procurementReceivingService.ts`):
   - Runs inside `prisma.$transaction` with `SELECT ... FOR UPDATE` row locks on `goods_receipts`, `purchase_orders`, and `cafe_products` (sorted ascending by ID to prevent deadlocks).
   - **Only `receivedQuantity > 0`** increments `CafeProduct.stockQuantity` and writes immutable `CafeInventoryTransaction` (`STOCK_RECEIVED`) ledger rows. `damagedQuantity`, `rejectedQuantity`, and `missingQuantity` never enter available stock.
   - Concurrent/repeated confirmation of the same `GoodsReceipt` or `idempotencyKey` is strictly idempotent and never duplicates stock.
5. **Document Containment & CSV Safety**:
   - Delivery documents are stored outside public `/uploads` under `./storage/procurement-documents` and verified via `path.basename` + `path.resolve` prefix checks.
   - CSV report exports escape cells via `escapeCsvField` to neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR).

---

## 3. API Routes (`/api/organization/procurement/*`)

- **Dashboard**: `GET /dashboard`
- **Suppliers**: `GET /suppliers`, `POST /suppliers/check-duplicates`, `GET /suppliers/:supplierId`, `POST /suppliers`, `PATCH /suppliers/:supplierId`, `PATCH /suppliers/:supplierId/status`, `POST /suppliers/:supplierId/communications`
- **Catalog & Comparison**: `GET /supplier-products`, `GET /supplier-products/compare`, `POST /supplier-products`, `PATCH /supplier-products/:supplierProductId`
- **Purchase Requests**: `GET /requests`, `GET /requests/:requestId`, `POST /requests`, `PATCH /requests/:requestId`, `POST /requests/:requestId/submit`, `POST /requests/:requestId/review`, `POST /requests/:requestId/approve`, `POST /requests/:requestId/reject`, `POST /requests/:requestId/cancel`, `POST /requests/:requestId/convert-to-po`
- **Purchase Orders & Approvals**: `GET /orders`, `GET /orders/:poId`, `GET /orders/:poId/pdf`, `POST /orders`, `PATCH /orders/:poId`, `POST /orders/:poId/submit`, `POST /orders/:poId/approve`, `POST /orders/:poId/reject`, `POST /orders/:poId/mark-sent`, `POST /orders/:poId/cancel`, `POST /orders/:poId/close`, `GET /approvals/pending`, `POST /approvals/orders/:poId/decide`
- **Goods Receiving & Documents**: `GET /receiving/eligible-orders`, `GET /receiving/receipts`, `GET /receiving/receipts/:receiptId`, `POST /receiving/receipts`, `PATCH /receiving/receipts/:receiptId`, `POST /receiving/receipts/:receiptId/confirm`, `POST /receiving/receipts/:receiptId/cancel`, `POST /receiving/documents`, `GET /receiving/documents/:filename`
- **Reorder Planning**: `GET /reorder-planning`, `PUT /reorder-planning/config`, `POST /reorder-planning/convert-to-request`, `POST /reorder-planning/convert-to-orders`
- **Reports & Exports**: `GET /reports`, `GET /reports/export`

---

## 4. Frontend Workspace Routes

- `/organization/procurement` — Procurement Overview Dashboard
- `/organization/procurement/suppliers` — Supplier Directory & Duplicate Warning Form
- `/organization/procurement/suppliers/:id` — Supplier Profile, History & Communication Log
- `/organization/procurement/catalog` — Supplier Product Catalog & Price Comparison
- `/organization/procurement/requests` & `/organization/procurement/requests/:id` — Purchase Requests Queue & Conversion
- `/organization/procurement/orders` & `/organization/procurement/orders/:id` — Purchase Orders, Multi-Branch Allocations, Approval Decisions & PDF Download
- `/organization/procurement/receiving` — Goods Receiving Workbench & Delivery Document Uploads
- `/organization/procurement/reorder-planning` — Reorder Planning & Explicit PR/PO Conversion
- `/organization/procurement/reports` — Currency-Separated Spend, Reliability, Discrepancies & CSV Exports
- `/organization/settings` — Procurement & Purchase Order Approval Governance Settings

---

## 5. Verification

```bash
npm run test:stage53
```
