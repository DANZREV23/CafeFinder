import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRightLeft, Plus, Search, UserCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  jobTitleLabel,
  STAFF_JOB_TITLES,
  type OrgMemberWorkforceItem,
  type StaffAssignmentItem,
  type StaffJobTitle,
  type WorkforceBranchOption,
} from '@/types/workforce';

export default function OrganizationStaffPage() {
  const { activeOrg, selectedBranchId, accessibleBranches, can } = useOrganization();
  const canManageStaff = can('MANAGE_STAFF_ASSIGNMENTS') && activeOrg?.status !== 'SUSPENDED';

  const [assignments, setAssignments] = useState<StaffAssignmentItem[]>([]);
  const [members, setMembers] = useState<OrgMemberWorkforceItem[]>([]);
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [search, setSearch] = useState('');
  const [jobTitleFilter, setJobTitleFilter] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);

  // Assign form
  const [showAssign, setShowAssign] = useState(false);
  const [assignMemberId, setAssignMemberId] = useState('');
  const [assignCafeId, setAssignCafeId] = useState('');
  const [assignJobTitle, setAssignJobTitle] = useState<StaffJobTitle>('BARISTA');
  const [assignCustomTitle, setAssignCustomTitle] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignPrimary, setAssignPrimary] = useState(true);

  // Transfer / Edit modal
  const [editingAssignment, setEditingAssignment] = useState<StaffAssignmentItem | null>(null);
  const [editJobTitle, setEditJobTitle] = useState<StaffJobTitle>('BARISTA');
  const [editCustomTitle, setEditCustomTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editPrimary, setEditPrimary] = useState(false);
  const [transferToCafeId, setTransferToCafeId] = useState('');
  const [revokeOldBranchAccess, setRevokeOldBranchAccess] = useState(false);

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const res = await workforceService.listStaffAssignments(activeOrg.id, {
        cafeId: selectedBranchId !== 'ALL' ? selectedBranchId : undefined,
        includeInactive,
      });
      setAssignments(res.assignments);
      setMembers(res.members);
      setBranches(res.branches);
      if (res.members.length > 0 && !assignMemberId) {
        setAssignMemberId(res.members[0].id);
      }
      if (res.branches.length > 0 && !assignCafeId) {
        setAssignCafeId(selectedBranchId !== 'ALL' ? selectedBranchId : res.branches[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load staff directory');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId, includeInactive]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchesQuery =
        !q ||
        m.user.name.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q);
      if (!matchesQuery) return false;
      if (!jobTitleFilter) return true;
      const memberAssigns = assignments.filter((a) => a.memberId === m.id);
      return memberAssigns.some((a) => a.jobTitle === jobTitleFilter);
    });
  }, [members, assignments, search, jobTitleFilter]);

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !assignMemberId || !assignCafeId) return;
    setBusy(true);
    try {
      await workforceService.assignStaff(activeOrg.id, {
        memberId: assignMemberId,
        cafeId: assignCafeId,
        jobTitle: assignJobTitle,
        customTitle: assignCustomTitle.trim() || undefined,
        notes: assignNotes.trim() || undefined,
        isPrimary: assignPrimary,
      });
      toast.success('Staff member assigned to branch');
      setShowAssign(false);
      setAssignCustomTitle('');
      setAssignNotes('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to assign staff');
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (assignment: StaffAssignmentItem) => {
    setEditingAssignment(assignment);
    setEditJobTitle(assignment.jobTitle);
    setEditCustomTitle(assignment.customTitle || '');
    setEditNotes(assignment.notes || '');
    setEditPrimary(assignment.isPrimary);
    setTransferToCafeId('');
    setRevokeOldBranchAccess(false);
  };

  const handleUpdateOrTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !editingAssignment) return;
    setBusy(true);
    try {
      if (transferToCafeId) {
        await workforceService.transferStaff(activeOrg.id, {
          memberId: editingAssignment.memberId,
          fromCafeId: editingAssignment.cafeId,
          toCafeId: transferToCafeId,
          jobTitle: editJobTitle,
          customTitle: editCustomTitle.trim() || undefined,
          isPrimary: editPrimary,
          revokeOldBranchAccess,
          notes: editNotes.trim() || undefined,
        });
        toast.success('Staff transferred to new branch (historical records preserved)');
      } else {
        await workforceService.updateStaffAssignment(activeOrg.id, editingAssignment.id, {
          jobTitle: editJobTitle,
          customTitle: editCustomTitle.trim() || null,
          isPrimary: editPrimary,
          notes: editNotes.trim() || null,
        });
        toast.success('Staff branch assignment updated');
      }
      setEditingAssignment(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateAssignment = async (assignmentId: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.endStaffAssignment(activeOrg.id, assignmentId);
      toast.success('Branch assignment ended (historical shifts/attendance preserved)');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to end assignment');
    } finally {
      setBusy(false);
    }
  };

  const branchOptions = branches.length > 0 ? branches : accessibleBranches;

  return (
    <OrganizationShell
      title="Staff Directory & Branch Assignments"
      subtitle="Assign organization members to branches with operational job titles, manage primary locations, and execute traceable branch transfers."
      headerActions={
        canManageStaff ? (
          <button
            type="button"
            onClick={() => setShowAssign((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Assign Staff to Branch
          </button>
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
          <div className="border border-stone-200 bg-stone-50 rounded-xl px-4 py-3 text-xs text-stone-700">
            Operational job titles (e.g., Barista, Cashier, Store Supervisor) describe shift roles
            and checklists only — organization security permissions remain controlled separately in
            Team &amp; Roles.
          </div>

          {showAssign && canManageStaff && (
            <form
              onSubmit={handleAssignSubmit}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Create Branch Assignment
                </h2>
                <button
                  type="button"
                  onClick={() => setShowAssign(false)}
                  className="text-stone-500 whitespace-nowrap shrink-0"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Organization Member *
                  </label>
                  <select
                    required
                    value={assignMemberId}
                    onChange={(e) => setAssignMemberId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.user.name} ({m.role.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={assignCafeId}
                    onChange={(e) => setAssignCafeId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {branchOptions.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Operational Job Title *
                  </label>
                  <select
                    value={assignJobTitle}
                    onChange={(e) => setAssignJobTitle(e.target.value as StaffJobTitle)}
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
                  <label className="block font-medium text-stone-700 mb-1">
                    Custom Display Title (optional)
                  </label>
                  <input
                    type="text"
                    value={assignCustomTitle}
                    onChange={(e) => setAssignCustomTitle(e.target.value)}
                    placeholder="e.g., Lead Espresso Specialist"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">
                    Assignment Notes (optional)
                  </label>
                  <input
                    type="text"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="Opening calibration, bean inventory count, customer hospitality"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={assignPrimary}
                    onChange={(e) => setAssignPrimary(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Set as member's primary branch</span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowAssign(false)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Save Assignment
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Filter bar */}
          <div className="border border-stone-200 bg-white rounded-xl p-4 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-[200px]">
              <Search
                className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search staff by name or email..."
                className="w-full pl-8 pr-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <select
              value={jobTitleFilter}
              onChange={(e) => setJobTitleFilter(e.target.value)}
              className="px-3 py-2 border border-stone-300 rounded-lg bg-white"
            >
              <option value="">All Job Titles</option>
              {STAFF_JOB_TITLES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-2 text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
                className="rounded border-stone-300"
              />
              <span>Include historical/ended assignments</span>
            </label>
          </div>

          {/* Staff Table */}
          <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Loading staff directory...
              </div>
            ) : filteredMembers.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-stone-500">
                <UserCheck className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p>No organization staff match your filters.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                      <th className="py-3 px-4">Member</th>
                      <th className="py-3 px-4">Org Role</th>
                      <th className="py-3 px-4">Branch Assignments &amp; Operational Titles</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {filteredMembers.map((m) => {
                      const memberAssigns = assignments.filter(
                        (a) =>
                          a.memberId === m.id &&
                          (!jobTitleFilter || a.jobTitle === jobTitleFilter)
                      );
                      return (
                        <tr key={m.id} className="align-top">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-brand-charcoal">{m.user.name}</div>
                            <div className="text-[11px] text-stone-500">{m.user.email}</div>
                          </td>
                          <td className="py-3.5 px-4 text-stone-700 whitespace-nowrap">
                            {m.role.replace(/_/g, ' ')}
                          </td>
                          <td className="py-3.5 px-4">
                            {memberAssigns.length === 0 ? (
                              <span className="text-stone-400">
                                No matching branch assignments
                              </span>
                            ) : (
                              <div className="space-y-2">
                                {memberAssigns.map((a) => (
                                  <div
                                    key={a.id}
                                    className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b last:border-b-0 border-stone-100"
                                  >
                                    <div>
                                      <span className="font-semibold text-brand-charcoal">
                                        {a.cafe.name}
                                      </span>
                                      <span className="text-stone-400 mx-1.5" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-stone-700">
                                        {jobTitleLabel(a.jobTitle, a.customTitle)}
                                      </span>
                                      {a.isPrimary && (
                                        <span className="text-brand-coffee font-medium ml-1.5">
                                          · Primary
                                        </span>
                                      )}
                                      {!a.isActive && (
                                        <span className="text-stone-500 ml-1.5 tabular-nums">
                                          · Ended{' '}
                                          {a.effectiveTo
                                            ? new Date(a.effectiveTo).toLocaleDateString()
                                            : ''}
                                        </span>
                                      )}
                                      {a.notes && (
                                        <div className="text-[11px] text-stone-500 mt-0.5">
                                          Note: {a.notes}
                                        </div>
                                      )}
                                    </div>

                                    {canManageStaff && a.isActive && (
                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() => openEdit(a)}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-stone-300 text-stone-700 hover:border-brand-coffee whitespace-nowrap shrink-0"
                                        >
                                          <ArrowRightLeft className="w-3 h-3" aria-hidden="true" />
                                          Edit / Transfer
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => handleDeactivateAssignment(a.id)}
                                          className="text-red-600 hover:underline px-1.5 py-1 whitespace-nowrap shrink-0"
                                        >
                                          End
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {editingAssignment && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <form
                onSubmit={handleUpdateOrTransfer}
                className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
              >
                <h3 className="text-sm font-semibold text-brand-charcoal">
                  Update or Transfer: {editingAssignment.member.user.name} (
                  {editingAssignment.cafe.name})
                </h3>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">Job Title</label>
                  <select
                    value={editJobTitle}
                    onChange={(e) => setEditJobTitle(e.target.value as StaffJobTitle)}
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
                  <label className="block font-medium text-stone-700 mb-1">
                    Custom Title (optional)
                  </label>
                  <input
                    type="text"
                    value={editCustomTitle}
                    onChange={(e) => setEditCustomTitle(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Assignment Notes
                  </label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Reason for update or transfer..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={editPrimary}
                    onChange={(e) => setEditPrimary(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Primary branch assignment</span>
                </label>

                <div className="pt-3 border-t border-stone-200 space-y-3">
                  <div className="font-semibold text-brand-charcoal">
                    Branch Transfer (optional — preserves previous history)
                  </div>
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">
                      Transfer To Branch
                    </label>
                    <select
                      value={transferToCafeId}
                      onChange={(e) => setTransferToCafeId(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="">Keep current branch</option>
                      {branchOptions
                        .filter((b) => b.id !== editingAssignment.cafeId)
                        .map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  {transferToCafeId && (
                    <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                      <input
                        type="checkbox"
                        checked={revokeOldBranchAccess}
                        onChange={(e) => setRevokeOldBranchAccess(e.target.checked)}
                        className="rounded border-stone-300"
                      />
                      <span>Revoke member access from old branch</span>
                    </label>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingAssignment(null)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </OrganizationShell>
  );
}
