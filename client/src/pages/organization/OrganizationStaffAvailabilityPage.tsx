import React, { useCallback, useEffect, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import { DAY_OF_WEEK_LABELS, type StaffAvailabilityItem } from '@/types/workforce';

export default function OrganizationStaffAvailabilityPage() {
  const { activeOrg, selectedBranchId } = useOrganization();
  const [items, setItems] = useState<StaffAvailabilityItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await workforceService.listOrgAvailability(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
      });
      setItems(res.availabilities);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load staff availability');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <OrganizationShell
      title="Staff Availability Overview"
      subtitle="Review recurring weekly windows and preferred/unavailable day blocks declared by branch staff."
    >
      <OrgWorkforceSubnav section="staff" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
            Submitted Weekly Availability ({items.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading availability...</div>
          ) : items.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-sm text-stone-500">
              <SlidersHorizontal className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
              <p>No availability preferences declared for this scope yet.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                    <th className="py-3 px-4">Staff Member</th>
                    <th className="py-3 px-4">Branch Scope</th>
                    <th className="py-3 px-4">Day of Week</th>
                    <th className="py-3 px-4">Hours</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {items.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-semibold text-brand-charcoal">
                        {a.member?.user?.name || 'Staff'}
                      </td>
                      <td className="py-3 px-4">{a.cafe?.name || 'All assigned branches'}</td>
                      <td className="py-3 px-4 tabular-nums">
                        {DAY_OF_WEEK_LABELS[a.dayOfWeek] || `Day ${a.dayOfWeek}`}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {a.startTimeLocal}–{a.endTimeLocal}
                      </td>
                      <td className="py-3 px-4 font-medium">
                        {a.isAvailable ? (
                          <span className="text-emerald-700">Available</span>
                        ) : (
                          <span className="text-red-700">Unavailable</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-stone-600">{a.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </OrganizationShell>
  );
}
