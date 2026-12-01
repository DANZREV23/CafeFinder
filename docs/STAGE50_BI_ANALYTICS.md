# Stage 50 — Cafe Business Intelligence, Advanced Analytics & Executive Reporting

## Overview

Stage 50 introduces a centralized, verified Business Intelligence (BI) and reporting engine across CafeFinder for **Cafe Owners** (`/owner/analytics`), **Platform Administrators** (`/admin/analytics/executive`), and **Data Quality Operations** (`/admin/analytics/data-quality`).

All figures are computed directly from persisted PostgreSQL records (`CafeOrder`, `CafeOrderPayment`, `CafeOrderRefund`, `CafeGiftCardPayment`, `CafeGiftCardTransaction`, `CafeLoyaltyTransaction`, `CafeAnalyticsEvent`, `AdvertisingEvent`, `AdvertisingPayment`, `PromotionalRedemption`, `CafeReview`, `CafeInquiry`, and `SupportCase`). No historical baselines, revenue figures, or conversions are fabricated or interpolated.

---

## Core Architecture & Integrity Rules

1. **Multi-Currency Separation**:
   - Store orders, refunds, promotional discounts, gift cards, and ad invoices are strictly aggregated per currency code (`currency`), preventing misleading cross-currency summation.
2. **Financial Lifecycle Clarity**:
   - **Gross Placed Value**: `SUM(CafeOrder.totalAmount)` excluding `CANCELLED` and `FAILED` orders.
   - **Paid Revenue**: `SUM(CafeOrder.totalAmount)` for `PAID` / `REFUNDED` orders.
   - **Confirmed Refunds**: `SUM(CafeOrderRefund.amount)` where status is `CONFIRMED` or `MANUAL_VERIFIED`.
   - **Net Merchandise Sales**: `Paid Revenue - Confirmed Refunds` (via `Prisma.Decimal`).
   - **Gift Card Sales & Redemptions** and **Non-Cash Loyalty Points** are reported in dedicated sections rather than blended into merchandise sales.
3. **Organic vs. Paid Traffic Separation**:
   - Organic `CafeAnalyticsEvent` (`PROFILE_VIEW`, `DIRECTIONS_CLICK`, `WEBSITE_CLICK`, etc.) is tracked separately from validated `AdvertisingEvent` (`isValid=true`, `isDuplicate=false`, `isSuspicious=false`).
4. **Customer Privacy Isolation**:
   - Owner customer analytics strictly expose anonymized cohort metrics (`uniqueRegisteredOrderingCustomers`, `newRegisteredOrderingCustomers`, `returningRegisteredOrderingCustomers`, `repeatCustomerRatePercent`, `guestCheckoutOrdersCount`, loyalty & follower totals) with zero customer PII.
5. **Timezone & Date Window Safety (`server/src/utils/biDateUtils.ts`)**:
   - Supports `today`, `yesterday`, `last_7_days`, `last_30_days`, `last_90_days`, `this_month`, `previous_month`, `this_year`, `previous_year`, and `custom` (max 366 days) with DST-safe iterative IANA timezone conversion and `previous_period` / `previous_month` / `previous_year` comparisons.
6. **Authorized Exports & Scheduled Reports (`biExportService`, `biScheduleService`)**:
   - Server-side `CSV` (with OWASP spreadsheet formula-injection sanitization), `XLSX` (`exceljs`), and `PDF` (`pdfkit`) exports stored in `./uploads/bi-reports/` and served exclusively through RBAC-checked download routes (`/api/analytics/reports/:reportId/download`).
   - Recurring `DAILY`, `WEEKLY`, and `MONTHLY` report schedules enforce owner/admin RBAC, respect `UserMarketingPreference.unsubscribedAt`, and deduplicate dispatch via `(scheduleId, periodKey)`.
7. **BI Data Quality & Audited Repairs (`biDataQualityService`)**:
   - Scans for negative/over-refunded orders, order-item currency mismatches, redeemed promos on cancelled/failed orders, cafe rating cache drift, duplicate hourly `PROFILE_VIEW` events, and missing daily snapshots.
   - Never mutates financial ledger tables automatically; safe audited repairs (`RECOMPUTE_CAFE_RATINGS`, `GENERATE_MISSING_SNAPSHOTS`, `ARCHIVE_DUPLICATE_ANALYTICS_EVENTS`) require explicit admin action.

---

## Database Models Added (`20261123000000_stage50_bi_analytics`)

- `AnalyticsReport` (`analytics_reports`)
- `AnalyticsReportSchedule` (`analytics_report_schedules`)
- `AnalyticsReportRun` (`analytics_report_runs`)
- `AnalyticsAggregationSnapshot` (`analytics_aggregation_snapshots`)
- `AnalyticsDataQualityIssue` (`analytics_data_quality_issues`)

---

## Key Routes & API Endpoints

### Owner BI Endpoints (`/api/owner/analytics/*`)
- `GET /api/owner/analytics/cafes`
- `GET /api/owner/analytics/overview`
- `GET /api/owner/analytics/sales`
- `GET /api/owner/analytics/products`
- `GET /api/owner/analytics/customers`
- `GET /api/owner/analytics/discovery`
- `GET /api/owner/analytics/reviews`
- `GET /api/owner/analytics/reservations`
- `GET /api/owner/analytics/marketing`
- `GET /api/owner/analytics/loyalty`

### Export & Schedule Endpoints (`/api/analytics/*`)
- `GET /api/analytics/reports`
- `POST /api/analytics/reports/export`
- `GET /api/analytics/reports/:reportId/download`
- `GET /api/analytics/reports/schedules`
- `POST /api/analytics/reports/schedules`
- `PATCH /api/analytics/reports/schedules/:scheduleId`
- `DELETE /api/analytics/reports/schedules/:scheduleId`
- `POST /api/analytics/reports/schedules/:scheduleId/run`

### Admin BI & Data Quality Endpoints (`/api/admin/analytics/*`)
- `GET /api/admin/analytics/executive`
- `GET /api/admin/analytics/platform`
- `POST /api/admin/analytics/snapshot`
- `GET /api/admin/analytics/data-quality`
- `POST /api/admin/analytics/data-quality/scan`
- `PATCH /api/admin/analytics/data-quality/:issueId`
- `POST /api/admin/analytics/data-quality/repair`

### Background Maintenance Job
- `bi-scheduled-reports-and-snapshots`: Triggerable manually from `/admin/jobs` and executed daily via `schedulerService`.

---

## Verification

```bash
npx tsx server/src/scripts/test-stage50-bi.ts
```
