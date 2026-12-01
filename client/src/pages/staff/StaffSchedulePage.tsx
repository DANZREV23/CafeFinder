import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import {
  formatShiftWindowLocal,
  jobTitleLabel,
  type StaffShiftItem,
  type WorkforceBranchOption,
} from '@/types/workforce';

const StaffSchedulePage: React.FC = () => {
  const [shifts, setShifts] = useState<StaffShiftItem[]>([]);
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [cafeId, setCafeId] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (branchFilter?: string) => {
    setLoading(true);
    try {
      const res = await workforceService.getMySchedule({
        cafeId: branchFilter || undefined,
      });
      setShifts(res.shifts);
      setBranches(res.branches);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load schedule');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(cafeId);
  }, [cafeId, load]);

  return (
    <StaffShell
      title="My Shift Schedule"
      subtitle="Published and active shifts assigned to you across your branches, displayed in local branch time."
      headerActions={
        branches.length > 1 ? (
          <select
            value={cafeId}
            onChange={(e) => setCafeId(e.target.value)}
            aria-label="Filter schedule by branch"
            className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
          >
            <option value="">All My Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
      <div className="border border-stone-200 rounded-xl bg-white overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-stone-500">Loading your schedule...</div>
        ) : shifts.length === 0 ? (
          <div className="p-10 text-center text-sm text-stone-500">
            No published shifts scheduled yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Branch</th>
                  <th className="py-3 px-4">Hours (Local)</th>
                  <th className="py-3 px-4">Job Title</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {shifts.map((s) => (
                  <tr key={s.id} className="hover:bg-stone-50/60">
                    <td className="py-3 px-4 font-medium text-brand-charcoal tabular-nums whitespace-nowrap">
                      {s.shiftDateLocal}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-brand-charcoal">{s.cafe.name}</div>
                      <div className="text-[11px] text-stone-500">{s.timezone}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                      {formatShiftWindowLocal(s.startAtUtc, s.endAtUtc, s.timezone)}
                      {s.scheduledBreakMins > 0 ? ` (${s.scheduledBreakMins}m break)` : ''}
                    </td>
                    <td className="py-3 px-4">{jobTitleLabel(s.jobTitle)}</td>
                    <td className="py-3 px-4 font-medium">
                      <span
                        className={
                          s.status === 'CANCELLED'
                            ? 'text-red-700'
                            : s.status === 'IN_PROGRESS'
                            ? 'text-amber-700'
                            : s.status === 'COMPLETED'
                            ? 'text-emerald-700'
                            : 'text-brand-coffee'
                        }
                      >
                        {s.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-stone-600 max-w-xs truncate">{s.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </StaffShell>
  );
};

export default StaffSchedulePage;
