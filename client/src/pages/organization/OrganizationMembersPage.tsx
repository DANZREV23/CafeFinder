import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Copy, MailPlus, Trash2, UserCog } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type {
  OrganizationInvitationItem,
  OrganizationMemberItem,
  OrganizationRole,
} from '@/types/organization';

const ASSIGNABLE_ROLES: Array<{ value: OrganizationRole; label: string }> = [
  { value: 'ORGANIZATION_ADMIN', label: 'Organization Admin' },
  { value: 'OPERATIONS_MANAGER', label: 'Operations Manager' },
  { value: 'FINANCE_MANAGER', label: 'Finance Manager' },
  { value: 'MARKETING_MANAGER', label: 'Marketing Manager' },
  { value: 'BRANCH_MANAGER', label: 'Branch Manager' },
  { value: 'STAFF', label: 'Staff' },
];

export default function OrganizationMembersPage() {
  const { activeOrg, accessibleBranches, refreshOrganizations } = useOrganization();
  const [members, setMembers] = useState<OrganizationMemberItem[]>([]);
  const [invitations, setInvitations] = useState<OrganizationInvitationItem[]>([]);
  const [canManageMembers, setCanManageMembers] = useState(false);
  const [canInviteMembers, setCanInviteMembers] = useState(false);
  const [canTransferOwnership, setCanTransferOwnership] = useState(false);
  const [loading, setLoading] = useState(false);

  // Invite modal/form
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<OrganizationRole>('BRANCH_MANAGER');
  const [inviteAllBranches, setInviteAllBranches] = useState(false);
  const [inviteBranchIds, setInviteBranchIds] = useState<string[]>([]);
  const [issuedLink, setIssuedLink] = useState<{ token: string; url: string } | null>(null);
  const [inviting, setInviting] = useState(false);

  // Edit member state
  const [editingMember, setEditingMember] = useState<OrganizationMemberItem | null>(null);
  const [editRole, setEditRole] = useState<OrganizationRole>('BRANCH_MANAGER');
  const [editAllBranches, setEditAllBranches] = useState(false);
  const [editBranchIds, setEditBranchIds] = useState<string[]>([]);
  const [savingMember, setSavingMember] = useState(false);

  // Transfer ownership state
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferring, setTransferring] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const res = await organizationService.listMembers(activeOrg.id);
      setMembers(res.members);
      setInvitations(res.invitations);
      setCanManageMembers(res.canManageMembers);
      setCanInviteMembers(res.canInviteMembers);
      setCanTransferOwnership(res.canTransferOwnership);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load team directory');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    try {
      setInviting(true);
      const res = await organizationService.inviteMember(activeOrg.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
        allBranchesAccess: inviteAllBranches,
        branchIds: inviteAllBranches ? [] : inviteBranchIds,
      });
      setIssuedLink({ token: res.inviteToken, url: res.acceptUrl });
      toast.success(`Invitation sent to ${inviteEmail.trim()}.`);
      setInviteEmail('');
      setInviteBranchIds([]);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not send invitation');
    } finally {
      setInviting(false);
    }
  };

  const openEditMember = (member: OrganizationMemberItem) => {
    setEditingMember(member);
    setEditRole(member.role);
    setEditAllBranches(member.allBranchesAccess);
    setEditBranchIds(member.branchAccess.map((b) => b.cafeId));
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !editingMember) return;
    try {
      setSavingMember(true);
      const isStaff = editRole === 'STAFF';
      await organizationService.updateMember(activeOrg.id, editingMember.id, {
        role: editRole,
        allBranchesAccess: editAllBranches,
        branchAccess: editAllBranches
          ? []
          : editBranchIds.map((cafeId) => ({
              cafeId,
              canManageBranch: !isStaff,
              canManageProducts: !isStaff,
              canManageInventory: true,
              canManageOrders: true,
              canManageReservations: true,
              canManageEvents: !isStaff,
              canManageMarketing: !isStaff,
              canViewAnalytics: !isStaff,
            })),
      });
      toast.success(`Updated role and branch access for ${editingMember.user.name}.`);
      setEditingMember(null);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update member');
    } finally {
      setSavingMember(false);
    }
  };

  const handleRevokeMember = async (member: OrganizationMemberItem) => {
    if (!activeOrg) return;
    try {
      await organizationService.revokeMember(activeOrg.id, member.id);
      toast.success(`Revoked access for ${member.user.name}.`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not revoke member');
    }
  };

  const handleRevokeInvite = async (invitationId: string) => {
    if (!activeOrg) return;
    try {
      await organizationService.revokeInvitation(activeOrg.id, invitationId);
      toast.success('Invitation revoked.');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not revoke invitation');
    }
  };

  const handleTransferOwnership = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !transferTargetId) return;
    try {
      setTransferring(true);
      await organizationService.transferOwnership(activeOrg.id, transferTargetId);
      toast.success('Organization ownership transferred.');
      setTransferTargetId('');
      await Promise.all([loadData(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Ownership transfer failed');
    } finally {
      setTransferring(false);
    }
  };

  const copyText = (text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => toast.success('Copied to clipboard'),
      () => toast.error('Copy failed')
    );
  };

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <OrganizationShell
      title="Team Members & Role Governance"
      subtitle="Invite staff and managers, assign branch-scoped permissions, and transfer primary ownership safely."
      hideBranchSelector
      headerActions={
        canInviteMembers ? (
          <button
            type="button"
            onClick={() => setShowInvite((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <MailPlus className="w-3.5 h-3.5" aria-hidden="true" />
            Invite Member
          </button>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {showInvite && canInviteMembers && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Send Expiring Organization Invitation
            </h2>
            <form onSubmit={handleSendInvite} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Email Address *</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="manager@cafe.com"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Organization Role *</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as OrganizationRole)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 space-y-2">
                {inviteRole !== 'STAFF' && activeOrg?.allBranchesAccess && (
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={inviteAllBranches}
                      onChange={(e) => setInviteAllBranches(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Grant access to all current and future branches</span>
                  </label>
                )}

                {!inviteAllBranches && accessibleBranches.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-stone-600">Select Assigned Branches</p>
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {accessibleBranches.map((b) => (
                        <label
                          key={b.id}
                          className="flex items-center gap-2 p-2.5 border border-stone-200 rounded-lg text-xs cursor-pointer hover:bg-stone-50"
                        >
                          <input
                            type="checkbox"
                            checked={inviteBranchIds.includes(b.id)}
                            onChange={() =>
                              toggleId(inviteBranchIds, b.id, setInviteBranchIds)
                            }
                            className="rounded border-stone-300"
                          />
                          <span className="truncate font-medium">
                            {b.branchCode ? `[${b.branchCode}] ` : ''}
                            {b.name}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="md:col-span-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowInvite(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={inviting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 rounded-lg"
                >
                  {inviting ? 'Issuing Invite...' : 'Send Invitation'}
                </button>
              </div>
            </form>

            {issuedLink && (
              <div className="border border-emerald-200 bg-emerald-50 rounded-lg p-3.5 text-xs space-y-2">
                <p className="font-semibold text-emerald-900">
                  Invitation created (expires in 7 days). Shareable acceptance link:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 bg-white border border-emerald-200 px-2.5 py-1.5 rounded text-[11px] truncate">
                    {issuedLink.url}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(issuedLink.url)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-emerald-300 rounded font-medium text-emerald-900"
                  >
                    <Copy className="w-3 h-3" aria-hidden="true" /> Copy Link
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Member Editor Drawer/Panel */}
        {editingMember && (
          <section className="border border-brand-coffee/40 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Edit Permissions: {editingMember.user.name} ({editingMember.user.email})
            </h2>
            <form onSubmit={handleSaveMember} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Role</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as OrganizationRole)}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                  >
                    {ASSIGNABLE_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editAllBranches}
                      onChange={(e) => setEditAllBranches(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>All Organization Branches Access</span>
                  </label>
                </div>
              </div>

              {!editAllBranches && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {accessibleBranches.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 p-2.5 border border-stone-200 rounded-lg text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={editBranchIds.includes(b.id)}
                        onChange={() => toggleId(editBranchIds, b.id, setEditBranchIds)}
                        className="rounded border-stone-300"
                      />
                      <span className="truncate font-medium">{b.name}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMember(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMember}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  {savingMember ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Active Members Table */}
        <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-brand-charcoal">
              Organization Members ({members.length})
            </h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading members...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                    <th className="py-3 px-4">Member</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Branch Scope</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {members.map((m) => (
                    <tr key={m.id} className="hover:bg-stone-50/70">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-brand-charcoal">{m.user.name}</div>
                        <div className="text-[11px] text-stone-500">{m.user.email}</div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-stone-800">
                        {m.role.replace(/_/g, ' ')}
                      </td>
                      <td className="py-3.5 px-4 text-stone-600">
                        {m.allBranchesAccess
                          ? 'All branches'
                          : m.branchAccess.length > 0
                          ? m.branchAccess.map((b) => b.cafe.name).join(' · ')
                          : 'No branches assigned'}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={
                            m.status === 'ACTIVE'
                              ? 'text-emerald-700 font-medium'
                              : 'text-red-700 font-medium'
                          }
                        >
                          {m.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {canManageMembers && m.role !== 'ORGANIZATION_OWNER' && m.status === 'ACTIVE' ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditMember(m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-stone-300 rounded-lg text-stone-700 hover:border-brand-coffee"
                            >
                              <UserCog className="w-3.5 h-3.5" aria-hidden="true" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRevokeMember(m)}
                              className="p-1.5 border border-stone-200 rounded-lg text-stone-500 hover:text-red-600 hover:border-red-300"
                              title="Revoke access"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Invitations Table */}
        {invitations.length > 0 && (
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-stone-200">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Sent Invitations ({invitations.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Scope</th>
                    <th className="py-3 px-4">Status · Expires</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {invitations.map((inv) => (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-medium text-brand-charcoal">{inv.email}</td>
                      <td className="py-3 px-4">{inv.role.replace(/_/g, ' ')}</td>
                      <td className="py-3 px-4 text-stone-600">
                        {inv.allBranchesAccess
                          ? 'All branches'
                          : `${inv.branchIds.length} branch(es)`}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {inv.status} · {new Date(inv.expiresAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {inv.status === 'PENDING' && canInviteMembers ? (
                          <button
                            type="button"
                            onClick={() => handleRevokeInvite(inv.id)}
                            className="text-red-600 hover:underline font-medium"
                          >
                            Revoke
                          </button>
                        ) : (
                          <span className="text-stone-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Ownership Transfer */}
        {canTransferOwnership && (
          <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand-charcoal">
              <ArrowRightLeft className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
              <span>Transfer Primary Organization Ownership</span>
            </div>
            <p className="text-xs text-stone-500">
              Transfers Organization Owner authority to another active team member. Your role will transition to Organization Admin.
            </p>
            <form onSubmit={handleTransferOwnership} className="flex flex-col sm:flex-row gap-3">
              <select
                value={transferTargetId}
                onChange={(e) => setTransferTargetId(e.target.value)}
                className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
              >
                <option value="">Select active member to receive ownership...</option>
                {members
                  .filter((m) => m.status === 'ACTIVE' && m.role !== 'ORGANIZATION_OWNER')
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.user.name} ({m.user.email}) — {m.role.replace(/_/g, ' ')}
                    </option>
                  ))}
              </select>
              <button
                type="submit"
                disabled={transferring || !transferTargetId}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand-charcoal hover:bg-red-700 disabled:opacity-50 rounded-lg whitespace-nowrap"
              >
                {transferring ? 'Transferring...' : 'Transfer Ownership'}
              </button>
            </form>
          </section>
        )}
      </div>
    </OrganizationShell>
  );
}
