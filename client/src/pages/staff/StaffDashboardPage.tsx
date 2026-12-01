import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarDays, CheckSquare, Clock, Coffee, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { setActiveStaffOrgId, workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  formatShiftWindowLocal,
  jobTitleLabel,
  type StaffDashboardSummary,
} from '@/types/workforce';

const StaffDashboardPage: React.FC = () => {
  const [data, setData] = useState<StaffDashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [clockBusy, setClockBusy] = useState(false);

  const load = useCallback(async (orgId?: string) => {
    setLoading(true);
    try {
      const res = await workforceService.getMySummary(orgId);
      setData(res);
      setActiveStaffOrgId(res.organization.id);
      if (res.accessibleBranches.length > 0) {
        setSelectedBranchId((prev) =>
          prev && res.accessibleBranches.some((b) => b.id === prev)
            ? prev
            : res.accessibleBranches[0].id
        );
      } else {
        setSelectedBranchId('');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load staff workspace');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleOrgSwitch = (nextOrgId: string) => {
    setActiveStaffOrgId(nextOrgId);
    load(nextOrgId);
  };

  const handleClockIn = async () => {
    if (!selectedBranchId || !data) {
      toast.error('Select a branch first');
      return;
    }
    setClockBusy(true);
    try {
      await workforceService.clockIn({ cafeId: selectedBranchId }, data.organization.id);
      toast.success('Clocked in successfully');
      await load(data.organization.id);
    } catch (err: any) {
      toast.error(err?.message || 'Clock-in failed');
    } finally {
      setClockBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!data?.activeAttendance) return;
    setClockBusy(true);
    try {
      await workforceService.clockOut(
        { attendanceId: data.activeAttendance.id },
        data.organization.id
      );
      toast.success('Clocked out successfully');
      await load(data.organization.id);
    } catch (err: any) {
      toast.error(err?.message || 'Clock-out failed');
    } finally {
      setClockBusy(false);
    }
  };

  const handleBreakToggle = async () => {
    if (!data?.activeAttendance) return;
    setClockBusy(true);
    try {
      if (data.activeAttendance.status === 'ON_BREAK') {
        await workforceService.endBreak(data.activeAttendance.id, data.organization.id);
        toast.success('Break ended');
      } else {
        await workforceService.startBreak(
          { attendanceId: data.activeAttendance.id },
          data.organization.id
        );
        toast.success('Break started');
      }
      await load(data.organization.id);
    } catch (err: any) {
      toast.error(err?.message || 'Break update failed');
    } finally {
      setClockBusy(false);
    }
  };

  return (
    <StaffShell
      title="Staff Operations Workspace"
      subtitle="Clock in to your assigned branch, review upcoming published shifts, complete checklists, and check announcements."
      headerActions={
        data && data.memberships.length > 1 ? (
          <select
            value={data.organization.id}
            onChange={(e) => handleOrgSwitch(e.target.value)}
            aria-label="Switch organization workspace"
            className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white text-brand-charcoal font-medium"
          >
            {data.memberships.map((m) => (
              <option key={m.organizationId} value={m.organizationId}>
                {m.organizationName} ({m.role.replace(/_/g, ' ')})
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
      {loading ? (
        <div className="py-16 text-center text-sm text-stone-500">Loading your workspace...</div>
      ) : !data ? (
        <div className="border border-stone-200 rounded-xl bg-white p-8 text-center space-y-3">
          <p className="text-base font-semibold text-brand-charcoal">
            No Active Staff Assignments Yet
          </p>
          <p className="text-sm text-stone-600 max-w-md mx-auto">
            You are not currently an active member of an organization branch. Accept a team
            invitation or ask an organization manager to assign you to a branch.
          </p>
          <div className="pt-2">
            <Link
              to="/organization"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark"
            >
              View Organization Invitations
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quick Clock Strip */}
          <div className="border border-stone-200 rounded-xl bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs font-medium text-stone-500">
                Time Clock Status · {data.organization.name}
              </div>
              {data.activeAttendance ? (
                <div className="space-y-0.5">
                  <div className="text-base font-semibold text-brand-charcoal">
                    {data.activeAttendance.status === 'ON_BREAK' ? 'On Break' : 'Clocked In'} ·{' '}
                    {data.activeAttendance.cafe.name}
                  </div>
                  <div className="text-xs text-stone-500 tabular-nums">
                    Since{' '}
                    {formatLocalDateTime(
                      data.activeAttendance.clockInAt,
                      data.activeAttendance.cafe.timezone
                    )}{' '}
                    ({data.activeAttendance.cafe.timezone || data.organization.defaultTimezone})
                  </div>
                </div>
              ) : (
                <div className="text-base font-semibold text-stone-700">Currently Clocked Out</div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {!data.activeAttendance ? (
                <>
                  <select
                    value={selectedBranchId}
                    onChange={(e) => setSelectedBranchId(e.target.value)}
                    className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                    aria-label="Select branch for clock-in"
                  >
                    {data.accessibleBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.timezone || data.organization.defaultTimezone})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={clockBusy || !selectedBranchId}
                    onClick={handleClockIn}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Clock In Now
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={clockBusy}
                    onClick={handleBreakToggle}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
                  >
                    <Coffee className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
                    {data.activeAttendance.status === 'ON_BREAK' ? 'End Break' : 'Start Break'}
                  </button>
                  <button
                    type="button"
                    disabled={clockBusy}
                    onClick={handleClockOut}
                    className="px-4 py-2 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Clock Out
                  </button>
                </>
              )}
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Link
              to="/staff/schedule"
              className="border border-stone-200 rounded-xl bg-white p-4 hover:border-brand-coffee/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Published Shifts</span>
                <CalendarDays className="w-4 h-4 text-brand-coffee" />
              </div>
              <div className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {data.upcomingShifts.length}
              </div>
              <div className="mt-1 text-xs text-stone-500">Upcoming scheduled</div>
            </Link>

            <Link
              to="/staff/tasks"
              className="border border-stone-200 rounded-xl bg-white p-4 hover:border-brand-coffee/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Open Tasks</span>
                <CheckSquare className="w-4 h-4 text-brand-coffee" />
              </div>
              <div className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {data.openTasksCount}
              </div>
              <div className="mt-1 text-xs text-stone-500 tabular-nums">
                {data.pendingLeaveCount} pending leave
              </div>
            </Link>

            <Link
              to="/staff/announcements"
              className="border border-stone-200 rounded-xl bg-white p-4 hover:border-brand-coffee/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Unread Notices</span>
                <Megaphone className="w-4 h-4 text-brand-coffee" />
              </div>
              <div className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {data.unacknowledgedAnnouncementsCount}
              </div>
              <div className="mt-1 text-xs text-stone-500 tabular-nums">
                {data.pendingIncomingSwapsCount} incoming swap(s)
              </div>
            </Link>

            <Link
              to="/staff/attendance"
              className="border border-stone-200 rounded-xl bg-white p-4 hover:border-brand-coffee/50 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span>Assigned Branches</span>
                <Clock className="w-4 h-4 text-brand-coffee" />
              </div>
              <div className="mt-2 text-2xl font-bold text-brand-charcoal tabular-nums">
                {data.accessibleBranches.length}
              </div>
              <div className="mt-1 text-xs text-stone-500">
                {data.assignments.length} active assignment(s)
              </div>
            </Link>
          </div>

          {/* Upcoming Shifts Table */}
          <div className="border border-stone-200 rounded-xl bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-brand-charcoal">Upcoming Shifts</h2>
                <p className="text-xs text-stone-500">Shown in each branch&apos;s local timezone</p>
              </div>
              <Link
                to="/staff/schedule"
                className="text-xs font-medium text-brand-coffee hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Full Schedule <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {data.upcomingShifts.length === 0 ? (
              <div className="p-6 text-sm text-stone-500 text-center">
                No published shifts scheduled.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {data.upcomingShifts.map((shift) => (
                  <div
                    key={shift.id}
                    className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-medium text-brand-charcoal">
                        {shift.cafe.name} ·{' '}
                        <span className="tabular-nums">{shift.shiftDateLocal}</span>
                      </div>
                      <div className="text-xs text-stone-500 tabular-nums">
                        {formatShiftWindowLocal(shift.startAtUtc, shift.endAtUtc, shift.timezone)} ·{' '}
                        {jobTitleLabel(shift.jobTitle)} · {shift.timezone}
                      </div>
                    </div>
                    <div className="text-xs font-medium text-stone-600">{shift.status}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </StaffShell>
  );
};

export default StaffDashboardPage;
