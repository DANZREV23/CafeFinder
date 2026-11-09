# CafeFinder Davao

CafeFinder Davao is a production-grade full-stack specialty coffee discovery, community review, editorial magazine, digital loyalty rewards, and cafe operations platform built specifically for Davao City, Philippines. It connects coffee lovers, remote workers, students, and tourists with local coffee shops through high-precision filtering, interactive Google Maps visualization, curated neighborhood guides, and side-by-side cafe comparisons—while providing verified cafe owners and platform administrators with customer loyalty programs, real-time analytics, event scheduling, direct customer inquiries, editorial publishing governance, media management, manual user administration, and automated zero-downtime deployment pipelines.

---

## 🚀 Key Features Overview

### 1. Public Discovery, Interactive Mapping & Time-Sensitive Happenings
- **Advanced Cafe Explorer (`/explore`)**:
  - Filter by keyword, neighborhood/district (*Poblacion*, *Matina*, *Lanang*, *Bajada*, *Toril*, *Buhangin*, etc.), price tier (`₱` to `₱₱₱₱`), Wi-Fi speed & stability, power outlet access, noise levels (*Quiet*, *Moderate*, *Lively*), seating capacity, pet friendliness, parking, outdoor patio, and real-time **"Open Now"** operating status.
  - Sort results by rating, review count, trending popularity, or proximity.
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
  - Live open/closed indicators with current day operating hours and split shift alerts.
  - Verified owner badges, photo galleries with accessibility `alt` tags, food & drink menus with pricing, **live events & current specials showcase**, official cafe announcements, social links, community review breakdown, and algorithmic "Similar Cafes" recommendations.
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
- **Community Cafe Submissions (`/submit-cafe`)**:
  - Submit newly opened cafes using a pin-drop map picker, operating hours schedule builder, and photo uploader.
- **Ownership Claims (`/cafes/:slug/claim`)**:
  - Cafe proprietors can submit business verification documents (Mayor's Permit, DTI Registration) to claim their listing.

---

### 3. Verified Cafe Owner Portal (`OWNER` Role — `/owner/*`)
- **Owner Analytics Dashboard (`/owner`)**:
  - Track listing impressions, direction requests, phone calls, website clicks, favorites, and review velocity with interactive charts and automatic 30-day default date windows.
- **Multi-Location Management (`/owner/cafes`)**:
  - Manage one or multiple cafe branches from a unified workspace.
- **Governed Change Requests**:
  - Submit proposed updates to hours, menus, geolocation, and amenities. Proposed changes are staged for admin review to safeguard directory integrity.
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
  - **Cafe Submissions (`/admin/submissions`)**: Inspect submitted addresses, photos, and amenities. Approve to publish or reject with constructive feedback.
  - **Owner Claims (`/admin/claims`)**: Verify submitted business permits. Approving a claim automatically upgrades the user to the `OWNER` role and assigns ownership.
  - **Reviews & Flagged Reports (`/admin/reviews`, `/admin/review-reports`)**: Review reported community content, hide policy-violating reviews, or resolve reports.
  - **Cafe Change Requests (`/admin/change-requests`)**: Compare side-by-side diffs of owner modifications and merge approved updates to live listings.
  - **Customer Inquiries & Helpdesk (`/admin/inquiries`)**: Oversee platform inquiries and customer satisfaction.
- **Editorial CMS & Automated Scheduled Publishing**:
  - Manage articles under `/admin/blog` and curated lists under `/admin/lists`.
  - Full deep-linking support for editing existing articles (`/admin/blog/:id`) and curated lists (`/admin/lists/:id`).
  - Set publication states: `DRAFT`, `PUBLISHED`, or `SCHEDULED` for automated background publication via `schedulerService`.
  - **Revision History & Rollback**: Browse previous version snapshots with author and timestamp, and restore previous versions in one click.
- **Content Quality Audits & URL Redirects**:
  - Scan directory records for missing photos, incomplete hours, or uncategorized listings (`/admin/content/quality`).
  - Manage 301 and 302 URL redirects (`/admin/redirects`).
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
- **Node.js**: `v20.x` or `v22.x` (Node.js v22 recommended)
- **npm**: `v10.x` or higher
- **Git**: Installed and configured
- **Memory**: Minimum 2 GB RAM available

#### 2. Clone the Repository
```bash
git clone https://github.com/your-username/cafefinder.git
cd cafefinder
```

#### 3. Install All Dependencies
```bash
npm install
```

#### 4. Configure Environment Variables
Create your local environment file by copying the template:
```bash
cp .env.example .env
```

Ensure the key variables in `.env` are configured:
```env
PORT=3000
NODE_ENV=development
APP_URL=http://localhost:3000

# Database Configuration (Defaults to embedded local PostgreSQL)
DATABASE_URL="postgresql://postgres:postgres@localhost:5445/cafefinder?schema=public"

# Authentication Security
JWT_SECRET=your-secure-random-jwt-secret-string-min-32-chars
JWT_EXPIRES_IN=7d
COOKIE_SECRET=your-secure-cookie-signing-secret

# Google Maps API (Optional for local map prototyping)
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
```

#### 5. Initialize Database Schema & Generate Prisma Client
```bash
# Push schema structure to the local database
npm run db:push

# Generate the type-safe Prisma Client
npm run db:generate
```

#### 6. Seed Demonstration Data
Populate the database with initial Davao cafes, categories, amenities, articles, curated lists, and demo accounts:
```bash
# Populate baseline database records
npm run db:seed

# (Optional) Seed active events, workshops, coffee cuppings, and special promotions
npx tsx server/src/scripts/seed-events-specials.ts
```

#### 7. Start the Development Server
```bash
npm run dev
```

Open your browser at **`http://localhost:3000`**. You can sign in using any of the credentials in the [Demo Credentials](#-demo--role-credentials) table above.

---

### Option B: Existing / Upgrading Installation (Preserving Data)

Follow these steps when pulling recent updates or upgrading an existing CafeFinder installation to ensure zero data loss:

#### 1. Pull the Latest Code
```bash
git pull origin main
```

#### 2. Install New or Updated Dependencies
```bash
npm install
```

#### 3. Synchronize Additive Schema Changes (Non-Destructive)
Synchronize any new database columns or relations (such as user preferences or inquiry normalizations) without modifying or erasing existing user and cafe records:
```bash
# Safely push schema adjustments
npm run db:push

# Regenerate Prisma Client types
npm run db:generate
```

#### 4. Run Deployment Preflight & Integrity Verification
Confirm that your database connection, writable directories, and migration safety checks pass cleanly:
```bash
# Runs TypeScript compiler check and preflight validation
npm run test
```

#### 5. Launch the Server
- **For Development**:
  ```bash
  npm run dev
  ```
- **For Production**:
  ```bash
  npm run build
  npm run start
  ```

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

---

## 📜 NPM Commands Quick Reference

| Command | Description | Safe for Existing Data? |
| :--- | :--- | :--- |
| `npm run dev` | Starts dev server on port 3000 (auto-seeds **only** if database is empty) | ✅ Yes |
| `npm run build` | Compiles Vite frontend, Prisma client, and backend bundle | ✅ Yes |
| `npm run start` | Launches compiled production server | ✅ Yes |
| `npm run test` | Runs TypeScript linter (`tsc --noEmit`) and deployment preflight checks | ✅ Yes |
| `npm run test:smoke` | Runs live HTTP smoke test suite against running application endpoints | ✅ Yes |
| `npm run lint` | Type-checks codebase with zero emit | ✅ Yes |
| `npm run deploy` | Full automated backup, migration check, build, and deploy pipeline | ✅ Yes |
| `npm run rollback` | Reverts to last verified backup build | ✅ Yes |
| `npm run backup:all` | Creates complete snapshot of PostgreSQL data and uploads directory | ✅ Yes |
| `npm run db:restore-test`| Validates database backup restoration integrity in sandbox | ✅ Yes |
| `npm run db:push` | Synchronizes additive Prisma schema changes with database | ✅ Yes |
| `npm run db:generate` | Regenerates Prisma TypeScript client types | ✅ Yes |
| `npx tsx server/src/scripts/seed-events-specials.ts` | Seeds upcoming cuppings, latte art throwdowns, workshops, and active specials | ✅ Yes |
| `npx tsx server/src/scripts/test-stage44-giftcards.ts` | Runs the full 11-step Stage 44 gift cards and monetary ledger lifecycle test suite | ✅ Yes |
| `npx tsx server/src/scripts/test-loyalty.ts` | Runs the loyalty rewards and check-in visit test suite | ✅ Yes |
| `npm run db:seed` | Wipes and populates fresh demonstration records | ⚠️ **Fresh installs only** |

---

## 🔒 Security & Privacy Best Practices

- **Dual Authentication**: Client requests automatically pass JWT bearer tokens via the `fetchApi` utility, with HTTP-only cookie failover for resilient cross-context authentication.
- **Input Sanitization & Validation**: All user-submitted review texts, descriptions, and comments are sanitized using `sanitize-html` and validated against strict `Zod` schemas.
- **Image Optimization & Metadata Scrubbing**: Uploaded images are re-encoded and resized using `Sharp` to strip sensitive EXIF GPS data and reduce bandwidth usage.
- **Rate Limiting**: Critical endpoints (login, registration, check-ins, voucher redemptions, review submissions, inquiries) are protected by IP and user rate limiters.
- **Admin Privilege Guardrails**: Self-lockout safeguards prevent administrators from demoting or suspending their own account if they are the sole active administrator.

---

*CafeFinder Davao — Built for specialty coffee discovery, community trust, and cafe operations.*
