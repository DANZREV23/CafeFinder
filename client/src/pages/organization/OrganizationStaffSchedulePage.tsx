import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatShiftWindowLocal,
  STAFF_JOB_TITLES,
  type OrgMemberWorkforceItem,
  type ShiftTemplateItem,
  type StaffingAlertItem,
  type StaffJobTitle,
  type StaffShiftItem,
} from '@/types/workforce';

function mondayOfWeek(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay();
  const offset = day === 0 ? -6 : 1 - day;
  dt.setUTCDate(dt.getUTCDate() + offset);
  return dt.toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export default function OrganizationStaffSchedulePage() {
  const { activeOrg, selectedBranchId, accessibleBranches, can } = useOrganization();
  const canManageSchedule = can('MANAGE_SCHEDULES') && activeOrg?.status !== 'SUSPENDED';
  const canPublishSchedule = can('PUBLISH_SCHEDULES') && activeOrg?.status !== 'SUSPENDED';

  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(new Date().toISOString().slice(0, 10));
  const [shifts, setShifts] = useState<StaffShiftItem[]>([]);
  const [staffingAlerts, setStaffingAlerts] = useState<StaffingAlertItem[]>([]);
  const [templates, setTemplates] = useState<ShiftTemplateItem[]>([]);
  const [members, setMembers] = useState<OrgMemberWorkforceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Create Shift modal/panel
  const [showCreateShift, setShowCreateShift] = useState(false);
  const [shiftCafeId, setShiftCafeId] = useState('');
  const [shiftTemplateId, setShiftTemplateId] = useState('');
  const [shiftJobTitle, setShiftJobTitle] = useState<StaffJobTitle>('BARISTA');
  const [shiftDateLocal, setShiftDateLocal] = useState(new Date().toISOString().slice(0, 10));
  const [shiftStart, setShiftStart] = useState('08:00');
  const [shiftEnd, setShiftEnd] = useState('16:00');
  const [shiftBreakMins, setShiftBreakMins] = useState(30);
  const [shiftMemberIds, setShiftMemberIds] = useState<string[]>([]);
  const [shiftNotes, setShiftNotes] = useState('');
  const [publishNow, setPublishNow] = useState(false);
  const [overrideConflict, setOverrideConflict] = useState(false);

  // Template modal
  const [showTemplates, setShowTemplates] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplJobTitle, setTplJobTitle] = useState<StaffJobTitle>('BARISTA');
  const [tplStart, setTplStart] = useState('07:00');
  const [tplEnd, setTplEnd] = useState('15:00');
  const [tplBreak, setTplBreak] = useState(30);
  const [tplHeadcount, setTplHeadcount] = useState(2);

  // Recurring modal
  const [showRecurring, setShowRecurring] = useState(false);
  const [recCafeId, setRecCafeId] = useState('');
  const [recStartDate, setRecStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [recEndDate, setRecEndDate] = useState(addDaysYmd(new Date().toISOString().slice(0, 10), 13));
  const [recDays, setRecDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [recStart, setRecStart] = useState('08:00');
  const [recEnd, setRecEnd] = useState('16:00');
  const [recJobTitle, setRecJobTitle] = useState<StaffJobTitle>('BARISTA');
  const [recMemberIds, setRecMemberIds] = useState<string[]>([]);
  const [recPublishNow, setRecPublishNow] = useState(false);

  // Duplicate week modal
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [dupCafeId, setDupCafeId] = useState('');
  const [dupTargetStart, setDupTargetStart] = useState(
    addDaysYmd(mondayOfWeek(new Date().toISOString().slice(0, 10)), 7)
  );

  const rangeStart =
    viewMode === 'week'
      ? mondayOfWeek(anchorDate)
      : `${anchorDate.slice(0, 7)}-01`;
  const rangeEnd =
    viewMode === 'week'
      ? addDaysYmd(rangeStart, 6)
      : addDaysYmd(
          `${anchorDate.slice(0, 7)}-01`,
          new Date(
            Number(anchorDate.slice(0, 4)),
            Number(anchorDate.slice(5, 7)),
            0
          ).getDate() - 1
        );

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const branchFilter = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const [shiftRes, tplRes, staffRes] = await Promise.all([
        workforceService.listOrgShifts(activeOrg.id, {
          cafeId: branchFilter,
          fromDate: rangeStart,
          toDate: rangeEnd,
        }),
        workforceService.listShiftTemplates(activeOrg.id, branchFilter),
        workforceService.listStaffAssignments(activeOrg.id),
      ]);
      setShifts(shiftRes.shifts);
      setStaffingAlerts(shiftRes.staffingAlerts);
      setTemplates(tplRes.templates);
      setMembers(staffRes.members);
      const defaultBranch = branchFilter || accessibleBranches[0]?.id || '';
      if (!shiftCafeId && defaultBranch) setShiftCafeId(defaultBranch);
      if (!recCafeId && defaultBranch) setRecCafeId(defaultBranch);
      if (!dupCafeId && defaultBranch) setDupCafeId(defaultBranch);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load branch schedule');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId, rangeStart, rangeEnd]);

  useEffect(() => {
    load();
  }, [load]);

  const applyTemplate = (tid: string) => {
    setShiftTemplateId(tid);
    const tpl = templates.find((t) => t.id === tid);
    if (tpl) {
      setShiftJobTitle(tpl.defaultJobTitle);
      setShiftStart(tpl.startTimeLocal);
      setShiftEnd(tpl.endTimeLocal);
      setShiftBreakMins(tpl.defaultBreakMinutes);
      if (tpl.cafeId) setShiftCafeId(tpl.cafeId);
    }
  };

  const toggleSelection = (id: string, list: string[], setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((u) => u !== id) : [...list, id]);
  };

  const handleCreateShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !shiftCafeId || shiftMemberIds.length === 0) {
      return toast.error('Select a branch and at least one staff member');
    }
    setBusy(true);
    try {
      let created = 0;
      const allWarnings: string[] = [];
      for (const memberId of shiftMemberIds) {
        const res = await workforceService.createShift(activeOrg.id, {
          cafeId: shiftCafeId,
          memberId,
          templateId: shiftTemplateId || null,
          jobTitle: shiftJobTitle,
          shiftDateLocal,
          startTimeLocal: shiftStart,
          endTimeLocal: shiftEnd,
          scheduledBreakMins: Number(shiftBreakMins) || 0,
          notes: shiftNotes.trim() || undefined,
          publishImmediately: publishNow && canPublishSchedule,
          allowConflictOverride: overrideConflict,
        });
        created += 1;
        if (res.warnings?.length) allWarnings.push(...res.warnings);
      }
      if (allWarnings.length > 0) {
        toast(Array.from(new Set(allWarnings)).join(' · '), { icon: '!' });
      }
      toast.success(`Created ${created} shift(s)`);
      setShowCreateShift(false);
      setShiftMemberIds([]);
      setShiftNotes('');
      setOverrideConflict(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create shift');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !tplName.trim()) return;
    setBusy(true);
    try {
      await workforceService.createShiftTemplate(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : null,
        name: tplName.trim(),
        defaultJobTitle: tplJobTitle,
        startTimeLocal: tplStart,
        endTimeLocal: tplEnd,
        defaultBreakMinutes: Number(tplBreak) || 0,
        requiredHeadcount: Number(tplHeadcount) || 1,
      });
      toast.success('Shift template created');
      setTplName('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create template');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTemplate = async (templateId: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.deleteShiftTemplate(activeOrg.id, templateId);
      toast.success('Template removed');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete template');
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !recCafeId || recMemberIds.length === 0 || recDays.length === 0) {
      return toast.error('Select branch, days of week, and staff');
    }
    setBusy(true);
    try {
      const res = await workforceService.createRecurringShifts(activeOrg.id, {
        cafeId: recCafeId,
        memberIds: recMemberIds,
        jobTitle: recJobTitle,
        startDate: recStartDate,
        endDate: recEndDate,
        daysOfWeek: recDays,
        startTimeLocal: recStart,
        endTimeLocal: recEnd,
        publishImmediately: recPublishNow && canPublishSchedule,
      });
      toast.success(
        `Generated ${res.createdCount} shift(s)${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped due to conflicts)` : ''
        }`
      );
      setShowRecurring(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Recurring generation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDuplicateWeek = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !dupCafeId) return;
    setBusy(true);
    try {
      const res = await workforceService.duplicateSchedule(activeOrg.id, {
        cafeId: dupCafeId,
        sourceFromDate: mondayOfWeek(anchorDate),
        sourceToDate: addDaysYmd(mondayOfWeek(anchorDate), 6),
        targetFromDate: dupTargetStart,
      });
      toast.success(
        `Duplicated ${res.createdCount} draft shift(s) to week of ${dupTargetStart}${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
        }`
      );
      setShowDuplicate(false);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Duplicate failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishDrafts = async () => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      const res = await workforceService.publishShifts(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        fromDate: rangeStart,
        toDate: rangeEnd,
      });
      toast.success(`Published ${res.publishedCount} shift(s) and notified assigned staff`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Publish failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelShift = async (shiftId: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.cancelShift(activeOrg.id, shiftId, 'Cancelled by manager');
      toast.success('Shift cancelled');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Cancel failed');
    } finally {
      setBusy(false);
    }
  };

  // Group shifts by date
  const daysInView: string[] = [];
  let cursor = rangeStart;
  while (cursor <= rangeEnd && daysInView.length < 35) {
    daysInView.push(cursor);
    cursor = addDaysYmd(cursor, 1);
  }
  const shiftsByDate = new Map<string, StaffShiftItem[]>();
  shifts.forEach((s) => {
    const arr = shiftsByDate.get(s.shiftDateLocal) || [];
    arr.push(s);
    shiftsByDate.set(s.shiftDateLocal, arr);
  });

  const draftCount = shifts.filter((s) => s.status === 'DRAFT').length;

  return (
    <OrganizationShell
      title="Staff Scheduling & Shift Templates"
      subtitle="Build weekly or monthly rosters, generate recurring shifts, avoid leave & overlap conflicts, and publish shifts to branch teams."
      headerActions={
        canManageSchedule || canPublishSchedule ? (
          <div className="flex flex-wrap items-center gap-2">
            {canManageSchedule && (
              <>
                <button
                  type="button"
                  onClick={() => setShowTemplates((v) => !v)}
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
                >
                  Shift Templates ({templates.length})
                </button>
                <button
                  type="button"
                  onClick={() => setShowRecurring((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
                >
                  <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
                  Recurring
                </button>
                <button
                  type="button"
                  onClick={() => setShowDuplicate((v) => !v)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Duplicate Week
                </button>
              </>
            )}
            {canPublishSchedule && draftCount > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handlePublishDrafts}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                Publish Drafts ({draftCount})
              </button>
            )}
            {canManageSchedule && (
              <button
                type="button"
                onClick={() => setShowCreateShift((v) => !v)}
                className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Add Shift
              </button>
            )}
          </div>
        ) : undefined
      }
    >
      <OrgWorkforceSubnav section="staff" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Staffing warnings */}
          {staffingAlerts.length > 0 && (
            <div className="border border-amber-300 bg-amber-50 rounded-xl px-4 py-3 text-xs text-amber-950 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                Minimum Staffing Shortfall Warnings ({staffingAlerts.length})
              </div>
              <ul className="list-disc pl-5 space-y-0.5 tabular-nums">
                {staffingAlerts.map((w, idx) => (
                  <li key={idx}>
                    {w.shiftDateLocal} · {w.cafeName} ({w.templateName}): {w.scheduledHeadcount}/
                    {w.requiredHeadcount} assigned (short by {w.shortfall})
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Create Shift Panel */}
          {showCreateShift && canManageSchedule && (
            <form
              onSubmit={handleCreateShift}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">Assign Shift</h2>
                <button
                  type="button"
                  onClick={() => setShowCreateShift(false)}
                  className="text-stone-500"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Template (optional)</label>
                  <select
                    value={shiftTemplateId}
                    onChange={(e) => applyTemplate(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Custom shift</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.startTimeLocal}–{t.endTimeLocal})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={shiftCafeId}
                    onChange={(e) => setShiftCafeId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {accessibleBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Job Title *</label>
                  <select
                    value={shiftJobTitle}
                    onChange={(e) => setShiftJobTitle(e.target.value as StaffJobTitle)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {STAFF_JOB_TITLES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Date (Local) *</label>
                  <input
                    required
                    type="date"
                    value={shiftDateLocal}
                    onChange={(e) => setShiftDateLocal(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Start Time *</label>
                  <input
                    required
                    type="time"
                    value={shiftStart}
                    onChange={(e) => setShiftStart(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    End Time * {shiftEnd <= shiftStart ? '(Overnight +1d)' : ''}
                  </label>
                  <input
                    required
                    type="time"
                    value={shiftEnd}
                    onChange={(e) => setShiftEnd(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Break (Minutes)</label>
                  <input
                    type="number"
                    min={0}
                    max={240}
                    value={shiftBreakMins}
                    onChange={(e) => setShiftBreakMins(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1.5">
                  Select Staff Members * ({shiftMemberIds.length} selected)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 border border-stone-200 rounded-lg">
                  {members.map((m) => (
                    <label
                      key={m.id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-stone-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={shiftMemberIds.includes(m.id)}
                        onChange={() =>
                          toggleSelection(m.id, shiftMemberIds, setShiftMemberIds)
                        }
                        className="rounded border-stone-300"
                      />
                      <span className="truncate">{m.user.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <input
                  type="text"
                  value={shiftNotes}
                  onChange={(e) => setShiftNotes(e.target.value)}
                  placeholder="Optional shift instructions..."
                  className="px-3 py-2 border border-stone-300 rounded-lg"
                />
                <div className="flex flex-wrap items-center gap-4">
                  {canPublishSchedule && (
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishNow}
                        onChange={(e) => setPublishNow(e.target.checked)}
                        className="rounded border-stone-300"
                      />
                      <span>Publish immediately &amp; notify staff</span>
                    </label>
                  )}
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideConflict}
                      onChange={(e) => setOverrideConflict(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Override approved leave warning</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateShift(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Create Shift(s)
                </button>
              </div>
            </form>
          )}

          {/* Templates Panel */}
          {showTemplates && (
            <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">Shift Templates</h2>
                <button
                  type="button"
                  onClick={() => setShowTemplates(false)}
                  className="text-stone-500"
                >
                  Close
                </button>
              </div>
              {canManageSchedule && (
                <form onSubmit={handleCreateTemplate} className="grid grid-cols-2 md:grid-cols-6 gap-3 items-end">
                  <div className="col-span-2">
                    <label className="block font-medium text-stone-700 mb-1">Template Name *</label>
                    <input
                      required
                      type="text"
                      value={tplName}
                      onChange={(e) => setTplName(e.target.value)}
                      placeholder="Morning Opener"
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Role</label>
                    <select
                      value={tplJobTitle}
                      onChange={(e) => setTplJobTitle(e.target.value as StaffJobTitle)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                    >
                      {STAFF_JOB_TITLES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Start</label>
                    <input
                      type="time"
                      value={tplStart}
                      onChange={(e) => setTplStart(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">End</label>
                    <input
                      type="time"
                      value={tplEnd}
                      onChange={(e) => setTplEnd(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Min Staff</label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={tplHeadcount}
                        onChange={(e) => setTplHeadcount(Number(e.target.value))}
                        className="w-16 px-2 py-2 border border-stone-300 rounded-lg tabular-nums"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex-1 px-3 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="divide-y divide-stone-100">
                {templates.map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <span className="font-semibold text-brand-charcoal">{t.name}</span>
                      <span className="text-stone-400 mx-1.5">·</span>
                      <span className="tabular-nums">
                        {t.startTimeLocal}–{t.endTimeLocal}
                      </span>
                      <span className="text-stone-400 mx-1.5">·</span>
                      <span>{t.defaultJobTitle.replace(/_/g, ' ')}</span>
                      <span className="text-stone-400 mx-1.5">·</span>
                      <span className="tabular-nums">
                        Min {t.requiredHeadcount} · Break {t.defaultBreakMinutes}m
                      </span>
                    </div>
                    {canManageSchedule && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteTemplate(t.id)}
                        className="text-red-600 hover:text-red-700 p-1"
                        title="Delete template"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Recurring Generator */}
          {showRecurring && canManageSchedule && (
            <form
              onSubmit={handleGenerateRecurring}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Generate Recurring Shifts
                </h2>
                <button
                  type="button"
                  onClick={() => setShowRecurring(false)}
                  className="text-stone-500"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    value={recCafeId}
                    onChange={(e) => setRecCafeId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {accessibleBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Start Date *</label>
                  <input
                    required
                    type="date"
                    value={recStartDate}
                    onChange={(e) => setRecStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">End Date *</label>
                  <input
                    required
                    type="date"
                    value={recEndDate}
                    onChange={(e) => setRecEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Job Title</label>
                  <select
                    value={recJobTitle}
                    onChange={(e) => setRecJobTitle(e.target.value as StaffJobTitle)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {STAFF_JOB_TITLES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={recStart}
                    onChange={(e) => setRecStart(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">End Time</label>
                  <input
                    type="time"
                    value={recEnd}
                    onChange={(e) => setRecEnd(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-stone-700 mr-2">Days:</span>
                {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((lbl, idx) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      setRecDays((prev) =>
                        prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]
                      )
                    }
                    className={`px-2.5 py-1 rounded border font-medium ${
                      recDays.includes(idx)
                        ? 'bg-brand-coffee text-white border-brand-coffee'
                        : 'bg-white text-stone-700 border-stone-300'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-medium text-stone-700 mb-1">Staff Members *</label>
                <div className="flex flex-wrap gap-2">
                  {members.map((m) => (
                    <label
                      key={m.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-stone-200 rounded-lg cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={recMemberIds.includes(m.id)}
                        onChange={() =>
                          toggleSelection(m.id, recMemberIds, setRecMemberIds)
                        }
                        className="rounded border-stone-300"
                      />
                      <span>{m.user.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                {canPublishSchedule ? (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recPublishNow}
                      onChange={(e) => setRecPublishNow(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Publish generated shifts immediately</span>
                  </label>
                ) : (
                  <span className="text-stone-500">Generated shifts start as Drafts</span>
                )}
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Generate Recurring Roster
                </button>
              </div>
            </form>
          )}

          {/* Duplicate Week Modal */}
          {showDuplicate && canManageSchedule && (
            <form
              onSubmit={handleDuplicateWeek}
              className="border border-stone-200 bg-white rounded-xl p-5 flex flex-wrap items-end gap-4 text-xs"
            >
              <div>
                <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                <select
                  value={dupCafeId}
                  onChange={(e) => setDupCafeId(e.target.value)}
                  className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Source Week</label>
                <div className="px-3 py-2 border border-stone-200 rounded-lg bg-stone-50 tabular-nums">
                  {mondayOfWeek(anchorDate)} – {addDaysYmd(mondayOfWeek(anchorDate), 6)}
                </div>
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Target Start Date *
                </label>
                <input
                  required
                  type="date"
                  value={dupTargetStart}
                  onChange={(e) => setDupTargetStart(e.target.value)}
                  className="px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
              >
                Duplicate as Drafts
              </button>
              <button
                type="button"
                onClick={() => setShowDuplicate(false)}
                className="px-3 py-2 rounded-lg border border-stone-300 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Calendar Controls */}
          <div className="border border-stone-200 bg-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg border border-stone-200 p-0.5 bg-stone-50">
                <button
                  type="button"
                  onClick={() => setViewMode('week')}
                  className={`px-3 py-1 rounded-md font-medium whitespace-nowrap shrink-0 ${
                    viewMode === 'week'
                      ? 'bg-white text-brand-charcoal shadow-sm'
                      : 'text-stone-600'
                  }`}
                >
                  Weekly View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('month')}
                  className={`px-3 py-1 rounded-md font-medium whitespace-nowrap shrink-0 ${
                    viewMode === 'month'
                      ? 'bg-white text-brand-charcoal shadow-sm'
                      : 'text-stone-600'
                  }`}
                >
                  Monthly View
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  setAnchorDate(addDaysYmd(anchorDate, viewMode === 'week' ? -7 : -30))
                }
                className="px-2.5 py-1.5 border border-stone-300 rounded-lg hover:bg-stone-50 whitespace-nowrap shrink-0"
              >
                &larr; Prev
              </button>
              <input
                type="date"
                value={anchorDate}
                onChange={(e) => setAnchorDate(e.target.value)}
                className="px-2.5 py-1.5 border border-stone-300 rounded-lg tabular-nums"
              />
              <button
                type="button"
                onClick={() =>
                  setAnchorDate(addDaysYmd(anchorDate, viewMode === 'week' ? 7 : 30))
                }
                className="px-2.5 py-1.5 border border-stone-300 rounded-lg hover:bg-stone-50 whitespace-nowrap shrink-0"
              >
                Next &rarr;
              </button>
            </div>

            <div className="text-stone-500 tabular-nums">
              Range: {rangeStart} to {rangeEnd} · {shifts.length} shifts
            </div>
          </div>

          {/* Calendar Schedule Grid */}
          <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">Loading schedule...</div>
            ) : (
              <div className="divide-y divide-stone-200">
                {daysInView.map((day) => {
                  const dayShifts = shiftsByDate.get(day) || [];
                  if (viewMode === 'month' && dayShifts.length === 0) return null;
                  return (
                    <div key={day} className="p-4 flex flex-col md:flex-row gap-4">
                      <div className="w-36 shrink-0">
                        <div className="text-xs font-semibold text-brand-charcoal tabular-nums">
                          {day}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, {
                            weekday: 'long',
                          })}
                        </div>
                      </div>

                      <div className="flex-1">
                        {dayShifts.length === 0 ? (
                          <div className="text-xs text-stone-400 py-1">No shifts scheduled</div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {dayShifts.map((s) => (
                              <div
                                key={s.id}
                                className="border border-stone-200 rounded-lg p-3 text-xs space-y-1 bg-stone-50/40"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="font-semibold text-brand-charcoal truncate">
                                    {s.member?.user?.name || 'Assigned Staff'}
                                  </div>
                                  <span
                                    className={`text-[11px] font-semibold shrink-0 ${
                                      s.status === 'PUBLISHED'
                                        ? 'text-emerald-700'
                                        : s.status === 'CANCELLED'
                                        ? 'text-red-700'
                                        : 'text-amber-700'
                                    }`}
                                  >
                                    {s.status}
                                  </span>
                                </div>
                                <div className="tabular-nums text-stone-700 font-medium">
                                  {formatShiftWindowLocal(s.startAtUtc, s.endAtUtc, s.timezone)} ·{' '}
                                  {s.timezone}
                                </div>
                                <div className="text-[11px] text-stone-500">
                                  {s.cafe.name} · {s.jobTitle.replace(/_/g, ' ')}
                                </div>
                                {s.notes && (
                                  <div className="text-[11px] text-stone-500 truncate">
                                    {s.notes}
                                  </div>
                                )}
                                <div className="pt-1 flex justify-end gap-2">
                                  {canPublishSchedule && s.status === 'DRAFT' && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() =>
                                        workforceService
                                          .publishShifts(activeOrg.id, { shiftIds: [s.id] })
                                          .then(() => {
                                            toast.success('Shift published');
                                            load();
                                          })
                                          .catch((err: any) => toast.error(err?.message || 'Publish failed'))
                                      }
                                      className="text-[11px] text-emerald-700 hover:underline font-medium"
                                    >
                                      Publish
                                    </button>
                                  )}
                                  {canManageSchedule &&
                                    (s.status === 'DRAFT' || s.status === 'PUBLISHED') && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleCancelShift(s.id)}
                                        className="text-[11px] text-red-600 hover:underline"
                                      >
                                        Cancel
                                      </button>
                                    )}
                                </div>
                              </div>
                            ))}
                          </div>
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
