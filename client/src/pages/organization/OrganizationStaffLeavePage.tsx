import React, { useCallback, useEffect, useState } from 'react';
import { CalendarOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import type { LeaveRequestStatus, StaffLeaveRequestItem } from '@/types/workforce';

export default function OrganizationStaffLeavePage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const canApproveLeave =
    can('APPROVE_LEAVE') && activeOrg?.status !== 'SUSPENDED';

  const [requests, setRequests] = useState<StaffLeaveRequestItem[]>([]);
  const [statusFilter, setStatusFilter] = useState<LeaveRequestStatus | ''>('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await workforceService.listOrgLeaveRequests(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        status: statusFilter || undefined,
      });
      setRequests(res.requests);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load leave requests');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReview = async (leaveId: string, approve: boolean) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.reviewLeaveRequest(activeOrg.id, leaveId, { approve });
      toast.success(`Leave request ${approve ? 'approved' : 'rejected'}`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not review leave request');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Staff Leave Requests"
      subtitle="Review and approve or decline vacation, sick, personal, unpaid, and emergency time-off requests across your branches."
    >
      <OrgWorkforceSubnav section="staff" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(['', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'] as const).map((s) => (
              <button
                key={s || 'ALL'}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
                  statusFilter === s
                    ? 'bg-brand-coffee text-white border-brand-coffee'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                {s || 'All Requests'}
              </button>
            ))}
          </div>

          <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Loading leave requests...
              </div>
            ) : requests.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-stone-500">
                <CalendarOff className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p>No leave requests match this filter.</p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 text-xs">
                {requests.map((r) => (
                  <div
                    key={r.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-brand-charcoal tabular-nums">
                        {r.member?.user?.name || 'Staff'} · {r.leaveType} ·{' '}
                        {new Date(r.startDate).toISOString().slice(0, 10)} to{' '}
                        {new Date(r.endDate).toISOString().slice(0, 10)}
                      </div>
                      <div className="text-stone-600">
                        {r.cafe?.name || 'All Branches'}
                        {r.reason ? ` · Reason: ${r.reason}` : ''}
                      </div>
                      {r.reviewedBy && (
                        <div className="text-stone-500">Reviewed by {r.reviewedBy.name}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {r.status === 'PENDING' && canApproveLeave ? (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReview(r.id, false)}
                            className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 font-medium whitespace-nowrap shrink-0"
                          >
                            Reject
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleReview(r.id, true)}
                            className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                          >
                            Approve
                          </button>
                        </>
                      ) : (
                        <span
                          className={`font-semibold ${
                            r.status === 'APPROVED'
                              ? 'text-emerald-700'
                              : r.status === 'REJECTED' || r.status === 'CANCELLED'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {r.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
