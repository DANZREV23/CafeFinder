import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import type {
  LeaveRequestType,
  StaffLeaveRequestItem,
  WorkforceBranchOption,
} from '@/types/workforce';

const LEAVE_TYPES: LeaveRequestType[] = [
  'VACATION',
  'SICK',
  'PERSONAL',
  'EMERGENCY',
  'UNPAID',
  'OTHER',
];

const StaffLeaveRequestsPage: React.FC = () => {
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [requests, setRequests] = useState<StaffLeaveRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [cafeId, setCafeId] = useState('');
  const [leaveType, setLeaveType] = useState<LeaveRequestType>('VACATION');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workforceService.getMyLeaveRequests();
      setOrganizationId(res.organizationId);
      setBranches(res.branches);
      setRequests(res.requests);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load leave requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId || !startDate || !endDate) return;
    setSubmitting(true);
    try {
      await workforceService.createMyLeaveRequest(
        {
          cafeId: cafeId || null,
          leaveType,
          startDate,
          endDate,
          reason: reason.trim() || undefined,
        },
        organizationId
      );
      toast.success('Leave request submitted');
      setStartDate('');
      setEndDate('');
      setReason('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit leave request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await workforceService.cancelMyLeaveRequest(id, organizationId || undefined);
      toast.success('Leave request cancelled');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel leave request');
    }
  };

  return (
    <StaffShell
      title="Leave & Time-Off Requests"
      subtitle="Request time off and track manager review status. Approved leave prevents overlapping shift assignments."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="border border-stone-200 rounded-xl bg-white p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-brand-charcoal">Submit Leave Request</h2>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Branch (Optional)</label>
              <select
                value={cafeId}
                onChange={(e) => setCafeId(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Leave Type</label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveRequestType)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-stone-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">End Date *</label>
                <input
                  type="date"
                  required
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Reason (Optional)</label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for time-off request..."
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !organizationId}
              className="w-full py-2.5 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50"
            >
              Submit Request
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 border border-stone-200 rounded-xl bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
            My Leave Requests ({requests.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading leave requests...</div>
          ) : requests.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500">
              No leave requests submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 text-xs">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="font-semibold text-brand-charcoal">
                      {r.leaveType} ·{' '}
                      <span className="tabular-nums">
                        {r.startDate.slice(0, 10)} to {r.endDate.slice(0, 10)}
                      </span>
                      {r.cafe ? ` · ${r.cafe.name}` : ''}
                    </div>
                    {r.reason && <div className="text-stone-600">{r.reason}</div>}
                    {r.reviewerNotes && (
                      <div className="text-stone-500">
                        Manager note ({r.reviewedBy?.name || 'Manager'}): {r.reviewerNotes}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`font-semibold ${
                        r.status === 'APPROVED'
                          ? 'text-emerald-700'
                          : r.status === 'REJECTED'
                          ? 'text-red-700'
                          : r.status === 'CANCELLED'
                          ? 'text-stone-500'
                          : 'text-amber-700'
                      }`}
                    >
                      {r.status}
                    </span>
                    {r.status === 'PENDING' && (
                      <button
                        type="button"
                        onClick={() => handleCancel(r.id)}
                        className="text-stone-500 hover:text-red-600 font-medium"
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
    </StaffShell>
  );
};

export default StaffLeaveRequestsPage;
