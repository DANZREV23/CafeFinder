# CafeFinder Changelog

All notable updates, new features, fixes, and automatic build version increments are documented in this file.
Versioning follows Semantic Versioning (`MAJOR.MINOR.PATCH`), starting from baseline **`v1.0.9`** with automatic change-detection increments during builds and releases.

## [1.0.10] - 2026-12-01 (auto-patch)
- **Summary**: Aligned Admin Panel sidebar and footer Moderation Dashboard version labels with live release metadata and package version.
- **Previous Version**: `v1.0.9` -> `v1.0.10`
- **Triggered By**: auto-build
- **Fingerprint**: `0ff5c5b2e7df`
- **Fixed Scope**: Frontend (4), Backend (0), Database (0), Config (1)
  - **Modified** (5): `client/src/components/admin/AdminLayout.tsx`, `client/src/components/admin/AdminSidebar.tsx`, `client/src/pages/admin/AdminDeploymentsPage.tsx`, `client/src/vite-env.d.ts`, `vite.config.ts`

## [1.0.9] - 2026-11-30 (baseline)
- **Summary**: Baseline release establishing CafeFinder v1.0.9 with Stage 51 Multi-Branch Organizations, Stage 52 Workforce Management & Branch Operations, dependency/build hardening, updated documentation, and automated change-detection versioning.
- **Added**:
  - **Automatic Version Increment & Changelog Engine** (`server/src/services/versioningService.ts`, `server/src/scripts/auto-version.ts`): Tracks SHA-256 fingerprints across frontend, backend, database schema/migrations, and build configuration; automatically increments semantic versions (`1.0.9 -> 1.0.10 -> ...`) whenever changes are detected during builds or manual updates and documents changed files in `CHANGELOG.md`, `version-state.json`, `package.json`, and `release.json`.
  - **Admin Release & Changelog Controls** (`GET /api/admin/system/changelog`, `POST /api/admin/system/version/bump`, `AdminDeploymentsPage`): Displays unversioned change alerts, structured release history, raw `CHANGELOG.md`, and audited version increment controls.
  - **Stage 52 Multi-Branch Staff Scheduling, Workforce Management & Branch Operations**: Staff branch assignments/transfers, timezone/DST-aware shift scheduling, availability/leave requests, two-step shift swaps, row-locked timeclock & corrections, checklists/tasks/handovers/incidents, private evidence storage (`./storage/workforce-evidence`), and `/staff/*` + `/organization/*` portals.
- **Fixed**:
  - Removed unused heavy dependencies (`firebase`, `firebase-admin`, `@google/genai`, `@react-google-maps/api`, `@radix-ui/react-label`) and stale lockfiles to streamline `bun install --frozen-lockfile` and prevent `exit code 127` build failures.
  - Guarded `import.meta.url` in `server/prisma/seed.ts` for CommonJS bundle compatibility (`dist/server.cjs`).
  - Aligned `StaffJobTitle` and `AttendanceCorrectionStatus` frontend types with Prisma enums and resolved client TypeScript issues (`OrganizationBranchesPage`, `AdminSystemPage`, `CafeMap`).
- **Updated**:
  - Updated `README.md` with Stage 51–52 features, fresh installation instructions, and zero-data-loss upgrade guides.
