import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import {
  formatShiftWindowLocal,
  jobTitleLabel,
  type ShiftSwapItem,
  type ShiftSwapPeerOption,
  type StaffShiftItem,
} from '@/types/workforce';

const StaffShiftSwapsPage: React.FC = () => {
  const [swaps, setSwaps] = useState<ShiftSwapItem[]>([]);
  const [peers, setPeers] = useState<ShiftSwapPeerOption[]>([]);
  const [myMemberId, setMyMemberId] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [myShifts, setMyShifts] = useState<StaffShiftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [shiftId, setShiftId] = useState('');
  const [toMemberId, setToMemberId] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [swapData, scheduleData] = await Promise.all([
        workforceService.getMyShiftSwaps(),
        workforceService.getMySchedule(),
      ]);
      setSwaps(swapData.swaps);
      setPeers(swapData.peers.length > 0 ? swapData.peers : scheduleData.peers);
      setMyMemberId(swapData.myMemberId);
      setOrganizationId(swapData.organizationId);

      const swappable = scheduleData.shifts.filter(
        (s) => s.status === 'PUBLISHED' || s.status === 'IN_PROGRESS'
      );
      setMyShifts(swappable);
      if (swappable.length > 0 && !shiftId) {
        setShiftId(swappable[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load shift swap requests');
    } finally {
      setLoading(false);
    }
  }, [shiftId]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedShift = myShifts.find((s) => s.id === shiftId) || null;
  const eligiblePeers = selectedShift
    ? peers.filter((p) => p.cafeId === selectedShift.cafeId)
    : peers;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftId) return toast.error('Select one of your scheduled shifts');
    if (!toMemberId) return toast.error('Select an eligible branch colleague to swap with');
    setBusy(true);
    try {
      await workforceService.createMyShiftSwap(
        {
          shiftId,
          toMemberId,
          reason: reason.trim() || undefined,
        },
        organizationId || undefined
      );
      toast.success('Swap request sent to colleague for acceptance before manager approval');
      setShowForm(false);
      setReason('');
      setToMemberId('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit swap request');
    } finally {
      setBusy(false);
    }
  };

  const handleRespond = async (swapId: string, accept: boolean) => {
    setBusy(true);
    try {
      await workforceService.respondPeerShiftSwap(
        swapId,
        accept,
        undefined,
        organizationId || undefined
      );
      toast.success(
        accept ? 'Swap accepted — sent to manager for final approval' : 'Swap declined'
      );
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to respond to shift swap');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (swapId: string) => {
    setBusy(true);
    try {
      await workforceService.cancelMyShiftSwap(swapId, organizationId || undefined);
      toast.success('Shift swap request cancelled');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not cancel swap request');
    } finally {
      setBusy(false);
    }
  };

  const incomingForMe = swaps.filter(
    (r) => r.toMemberId === myMemberId && r.status === 'PENDING_PEER'
  );

  return (
    <StaffShell
      title="Shift Swaps"
      subtitle="Propose shift swaps with eligible colleagues at your branch, respond to incoming requests, and track manager approvals."
      headerActions={
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          Request Shift Swap
        </button>
      }
    >
      <div className="space-y-6">
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="border border-stone-200 rounded-xl bg-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                New Shift Swap Request
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs text-stone-500 hover:text-stone-700"
              >
                Close
              </button>
            </div>

            {myShifts.length === 0 ? (
              <p className="text-xs text-stone-500">
                You do not have any published upcoming shifts eligible for swapping.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Your Shift *</label>
                  <select
                    required
                    value={shiftId}
                    onChange={(e) => {
                      setShiftId(e.target.value);
                      setToMemberId('');
                    }}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {myShifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.shiftDateLocal} ·{' '}
                        {formatShiftWindowLocal(s.startAtUtc, s.endAtUtc, s.timezone)} ·{' '}
                        {s.cafe.name} ({jobTitleLabel(s.jobTitle)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Swap Colleague (Same Branch) *
                  </label>
                  <select
                    required
                    value={toMemberId}
                    onChange={(e) => setToMemberId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Select branch colleague...</option>
                    {eligiblePeers.map((c) => (
                      <option key={`${c.cafeId}-${c.memberId}`} value={c.memberId}>
                        {c.member.user.name} ({jobTitleLabel(c.jobTitle)})
                      </option>
                    ))}
                  </select>
                  {eligiblePeers.length === 0 && (
                    <p className="text-[11px] text-amber-700 mt-1">
                      No other staff members are actively assigned to this branch.
                    </p>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">Reason / Notes</label>
                  <textarea
                    rows={2}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Optional note for your colleague or branch manager..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowForm(false)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium text-stone-700 whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy || eligiblePeers.length === 0}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {busy ? 'Submitting...' : 'Submit Swap Request'}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {incomingForMe.length > 0 && (
          <section className="border border-amber-300 bg-amber-50/70 rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-amber-950">
              Incoming Swap Requests Awaiting Your Response
            </h2>
            <div className="divide-y divide-amber-200 bg-white border border-amber-200 rounded-lg">
              {incomingForMe.map((r) => (
                <div
                  key={r.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-brand-charcoal">
                      {r.fromMember.user.name} wants to swap {r.shift.shiftDateLocal} (
                      {formatShiftWindowLocal(r.shift.startAtUtc, r.shift.endAtUtc, r.shift.timezone)}
                      )
                    </div>
                    <div className="text-stone-600 mt-0.5 tabular-nums">
                      {r.cafe.name} · {jobTitleLabel(r.shift.jobTitle)}
                      {r.reason ? ` · "${r.reason}"` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRespond(r.id, false)}
                      className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 font-medium hover:bg-stone-50 whitespace-nowrap shrink-0"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRespond(r.id, true)}
                      className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                    >
                      Accept Swap
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="border border-stone-200 rounded-xl bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
            Shift Swap History ({swaps.length})
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading shift swaps...</div>
          ) : swaps.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-sm text-stone-500">
              <ArrowLeftRight className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
              <p>No shift swap requests found.</p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {swaps.map((r) => {
                const isRequester = r.fromMemberId === myMemberId;
                const canCancel =
                  isRequester &&
                  (r.status === 'PENDING_PEER' || r.status === 'PENDING_MANAGER');
                return (
                  <div
                    key={r.id}
                    className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-brand-charcoal tabular-nums">
                        {r.shift.shiftDateLocal} ·{' '}
                        {formatShiftWindowLocal(
                          r.shift.startAtUtc,
                          r.shift.endAtUtc,
                          r.shift.timezone
                        )}{' '}
                        · {r.cafe.name}
                      </div>
                      <div className="text-stone-600">
                        Requested by {r.fromMember.user.name} &rarr; {r.toMember.user.name}
                        {r.reason ? ` · "${r.reason}"` : ''}
                      </div>
                      {r.managerNote && (
                        <div className="text-stone-500">Manager note: {r.managerNote}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span
                        className={`font-semibold ${
                          r.status === 'APPROVED'
                            ? 'text-emerald-700'
                            : r.status === 'REJECTED' || r.status === 'CANCELLED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {r.status.replace(/_/g, ' ')}
                      </span>
                      {canCancel && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancel(r.id)}
                          className="text-stone-600 hover:text-red-600 underline-offset-2 hover:underline"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </StaffShell>
  );
};

export default StaffShiftSwapsPage;
