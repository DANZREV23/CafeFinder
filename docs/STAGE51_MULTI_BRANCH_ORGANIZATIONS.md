# Stage 51 — Multi-Branch Management, Franchise Operations & Centralized Business Control

## Overview
Stage 51 enables cafe businesses to operate multiple physical `Cafe` locations under a centralized `BusinessOrganization` account while preserving 100% compatibility with standalone single-owner cafes from Stages 1–50.

## Architecture & Data Model (`/prisma/schema.prisma`)
- **`BusinessOrganization`**: Holds business profile, slug, default currency/timezone, lifecycle status (`PENDING | ACTIVE | SUSPENDED | ARCHIVED`), owner reference, and suspension metadata.
- **`OrganizationPolicy`**: Centralized governance rules (`catalogSharingEnabled`, `branchPriceOverrideAllowed`, `consolidatedInventoryVisible`, `crossBranchTransfersEnabled`, `requireTransferApproval`, `allowOrgWidePromotions`, `loyaltyScope`, `allowBranchManagersInvite`, `allowBranchManagersExportAnalytics`, `allowStaffViewInventory`, `defaultLowStockThreshold`).
- **`OrganizationMember` & `OrganizationMemberBranchAccess`**: Role-based access control (`ORGANIZATION_OWNER`, `ORGANIZATION_ADMIN`, `OPERATIONS_MANAGER`, `FINANCE_MANAGER`, `MARKETING_MANAGER`, `BRANCH_MANAGER`, `STAFF`) with explicit branch-level permissions and anti-escalation guarantees.
- **`OrganizationInvitation`**: Cryptographically random invitation tokens stored exclusively as SHA-256 hashes, with expiration, email verification, and single-use revocation/acceptance.
- **`OrganizationCatalogProduct` & `BranchProductConfiguration`**: Central catalog templates mapped to branch `CafeProduct` rows with per-branch overrides (`useCustomPrice`, `overridePrice`, `useCustomSku`, `overrideSku`, `isAvailable`, `lockFromCatalogSync`).
- **`InventoryTransfer` & `InventoryTransferItem`**: Multi-step inter-branch stock movement workflow (`REQUESTED -> APPROVED -> IN_TRANSIT -> RECEIVED` plus `REJECTED`/`CANCELLED`) using `SELECT ... FOR UPDATE` row locking and deterministic ordering to prevent double-dispatch or race conditions, writing `TRANSFER_OUT` / `TRANSFER_IN` records to `CafeInventoryTransaction`.
- **`PromotionalCampaignBranch` & `LoyaltyProgramBranch`**: Explicit branch participation tables for organization-scoped campaigns, coupons, and loyalty programs.
- **`OrganizationAuditEvent`**: Immutable organization-level audit log recording profile updates, membership/role changes, catalog syncs, transfers, policy edits, exports, and admin moderation.

## Backend Services & APIs
- `server/src/services/organizationAuthService.ts`: Unified permission resolution & branch scoping (`22` permission keys).
- `server/src/services/organizationService.ts`: Organization CRUD, invitations, role management, ownership transfer, policies, audit log, and admin moderation.
- `server/src/services/organizationOperationsService.ts`: Branch linking/creation, shared catalog & overrides, consolidated inventory & stock transfers, branch-scoped orders/reservations/events, marketing campaigns, and loyalty scoping.
- `server/src/services/organizationAnalyticsService.ts`: Multi-branch currency-separated financial & operational BI analytics and CSV/XLSX/PDF exports.
- `server/src/routes/organization.routes.ts` (`/api/organizations/*`) & `server/src/routes/adminRoutes.ts` (`/api/admin/organizations*`).
- Backward-compatibility & isolation integrations in `discountEngineService.ts`, `marketingCampaignService.ts`, `loyaltyService.ts`, `cafeRepository.ts`, and `cafeService.ts`.

## Frontend Workspace & Admin Governance
- Context & Navigation Shell: `client/src/contexts/OrganizationContext.tsx`, `client/src/components/organization/BranchSelector.tsx`, `client/src/components/organization/OrganizationShell.tsx`.
- Organization Portal Routes (`/organization/*`, guarded by `ProtectedRoute` + backend RBAC):
  - `/organization` (`OrganizationDashboardPage`)
  - `/organization/branches` (`OrganizationBranchesPage`)
  - `/organization/members` (`OrganizationMembersPage`)
  - `/organization/products` (`OrganizationProductsPage`)
  - `/organization/inventory` (`OrganizationInventoryPage`)
  - `/organization/orders` (`OrganizationOrdersPage`)
  - `/organization/marketing` (`OrganizationMarketingPage`)
  - `/organization/analytics` (`OrganizationAnalyticsPage`)
  - `/organization/settings` (`OrganizationSettingsPage`)
- Admin Governance Console: `/admin/organizations` (`AdminOrganizationsPage`) linked in `AdminSidebar`.

## Verification
- Automated integration suite: `npx tsx server/src/scripts/test-stage51-organizations.ts`
- Type checking & bundling: `npm run lint` (`tsc --noEmit`) and `npm run build`
