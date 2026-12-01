import React from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarDays,
  CalendarOff,
  CheckSquare,
  Clock,
  ClipboardCheck,
  LayoutDashboard,
  Megaphone,
  SlidersHorizontal,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';

interface StaffShellProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  headerActions?: React.ReactNode;
}

const STAFF_TABS = [
  { to: '/staff', label: 'Workspace', icon: LayoutDashboard, end: true },
  { to: '/staff/schedule', label: 'My Schedule', icon: CalendarDays },
  { to: '/staff/attendance', label: 'Time Clock', icon: Clock },
  { to: '/staff/availability', label: 'Availability', icon: SlidersHorizontal },
  { to: '/staff/leave-requests', label: 'Leave Requests', icon: CalendarOff },
  { to: '/staff/shift-swaps', label: 'Shift Swaps', icon: ArrowLeftRight },
  { to: '/staff/tasks', label: 'Tasks & Checklists', icon: CheckSquare },
  { to: '/staff/handovers', label: 'Handovers', icon: ClipboardCheck },
  { to: '/staff/announcements', label: 'Announcements', icon: Megaphone },
];

export const StaffShell: React.FC<StaffShellProps> = ({
  title,
  subtitle,
  children,
  headerActions,
}) => {
  const location = useLocation();

  return (
    <MainLayout>
      <PageContainer className="py-8 md:py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-600 hover:text-brand-coffee transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              Back to Dashboard
            </Link>
            <span className="text-stone-300" aria-hidden="true">/</span>
            <span className="text-xs font-medium text-stone-500 truncate">Staff Operations Portal</span>
          </div>
          <Link
            to="/organization"
            className="text-xs font-medium text-stone-600 hover:text-brand-coffee transition-colors whitespace-nowrap shrink-0"
          >
            Organization Console &rarr;
          </Link>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <h1 className="text-2xl md:text-3xl font-serif font-bold text-brand-charcoal tracking-tight">
              {title}
            </h1>
            {subtitle && <p className="text-sm text-stone-600 max-w-3xl">{subtitle}</p>}
          </div>
          {headerActions && <div className="flex flex-wrap items-center gap-2 shrink-0">{headerActions}</div>}
        </div>

        <nav
          aria-label="Staff workspace navigation"
          className="flex items-center gap-1 overflow-x-auto border-b border-stone-200 pb-px"
        >
          {STAFF_TABS.map((tab) => {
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

        <div>{children}</div>
      </PageContainer>
    </MainLayout>
  );
};
