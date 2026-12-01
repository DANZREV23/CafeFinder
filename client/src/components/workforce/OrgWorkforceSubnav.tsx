import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';

interface SubnavProps {
  section: 'staff' | 'operations';
}

const STAFF_LINKS = [
  { to: '/organization/staff', label: 'Staff Directory', end: true },
  { to: '/organization/staff/schedule', label: 'Schedule & Templates' },
  { to: '/organization/staff/attendance', label: 'Attendance & Export' },
  { to: '/organization/staff/availability', label: 'Availability' },
  { to: '/organization/staff/leave-requests', label: 'Leave Requests' },
  { to: '/organization/staff/shift-swaps', label: 'Shift Swaps' },
];

const OPS_LINKS = [
  { to: '/organization/operations', label: 'Operations Hub', end: true },
  { to: '/organization/operations/checklists', label: 'Checklists & Tasks' },
  { to: '/organization/operations/handovers', label: 'Shift Handovers' },
  { to: '/organization/operations/incidents', label: 'Incidents & Maintenance' },
];

export const OrgWorkforceSubnav: React.FC<SubnavProps> = ({ section }) => {
  const location = useLocation();
  const links = section === 'staff' ? STAFF_LINKS : OPS_LINKS;

  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-6 border-b border-stone-200">
      {links.map((item) => {
        const active = item.end
          ? location.pathname === item.to
          : location.pathname.startsWith(item.to);
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              active
                ? 'bg-brand-coffee text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {item.label}
          </NavLink>
        );
      })}
    </div>
  );
};
