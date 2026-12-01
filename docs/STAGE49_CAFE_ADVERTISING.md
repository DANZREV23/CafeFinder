# STAGE 49 — Cafe Advertising, Sponsored Listings & Promotion Marketplace

Stage 49 introduces a production-ready paid advertising marketplace, placement management engine, billing/invoice ledger, fraud/viewability analytics, and moderation governance system into CafeFinder (`PostgreSQL` + `Prisma` + `Express` + `TypeScript` + `React`).

---

## 1. Architecture Overview

### Core Placements (`AdvertisingPlacement`)
7 seeded and admin-configurable advertising slots across the public application:
1. `HOMEPAGE_FEATURED` — Featured Partner Cafes on `HomePage` (`/`)
2. `EXPLORE_SPONSORED` — Sponsored Discovery section on `ExplorePage` (`/explore`)
3. `SEARCH_SPONSORED` — Sponsored results when users query `ExplorePage` search
4. `CATEGORY_SPONSORED` — Sponsored listings filtered by amenity/category on `ExplorePage`
5. `LOCATION_SPONSORED` — Sponsored listings filtered by city/location on `ExplorePage`
6. `PRODUCT_DISCOVERY` — Sponsored products & roasters on `ShopPage` (`/shop`)
7. `CAFE_PROFILE_PROMO` — Promoted highlights on `CafeProfilePage` (`/cafes/:slug`)

### Campaign Types & Pricing Models
- **Campaign Types**: `SPONSORED_CAFE`, `SPONSORED_PRODUCT`, `FEATURED_CAFE`, `SEARCH_SPONSORED_RESULT`, `HOMEPAGE_BANNER`, `CATEGORY_SPONSORED_LISTING`, `LOCATION_SPONSORED_LISTING`
- **Pricing Models**: `FIXED_DURATION`, `FIXED_PLACEMENT`, `COST_PER_CLICK`, `COST_PER_THOUSAND_IMPRESSIONS`
- **Currency**: Strict `PHP` (`₱`) server-side computation (`assertSupportedCurrency`)

---

## 2. Database Schema & Migrations

- **Prisma Schema**: `prisma/schema.prisma`
- **Migration SQL**: `prisma/migrations/20261122000000_stage49_cafe_advertising/migration.sql`
- **Embedded PGlite Auto-Migration**: `server/src/config/localDbServer.ts`

### Models Added
- `AdvertisingPlacement`
- `AdvertisingAdvertiserSettings`
- `AdvertisingCampaign`
- `AdvertisingCreative`
- `AdvertisingInvoice`
- `AdvertisingPayment`
- `AdvertisingBudgetLedger`
- `AdvertisingEvent`
- `AdvertisingConversion`

---

## 3. Safety, Privacy & Financial Integrity Safeguards

1. **Strict Activation Gate**: Paid campaigns NEVER serve unless `status = ACTIVE`, `moderationStatus = APPROVED`, `paymentStatus = PAID` (or explicit `adminCompApproved = true` with mandatory admin reason), schedule window active (`startAt <= now < endAt`), cafe/product `PUBLISHED`, advertiser not `SUSPENDED`, and budget > spent.
2. **Safe Destination & Media URLs** (`server/src/utils/adUrlValidator.ts`): Rejects `javascript:`, `data:`, `vbscript:`, protocol-relative URLs, embedded credentials, and internal/RFC1918/localhost SSRF targets.
3. **Genuine Viewability & Fraud Filtering**:
   - Ad serving (`/api/advertising/serve`) NEVER fabricates impressions.
   - Frontend `SponsoredAdSlot` uses `IntersectionObserver` requiring `>= 50%` viewport visibility for `>= 1000ms` continuous dwell before firing `POST /api/advertising/events/impression`.
   - Server enforces viewability threshold, 15-minute impression deduplication (`visitorHash`), 5-minute click deduplication, rapid click/impression burst flagging (`isSuspicious = true`, excluded from billing & metrics), and atomic conditional spend updates (`spentAmount` lock) so parallel CPC clicks never exceed `budgetAmount`.
4. **Honest Conversion Attribution & Reversal**:
   - Tracks `CAFE_PROFILE_VISIT`, `WEBSITE_CLICK`, `PHONE_CLICK`, `DIRECTIONS_CLICK`, `PRODUCT_VIEW`, `ADD_TO_CART`, `COMPLETED_PAID_ORDER`, and `RESERVATION_REQUEST` within placement attribution windows.
   - `COMPLETED_PAID_ORDER` stays unpaid until `confirmPaidOrderConversion` runs upon verified payment; cancelled or fully refunded orders trigger `reverseOrderConversions`.
5. **Zero Visitor PII**: Owners only see aggregated daily metrics, spend totals, and anonymized anonymized event filters — never raw IP addresses or visitor emails.

---

## 4. API Endpoints & Scheduled Maintenance

### Public Endpoints (`/api/advertising`)
- `GET /api/advertising/placements`
- `GET /api/advertising/serve`
- `POST /api/advertising/events/impression`
- `POST /api/advertising/events/click`
- `POST /api/advertising/events/conversion`

### Owner Endpoints (`/api/owner/advertising`)
- `GET /api/owner/advertising/overview`
- `POST /api/owner/advertising/quote`
- `POST /api/owner/advertising/creatives/upload` (processed via Sharp -> WebP `/uploads/media/*`)
- `POST /api/owner/advertising/campaigns`
- `PATCH /api/owner/advertising/campaigns/:campaignId`
- `POST /api/owner/advertising/campaigns/:campaignId/state` (`SUBMIT` | `PAUSE` | `RESUME` | `CANCEL`)
- `POST /api/owner/advertising/payments/:paymentId/proof`
- `GET /api/owner/advertising/campaigns/:campaignId/analytics`

### Admin Governance Endpoints (`/api/admin/advertising`)
- `GET /api/admin/advertising/overview`
- `PATCH /api/admin/advertising/placements/:placementId`
- `PATCH /api/admin/advertising/campaigns/:campaignId/moderate` (`APPROVE`, `REJECT`, `REQUEST_CHANGES`, `PAUSE`, `SUSPEND` + audited `adminCompApproved`)
- `POST /api/admin/advertising/payments/:paymentId/verify`
- `POST /api/admin/advertising/payments/:paymentId/refund`
- `PUT /api/admin/advertising/advertisers/:cafeId`
- `PATCH /api/admin/advertising/events/:eventId/review`

### Scheduled Job
- `advertising-lifecycle-maintenance` in `schedulerService` & `/admin/jobs`: activates funded/approved scheduled campaigns on `startAt`, expires ended ads, pauses ads whose cafe/product became unpublished, and reconciles CPC/CPM spend.

---

## 5. Verification

Run the Stage 49 verification suite:
```bash
npx tsx server/src/scripts/test-stage49-advertising.ts
```
