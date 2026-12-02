import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  Layers,
  LayoutDashboard,
  PackageCheck,
  RefreshCw,
  ShoppingCart,
} from 'lucide-react';

const SUBNAV_ITEMS = [
  { to: '/organization/procurement', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/organization/procurement/suppliers', label: 'Suppliers', icon: Building2 },
  { to: '/organization/procurement/catalog', label: 'Catalog & Pricing', icon: Layers },
  { to: '/organization/procurement/requests', label: 'Purchase Requests', icon: FileText },
  { to: '/organization/procurement/orders', label: 'Purchase Orders', icon: ShoppingCart },
  { to: '/organization/procurement/receiving', label: 'Receiving', icon: PackageCheck },
  { to: '/organization/procurement/reorder-planning', label: 'Reorder Planning', icon: RefreshCw },
  { to: '/organization/procurement/reports', label: 'Reports & Export', icon: BarChart3 },
];

export const ProcurementSubnav: React.FC = () => {
  const location = useLocation();

  return (
    <div className="bg-white border border-stone-200 rounded-xl px-2 py-1.5 mb-6 overflow-x-auto">
      <nav aria-label="Procurement module navigation" className="flex items-center gap-1 min-w-max">
        {SUBNAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.end
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-brand-coffee text-white'
                  : 'text-stone-600 hover:text-brand-charcoal hover:bg-stone-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
};

export function formatMoney(amount: number | null | undefined, currency = 'PHP'): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) return '—';
  return `${currency} ${Number(amount).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function statusTextClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'APPROVED':
    case 'FULLY_RECEIVED':
    case 'CONFIRMED':
    case 'CONVERTED_TO_PURCHASE_ORDER':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'SENT_TO_SUPPLIER':
    case 'PARTIALLY_RECEIVED':
    case 'UNDER_REVIEW':
    case 'SUBMITTED':
    case 'PENDING_APPROVAL':
      return 'text-amber-800 bg-amber-50 border-amber-200';
    case 'SUSPENDED':
    case 'REJECTED':
    case 'CANCELLED':
      return 'text-red-700 bg-red-50 border-red-200';
    case 'INACTIVE':
    case 'ARCHIVED':
    case 'CLOSED':
    case 'DRAFT':
    default:
      return 'text-stone-700 bg-stone-100 border-stone-200';
  }
}

export const StatusLabel: React.FC<{ status: string }> = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium border rounded ${statusTextClass(
      status
    )}`}
  >
    {status.replace(/_/g, ' ')}
  </span>
);

export const EmptyStateBox: React.FC<{
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ title, description, action }) => (
  <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-2">
    <ClipboardCheck className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
    <h3 className="text-sm font-semibold text-brand-charcoal">{title}</h3>
    <p className="text-xs text-stone-500 max-w-md mx-auto">{description}</p>
    {action && <div className="pt-2">{action}</div>}
  </div>
);
