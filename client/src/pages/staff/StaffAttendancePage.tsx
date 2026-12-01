import React, { useCallback, useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type AttendanceCorrectionItem,
  type StaffAttendanceItem,
  type WorkforceBranchOption,
} from '@/types/workforce';

const StaffAttendancePage: React.FC = () => {
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [activeAttendance, setActiveAttendance] = useState<StaffAttendanceItem | null>(null);
  const [records, setRecords] = useState<StaffAttendanceItem[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionItem[]>([]);
  const [orgId, setOrgId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState('');

  // Correction modal state
  const [correctingRecord, setCorrectingRecord] = useState<StaffAttendanceItem | null>(null);
  const [proposedClockInAt, setProposedClockInAt] = useState('');
  const [proposedClockOutAt, setProposedClockOutAt] = useState('');
  const [corrReason, setCorrReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const att = await workforceService.getMyAttendance();
      setOrgId(att.organizationId);
      setBranches(att.branches);
      if (att.branches.length > 0 && !selectedBranchId) {
        setSelectedBranchId(att.branches[0].id);
      }
      setActiveAttendance(att.activeSession);
      setRecords(att.records);
      setCorrections(att.corrections);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load attendance');
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleClockIn = async () => {
    if (!selectedBranchId) return toast.error('Select a branch');
    setBusy(true);
    try {
      await workforceService.clockIn(
        { cafeId: selectedBranchId, notes: notes.trim() || undefined },
        orgId || undefined
      );
      toast.success('Clocked in');
      setNotes('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Clock-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!activeAttendance) return;
    setBusy(true);
    try {
      await workforceService.clockOut(
        { attendanceId: activeAttendance.id, notes: notes.trim() || undefined },
        orgId || undefined
      );
      toast.success('Clocked out');
      setNotes('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Clock-out failed');
    } finally {
      setBusy(false);
    }
  };

  const handleBreakToggle = async () => {
    if (!activeAttendance) return;
    setBusy(true);
    try {
      if (activeAttendance.status === 'ON_BREAK') {
        await workforceService.endBreak(activeAttendance.id, orgId || undefined);
        toast.success('Break ended');
      } else {
        await workforceService.startBreak(
          { attendanceId: activeAttendance.id },
          orgId || undefined
        );
        toast.success('Break started');
      }
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Break update failed');
    } finally {
      setBusy(false);
    }
  };

  const openCorrection = (rec: StaffAttendanceItem) => {
    setCorrectingRecord(rec);
    setProposedClockInAt(rec.clockInAt.slice(0, 16));
    setProposedClockOutAt(rec.clockOutAt ? rec.clockOutAt.slice(0, 16) : '');
    setCorrReason('');
  };

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctingRecord || !proposedClockInAt || !corrReason.trim()) return;
    setBusy(true);
    try {
      await workforceService.requestAttendanceCorrection(
        correctingRecord.id,
        {
          proposedClockInAt: new Date(proposedClockInAt).toISOString(),
          proposedClockOutAt: proposedClockOutAt
            ? new Date(proposedClockOutAt).toISOString()
            : null,
          reason: corrReason.trim(),
        },
        orgId || undefined
      );
      toast.success('Correction request submitted for manager approval');
      setCorrectingRecord(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit correction');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell
      title="Time Clock & Attendance"
      subtitle="Server-verified clock-ins, breaks, worked hours, and attendance correction requests."
    >
      {loading ? (
        <div className="py-12 text-center text-sm text-stone-500">Loading attendance log...</div>
      ) : (
        <div className="space-y-6">
          {/* Clock Controls */}
          <div className="border border-stone-200 rounded-xl bg-white p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-stone-500">Current Session</div>
                <div className="text-base font-semibold text-brand-charcoal mt-0.5">
                  {activeAttendance
                    ? `${activeAttendance.status === 'ON_BREAK' ? 'On Break' : 'Active Shift'} at ${activeAttendance.cafe.name}`
                    : 'Not Clocked In'}
                </div>
                {activeAttendance && (
                  <div className="text-xs text-stone-500 tabular-nums mt-0.5">
                    Clocked in:{' '}
                    {formatLocalDateTime(activeAttendance.clockInAt, activeAttendance.cafe.timezone)}{' '}
                    · Break: {activeAttendance.totalBreakMinutes}m
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!activeAttendance ? (
                  <>
                    <select
                      value={selectedBranchId}
                      onChange={(e) => setSelectedBranchId(e.target.value)}
                      className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Optional note..."
                      className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      disabled={busy || !selectedBranchId}
                      onClick={handleClockIn}
                      className="px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Clock In
                    </button>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Clock-out note (optional)..."
                      className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleBreakToggle}
                      className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium hover:bg-stone-50 whitespace-nowrap shrink-0"
                    >
                      <Coffee className="w-3.5 h-3.5 inline mr-1" />
                      {activeAttendance.status === 'ON_BREAK' ? 'End Break' : 'Start Break'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleClockOut}
                      className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      Clock Out
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Attendance History */}
          <div className="border border-stone-200 rounded-xl bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
              Attendance History
            </div>
            {records.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-500">
                No attendance records recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Clock-In</th>
                      <th className="py-3 px-4">Clock-Out</th>
                      <th className="py-3 px-4">Worked</th>
                      <th className="py-3 px-4">Flags</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 font-medium tabular-nums">
                          {r.shift?.shiftDateLocal || r.clockInAt.slice(0, 10)}
                        </td>
                        <td className="py-3 px-4">{r.cafe.name}</td>
                        <td className="py-3 px-4 tabular-nums">
                          {formatLocalDateTime(r.clockInAt, r.cafe.timezone)}
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          {r.clockOutAt
                            ? formatLocalDateTime(r.clockOutAt, r.cafe.timezone)
                            : 'Open'}
                        </td>
                        <td className="py-3 px-4 tabular-nums">
                          {(r.workedMinutes / 60).toFixed(2)}h ({r.totalBreakMinutes}m break)
                          {r.overtimeMinutes > 0 ? ` · +${r.overtimeMinutes}m OT` : ''}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-stone-600">
                          {[
                            r.lateMinutes > 0 ? `Late ${r.lateMinutes}m` : '',
                            r.earlyLeaveMinutes > 0 ? `Early ${r.earlyLeaveMinutes}m` : '',
                            r.isUnscheduled ? 'Unscheduled' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'On schedule'}
                        </td>
                        <td className="py-3 px-4 font-medium">{r.status}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openCorrection(r)}
                            className="text-xs font-medium text-brand-coffee hover:underline whitespace-nowrap shrink-0"
                          >
                            Request Correction
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pending/Past Correction Requests */}
          {corrections.length > 0 && (
            <div className="border border-stone-200 rounded-xl bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
                My Attendance Correction Requests
              </div>
              <div className="divide-y divide-stone-100 text-xs">
                {corrections.map((c) => (
                  <div
                    key={c.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-medium text-brand-charcoal tabular-nums">
                        {c.attendance?.cafe?.name || 'Branch'} ·{' '}
                        {formatLocalDateTime(c.proposedClockInAt, c.attendance?.cafe?.timezone)}
                        {c.proposedClockOutAt
                          ? ` → ${formatLocalDateTime(c.proposedClockOutAt, c.attendance?.cafe?.timezone)}`
                          : ''}
                      </div>
                      <div className="text-stone-500 mt-0.5">Reason: {c.reason}</div>
                      {c.reviewerNotes && (
                        <div className="text-stone-600 mt-0.5">
                          Manager note{c.reviewedBy ? ` (${c.reviewedBy.name})` : ''}:{' '}
                          {c.reviewerNotes}
                        </div>
                      )}
                    </div>
                    <div className="font-semibold text-brand-charcoal">{c.status}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Correction Modal */}
          {correctingRecord && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <form
                onSubmit={submitCorrection}
                className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4"
              >
                <h3 className="text-base font-semibold text-brand-charcoal">
                  Request Attendance Correction ({correctingRecord.cafe.name})
                </h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">
                      Proposed Clock-In *
                    </label>
                    <input
                      required
                      type="datetime-local"
                      value={proposedClockInAt}
                      onChange={(e) => setProposedClockInAt(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">
                      Proposed Clock-Out (optional)
                    </label>
                    <input
                      type="datetime-local"
                      value={proposedClockOutAt}
                      onChange={(e) => setProposedClockOutAt(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Reason *</label>
                    <textarea
                      required
                      minLength={3}
                      rows={3}
                      value={corrReason}
                      onChange={(e) => setCorrReason(e.target.value)}
                      placeholder="Explain why an adjustment is needed..."
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCorrectingRecord(null)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Submit Correction
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </StaffShell>
  );
};

export default StaffAttendancePage;
