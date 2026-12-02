import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardCheck,
  GitBranch,
  Layers,
  Megaphone,
  Package,
  Settings,
  ShoppingBag,
  Truck,
  Users,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { useAuth } from '@/contexts/AuthContext';
import { useOrganization } from '@/contexts/OrganizationContext';
import { BranchSelector } from './BranchSelector';
import type { OrganizationPermission } from '@/types/organization';

interface OrganizationShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
  hideBranchSelector?: boolean;
}

interface NavTab {
  to: string;
  label: string;
  icon: React.ElementType;
  end?: boolean;
  permission?: OrganizationPermission;
}

const ORG_TABS: NavTab[] = [
  { to: '/organization', label: 'Overview', icon: Building2, end: true },
  { to: '/organization/branches', label: 'Branches', icon: GitBranch },
  { to: '/organization/members', label: 'Team & Roles', icon: Users },
  { to: '/organization/products', label: 'Catalog & Overrides', icon: Layers },
  { to: '/organization/inventory', label: 'Inventory & Transfers', icon: Package, permission: 'VIEW_INVENTORY' },
  { to: '/organization/procurement', label: 'Procurement', icon: Truck, permission: 'VIEW_PROCUREMENT' },
  { to: '/organization/orders', label: 'Orders & Bookings', icon: ShoppingBag, permission: 'VIEW_ORDERS' },
  { to: '/organization/marketing', label: 'Marketing & Loyalty', icon: Megaphone, permission: 'VIEW_MARKETING' },
  { to: '/organization/analytics', label: 'Analytics & BI', icon: BarChart3, permission: 'VIEW_ANALYTICS' },
  { to: '/organization/staff', label: 'Staff & Shifts', icon: CalendarDays, permission: 'VIEW_STAFF' },
  { to: '/organization/operations', label: 'Branch Operations', icon: ClipboardCheck },
  { to: '/organization/settings', label: 'Policies & Audit', icon: Settings },
];

export const OrganizationShell: React.FC<OrganizationShellProps> = ({
  title,
  subtitle,
  children,
  headerActions,
  hideBranchSelector = false,
}) => {
  const { user } = useAuth();
  const { organizations, activeOrg, setActiveOrgId, can, loading } = useOrganization();
  const location = useLocation();

  const backHref = user?.role === 'OWNER' || user?.role === 'ADMIN' ? '/owner' : '/dashboard';
  const backLabel =
    user?.role === 'OWNER' || user?.role === 'ADMIN' ? 'Back to Owner Portal' : 'Back to Dashboard';

  const visibleTabs = ORG_TABS.filter((t) => !t.permission || can(t.permission) || !activeOrg);

  return (
    <MainLayout>
      <PageContainer className="py-8 md:py-10 space-y-6">
        {/* Back link & Organization Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to={backHref}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-brand-coffee transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              {backLabel}
            </Link>
            <span className="text-stone-300" aria-hidden="true">/</span>
            <span className="text-xs font-medium text-stone-500 truncate">
              Multi-Branch Operations
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {organizations.length > 0 && (
              <div className="flex items-center gap-2">
                <label htmlFor="active-org-select" className="text-xs font-medium text-stone-500 whitespace-nowrap">
                  Organization
                </label>
                <select
                  id="active-org-select"
                  value={activeOrg?.id || ''}
                  onChange={(e) => setActiveOrgId(e.target.value)}
                  className="px-3 py-2 text-xs font-medium text-brand-charcoal bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 whitespace-nowrap"
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} ({org.status})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeOrg && !hideBranchSelector && <BranchSelector />}
          </div>
        </div>

        {/* Header Title Row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            {activeOrg && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span className="font-medium text-brand-coffee">{activeOrg.name}</span>
                <span aria-hidden="true">·</span>
                <span>Role: {activeOrg.myRole.replace(/_/g, ' ')}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    activeOrg.status === 'ACTIVE'
                      ? 'text-emerald-700 font-medium'
                      : activeOrg.status === 'SUSPENDED'
                      ? 'text-red-700 font-medium'
                      : 'text-amber-700 font-medium'
                  }
                >
                  Status: {activeOrg.status}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeOrg.branchCount} branches</span>
              </div>
            )}
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-brand-charcoal tracking-tight">
              {title}
            </h1>
            {subtitle && <p className="text-sm text-stone-600 max-w-3xl">{subtitle}</p>}
          </div>

          {headerActions && <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>}
        </div>

        {/* Pending or Suspended Org Status Alert */}
        {activeOrg && activeOrg.status === 'PENDING' && (
          <div className="border border-amber-300 bg-amber-50 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Organization Pending Administrator Approval</p>
              <p className="mt-0.5 text-amber-800">
                You can set up your organization profile, branch drafts, and catalog now. Publishing branches publicly, running live cross-branch transfers, and launching organization campaigns unlock automatically once an administrator approves this organization.
              </p>
            </div>
          </div>
        )}

        {activeOrg && activeOrg.status === 'SUSPENDED' && (
          <div className="border border-red-300 bg-red-50 rounded-xl px-4 py-3 text-xs text-red-900 flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-semibold">Organization Suspended (Read-Only Mode)</p>
              <p className="mt-0.5 text-red-800">
                {activeOrg.suspensionReason || 'This organization has been suspended by an administrator.'} Branch listings are hidden from public discovery while historical orders, audits, and analytics remain preserved.
              </p>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        {activeOrg && (
          <nav
            aria-label="Organization workspace navigation"
            className="flex items-center gap-1 overflow-x-auto border-b border-stone-200 pb-px"
          >
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.end
                ? location.pathname === tab.to
                : location.pathname.startsWith(tab.to);
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-brand-coffee text-brand-coffee font-semibold'
                      : 'border-transparent text-stone-600 hover:text-brand-charcoal hover:border-stone-300'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                </NavLink>
              );
            })}
          </nav>
        )}

        {/* Main Viewport */}
        {loading && !activeOrg ? (
          <div className="py-16 text-center text-sm text-stone-500">Loading organization workspace...</div>
        ) : (
          <div>{children}</div>
        )}
      </PageContainer>
    </MainLayout>
  );
};
