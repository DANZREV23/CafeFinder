import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Download } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type AttendanceCorrectionItem,
  type StaffAttendanceItem,
  type WorkforceAnalyticsResponse,
} from '@/types/workforce';

function defaultRangeStart() {
  const d = new Date(Date.now() - 29 * 86400_000);
  return d.toISOString().slice(0, 10);
}

export default function OrganizationStaffAttendancePage() {
  const { activeOrg, selectedBranchId, can } = useOrganization();
  const canApproveCorrections =
    can('APPROVE_ATTENDANCE_CORRECTIONS') && activeOrg?.status !== 'SUSPENDED';
  const canExportAttendance = can('EXPORT_ATTENDANCE');

  const [fromDate, setFromDate] = useState(defaultRangeStart());
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [records, setRecords] = useState<StaffAttendanceItem[]>([]);
  const [corrections, setCorrections] = useState<AttendanceCorrectionItem[]>([]);
  const [analytics, setAnalytics] = useState<WorkforceAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const cafeId = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const fromIso = `${fromDate}T00:00:00.000Z`;
      const toIso = `${toDate}T23:59:59.999Z`;
      const [attRes, kpiRes] = await Promise.all([
        workforceService.listOrgAttendance(activeOrg.id, { cafeId, from: fromIso, to: toIso }),
        workforceService.getWorkforceAnalytics(activeOrg.id, { cafeId, from: fromIso, to: toIso }),
      ]);
      setRecords(attRes.records);
      setCorrections(attRes.corrections);
      setAnalytics(kpiRes);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load attendance data');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId, fromDate, toDate]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReviewCorrection = async (correctionId: string, approve: boolean) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.reviewAttendanceCorrection(activeOrg.id, correctionId, { approve });
      toast.success(
        approve
          ? 'Attendance correction approved (original check-in/out preserved for audit)'
          : 'Attendance correction rejected'
      );
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Review failed');
    } finally {
      setBusy(false);
    }
  };

  const handleFlagMissingCheckouts = async () => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      const res = await workforceService.flagMissingCheckouts(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        staleHours: 16,
      });
      toast.success(`Flagged ${res.flaggedCount} stale open attendance record(s)`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to flag missing checkouts');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.exportAttendanceCsv(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        from: `${fromDate}T00:00:00.000Z`,
        to: `${toDate}T23:59:59.999Z`,
      });
      toast.success('Attendance CSV downloaded');
    } catch (err: any) {
      toast.error(err?.message || 'Export failed');
    } finally {
      setBusy(false);
    }
  };

  const pendingCorrections = corrections.filter((c) => c.status === 'PENDING');

  return (
    <OrganizationShell
      title="Attendance Monitoring, Corrections & Export"
      subtitle="Review branch check-ins, breaks, late arrivals, missing check-outs, correction approvals, and workforce analytics."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          {canApproveCorrections && (
            <button
              type="button"
              disabled={busy}
              onClick={handleFlagMissingCheckouts}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
            >
              <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Flag Missing Check-Outs
            </button>
          )}
          {canExportAttendance && (
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export Attendance CSV
            </button>
          )}
        </div>
      }
    >
      <OrgWorkforceSubnav section="staff" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Date Filter */}
          <div className="border border-stone-200 bg-white rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <label className="font-medium text-stone-700">From</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-3 py-1.5 border border-stone-300 rounded-lg tabular-nums"
            />
            <label className="font-medium text-stone-700">To</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-3 py-1.5 border border-stone-300 rounded-lg tabular-nums"
            />
          </div>

          {/* Analytics Summary Strip */}
          {analytics && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="border border-stone-200 bg-white rounded-xl p-4">
                <div className="text-xs text-stone-500">Scheduled vs Worked</div>
                <div className="text-lg font-bold font-serif text-brand-charcoal tabular-nums mt-1">
                  {analytics.totals.workedHours.toFixed(1)}h /{' '}
                  {analytics.totals.scheduledHours.toFixed(1)}h
                </div>
                <div className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                  {analytics.totals.scheduledShiftsCount} shifts scheduled
                </div>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-4">
                <div className="text-xs text-stone-500">Attendance Logs</div>
                <div className="text-lg font-bold font-serif text-brand-charcoal tabular-nums mt-1">
                  {analytics.totals.attendanceRecordsCount}
                </div>
                <div className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                  Overtime: {analytics.totals.overtimeHours.toFixed(1)}h
                </div>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-4">
                <div className="text-xs text-stone-500">Exceptions</div>
                <div className="text-lg font-bold font-serif text-brand-charcoal tabular-nums mt-1">
                  {analytics.totals.lateArrivalsCount} late ·{' '}
                  {analytics.totals.missingCheckoutsCount} missing
                </div>
                <div className="text-[11px] text-stone-500 mt-0.5">
                  Across accessible branches
                </div>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-4">
                <div className="text-xs text-stone-500">Checklist Completion</div>
                <div className="text-lg font-bold font-serif text-brand-charcoal tabular-nums mt-1">
                  {analytics.totals.checklistCompletionPercent}%
                </div>
                <div className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                  Open incidents: {analytics.totals.openIncidentsCount}
                </div>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-4">
                <div className="text-xs text-stone-500">Pending Approvals</div>
                <div className="text-lg font-bold font-serif text-brand-charcoal tabular-nums mt-1">
                  {analytics.totals.pendingLeaveRequestsCount} leave ·{' '}
                  {analytics.totals.pendingManagerSwapsCount} swaps
                </div>
                <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
                  {analytics.totals.overdueMaintenanceCount} overdue maintenance
                </div>
              </div>
            </div>
          )}

          {/* Pending Correction Queue */}
          {pendingCorrections.length > 0 && (
            <section className="border border-amber-300 bg-amber-50/60 rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-semibold text-amber-950">
                Pending Attendance Correction Requests ({pendingCorrections.length})
              </h2>
              <div className="divide-y divide-amber-200 bg-white border border-amber-200 rounded-lg text-xs">
                {pendingCorrections.map((c) => (
                  <div
                    key={c.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="font-semibold text-brand-charcoal">
                        {c.member?.user?.name || 'Staff'} · {c.attendance?.cafe?.name || 'Branch'}
                      </div>
                      <div className="text-stone-500 tabular-nums">
                        Original: {formatLocalDateTime(c.originalClockInAt)} &rarr;{' '}
                        {formatLocalDateTime(c.originalClockOutAt)}
                      </div>
                      <div className="text-stone-700 tabular-nums font-medium">
                        Proposed: {formatLocalDateTime(c.proposedClockInAt)} &rarr;{' '}
                        {formatLocalDateTime(c.proposedClockOutAt)}
                      </div>
                      <div className="text-stone-500">Reason: {c.reason}</div>
                    </div>
                    {canApproveCorrections && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReviewCorrection(c.id, false)}
                          className="px-3 py-1.5 rounded-lg border border-stone-300 text-stone-700 font-medium whitespace-nowrap shrink-0"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReviewCorrection(c.id, true)}
                          className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                        >
                          Approve Correction
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Branch Breakdown */}
          {analytics && analytics.byBranch.length > 1 && (
            <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
                Branch Workforce Summary
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-2.5 px-4">Branch</th>
                      <th className="py-2.5 px-4 text-right">Shifts</th>
                      <th className="py-2.5 px-4 text-right">Scheduled</th>
                      <th className="py-2.5 px-4 text-right">Worked</th>
                      <th className="py-2.5 px-4 text-right">Overtime</th>
                      <th className="py-2.5 px-4 text-right">Late</th>
                      <th className="py-2.5 px-4 text-right">Checklists</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {analytics.byBranch.map((b) => (
                      <tr key={b.cafeId}>
                        <td className="py-2.5 px-4 font-medium text-brand-charcoal">
                          {b.cafeName}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.scheduledShiftsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.scheduledHours.toFixed(1)}h
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.workedHours.toFixed(1)}h
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.overtimeHours.toFixed(1)}h
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.lateArrivalsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums">
                          {b.checklistCompletionPercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Attendance Log Table */}
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
              Branch Attendance Log ({records.length})
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Loading attendance records...
              </div>
            ) : records.length === 0 ? (
              <div className="p-10 text-center text-sm text-stone-500">
                No attendance logs found in this date range.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Staff</th>
                      <th className="py-3 px-4">Branch</th>
                      <th className="py-3 px-4">Clock-In</th>
                      <th className="py-3 px-4">Clock-Out</th>
                      <th className="py-3 px-4">Worked · Break · OT</th>
                      <th className="py-3 px-4">Exceptions</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 font-medium tabular-nums">
                          {r.shift?.shiftDateLocal ||
                            new Date(r.clockInAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 font-medium text-brand-charcoal">
                          {r.member?.user?.name || 'Staff'}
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
                          {(r.workedMinutes / 60).toFixed(2)}h · {r.totalBreakMinutes}m
                          {r.overtimeMinutes > 0 ? ` · +${r.overtimeMinutes}m OT` : ''}
                        </td>
                        <td className="py-3 px-4 text-stone-600">
                          {[
                            r.lateMinutes > 0 ? `Late ${r.lateMinutes}m` : '',
                            r.earlyLeaveMinutes > 0 ? `Early ${r.earlyLeaveMinutes}m` : '',
                            r.isUnscheduled ? 'Unscheduled' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'Nominal'}
                        </td>
                        <td className="py-3 px-4 font-semibold">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </OrganizationShell>
  );
}
