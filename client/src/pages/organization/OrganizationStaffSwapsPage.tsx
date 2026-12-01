import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatShiftWindowLocal,
  jobTitleLabel,
  type ShiftSwapItem,
  type ShiftSwapStatus,
} from '@/types/workforce';

const STATUS_OPTIONS: Array<{ value: ShiftSwapStatus | ''; label: string }> = [
  { value: '', label: 'All Swaps' },
  { value: 'PENDING_MANAGER', label: 'Awaiting Manager' },
  { value: 'PENDING_PEER', label: 'Awaiting Peer' },
  { value: 'APPROVED', label: 'Approved' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function OrganizationStaffSwapsPage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const orgApprovePerm = can('APPROVE_SHIFT_SWAPS') && activeOrg?.status !== 'SUSPENDED';

  const [swaps, setSwaps] = useState<ShiftSwapItem[]>([]);
  const [canApproveSwaps, setCanApproveSwaps] = useState(orgApprovePerm);
  const [statusFilter, setStatusFilter] = useState<ShiftSwapStatus | ''>('');
  const [managerNotes, setManagerNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await workforceService.listOrgSwaps(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        status: statusFilter || undefined,
      });
      setSwaps(res.swaps);
      setCanApproveSwaps(res.canApproveSwaps && activeOrg.status !== 'SUSPENDED');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load shift swap requests');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, activeOrg?.status, selectedBranchId, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReview = async (swapId: string, approve: boolean) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.reviewShiftSwap(activeOrg.id, swapId, {
        approve,
        managerNote: managerNotes[swapId]?.trim() || undefined,
      });
      toast.success(approve ? 'Shift swap approved and roster updated' : 'Shift swap rejected');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not process shift swap review');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Shift Swap Approvals"
      subtitle="Approve or reject peer-accepted shift swaps with automatic cross-branch overlap and leave verification."
    >
      <OrgWorkforceSubnav section="staff" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value || 'ALL'}
                type="button"
                onClick={() => setStatusFilter(opt.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
                  statusFilter === opt.value
                    ? 'bg-brand-coffee text-white border-brand-coffee'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">Loading shift swaps...</div>
            ) : swaps.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-stone-500">
                <ArrowLeftRight className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p>No shift swap requests found for this scope.</p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 text-xs">
                {swaps.map((s) => {
                  const canAct = canApproveSwaps && s.status === 'PENDING_MANAGER';
                  return (
                    <div
                      key={s.id}
                      className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="font-semibold text-brand-charcoal tabular-nums">
                          {s.shift.shiftDateLocal} ·{' '}
                          {formatShiftWindowLocal(s.shift.startAtUtc, s.shift.endAtUtc, s.shift.timezone)}{' '}
                          ({s.shift.timezone}) · {s.cafe.name}
                        </div>
                        <div className="text-stone-700">
                          <span className="font-medium">{s.fromMember.user.name}</span> &rarr;{' '}
                          <span className="font-medium">{s.toMember.user.name}</span> ·{' '}
                          {jobTitleLabel(s.shift.jobTitle)}
                          {s.reason ? ` · "${s.reason}"` : ''}
                        </div>
                        {s.peerNote && (
                          <div className="text-stone-500">Peer note: {s.peerNote}</div>
                        )}
                        {s.managerNote && (
                          <div className="text-stone-500">
                            Manager note{s.managerReviewedBy ? ` (${s.managerReviewedBy.name})` : ''}:{' '}
                            {s.managerNote}
                          </div>
                        )}
                        {s.status === 'PENDING_PEER' && (
                          <div className="text-amber-700">
                            Waiting for {s.toMember.user.name} to accept before manager approval
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {canAct ? (
                          <>
                            <input
                              type="text"
                              value={managerNotes[s.id] || ''}
                              onChange={(e) =>
                                setManagerNotes((prev) => ({ ...prev, [s.id]: e.target.value }))
                              }
                              placeholder="Optional decision note..."
                              className="px-2.5 py-1.5 border border-stone-300 rounded-lg text-xs w-44"
                            />
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReview(s.id, false)}
                              className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 font-medium hover:bg-stone-50 whitespace-nowrap shrink-0"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReview(s.id, true)}
                              className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              Approve Swap
                            </button>
                          </>
                        ) : (
                          <span
                            className={`font-semibold ${
                              s.status === 'APPROVED'
                                ? 'text-emerald-700'
                                : s.status === 'REJECTED' || s.status === 'CANCELLED'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            {s.status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
