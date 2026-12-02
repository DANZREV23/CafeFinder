# CafeFinder Davao

CafeFinder Davao is a production-grade full-stack specialty coffee discovery, community review, editorial magazine, digital loyalty rewards, digital gift card, cafe merchandise online store, multi-branch franchise organization, workforce scheduling, and branch operations platform built specifically for Davao City, Philippines. It connects coffee lovers, remote workers, students, and tourists with local coffee shops through high-precision filtering, interactive Google Maps & Mapbox visualization, curated neighborhood guides, online store ordering, and side-by-side cafe comparisons—while providing verified cafe owners, multi-branch operators, branch managers, staff members, and platform administrators with customer loyalty programs, gift card & store order management, accepted payment mode controls, sandbox payment testing, business intelligence reporting, multi-branch catalog/inventory controls, shift scheduling, timeclock attendance, operational checklists/handovers/incidents, manual user administration, and automated zero-downtime deployment pipelines.

---

## 🚀 Key Features Overview

### 1. Public Discovery, Interactive Mapping & Time-Sensitive Happenings
- **Homepage Quick Discovery Pills**:
  - One-click quick-filter pills on the landing hero for **Best Coffee**, **Study Cafes**, **Fast Wi-Fi**, **Outdoor**, **Pet Friendly**, **Power Outlets**, **Quiet Spots**, **Pastries**, **Parking** (`/explore?amenities=parking`), and **Open 24/7** (`/explore?isOpen247=true`).
- **Advanced Cafe Explorer (`/explore`)**:
  - Filter by keyword (including `"24/7"`, `"24 hours"`, and `"24hrs"` queries), neighborhood/district (*Poblacion*, *Matina*, *Lanang*, *Bajada*, *Toril*, *Buhangin*, etc.), price tier (`₱` to `₱₱₱₱`), Wi-Fi speed & stability, power outlet access, noise levels (*Quiet*, *Moderate*, *Lively*), seating capacity, pet friendliness, parking, outdoor patio, real-time **"Open Now"**, and **"Open 24/7"** status with synchronized URL query parameters and removable active filter chips.
  - Sort results by rating, review count, trending popularity, or proximity.
- **Global Top-of-Page Navigation (`ScrollToTop`)**:
  - Every page visit, route change, and lazy-loaded route transition automatically starts cleanly from the top of the viewport (`0, 0`), while preserving smooth scrolling for explicit in-page `#hash` anchors.
- **Interactive Google Maps Visualizer**:
  - Full-screen map interface with custom coffee bean pins, marker clustering, viewport search as you drag, interactive cafe summary cards, geolocation ("Near Me"), and direct Google Maps turn-by-turn directions.
- **Time-Sensitive Discovery Hub & Events Calendar (`/events`, `/specials`)**:
  - **Upcoming Events**: Discover coffee cupping sessions, brewing masterclasses, barista throwdowns, latte art jams, acoustic live music, and book meetups.
  - **Active Specials & Promos**: Browse seasonal drinks, cascara cold brew promotions, afternoon happy hour espresso discounts, and pastry-coffee combos.
  - **Real-Time Urgency Badges**: Live visual badges (*"Today"*, *"Tomorrow"*, *"In 3 days"*, *"% OFF"*, *"Free Entry"*).
  - **Contextual Inquiries & RSVPs**: Direct in-card inquiry modal (`ContactCafeModal`) routing questions directly to cafe proprietors with event or special offer context automatically attached.
- **Homepage "Happening Now & Coming Soon" Showcase**:
  - Dynamic homepage feed displaying upcoming events and active specials with instant tab toggling.
- **Detailed Cafe Profiles (`/cafes/:slug`)**:
  - Flexible resolution by both URL slug and CUID database identifier (`/api/cafes/:idOrSlug`).
  - Live open/closed indicators with **Open 24/7** status priority, hero badge, 24-hour daily schedule display, current day operating hours, and split shift alerts.
  - **Accepted Payment Modes Directory Display**: Clearly showcases which payment options each cafe accepts (`All E-Wallets` — GCash, Maya, GrabPay, ShopeePay & QRPh; `All Cards` — Visa, Mastercard, JCB; and `Over the Counter` — cash & direct counter payment).
  - Verified owner badges, photo galleries with accessibility `alt` tags, food & drink menus with pricing, retail store preview, **live events & current specials showcase**, official cafe announcements, social links, community review breakdown, and algorithmic "Similar Cafes" recommendations.
- **Interactive Cafe Loyalty Section (`CafeLoyaltySection`)**:
  - Highlights active cafe loyalty programs.
  - **Smart Membership Status Detection**: Automatically displays an **"Active Member"** badge with current points balance, one-click **"Check In for Visit"**, and quick access to **"My Wallet"** if the logged-in customer is already enrolled.
  - Displays a clean **"Join Loyalty Program"** action for new customers to enroll in one click.
  - Displays available rewards at that specific cafe with point costs and direct redemption links.
- **Direct Cafe Inquiries (`ContactCafeModal`)**:
  - Allows customers and visitors to message cafe management directly regarding general questions, reservations, operating hours, private events, or dietary options.
- **Side-by-Side Cafe Comparison (`/compare`)**:
  - Compare up to 4 cafes simultaneously across aggregate ratings, workspace amenities (Wi-Fi, outlets, noise), operating hours, pricing, and amenities.
- **Editorial Magazine & Curated Lists (`/blog`, `/lists`)**:
  - Handcrafted neighborhood guides (e.g., *Davao Digital Nomad Favorites*, *Late-Night Study Spots*, *Hidden Garden Cafes*) and brewing articles with dynamic OpenGraph SEO metadata.
- **Public Rewards Catalog (`/rewards`)**:
  - Discover loyalty perks, free specialty beverages, percentage discounts, and bakery treats available across participating Davao coffee shops.
- **Progressive Web App (PWA)**:
  - Installable on iOS, Android, macOS, and Windows with offline connectivity detection, offline cached assets, and service worker background syncing.

---

### 2. Customer Loyalty & Community Member Experience (`USER` Role)
- **1-Click Quick Demo Sign-in (`/login`)**:
  - Instant demo buttons for testing as Customer (`maria@example.com` or `user@cafefinder.local`), Cafe Owner (`owner@cafefinder.local`), or System Administrator (`revero.b@agentsofvalue.com` / `admin@cafefinder.local`).
- **Customer Loyalty Hub (`/dashboard/loyalty`)**:
  - Join cafe loyalty programs with a single click.
  - Submit visit check-ins to self-report visits and earn loyalty points.
  - Real-time tracking of active points balance and lifetime earned/redeemed points per cafe.
  - Request reward redemptions and receive digital voucher codes with verification hints.
  - Cancel pending redemptions with instant point refunds.
  - View full points activity ledgers (earn, redeem, adjustment).
- **Customer Inquiry Center (`/dashboard/inquiries`)**:
  - View all submitted inquiries to cafes with unread response badges.
  - Interactive two-way message threads with cafe owners and management.
  - Ability to reply or reopen closed inquiry threads.
- **Favorites & Custom Collections (`/favorites`, `/dashboard/collections`)**:
  - Bookmark cafes with one click using unified endpoints supporting both URL parameter and JSON body payload formats (`/api/favorites/toggle`).
  - Create curated personal collections with custom titles, descriptions, and public shareable links.
- **Multi-Photo Community Reviews**:
  - Post verified ratings, multi-image galleries, and helpfulness upvotes.
  - Rate specific workspace amenities (Wi-Fi speed, noise level, outlet availability).
- **Digital Gift Card Wallet & Gifting (`/gift-cards`, `/dashboard/gift-cards`, `/gift-cards/claim`)**:
  - **Public Gift Marketplace (`/gift-cards`)**: Browse fixed-amount and custom-value digital gift cards created by participating Davao cafes.
  - **Direct Gifting Flow**: Purchase a gift card for a friend or yourself with personalized greeting messages, recipient email delivery, and clear payment instructions (GCash QR, Bank Transfer, or In-Store Counter payment).
  - **Tokenized Claim Experience (`/gift-cards/claim?token=...&id=...`)**: Recipients receive an email with a secure claim link to view their digital voucher, personal note, and redeemable balance without requiring pre-registration. One-click linking to customer account wallet.
  - **In-Store Redemption**: Secure "Show Code / QR" modal reveals the voucher code and scannable visual code directly to the barista at the counter.
  - **Statement & Ledger History**: Inspect real-time balance deductions, transaction timestamps, and authoritative ledger statements.
  - **Payment Proof Submission**: Submit GCash or bank transfer transaction reference numbers/screenshots for pending orders awaiting cafe confirmation.
- **Cafe Merchandise, Fulfillment & Customer Returns (`/shop`, `/shop/:slug`, `/cart`, `/checkout`, `/dashboard/orders`)**:
  - **Curated Retail Catalog (`/shop`)**: Browse and filter cafe-sold retail merchandise—coffee beans, ground coffee, drip bags, bottled coffee, brewing equipment, drinkware, gift sets, and packaged snacks—published by verified cafes.
  - **Product Details & Variants (`/shop/:slug`)**: Inspect multi-image galleries, product specifications, variant options (size, weight, grind), live stock availability, and cafe pickup/delivery/shipping eligibility.
  - **Persistent Shopping Cart (`/cart`)**: Add/remove items, adjust quantities or variants, and automatically group multi-cafe items into a clean **one-checkout-per-cafe** workflow with server-recalculated prices and stock validation.
  - **Pickup Scheduling & Delivery Zone Checkout (`/checkout`)**: Book timezone-aware scheduled pickup slots (honoring preparation windows, cafe opening hours, 24/7 schedules, and slot capacities) or validate local delivery addresses against configured cafe zones, radius rules, and minimum/free-delivery thresholds.
  - **Order Tracking, Secure Pickup Codes & Returns (`/dashboard/orders`, `/dashboard/orders/:orderId`)**: Track real-time `fulfillmentStatus` (`UNFULFILLED`, `PREPARING`, `READY_FOR_PICKUP`, `READY_FOR_DISPATCH`, `OUT_FOR_DELIVERY`, `SHIPPED`, `DELIVERED`, `PICKED_UP`, `FULFILLMENT_FAILED`, `CANCELLED`), reveal your unique `PK-XXXX-XXXX` pickup code safely, view public delivery tracking timelines, request itemized returns with photo evidence, track inspection results, and monitor refund confirmations.
- **Community Cafe Submissions (`/submit-cafe`)**:
  - Submit newly opened cafes using a pin-drop map picker, **Open 24/7** schedule switch, operating hours schedule builder, and photo uploader, with clear 24/7 badge previews in submission review and details views.
- **Ownership Claims (`/cafes/:slug/claim`)**:
  - Cafe proprietors can submit business verification documents (Mayor's Permit, DTI Registration) to claim their listing.

---

### 3. Verified Cafe Owner Portal (`OWNER` Role — `/owner/*`)
- **Owner Analytics Dashboard (`/owner`)**:
  - Track listing impressions, direction requests, phone calls, website clicks, favorites, and review velocity with interactive charts and automatic 30-day default date windows.
- **Multi-Location & 24/7 Schedule Management (`/owner/cafes`, `/owner/cafes/:id`)**:
  - Manage one or multiple cafe branches from a unified workspace with compact payment-mode and **24/7** badges.
  - **Quick Open 24/7 Controls**: Toggle **Open 24/7 Schedule** directly from the Manage Cafe details page (`PATCH /api/owner/cafes/:id/business` with safe partial updates), Cafe Edit page, or Operating Hours editor (`/owner/cafes/:id/hours`, which automatically fills all 7 days with `00:00`–`23:59` hours when enabled).
  - **Editable Accepted Payment Modes**: Enable or disable `All E-Wallets`, `All Cards`, and `Over the Counter` directly from the Manage Cafe details page (`PATCH /api/owner/cafes/:id/payment-modes`) with instant synchronization to the public directory.
- **Governed Change Requests**:
  - Submit proposed updates to business info (including `Open 24/7` status), hours, menus, geolocation, and amenities. Proposed changes are staged for admin review to safeguard directory integrity.
- **Digital Loyalty Program Manager (`/owner/loyalty`)**:
  - Activate or pause custom loyalty programs per cafe location.
  - Set points awarded per customer visit (e.g., 10 pts per visit) and minimum redemption thresholds.
  - Create and manage reward catalog items with point costs, redemption limits, and terms.
  - **In-Store Voucher Verification**: Search customer redemption codes at POS, review details, and mark vouchers as `REDEEMED` to prevent duplicate redemptions.
  - Approve or decline pending reward requests with custom rejection reasons.
- **Gift Cards & Digital Vouchers Hub (`/owner/gift-cards`)**:
  - **POS Quick-Redeem Terminal**: Real-time barcode or alphanumeric voucher lookup with rate-limited brute-force protection. Inspects available balance and recipient identity before applying atomic deductions with custom receipt references.
  - **Product Offerings Manager**: Create fixed denomination (₱250, ₱500, ₱1,000) or flexible custom-amount gift products with minimum and maximum bounds, configurable validity windows, and terms of service.
  - **Issued Cards & Audit Table**: Live searchable table of all issued vouchers for the cafe. Filter by status (`ACTIVE`, `PARTIALLY_REDEEMED`, `FULLY_REDEEMED`, `PENDING_PAYMENT`, `SUSPENDED`, `EXPIRED`).
  - **Payment Verification Workflow**: Review customer GCash/bank deposit references or screenshots and activate pending gift cards with automated email dispatch.
  - **Suspension & Safeguards**: Temporarily suspend or reinstate cards; prevent cross-cafe redemption and over-redemption.
  - **Financial Liability Analytics**: Monitor gross issued value, total redeemed value, outstanding liability balance, and expired breakage.
- **Events, Specials & Promos Manager (`/owner/cafes/:id/events`)**:
  - Schedule upcoming cafe happenings (Coffee Cuppings, Latte Art Throwdowns, Brewing Workshops, Live Music, Community Circles).
  - Configure event timing, venue/area, capacity, entry fee or free admission, and instant publishing.
  - Launch active specials & promotions (Seasonal Drinks, Happy Hours, Combos, Percentage Discounts) with custom terms and validity periods.
  - Broadcast official announcements with priority levels (`NORMAL`, `IMPORTANT`, `URGENT`).
  - Draft mode with instant "Publish Now" actions, deletion controls, and automated safe follower notification dispatch.
- **Owner Customer Inquiry Inbox (`/owner/inquiries`)**:
  - Centralized messaging inbox for all inquiries submitted by customers and visitors across your managed cafes.
  - Filter by cafe, category (General, Hours, Menu, Reservation, Event, Special, Wifi, Private Event, Amenities), and status (`NEW`, `READ`, `IN_PROGRESS`, `RESPONDED`, `CLOSED`).
  - Direct two-way reply interface with customer notification dispatch.
- **Online Store, Advanced Fulfillment & Customer Returns (`/owner/store`, `/owner/fulfillment`, `/owner/returns`)**:
  - **Full Product Catalog Edit & Create Modal (`/owner/store`)**: Create and edit retail products (`CafeProduct`, `CafeProductCategory`, `CafeProductVariant`) with multi-image file uploads, external cover/gallery image URLs, cover image selector, alt-text editing, inline `+ New Category` creation, SKU, pricing & compare-at pricing, product status (`DRAFT`, `PUBLISHED`, `ARCHIVED`), short tagline & full description, weight & dimensions, stock quantity & low-stock alerts, inventory tracking toggle, pickup/shipping eligibility toggles, featured product toggle, and dynamic product variants.
  - **Pickup Scheduling, Delivery Zones & Return Policy Config (`/owner/store`)**: Configure weekly `CafePickupWindow` schedules, preparation lead times, slot capacities, `Asia/Manila` timezone settings, multi-zone local delivery rules (cities, barangays, postal codes, Haversine km radius, fees, free-delivery thresholds, minimum orders), optional signed carrier webhook secrets (`CUSTOM_COURIER`), and cafe return windows/policies.
  - **Owner Fulfillment & Pickup Verification Queue (`/owner/fulfillment`)**: Dedicated queue workflow (`New`, `Preparing`, `Pickup Ready`, `Ready for Dispatch`, `In Transit`, `Completed`, `Failed/Cancelled`) with strict state-transition enforcement, counter pickup code verification (`PK-XXXX-XXXX`, 5-attempt lockout, one-time use), delivery tracking updates (public updates vs. staff-only `internalNotes`), and refund initiation/confirmation.
  - **Owner Return Review & Inventory Restocking (`/owner/returns`)**: Review itemized return requests and customer photos, approve/reject with return instructions, log item receipt, inspect returned quantities as `RESTOCKABLE` (idempotently restoring stock via `CafeInventoryTransaction`) or `NON_RESTOCKABLE` (requiring logged reason, no inventory change), and reconcile monetary/gift-card refunds.
  - Manage server-side inventory quantities, low-stock alerts, and auditable stock movement adjustments (`STOCK_RECEIVED`, `ORDER_RESERVED`, `ORDER_RELEASED`, `ORDER_FULFILLED`, `MANUAL_ADJUSTMENT`, `RETURNED`, `DAMAGED`).
- **Customer Review Engagement**:
  - Post official owner responses to customer reviews.

---

### 4. System Administration & Editorial Governance (`ADMIN` Role — `/admin/*`)
- **Modern Charcoal & Amber Admin Workspace**:
  - Categorized into `MODERATION`, `DIRECTORY`, `USERS`, `CONTENT`, and `SYSTEM`.
- **Manual User Administration & Profile Editing (`/admin/users`)**:
  - **Comprehensive Profile Editing (`UserEditModal`)**:
    - **Personal & Account Details**: Manually edit full name, email (with real-time uniqueness validation), account status (`ACTIVE`, `INACTIVE`, `SUSPENDED`), and role assignment (`USER`, `OWNER`, `ADMIN`).
    - **Biography & Avatar URL**: Update user bio with live character counters and custom avatar image links.
    - **Profile Visibility**: Toggle public display settings for community reviews and curated collections.
  - **Direct Password Reset & Override**:
    - Administrators can set a new password directly for any user account without waiting for email token roundtrips.
  - **User Discovery Preferences**:
    - Configure preferred city/district, price tiers (`₱` to `₱₱₱₱`), preferred workspace amenities (Fast Wi-Fi, Power Outlets, Quiet Study, Pet Friendly, etc.), favorite coffee brewing styles, and cafe vibes.
  - **Activity & Relational Insights**:
    - Inspect real-time counts for owned cafes, reviews written, favorites saved, curated lists, claims, and inquiries.
    - View the list of cafes currently managed by the user with direct status badges.
  - **Manual User Creation (`UserCreateModal`)**:
    - Click **"New User"** to onboard customers or cafe owners directly with pre-set roles and credentials.
  - **Administrator Safeguards**:
    - Built-in protection preventing administrators from accidentally demoting or suspending their own account if they are the sole active administrator.
- **Moderation Queues**:
  - **Cafe Submissions (`/admin/submissions`)**: Inspect submitted addresses, **Open 24/7** schedule flag, photos, and amenities. Approving a 24/7 submission automatically publishes `isOpen247: true` and seeds 7-day `00:00`–`23:59` operating hours.
  - **Owner Claims (`/admin/claims`)**: Verify submitted business permits. Approving a claim automatically upgrades the user to the `OWNER` role and assigns ownership.
  - **Reviews & Flagged Reports (`/admin/reviews`, `/admin/review-reports`)**: Review reported community content, hide policy-violating reviews, or resolve reports.
  - **Cafe Change Requests (`/admin/change-requests`)**: Compare side-by-side formatted diffs of owner modifications (including **Open 24/7** toggles) and merge approved updates to live listings.
  - **Customer Inquiries & Helpdesk (`/admin/inquiries`)**: Oversee platform inquiries and customer satisfaction.
- **Editorial CMS & Automated Scheduled Publishing**:
  - Manage articles under `/admin/blog` and curated lists under `/admin/lists`.
  - Full deep-linking support for editing existing articles (`/admin/blog/:id`) and curated lists (`/admin/lists/:id`).
  - Set publication states: `DRAFT`, `PUBLISHED`, or `SCHEDULED` for automated background publication via `schedulerService`.
  - **Revision History & Rollback**: Browse previous version snapshots with author and timestamp, and restore previous versions in one click.
- **Content Quality Audits & URL Redirects**:
  - Scan directory records for missing photos, incomplete hours, or uncategorized listings (`/admin/content/quality`).
  - Manage 301 and 302 URL redirects (`/admin/redirects`).
- **Directory & Payment Governance (`/admin/cafes`, `/admin/sandbox-payments`, `/admin/store`)**:
  - **Hours & 24/7 Flag Governance (`/admin/cafes`)**: Filter listings by **Hours** (`All Hours`, `Open 24/7`, `Standard Hours`), spot inline `24/7` indicators, and toggle `isOpen247` per cafe in one click (`PATCH /api/admin/cafes/:id/toggle-flag`).
  - **Cafe Payment Mode Toggles (`/admin/cafes`)**: Toggle `All E-Wallets`, `All Cards`, and `Over the Counter` acceptance inline for any cafe (`PATCH /api/admin/cafes/:id/payment-modes`).
  - **Admin Sandbox Payment Setup & Simulation (`/admin/sandbox-payments` & `/admin/cafes` modal)**:
    - Configure custom sandbox gateway credentials or 1-click **Auto-Generate Setup** for every payment method currently enabled on a cafe (`CafeSandboxPaymentConfig`: provider name, merchant ID, public/secret keys, test wallet/card/terminal numbers, webhook secret, callback URL, checkout instructions, and auto-approve toggle).
    - Generate simulated sandbox test transactions (`CafeSandboxPayment`) with custom/preset amounts, currency, unique reference codes (`SBX-EW-*`, `SBX-CD-*`, `SBX-OTC-*`), checkout tokens, and QRPh/3DS/OTC payloads.
    - Simulate payment lifecycle transitions (`PENDING`, `PAID`, `FAILED`) in one click, audited in `ActivityLog`. Disabled payment methods on a cafe are strictly blocked from sandbox generation until enabled.
  - **Store & Merchandise Catalog Moderation (`/admin/store`)**: Review, publish, reject, or archive retail products across participating cafes (`PATCH /api/admin/store/products/:productId/status`).
  - **Admin Orders, Fulfillment & Return Dispute Oversight (`/admin/orders`)**: Inspect cross-platform orders, fulfillment pipelines, pickup verification records, tracking timelines, active return disputes, and refund ledgers (never exposing raw secret keys, hashes, or webhook secrets). Administrators can intervene on fulfillment transitions, override disputed return statuses with documented dispute notes, initiate refunds, or confirm manual refund transfers.
- **Gift Cards Monetary Ledger Audit & Governance (`/admin/gift-cards`)**:
  - Perform authoritative verification comparing all ledger transactions against card balances.
  - Execute scheduled background jobs to expire past-due vouchers and record monetary expiration ledger entries (`expire-gift-cards`, `reconcile-gift-card-ledgers`).
- **System Health & Maintenance**:
  - Inspect server memory, uptime, database latency, and request rates (`/admin/system`).
  - Toggle global maintenance mode to display an informational screen during maintenance while allowing administrators uninterrupted access.

---

### 5. Digital Gift Cards & Monetary Ledger Architecture (Stage 44)

The platform implements an authoritative monetary-value gift card and digital voucher system strictly decoupled from the community loyalty points ledger:

- **Monetary Ledger Discipline**:
  - Every gift card maintains an append-only transaction ledger (`CafeGiftCardTransaction`) tracking `ISSUANCE`, `REDEMPTION`, `ADJUSTMENT`, `EXPIRATION`, and `REVERSAL`.
  - Authoritative balance calculation enforces that card balances are never directly mutated without a corresponding ledger entry, preventing balance drift and cross-cafe liability confusion.
  - Over-redemption prevention ensures card balances cannot become negative.
- **Provider & Manual Payment Workflow**:
  - Cards begin in `PENDING_PAYMENT` state with clear instructions (Cash at counter, GCash QR, Bank transfer).
  - Cards cannot be redeemed or claimed until the cafe owner verifies payment or payment proof is confirmed (`confirmPaymentAndIssue`).
- **Cryptographic Security Model**:
  - **Random Alphanumeric Codes**: High-entropy format (`GC-XXXX-XXXX-XXXX`) excluding ambiguous characters (`0`, `O`, `1`, `I`, `L`).
  - **SHA-256 Code Hashing**: Only the SHA-256 hash (`codeHash`) is indexed for validation lookups.
  - **AES-256-GCM Symmetric Encryption**: Used for storing encrypted raw codes (`encryptedCode`) so authorized recipients can reveal voucher codes via secure claim tokens.
  - **Masked Hints (`codeHint`)**: Short non-sensitive hints (`****-XXXX`) stored in `VARCHAR(16)` for POS lists and receipts.
  - **Anti-Brute-Force Rate Limiting**: Code verification endpoints enforce sliding-window rate limits (10 attempts per minute per IP/account).
- **Core API Endpoints**:
  - `GET /api/gift-cards/products`: Public discovery of active gift cards and custom vouchers.
  - `POST /api/gift-cards/purchase`: Initiate gift purchase (returns payment instructions, masked hint, and claim token).
  - `POST /api/gift-cards/claim`: Retrieve voucher code by secure claim token.
  - `GET /api/gift-cards/my-cards`: Customer authenticated wallet showing received and purchased gift cards.
  - `POST /api/gift-cards/:id/reveal`: Reveal decrypted voucher code for authenticated owners/recipients.
  - `POST /api/gift-cards/payments/:paymentId/proof`: Submit payment reference or deposit screenshot.
  - `GET /api/owner/gift-cards/cafes/:cafeId/cards`: Owner listing of all issued cards with status filtering.
  - `POST /api/owner/gift-cards/cafes/:cafeId/validate`: Barista POS voucher balance check.
  - `POST /api/owner/gift-cards/cafes/:cafeId/redeem`: Atomic balance deduction with receipt reference.
  - `POST /api/owner/gift-cards/payments/:paymentId/confirm`: Owner confirmation of payment.
  - `GET /api/owner/gift-cards/cafes/:cafeId/analytics`: Liability reporting (gross issued, redeemed value, breakage).
  - `GET /api/admin/gift-cards/audit`: Platform-wide ledger integrity and discrepancy audits.

---

### 6. Online Store, Payment Modes & Admin Sandbox Testing (Stage 45+)

- **Cafe Merchandise & Store Ordering Endpoints**:
  - `GET /api/shop/products`, `GET /api/shop/products/:slug`, `GET /api/shop/cafes/:slug/products`: Public catalog & cafe retail storefronts.
  - `GET/POST/PATCH/DELETE /api/cart/*`: Authenticated shopping cart operations with server-side price/stock validation.
  - `POST /api/orders/checkout`: Idempotent, transactional order creation and stock reservation enforced per cafe.
  - `GET /api/orders`, `GET /api/orders/:orderId`, `POST /api/orders/:orderId/cancel`: Customer order history and permitted cancellations.
  - `GET/POST/PATCH /api/owner/store/*`: Owner catalog, variant, inventory ledger, store settings, and order fulfillment workflows.
  - `GET /api/admin/store/products`, `PATCH /api/admin/store/products/:productId/status`: Admin merchandise moderation.
- **Accepted Payment Modes Endpoints**:
  - `PATCH /api/owner/cafes/:id/payment-modes`: Owner endpoint to enable/disable `ALL_EWALLETS`, `ALL_CARDS`, and `OVER_THE_COUNTER`.
  - `PATCH /api/admin/cafes/:id/payment-modes`: Admin endpoint to enable/disable payment modes on any cafe.
- **Admin Sandbox Payment Setup & Simulation Endpoints**:
  - `GET /api/admin/sandbox-payments`: Cross-cafe sandbox readiness matrix and recent simulated transactions.
  - `GET /api/admin/cafes/:id/sandbox-payments`: Per-cafe method slots, saved credentials, and sandbox payment logs.
  - `PUT /api/admin/cafes/:id/sandbox-payments/configs/:method`: Save or update sandbox gateway settings for an enabled payment mode.
  - `POST /api/admin/cafes/:id/sandbox-payments/configs/generate`: Auto-generate sandbox setups for one enabled method or `ALL` enabled methods on a cafe.
  - `DELETE /api/admin/cafes/:id/sandbox-payments/configs/:method`: Clear a method's sandbox setup.
  - `POST /api/admin/cafes/:id/sandbox-payments/generate`: Generate a simulated test payment (`PENDING`, `PAID`, or `FAILED`) for an enabled method.
  - `PATCH /api/admin/sandbox-payments/:paymentId/status`: Simulate status updates (`PENDING`, `PAID`, `FAILED`).

---

### 7. Stage 46 — Order Fulfillment, Delivery Tracking & Customer Returns

- **Database Migration (`20261119000000_stage46_fulfillment_returns`)**:
  - Extended `CafeStoreSettings` (pickup scheduling parameters, local delivery ETA/instructions/provider settings, webhook secret storage, return policy & refund settings), `CafeOrder` (independent `fulfillmentStatus`, pickup schedule & SHA-256/AES-256-GCM verification lock fields, immutable delivery snapshot & zone fields), `CafeOrderItem` (`returnedQuantity`, `refundedQuantity`), and `CafeInventoryTransaction` (`idempotencyKey`, `referenceType`, `referenceId`).
  - Added models: `CafePickupWindow`, `CafeDeliveryZone`, `CafeOrderTrackingEvent`, `CafeReturnRequest`, `CafeReturnItem`, `CafeReturnStatusHistory`, `CafeOrderRefund`, `CafeOrderRefundHistory`, `DeliveryProviderWebhookEvent`, and `NotificationDeduplication`.
- **Stage 46 API Endpoints**:
  - `GET /api/shop/cafes/:cafeId/pickup-slots?date=YYYY-MM-DD`: Timezone-aware pickup slot availability honoring prep time, hours/24-7 flag, and slot capacity.
  - `POST /api/shop/cafes/:cafeId/delivery/validate`: Server-authoritative local delivery zone/radius validation and fee quote.
  - `POST /api/orders/:orderId/returns`, `POST /api/orders/:orderId/returns/upload-photo`: Customer return submission with photo uploads (`/uploads/returns/*`).
  - `POST /api/returns/:returnId/cancel`, `POST /api/returns/:returnId/tracking`: Customer return cancellation & drop-off/shipment tracking.
  - `GET/PUT /api/owner/store/cafes/:cafeId/pickup-windows`, `GET/POST/PATCH/DELETE /api/owner/store/cafes/:cafeId/delivery-zones`: Owner pickup window & delivery zone configuration.
  - `GET /api/owner/store/cafes/:cafeId/fulfillment/orders`, `POST /api/owner/store/orders/:orderId/verify-pickup`, `PATCH /api/owner/store/orders/:orderId/fulfillment`, `POST /api/owner/store/orders/:orderId/tracking`: Owner fulfillment queue, secure pickup verification, state transitions, and public/internal tracking events.
  - `GET /api/owner/store/cafes/:cafeId/returns`, `GET /api/owner/store/returns/:returnId`, `PATCH /api/owner/store/returns/:returnId/status`, `POST /api/owner/store/returns/:returnId/inspect`: Owner return review & conditional inventory restocking.
  - `GET /api/owner/store/cafes/:cafeId/refunds`, `POST /api/owner/store/refunds`, `POST /api/owner/store/refunds/:refundId/confirm-manual`: Refund initiation, gift-card balance reversal, and manual transfer verification.
  - `POST /api/webhooks/delivery/:provider`: Signed HMAC-SHA256 carrier webhook ingestion with duplicate replay protection.
  - `GET /api/admin/orders`, `GET /api/admin/orders/:orderId`, `GET /api/admin/orders/analytics/summary`, `PATCH /api/admin/orders/:orderId/fulfillment`, `PATCH /api/admin/returns/:returnId/override`, `POST /api/admin/refunds`, `POST /api/admin/refunds/:refundId/confirm-manual`: Admin fulfillment & return dispute oversight.
- **Automated Maintenance Job (`fulfillment-maintenance`)**:
  - Scheduled job running every 15 minutes (and manually triggerable from `/admin/system`) that expires abandoned pickups (>24h past window), flags overdue paid unfulfilled orders (>48h), surfaces stuck returns/refunds (>7 days), flags stalled in-transit deliveries (>72h), and cleans orphaned temporary return upload files.
- **Previous Highlights Retained**:
  - **Open 24/7 Discovery, Management & Moderation (`20261118000000_cafe_open_24_7`)**, **Homepage Parking Quick Filter**, **Upgraded Owner Store Product Catalog Modal (`/owner/store`)**, and **Consistent Top-of-Page Navigation (`ScrollToTop`)**.

---

### 8. Stage 47 — Customer Support, Order Disputes & Resolution Center

- **Database Migration (`20261120000000_stage47_support_disputes`)**:
  - Added models: `SupportCase`, `SupportCaseMessage`, `SupportCaseAttachment`, `SupportCaseAssignment`, `SupportCaseStatusHistory`, `SupportCaseResolution`, and `SupportCaseSlaConfiguration`, linked cleanly to `User`, `Cafe`, `CafeInquiry`, `CafeOrder`, `CafeReturnRequest`, and `CafeOrderRefund`.
- **Centralized Support Portal & Contextual Entry Points**:
  - **Customer Support Center (`/dashboard/support`, `/dashboard/support/new`, `/dashboard/support/:caseId`)**: Open support cases or disputes linked to orders, returns, refunds, inquiries, loyalty transactions/redemptions, or gift cards, track SLA response/resolution targets, attach private evidence images, reply on case threads, reopen eligible resolved cases within 30 days, close resolved cases, or cancel unworked cases.
  - **Non-Auto-Creating Contextual Links**: Direct support links from Order Details, Payment Details, Pickup & Delivery Tracking, Return Requests, Refund Records, Loyalty Ledger & Redemptions, Gift Card Statements, and Cafe Inquiries prefill `/dashboard/support/new` without creating duplicate cases automatically.
- **Role-Scoped Collaboration & Privacy Isolation**:
  - **Two-Tier Message & Note Scopes**: Strictly separates `PUBLIC`, `OWNER_AND_ADMIN`, and `ADMIN_ONLY` messages/attachments so internal staff notes and confidential `investigationNotes` never leak to customers, and `ADMIN_ONLY` records never leak to cafe owners.
  - **Owner Support Portal (`/owner/support`)**: Scoped strictly to owned cafes with public replies, `OWNER_AND_ADMIN` internal notes, `WAITING_FOR_CUSTOMER` / `IN_PROGRESS` transitions, and mandatory-reason escalations to Admin.
  - **Admin Support & Dispute Operations (`/admin/support`)**: Real-time KPIs, SLA breach flags, multi-filter queue, staff assignments, linked order/payment/tracking/return/refund inspection snapshots, business-hours & calendar SLA target editor, and structured `SupportCaseResolution` recording (without automatically mutating order balances or issuing refunds).
- **Private Evidence Storage & Scheduled Maintenance (`support-sla-maintenance`)**:
  - Stores uploaded JPEG/PNG/WebP support attachments outside public `/uploads` (`./storage/support-attachments/`) verified via magic bytes and served exclusively through participant-authorized `GET /api/support/attachments/:attachmentId`.
  - Automated maintenance job scans active cases for breached SLAs (deduplicated via `NotificationDeduplication`) and removes orphaned temporary files older than 24 hours.

---

### 9. Stage 48 — Advanced Cafe Marketing, Campaigns, Coupons & Promotional Management

- **Database Migration (`20261121000000_stage48_marketing_promotions`)**:
  - Added models: `PromotionalCampaign`, `PromotionalCampaignProduct`, `PromotionalCampaignCategory`, `PromotionalCoupon`, `PromotionalRedemption`, `PromotionalAnalyticsEvent`, `PlatformPromotionPolicy`, and `UserMarketingPreference`.
  - Extended `CafeOrder` (`promotionDiscountAmount`, `deliveryDiscountAmount`, `appliedCampaignId`, `appliedCouponId`, `appliedCouponCode`, `promotionSnapshotJson`) and `CafeOrderItem` (`originalUnitPrice`, `discountAmount`).
- **Authoritative Server-Side Discount Engine (`discountEngineService`)**:
  - Evaluates all rules strictly server-side using fixed-point `Prisma.Decimal` math across **Percentage Discounts** (with optional max caps), **Fixed Amount Discounts**, **Free Local Delivery**, **Buy X Get Y** (discounting lowest-priced eligible items deterministically), and **Product Bundles** (`BUNDLE_FIXED_PRICE`).
  - Validates campaign schedule windows + IANA timezones, per-cafe/platform scope, minimum eligible spend, total & per-customer usage caps, customer eligibility (`ALL`, `NEW_CUSTOMERS`, `LOYALTY_MEMBERS`), product/category restrictions, and stacking policies (Gift Cards, Loyalty perks, Free Delivery).
- **Atomic Coupon Reservation & Financial Lifecycle Integrity**:
  - Coupon codes are normalized (uppercase, trimmed) and reserved as `RESERVED` atomically inside checkout transactions before transitioning to `REDEEMED` upon verified payment confirmation, `RELEASED` upon cancellation/expiration, or `REVERSED` upon full refund.
  - Owner and platform analytics strictly separate **Verified Paid Revenue** from **Pending Unpaid Orders** and exclude customer PII.
- **Public Discovery, Checkout Quote, Owner Portal, Admin Governance & Consent Controls**:
  - **Public & Customer Routes**: `/promotions`, `/promotions/:slug`, `/cafes/:slug/promotions`, `/checkout` coupon preview (`POST /api/promotions/validate`), `/profile` Marketing Communications preferences (`GET/PUT /api/users/me/marketing-preferences`), and tokenized `/unsubscribe/:token` (`POST /api/promotions/unsubscribe/:token`).
  - **Owner Portal (`/owner/marketing`)**: Campaign builder with banner uploads (`/api/owner/marketing/banners/upload`), cryptographic coupon generator (`GET /api/owner/marketing/coupons/generate-code`), stacking controls, and verified promotional analytics.
  - **Admin Portal (`/admin/promotions`)**: Cross-cafe campaign & coupon moderation, Platform-wide Campaign Builder (`scope: PLATFORM`), global `PlatformPromotionPolicy` stacking & email-frequency configuration, redemption audit logs, and `promotion-lifecycle-maintenance` scheduled job.

---

### 10. Stage 49 — Cafe Advertising, Sponsored Listings & Promotion Marketplace

- **Database Migration (`20261122000000_stage49_cafe_advertising`)**:
  - Added models: `AdvertisingPlacement`, `AdvertisingAdvertiserSettings`, `AdvertisingCampaign`, `AdvertisingCreative`, `AdvertisingInvoice`, `AdvertisingPayment`, `AdvertisingBudgetLedger`, `AdvertisingEvent`, and `AdvertisingConversion`.
- **Controlled Multi-Slot Ad Marketplace & Fair Rotation (`adServingService`)**:
  - Seeds 7 placements (`HOMEPAGE_FEATURED`, `EXPLORE_SPONSORED`, `SEARCH_SPONSORED`, `CATEGORY_SPONSORED`, `LOCATION_SPONSORED`, `PRODUCT_DISCOVERY`, `CAFE_PROFILE_PROMO`) rendered cleanly alongside (never replacing) organic discovery results with clear **Sponsored** labeling.
  - Enforces strict serving eligibility (`ACTIVE` + `APPROVED` + `PAID` or audited `adminCompApproved`, schedule window, `PUBLISHED` cafe/product, non-suspended advertiser, positive remaining budget, daily spend caps, and session frequency caps) with fair rotation scoring.
- **Viewability, Fraud Protection, Financial Integrity & Attribution (`advertisingService`)**:
  - **Genuine Viewability & Fraud Defense**: Serving endpoints never record impressions; frontend `SponsoredAdSlot` uses `IntersectionObserver` (`>=50%` visible for `>=1000ms`), paired with server-side 15-min impression / 5-min click deduplication, rapid burst fraud flagging, atomic CPC/CPM budget locks (preventing concurrent overspend), and SSRF-safe destination/media URL validation (`adUrlValidator`).
  - **Billing, Refunds & Conversion Attribution**: Server-calculated `PHP` quotes (`FIXED_DURATION`, `FIXED_PLACEMENT`, `COST_PER_CLICK`, `COST_PER_THOUSAND_IMPRESSIONS`), invoicing, manual payment proofs, admin payment verification & refunds, append-only `AdvertisingBudgetLedger`, conversion tracking (including `COMPLETED_PAID_ORDER` confirmation and order cancel/refund reversal), and zero visitor PII in owner analytics.
- **Owner & Admin Consoles & Scheduled Maintenance**:
  - **Owner Ad Console (`/owner/advertising`)**: Placement rate cards, campaign & creative builder with WebP image uploads + Desktop/Mobile preview, billing/proof submission, budget ledger, and Recharts analytics.
  - **Admin Governance (`/admin/advertising`)**: Moderation queue (with audited fee-waiver overrides), payment verification & refunds, placement rate editing, advertiser suspension, suspicious event audit log, and `advertising-lifecycle-maintenance` scheduled job (see `docs/STAGE49_CAFE_ADVERTISING.md`).

---

### 11. Stage 50 — Cafe Business Intelligence, Advanced Analytics & Executive Reporting

- **Database Migration (`20261123000000_stage50_bi_analytics`)**:
  - Added models: `AnalyticsReport`, `AnalyticsReportSchedule`, `AnalyticsReportRun`, `AnalyticsAggregationSnapshot`, and `AnalyticsDataQualityIssue`.
- **Owner BI Workspace (`/owner/analytics`)**:
  - Multi-tab BI dashboard across **Overview**, **Sales & Refunds**, **Products & Stock**, **Customers & Privacy**, **Discovery & Traffic**, **Reviews**, **Reservations & Events**, **Marketing & Ads**, **Loyalty & Support**, and **Metric Definitions**.
  - Strictly separates multiple currencies without blending, distinguishes **Gross Placed**, **Paid Revenue**, **Confirmed Refunds**, **Net Merchandise Sales**, **Gift Card Liability**, and **Non-Cash Loyalty Points**, separates **Organic Discovery** from **Verified Paid Ad Traffic**, and protects customer privacy by exposing zero PII.
  - Supports IANA timezone-aware presets (`today`, `yesterday`, `last_7_days`, `last_30_days`, `last_90_days`, `this_month`, `previous_month`, `this_year`, `previous_year`, `custom` up to 366 days) with `previous_period`, `previous_month`, and `previous_year` deltas.
- **Admin Executive BI & Data Quality Diagnostics (`/admin/analytics/executive`, `/admin/analytics/data-quality`)**:
  - Platform-wide KPIs, multi-currency financial breakdowns, verified advertising revenue, top cafes leaderboard, fulfillment & operational breakdowns, daily snapshot generation (`AnalyticsAggregationSnapshot`), and audited anomaly detection/repair workflows (`RECOMPUTE_CAFE_RATINGS`, `GENERATE_MISSING_SNAPSHOTS`, `ARCHIVE_DUPLICATE_ANALYTICS_EVENTS`).
- **Authorized Exports & Recurring Scheduled Reports (`/api/analytics/reports/*`)**:
  - Server-side `CSV` (with OWASP formula-injection sanitization), `XLSX` (`exceljs`), and `PDF` (`pdfkit`) report exports with RBAC-checked download streaming, plus recurring `DAILY`/`WEEKLY`/`MONTHLY` schedules (`bi-scheduled-reports-and-snapshots` job) that honor `UserMarketingPreference.unsubscribedAt` and deduplicate via `(scheduleId, periodKey)` (see `docs/STAGE50_BI_ANALYTICS.md`).

---

### 12. Stage 51 — Multi-Branch Organizations, Franchise Operations & Centralized Control

- **Database Migration (`20261124000000_stage51_multi_branch_organizations`)**:
  - Added models: `BusinessOrganization`, `OrganizationPolicy`, `OrganizationMember`, `OrganizationMemberBranchAccess`, `OrganizationInvitation`, `OrganizationCatalogProduct`, `BranchProductConfiguration`, `InventoryTransfer`, `InventoryTransferItem`, `PromotionalCampaignBranch`, `LoyaltyProgramBranch`, and `OrganizationAuditEvent` (while keeping standalone single-owner cafes 100% compatible).
- **Organization RBAC & Governance (`/organization/*`, `/admin/organizations`)**:
  - **7 Organization Roles & Branch Scoping**: Supports `ORGANIZATION_OWNER`, `ORGANIZATION_ADMIN`, `OPERATIONS_MANAGER`, `FINANCE_MANAGER`, `MARKETING_MANAGER`, `BRANCH_MANAGER`, and `STAFF` with `OrganizationMemberBranchAccess` branch scoping and anti-escalation guarantees.
  - **Tokenized Invitations & Policies**: SHA-256 hashed single-use email invitations, ownership transfers, immutable `OrganizationAuditEvent` logs, and centralized `OrganizationPolicy` controls (`catalogSharingEnabled`, `branchPriceOverrideAllowed`, `consolidatedInventoryVisible`, `crossBranchTransfersEnabled`, `requireTransferApproval`, `allowOrgWidePromotions`, `loyaltyScope`, etc.).
- **Multi-Branch Catalog, Row-Locked Inventory Transfers & Analytics (`/api/organizations/*`)**:
  - **Dashboard & Branches (`/organization`, `/organization/branches`)**: Link existing cafes, create new branches with IANA timezone settings, and switch scope via `BranchSelector`.
  - **Shared Catalog & Overrides (`/organization/products`)**: Sync `OrganizationCatalogProduct` templates to branch `CafeProduct` listings while respecting per-branch price/SKU overrides and sync locks.
  - **Consolidated Inventory & Inter-Branch Transfers (`/organization/inventory`)**: Track cross-branch stock levels and execute row-locked (`SELECT ... FOR UPDATE`) multi-step stock movements (`REQUESTED -> APPROVED -> IN_TRANSIT -> RECEIVED`) writing `TRANSFER_OUT` / `TRANSFER_IN` inventory ledger records.
  - **Multi-Branch Orders, Marketing & Analytics (`/organization/orders`, `/organization/marketing`, `/organization/analytics`, `/organization/settings`)**: Currency-separated multi-branch financial reporting, organization-scoped campaigns/loyalty (`PromotionalCampaignBranch`, `LoyaltyProgramBranch`), and Admin moderation console (`/admin/organizations`) (see `docs/STAGE51_MULTI_BRANCH_ORGANIZATIONS.md`).

---

### 13. Stage 52 — Multi-Branch Staff Scheduling, Workforce Management & Branch Operations

- **Database Migration (`20261125000000_stage52_workforce_operations`)**:
  - Added models: `StaffBranchAssignment`, `StaffAvailability`, `StaffLeaveRequest`, `ShiftTemplate`, `StaffShift`, `StaffShiftBreak`, `ShiftSwapRequest`, `StaffAttendance`, `AttendanceBreak`, `AttendanceCorrection`, `BranchChecklistTemplate`, `BranchChecklistTemplateItem`, `BranchChecklist`, `BranchChecklistItem`, `BranchOperationalTask`, `ShiftHandover`, `ShiftHandoverItem`, `BranchIncidentReport`, `EquipmentMaintenanceTask`, `StaffAnnouncement`, and `StaffAnnouncementRead`, plus workforce settings fields on `OrganizationPolicy`.
- **Staff Assignments & Scheduling (`/organization/staff`, `/organization/staff/schedule`)**:
  - **Branch Assignments & Transfers**: Assign existing `OrganizationMember` records to one or more branches with operational `StaffJobTitle` values (`BARISTA`, `CASHIER`, `SUPERVISOR`, `BAKER`, `KITCHEN_STAFF`, `ROASTER`, `BRANCH_MANAGER`, `OTHER`) without escalating organization permissions, and transfer staff while preserving historical assignments (`isActive = false`, `effectiveTo`).
  - **Timezone/DST-Aware Shift Scheduling**: Manage shift templates, individual/recurring/duplicated schedules, break blocks, overnight shifts crossing midnight, conflict/leave/availability warnings with audited manager override notes, and `DRAFT -> PUBLISHED -> IN_PROGRESS -> COMPLETED | CANCELLED` lifecycle states converted cleanly between branch IANA local timezones and UTC (`computeShiftUtcWindow`).
- **Availability, Leave & Two-Step Shift Swaps (`/organization/staff/availability`, `/organization/staff/leave-requests`, `/organization/staff/shift-swaps`)**:
  - Staff submit weekly `HH:mm` availability windows and date-range leave requests (`SICK`, `VACATION`, `PERSONAL`, `EMERGENCY`, `UNPAID`, `OTHER`).
  - Shift swaps enforce a two-step `PENDING_PEER -> PENDING_MANAGER -> APPROVED | REJECTED | CANCELLED` workflow with branch membership and overlap validation so peer acceptance never bypasses manager approval.
- **Row-Locked Timeclock, Attendance Corrections & CSV Exports (`/organization/staff/attendance`)**:
  - Server-timestamped clock-in, break start/end, and clock-out protected by `SELECT ... FOR UPDATE` locks against duplicate active shifts/breaks, automatic calculation of `lateMinutes`, `earlyLeaveMinutes`, `totalBreakMinutes`, `workedMinutes`, and `overtimeMinutes`, missing-checkout flagging, policy-gated unscheduled check-ins, immutable original-timestamp attendance correction requests, and OWASP-neutralized CSV exports gated by `EXPORT_ATTENDANCE`.
- **Daily Branch Operations, Handovers, Incidents & Announcements (`/organization/operations/*`)**:
  - Reusable Opening, Closing, Cleaning, Food Safety, and Equipment checklist presets and branch checklists (`OPEN -> IN_PROGRESS -> COMPLETED -> VERIFIED`) with required notes/photo validation and `409` delete protection once completed/verified.
  - Branch operational task queues, structured shift handovers (`DRAFT -> SUBMITTED -> ACKNOWLEDGED`), scheduled equipment maintenance tasks, sensitive incident privacy isolation (`isSensitive` restricted to reporter, branch manager, or `VIEW_SENSITIVE_INCIDENTS`), scoped announcements with read/acknowledgement tracking, and private evidence storage under `./storage/workforce-evidence` served via authorized endpoints.
- **Staff Self-Service Portal (`/staff/*`)**:
  - Dedicated workspace for `/staff`, `/staff/schedule`, `/staff/attendance`, `/staff/availability`, `/staff/leave-requests`, `/staff/shift-swaps`, `/staff/tasks`, `/staff/handovers`, and `/staff/announcements` backed by `/api/staff/me/*` and `/api/organization/*` (see `docs/STAGE52_WORKFORCE_OPERATIONS.md`).

---

### 14. Stage 53 — Multi-Branch Procurement, Supplier Management & Purchase Orders

- **Database Migration (`20261126000000_stage53_multi_branch_procurement`)**:
  - Added models: `Supplier`, `SupplierProduct`, `SupplierProductPriceHistory`, `PurchaseRequest`, `PurchaseRequestItem`, `PurchaseOrder`, `PurchaseOrderItem`, `PurchaseOrderBranchAllocation`, `PurchaseOrderApproval`, `PurchaseOrderStatusHistory`, `GoodsReceipt`, `GoodsReceiptItem`, `GoodsReceiptStatusHistory`, `BranchInventoryReorderConfig`, and `SupplierCommunicationEvent`, plus procurement governance settings on `OrganizationPolicy`.
- **Supplier Directory & Isolated Cost Catalog (`/organization/procurement/suppliers`, `/organization/procurement/catalog`)**:
  - Manage organization-wide suppliers (`ACTIVE`, `INACTIVE`, `SUSPENDED`, `ARCHIVED`) with normalized company name, email, and phone duplicate detection, supplier performance metrics, communication logs, multi-supplier SKU price comparison, and immutable `SupplierProductPriceHistory` without ever overwriting customer retail prices (`CafeProduct.price`).
- **Purchase Requests, POs & Approval Governance (`/organization/procurement/requests`, `/organization/procurement/orders`, `/organization/settings`)**:
  - Full internal Purchase Request workflow (`DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED | REJECTED | CANCELLED -> CONVERTED_TO_PURCHASE_ORDER`) with mandatory rejection reasons and `409` duplicate conversion protection.
  - Supports both `SINGLE_BRANCH` and `MULTI_BRANCH` branch-allocated Purchase Orders (`DRAFT -> PENDING_APPROVAL -> APPROVED -> SENT_TO_SUPPLIER -> PARTIALLY_RECEIVED | FULLY_RECEIVED -> CLOSED`), decimal-safe server-side totals, historical line price snapshots, configurable role monetary approval limits, self-approval prohibitions, dispatch emails, and PDF PO generation (`GET /api/organization/procurement/orders/:poId/pdf`).
- **Row-Locked Goods Receiving & Inventory Ledger Integration (`/organization/procurement/receiving`)**:
  - Supports partial/multiple deliveries, damaged/rejected/missing counts, batch/expiry tracking, automatic over-delivery warnings, private delivery document storage (`./storage/procurement-documents`), and `SELECT ... FOR UPDATE` + `idempotencyKey` confirmation guarantees so **only accepted `receivedQuantity > 0`** increments `CafeProduct.stockQuantity` via `STOCK_RECEIVED` inventory ledger entries.
- **Inventory Reorder Planning & Currency-Separated Reports (`/organization/procurement/reorder-planning`, `/organization/procurement/reports`)**:
  - Computes real-time reorder suggestions from available branch stock, pending open POs, and pending inter-branch `InventoryTransfer` arrivals with explicit conversion to Draft PRs/POs, alongside currency-separated branch/supplier spend reports, discrepancy logs, and OWASP-neutralized CSV exports (see `docs/STAGE53_PROCUREMENT.md`).

---

## 👥 Demo & Role Credentials

| Role | Email | Password | Primary Portal Route |
| :--- | :--- | :--- | :--- |
| **System Administrator** | `revero.b@agentsofvalue.com` | `password123` | `/admin` |
| **Admin User (Secondary)** | `admin@cafefinder.local` | `password123` | `/admin` |
| **Cafe Owner** | `owner@cafefinder.local` | `password123` | `/owner` |
| **Customer / Member** | `maria@example.com` | `password123` | `/profile` & `/dashboard/loyalty` |
| **Regular User** | `user@cafefinder.local` | `password123` | `/dashboard` |

---

## 🛠️ Detailed Installation & Setup Guide

### Option A: Fresh / New Installation (Clean Setup)

Follow these steps if you are setting up CafeFinder for the first time on a new system or environment:

#### 1. System Prerequisites
- **Node.js**: `v20.x` or `v22.x` (`Node.js v22` recommended)
- **Package Manager**: `npm v10+` **or** `Bun v1.2+` (a matching `bun.lock` is included for fast deterministic installs via `bun install --frozen-lockfile`)
- **PostgreSQL**: External PostgreSQL `15+` / Cloud SQL **or** omit external PostgreSQL to use the built-in embedded `PGlite` PostgreSQL server on port `5445` during local development
- **Git**: Installed and configured
- **Memory**: Minimum 2 GB RAM available (4 GB recommended when running the dev server, embedded PGlite, and full TypeScript/Vite builds simultaneously)

#### 2. Clone the Repository
```bash
git clone https://github.com/your-username/cafefinder.git
cd cafefinder
```

#### 3. Install Dependencies
Choose either `bun` (recommended when `bun.lock` is used) or `npm`:
```bash
# Option 1: Using Bun (uses committed bun.lock)
bun install --frozen-lockfile

# Option 2: Using npm
npm install
```

#### 4. Configure Environment Variables
Create your local environment file by copying the template:
```bash
cp .env.example .env
```

Review and customize `.env` to match your environment (for local development with the built-in embedded PostgreSQL on port `5445`, or point `DATABASE_URL` and `PRISMA_DATABASE_URL` to your PostgreSQL instance):
```env
NODE_ENV=development
PORT=3000

# Database Configuration (Embedded PGlite on 5445 for local dev, or your PostgreSQL URI)
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5445/cloud_sql_development_database?sslmode=disable"
PRISMA_DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5445/cloud_sql_development_database?sslmode=disable"

# Public URLs
CLIENT_URL="http://localhost:3000"
PUBLIC_SITE_URL="http://localhost:3000"

# Security
SESSION_SECRET="your-secure-random-session-secret-string-min-32-chars"

# Storage & Operational Settings
UPLOAD_DIR="./uploads"
SUPPORT_ATTACHMENT_MAX_MB=5
DEFAULT_LOCALE=en-PH
SUPPORTED_LOCALES=en-PH
DEFAULT_CURRENCY=PHP
APP_TIMEZONE=Asia/Manila

# Google Maps API (Optional for local map prototyping)
VITE_GOOGLE_MAPS_API_KEY="your_google_maps_api_key_here"
GOOGLE_MAPS_API_KEY="your_google_maps_api_key_here"

# Email / SMTP (Optional)
EMAIL_ENABLED=false
EMAIL_PROVIDER=smtp
SMTP_HOST=""
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=""
SMTP_PASSWORD=""
EMAIL_FROM_NAME="CafeFinder"
EMAIL_FROM_ADDRESS="noreply@example.com"
EMAIL_REPLY_TO="support@example.com"
EMAIL_BASE_URL="http://localhost:3000"
```
*(Private evidence directories `./storage/support-attachments` and `./storage/workforce-evidence`, along with `./uploads/*`, `./backups`, and `./logs`, are created automatically on startup if missing—ensure the runtime user has write permissions to the application root or configured volume mounts.)*

#### 5. Generate Prisma Client & Initialize Database Schema
Choose the step matching your database setup:

- **Using an external PostgreSQL / Cloud SQL database:**
  ```bash
  # Generate the type-safe Prisma Client
  npm run db:generate

  # Apply all SQL migrations cleanly (Stages 1–53)
  npx prisma migrate deploy
  # Or synchronize schema directly during prototyping:
  # npm run db:push
  ```
- **Using the built-in embedded `PGlite` database (local development):**
  ```bash
  # Generate the type-safe Prisma Client first
  npm run db:generate
  ```
  *(When `npm run dev` starts, the server boots the embedded PostgreSQL instance on `127.0.0.1:5445`, automatically applies additive Stage 1–53 schema migrations if needed, and seeds initial data only when the database is empty.)*

#### 6. Seed Demonstration Data (Fresh Installs Only)
Populate the database with initial Davao cafes (including 24/7 cafes), categories, amenities, articles, curated lists, retail merchandise, and demo accounts:
```bash
# Populate baseline database records (wipes existing records first)
npm run db:seed

# (Optional) Seed active events, workshops, coffee cuppings, and special promotions
npx tsx server/src/scripts/seed-events-specials.ts

# (Optional) Seed additional cafe retail merchandise & online store demo products
npx tsx server/src/scripts/seed-store.ts
```

#### 7. Build, Verify & Start the Application
- **Development Mode:**
  ```bash
  npm run dev
  ```
- **Production Build & Start:**
  ```bash
  # Generates Prisma Client, builds Vite PWA client assets, bundles dist/server.cjs, and writes release.json
  npm run build   # or: bun run build
  npm run start
  ```
- **Post-Install Smoke Check:**
  ```bash
  curl -fsS http://localhost:3000/api/health
  npm run test:smoke
  ```

Open your browser at **`http://localhost:3000`**. You can sign in using any of the credentials in the [Demo Credentials](#-demo--role-credentials) table above.

---

### Option B: Updating or Upgrading an Existing Running Application (Zero-Data-Loss Guide)

Follow this step-by-step procedure whenever you are upgrading a live or already-running CafeFinder instance (for example, adding **Stage 51 Multi-Branch Organizations**, **Stage 52 Staff Scheduling, Workforce Management & Branch Operations**, and **Stage 53 Multi-Branch Procurement, Suppliers & Purchase Orders**, or earlier Stage 45–50 features) **without losing existing cafes, users, organizations, suppliers, purchase orders, shifts, attendance ledgers, orders, gift cards, loyalty points, or uploaded media**.

> **⚠️ Critical Rule for Running Databases:** Never run `npm run db:seed`, `prisma migrate reset`, or `prisma db push --force-reset` against a live/existing database. Those commands wipe or overwrite existing records.

#### Step 1: Put Live Traffic in Maintenance Mode (Optional for Zero-Surprise Upgrades)
If users or staff members are actively submitting orders, clock-ins, or edits:
1. Sign in as an **Admin** (`/admin/system`) and toggle **Maintenance Mode** ON (admin routes remain accessible to you), **or** plan a brief rolling restart window.
2. Verify current system health before touching files:
   ```bash
   curl -fsS http://localhost:3000/api/health
   ```

#### Step 2: Create a Full Pre-Upgrade Backup (Database, Uploads & Private Storage)
Always capture a recoverable snapshot of PostgreSQL, public uploads, and private storage (`./storage/support-attachments` and `./storage/workforce-evidence`) before applying code or schema updates:
```bash
# 1. Run built-in full backup (PostgreSQL dump + uploads archive -> ./backups/)
npm run backup:all

# Or run separately:
npm run backup:db
npm run backup:uploads

# 2. Archive private attachments & workforce evidence directories if present
tar -czf ./backups/private-storage-$(date +%Y%m%d-%H%M%S).tar.gz storage/ || true
```
*If using embedded local PostgreSQL (`PGlite`), also note your `PGDATA_DIR` location (defaults to `/tmp/cafefinder_pgdata_v10`) and keep it intact.*

#### Step 3: Pull Updated Code & Review Environment Changes
```bash
# Stash any local config tweaks if needed, then pull latest code
git fetch origin
git pull origin main

# Check if new environment variables were introduced
diff -u .env .env.example || true
```
Add any newly introduced variables from `.env.example` to your `.env` without overwriting existing secrets (`DATABASE_URL`, `PRISMA_DATABASE_URL`, `SESSION_SECRET`, `JWT_SECRET`, SMTP/Google Maps keys).

#### Step 4: Install Dependencies & Run Migration Safety Checks
```bash
# Refresh dependencies cleanly from the committed lockfile
bun install --frozen-lockfile   # or: npm install

# Scan all SQL migrations for destructive DDL (DROP TABLE, TRUNCATE, etc.)
npm run migration:check
```

#### Step 5: Apply Additive Database Migrations Safely
Choose the path matching your database setup:

- **Path A — Standard / Production PostgreSQL (Managed PostgreSQL / Cloud SQL / Docker Postgres):**
  ```bash
  # Inspect migration status (look for pending migrations including:
  # - 20261112000000_cafe_store_merchandise
  # - 20261113000000_cafe_accepted_payments
  # - 20261117000000_cafe_sandbox_payments
  # - 20261118000000_cafe_open_24_7
  # - 20261119000000_stage46_fulfillment_returns
  # - 20261120000000_stage47_support_disputes
  # - 20261121000000_stage48_marketing_promotions
  # - 20261122000000_stage49_cafe_advertising
  # - 20261123000000_stage50_bi_analytics
  # - 20261124000000_stage51_multi_branch_organizations
  # - 20261125000000_stage52_workforce_operations
  # - 20261126000000_stage53_multi_branch_procurement)
  npx prisma migrate status

  # Apply all pending migrations non-destructively
  npx prisma migrate deploy

  # Regenerate the type-safe Prisma Client
  npm run db:generate
  ```
  *Note: If your existing database was originally initialized with `prisma db push` instead of `prisma migrate`, either baseline the earlier migrations with `npx prisma migrate resolve --applied <migration_name>` or run `npm run db:push && npm run db:generate` (ensure `prisma db push` shows additive changes only and never pass `--accept-data-loss`).*

- **Path B — Embedded Local PostgreSQL (`PGlite` on port `5445`):**
  1. Run `npm run db:generate` so the Prisma client matches the updated schema.
  2. When the server restarts in Step 7, `server/src/config/localDbServer.ts` automatically runs idempotent `IF NOT EXISTS` schema updates for Stage 40–53 tables (including multi-branch organizations, workforce scheduling/attendance/operations, multi-branch procurement/suppliers/purchase orders/goods receipts/reorder planning, BI reports/snapshots, advertising marketplace, promotions/coupons, support cases, fulfillment/returns/refunds, `acceptedPayments`, `cafe_sandbox_payment_configs`, and `isOpen247`) without modifying existing user or cafe records.

#### Step 6: Type-Check, Preflight Test, and Compile Production Bundles
Verify code integrity before restarting the live process:
```bash
# 1. TypeScript type-check & deployment preflight checks
npm run test

# 2. Build frontend (dist/ assets + PWA service worker), server bundle (dist/server.cjs), and release.json
npm run build   # or: bun run build
```
*(Tip for 4 GB or smaller containers running the live server + PGlite simultaneously: run client and server TypeScript checks sequentially with `NODE_OPTIONS="--max-old-space-size=1600"` rather than in parallel with Vite builds.)*

#### Step 7: Gracefully Restart the Running Application
Stop the old process cleanly so port `3000` is released, then start the updated build:

- **Using the Automated Pipeline (Recommended for Production):**
  ```bash
  # Runs preflight, backup, migration safety check, migrate deploy, build, and smoke verification
  npm run deploy
  ```
- **Using PM2 (if managed by PM2):**
  ```bash
  pm2 reload cafefinder --update-env
  ```
- **Using systemd:**
  ```bash
  sudo systemctl restart cafefinder
  ```
- **Using Docker Compose:**
  ```bash
  docker compose build --pull && docker compose up -d
  ```
- **Running in Development Mode (`npm run dev`):**
  Stop the running `tsx` process (`Ctrl+C` or `pkill -f "tsx server/src/index.ts"`) and start fresh:
  ```bash
  npm run dev
  ```
  *(The server binds port `3000` immediately and initializes database/Vite middleware cleanly via `appReadyPromise`.)*

#### Step 8: Post-Upgrade Verification Checklist
Run live checks immediately after restart:
```bash
# 1. Confirm API & database health
curl -fsS http://localhost:3000/api/health

# 2. Run automated live endpoint smoke suite
npm run test:smoke

# 3. (Optional) Verify Stage 51, 52 & 53 integration suites against a staging/dev database
npx tsx server/src/scripts/test-stage51-organizations.ts
npx tsx server/src/scripts/test-stage52-workforce.ts
npm run test:stage53
```
Then verify in the browser:
1. Public discovery (`/explore?isOpen247=true`, `/shop`, `/promotions`, `/cafes/:slug`) loads existing cafes with `acceptedPayments`, `Open 24/7` badges/schedules, and sponsored slots intact.
2. Owner portal (`/owner/cafes`, `/owner/store`, `/owner/fulfillment`, `/owner/returns`, `/owner/analytics`) loads existing stores, orders, BI reports, and campaigns without data loss.
3. Multi-branch Organization portal (`/organization`, `/organization/branches`, `/organization/inventory`, `/organization/staff`, `/organization/operations`, `/organization/procurement`, `/organization/procurement/orders`, `/organization/procurement/receiving`) and Staff portal (`/staff`, `/staff/schedule`, `/staff/attendance`) enforce branch scoping and load cleanly.
4. Admin portal (`/admin/cafes`, `/admin/orders`, `/admin/organizations`, `/admin/analytics/executive`, `/admin/sandbox-payments`) operates normally.
5. Turn **Maintenance Mode** OFF in `/admin/system` if you enabled it in Step 1.

---

## 🔄 Deployment, Upgrade & Backup Procedures

### Safe Zero-Downtime Deployment Pipeline
The application includes an automated 9-step deployment pipeline (`npm run deploy`):

```bash
# 1. Pull latest code from main branch
git pull origin main

# 2. Install any new dependencies
npm install

# 3. Execute automated deployment pipeline
npm run deploy
```

**Automated Pipeline Operations:**
1. Verifies node version, disk write permissions, and environment variables.
2. Generates pre-deployment backups of PostgreSQL and the `uploads/` directory.
3. Scans all Prisma SQL migrations for destructive operations (`DROP TABLE`, `TRUNCATE`).
4. Applies pending migrations safely via `npx prisma migrate deploy`.
5. Compiles frontend production assets and backend server bundles.
6. Executes post-deployment smoke tests against the live server.

### Automated Backups & Restoration
Create manual on-demand snapshots of database and media assets:

```bash
# Backup both PostgreSQL database and uploaded photos
npm run backup:all

# Standalone database backup
npm run backup:db

# Standalone media files archive
npm run backup:uploads

# Test backup restoration integrity in an isolated sandbox
npm run db:restore-test
```

Backups are saved to the configured `BACKUP_DIR` (defaults to `./backups`).

### Rollback Procedure
If a production deployment fails health checks, roll back immediately:

```bash
npm run rollback
```

### Automatic Versioning & Changelog (`v1.0.9+`)
Starting at baseline **`v1.0.9`**, CafeFinder tracks workspace changes automatically via SHA-256 file fingerprints (`server/src/services/versioningService.ts`):
- **Automatic Increment on Build**: Running `npm run build` / `bun run build` runs `server/src/scripts/auto-version.ts` first. When source files, Prisma schema/migrations, or package dependencies change, it increments the version (`1.0.9 -> 1.0.10`), updates `package.json`, `version-state.json`, and `release.json`, and prepends a categorized change entry to `CHANGELOG.md`. Rebuilding without changes stays idempotent.
- **CLI Commands**: Use `npm run version:check` to preview pending file changes, `npm run version:auto` to bump when changes exist, or `npm run version:bump -- --bump=minor --type=feature --note="..."` to record an explicit release note.
- **Admin Release Console (`/admin/system/deployments`)**: Displays unversioned change alerts, structured release history, raw `CHANGELOG.md`, and audited increment controls (`GET /api/admin/system/changelog`, `POST /api/admin/system/version/bump`).

---

## 📜 NPM Commands Quick Reference

| Command | Description | Safe for Existing Data? |
| :--- | :--- | :--- |
| `bun install --frozen-lockfile` | Deterministic fast dependency install using committed `bun.lock` | ✅ Yes |
| `npm run dev` | Starts dev server on port 3000 (auto-seeds **only** if database is empty) | ✅ Yes |
| `npm run build` | Auto-increments version on changes, compiles Vite frontend, Prisma client, and `dist/server.cjs` (`bun run build` also supported) | ✅ Yes |
| `npm run start` | Launches compiled production server | ✅ Yes |
| `npm run version:check` | Dry-run workspace fingerprint check showing pending changes and next target version | ✅ Yes |
| `npm run version:auto` | Auto-increments version (`1.0.9 -> 1.0.10`) and updates `CHANGELOG.md` if files changed | ✅ Yes |
| `npm run version:bump` | Records an explicit semantic version bump and updates `CHANGELOG.md` / `release.json` | ✅ Yes |
| `npm run test` | Runs TypeScript linter (`tsc --noEmit`) and deployment preflight checks | ✅ Yes |
| `npm run test:smoke` | Runs live HTTP smoke test suite against running application endpoints | ✅ Yes |
| `npm run lint` | Type-checks codebase with zero emit | ✅ Yes |
| `npm run deploy` | Full automated backup, migration check, build, and deploy pipeline | ✅ Yes |
| `npm run rollback` | Reverts to last verified backup build | ✅ Yes |
| `npx tsx server/src/scripts/test-auto-version.ts` | Runs isolated verification suite for change-detection auto-versioning starting at `v1.0.9` | ✅ Yes |
| `npm run backup:all` | Creates complete snapshot of PostgreSQL data and uploads directory | ✅ Yes |
| `npm run db:restore-test`| Validates database backup restoration integrity in sandbox | ✅ Yes |
| `npm run db:push` | Synchronizes additive Prisma schema changes with database (avoid `--accept-data-loss` on prod) | ✅ Yes |
| `npm run db:generate` | Regenerates Prisma TypeScript client types | ✅ Yes |
| `npm run migration:check` | Scans all Prisma SQL migrations for destructive DDL operations | ✅ Yes |
| `npx prisma migrate deploy` | Applies pending SQL migrations non-destructively in production | ✅ Yes |
| `npx tsx server/src/scripts/seed-events-specials.ts` | Seeds upcoming cuppings, latte art throwdowns, workshops, and active specials | ✅ Yes |
| `npx tsx server/src/scripts/seed-store.ts` | Seeds sample retail cafe store products, categories, and variants | ✅ Yes |
| `npx tsx server/src/scripts/test-stage44-giftcards.ts` | Runs the full 11-step Stage 44 gift cards and monetary ledger lifecycle test suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage46-fulfillment-returns.ts` | Runs the Stage 46 fulfillment, pickup verification, delivery zone, webhook, return inspection & refund suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage47-support-disputes.ts` | Runs the Stage 47 support cases, privacy isolation, attachments, SLA & dispute resolution suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage48-promotions.ts` | Runs the Stage 48 promotional campaign, server-side discount engine, coupon & redemption suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage49-advertising.ts` | Runs the Stage 49 sponsored ad placements, viewability/fraud protection, billing & attribution suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage50-bi.ts` | Runs the Stage 50 Business Intelligence, multi-currency, privacy, CSV/XLSX/PDF export, schedule & data quality suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage51-organizations.ts` | Runs the Stage 51 multi-branch organizations, RBAC, shared catalog & row-locked inventory transfer suite | ✅ Yes |
| `npx tsx server/src/scripts/test-stage52-workforce.ts` | Runs the Stage 52 workforce scheduling, timeclock/breaks, checklists, handovers, incidents & privacy suite | ✅ Yes |
| `npm run test:stage53` | Runs the Stage 53 multi-branch procurement, supplier catalog, purchase order approval, goods receiving & reorder planning suite | ✅ Yes |
| `npx tsx server/src/scripts/test-loyalty.ts` | Runs the loyalty rewards and check-in visit test suite | ✅ Yes |
| `npm run db:seed` | Wipes and populates fresh demonstration records | ⚠️ **Fresh installs only** |

---

## 🔒 Security & Privacy Best Practices

- **Dual Authentication**: Client requests automatically pass JWT bearer tokens via the `fetchApi` utility, with HTTP-only cookie failover for resilient cross-context authentication.
- **Multi-Branch RBAC & Privacy Isolation**: Organization permissions remain strictly separate from operational staff job titles, `BRANCH_MANAGER` access is scoped to assigned branches, sensitive incident reports (`isSensitive`) are restricted to authorized roles, and support attachments (`./storage/support-attachments`) plus workforce evidence (`./storage/workforce-evidence`) live outside public `/uploads` behind authenticated download endpoints.
- **CSV Export Hardening & Input Sanitization**: All user-submitted text is sanitized via `sanitize-html` and validated against `Zod` schemas, while attendance and analytics CSV exports neutralize spreadsheet formula-injection prefixes.
- **Image Optimization & Metadata Scrubbing**: Uploaded images are re-encoded and resized using `Sharp` to strip sensitive EXIF GPS data and reduce bandwidth usage.
- **Rate Limiting**: Critical endpoints (login, registration, check-ins, voucher redemptions, review submissions, inquiries) are protected by IP and user rate limiters.
- **Admin Privilege Guardrails**: Self-lockout safeguards prevent administrators from demoting or suspending their own account if they are the sole active administrator.

---

*CafeFinder Davao — Built for specialty coffee discovery, community trust, and cafe operations.*
