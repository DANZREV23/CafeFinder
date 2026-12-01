import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Check,
  GitBranch,
  KeyRound,
  MailCheck,
  Plus,
  Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type { OrganizationAuditEventItem } from '@/types/organization';

export default function OrganizationDashboardPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    organizations,
    pendingInvitations,
    standaloneOwnedCafes,
    activeOrg,
    accessibleBranches,
    selectedBranchId,
    setSelectedBranchId,
    setActiveOrgId,
    refreshOrganizations,
    loading,
  } = useOrganization();

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [city, setCity] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('PHP');
  const [defaultTimezone, setDefaultTimezone] = useState('Asia/Manila');
  const [selectedInitialCafes, setSelectedInitialCafes] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const [tokenInput, setTokenInput] = useState(searchParams.get('inviteToken') || '');
  const [acceptingToken, setAcceptingToken] = useState(false);
  const [auditPreview, setAuditPreview] = useState<OrganizationAuditEventItem[]>([]);

  useEffect(() => {
    const urlToken = searchParams.get('inviteToken');
    if (urlToken) {
      setTokenInput(urlToken);
    }
  }, [searchParams]);

  useEffect(() => {
    if (!activeOrg) {
      setAuditPreview([]);
      return;
    }
    organizationService
      .listAuditLogs(activeOrg.id, { limit: 6 })
      .then(setAuditPreview)
      .catch(() => setAuditPreview([]));
  }, [activeOrg?.id]);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) {
      toast.error('Please enter a business organization name.');
      return;
    }
    try {
      setCreating(true);
      const created = await organizationService.createOrganization({
        name: orgName.trim(),
        legalName: legalName.trim() || undefined,
        city: city.trim() || undefined,
        defaultCurrency: defaultCurrency.trim() || 'PHP',
        defaultTimezone: defaultTimezone.trim() || 'Asia/Manila',
        initialCafeIds: selectedInitialCafes,
      });
      toast.success(
        created.status === 'ACTIVE'
          ? `Created active organization "${created.name}".`
          : `Created "${created.name}" (pending admin approval).`
      );
      setOrgName('');
      setLegalName('');
      setCity('');
      setSelectedInitialCafes([]);
      setShowCreateForm(false);
      await refreshOrganizations();
      setActiveOrgId(created.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create organization');
    } finally {
      setCreating(false);
    }
  };

  const handleAcceptToken = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenInput.trim()) return;
    try {
      setAcceptingToken(true);
      const res = await organizationService.acceptInvitationByToken(tokenInput.trim());
      toast.success(`Joined "${res.organization.name}" successfully.`);
      setTokenInput('');
      if (searchParams.has('inviteToken')) {
        searchParams.delete('inviteToken');
        setSearchParams(searchParams, { replace: true });
      }
      await refreshOrganizations();
      setActiveOrgId(res.organization.id);
    } catch (err: any) {
      toast.error(err?.message || 'Could not accept invitation token');
    } finally {
      setAcceptingToken(false);
    }
  };

  const handleAcceptPendingInvite = async (invitationId: string, orgNameLabel: string) => {
    try {
      const res = await organizationService.acceptInvitationById(invitationId);
      toast.success(`Joined "${orgNameLabel}".`);
      await refreshOrganizations();
      setActiveOrgId(res.organization.id);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to accept invitation');
    }
  };

  const toggleInitialCafe = (cafeId: string) => {
    setSelectedInitialCafes((prev) =>
      prev.includes(cafeId) ? prev.filter((id) => id !== cafeId) : [...prev, cafeId]
    );
  };

  return (
    <OrganizationShell
      title={activeOrg ? activeOrg.name : 'Multi-Branch Business Control'}
      subtitle={
        activeOrg
          ? 'Manage branches, team permissions, shared catalogs, cross-branch stock transfers, and consolidated performance from one workspace.'
          : 'Create a centralized business organization to unite multiple cafe branches or accept a team invitation.'
      }
      headerActions={
        <button
          type="button"
          onClick={() => setShowCreateForm((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-brand-charcoal hover:bg-brand-coffee rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          {showCreateForm ? 'Close Form' : 'New Organization'}
        </button>
      }
    >
      <div className="space-y-8">
        {/* Pending Invitations for this user's email */}
        {pendingInvitations.length > 0 && (
          <section className="border border-brand-coffee/30 bg-amber-50/40 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-brand-charcoal">
              <MailCheck className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
              <span>Pending Organization Invitations ({pendingInvitations.length})</span>
            </div>
            <div className="divide-y divide-stone-200 bg-white border border-stone-200 rounded-lg">
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-brand-charcoal">
                      {inv.organization.name}
                    </p>
                    <p className="text-xs text-stone-500">
                      Role: {inv.role.replace(/_/g, ' ')} ·{' '}
                      {inv.allBranchesAccess
                        ? 'All branches'
                        : `${inv.branchIds.length} assigned branch(es)`}{' '}
                      · Invited by {inv.invitedBy?.name || 'Admin'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAcceptPendingInvite(inv.id, inv.organization.name)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    Accept Invitation
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Accept Invitation via Token */}
        {(searchParams.has('inviteToken') || organizations.length === 0) && (
          <section className="border border-stone-200 bg-white rounded-xl p-5">
            <form onSubmit={handleAcceptToken} className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
              <div className="flex-1 space-y-1">
                <label
                  htmlFor="invite-token-input"
                  className="text-xs font-medium text-stone-700 flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-brand-coffee" aria-hidden="true" />
                  <span>Accept Organization Invitation Token</span>
                </label>
                <input
                  id="invite-token-input"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste the invitation token from your email..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                />
              </div>
              <button
                type="submit"
                disabled={acceptingToken || !tokenInput.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {acceptingToken ? 'Verifying...' : 'Join Organization'}
              </button>
            </form>
          </section>
        )}

        {/* Create Organization Panel */}
        {(showCreateForm || (!loading && organizations.length === 0)) && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                Create Multi-Branch Business Organization
              </h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Existing standalone cafes remain independent unless you explicitly choose to link them below.
              </p>
            </div>

            <form onSubmit={handleCreateOrg} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Organization Name *</label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., Highland Roast Group"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Registered Legal Name</label>
                <input
                  type="text"
                  value={legalName}
                  onChange={(e) => setLegalName(e.target.value)}
                  placeholder="Optional corporate / DTI name"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Headquarters City</label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g., Makati"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Currency</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value.toUpperCase())}
                    className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-stone-700">Timezone</label>
                  <input
                    type="text"
                    value={defaultTimezone}
                    onChange={(e) => setDefaultTimezone(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                  />
                </div>
              </div>

              {standaloneOwnedCafes.length > 0 && (
                <div className="md:col-span-2 space-y-2 pt-2 border-t border-stone-200">
                  <p className="text-xs font-medium text-stone-700">
                    Optional: Link Existing Standalone Cafes You Own (data preserved intact)
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {standaloneOwnedCafes.map((cafe) => {
                      const checked = selectedInitialCafes.includes(cafe.id);
                      return (
                        <label
                          key={cafe.id}
                          className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked
                              ? 'border-brand-coffee bg-amber-50/40 text-brand-charcoal'
                              : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleInitialCafe(cafe.id)}
                            className="rounded border-stone-300 text-brand-coffee focus:ring-brand-coffee"
                          />
                          <span className="truncate font-medium">
                            {cafe.name} · {cafe.city}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="submit"
                  disabled={creating}
                  className="px-5 py-2.5 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 rounded-lg transition-colors"
                >
                  {creating ? 'Creating...' : 'Create Organization'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Active Organization Overview */}
        {activeOrg && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="border border-stone-200 bg-white rounded-xl p-5">
                <p className="text-xs text-stone-500">Accessible Branches</p>
                <p className="text-2xl font-bold text-brand-charcoal mt-1 tabular-nums">
                  {accessibleBranches.length}
                </p>
                <p className="text-xs text-stone-500 mt-1 tabular-nums">
                  of {activeOrg.branchCount} total org branches
                </p>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-5">
                <p className="text-xs text-stone-500">Active Team Members</p>
                <p className="text-2xl font-bold text-brand-charcoal mt-1 tabular-nums">
                  {activeOrg.memberCount}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Your role: {activeOrg.myRole.replace(/_/g, ' ')}
                </p>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-5">
                <p className="text-xs text-stone-500">Shared Catalog &amp; Overrides</p>
                <p className="text-2xl font-bold text-brand-charcoal mt-1">
                  {activeOrg.policy?.catalogSharingEnabled ? 'Enabled' : 'Disabled'}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Branch price overrides:{' '}
                  {activeOrg.policy?.branchPriceOverrideAllowed ? 'Allowed' : 'Locked'}
                </p>
              </div>
              <div className="border border-stone-200 bg-white rounded-xl p-5">
                <p className="text-xs text-stone-500">Loyalty Scope &amp; Currency</p>
                <p className="text-2xl font-bold text-brand-charcoal mt-1">
                  {activeOrg.defaultCurrency}
                </p>
                <p className="text-xs text-stone-500 mt-1">
                  Loyalty: {(activeOrg.policy?.loyaltyScope || 'BRANCH_ONLY').replace(/_/g, ' ')}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Branch Directory Quick Switcher */}
              <section className="lg:col-span-2 border border-stone-200 bg-white rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-brand-charcoal">
                      Organization Branches
                    </h2>
                    <p className="text-xs text-stone-500">
                      Click any branch to scope workspace views or manage branch details.
                    </p>
                  </div>
                  <Link
                    to="/organization/branches"
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-coffee hover:underline whitespace-nowrap"
                  >
                    Manage Branches <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Link>
                </div>

                {accessibleBranches.length === 0 ? (
                  <div className="py-10 text-center border border-dashed border-stone-200 rounded-lg space-y-3">
                    <GitBranch className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                    <p className="text-sm text-stone-600">No branches linked yet.</p>
                    <Link
                      to="/organization/branches"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                    >
                      Add or Link First Branch
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
                    {accessibleBranches.map((branch) => {
                      const isSelected = selectedBranchId === branch.id;
                      return (
                        <div
                          key={branch.id}
                          className={`flex items-center justify-between gap-4 px-4 py-3 text-xs ${
                            isSelected ? 'bg-amber-50/40' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-brand-charcoal truncate">
                              {branch.branchCode ? `[${branch.branchCode}] ` : ''}
                              {branch.name}
                            </p>
                            <p className="text-stone-500 mt-0.5">
                              {branch.city} · Status: {branch.status}
                              {branch.isFlagship ? ' · Flagship' : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedBranchId(isSelected ? 'ALL' : branch.id)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                                isSelected
                                  ? 'border-brand-coffee bg-brand-coffee text-white'
                                  : 'border-stone-300 bg-white text-stone-700 hover:border-brand-coffee'
                              }`}
                            >
                              {isSelected ? 'Scoped' : 'Scope Branch'}
                            </button>
                            <Link
                              to={`/owner/cafes/${branch.id}`}
                              className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-stone-700 hover:border-brand-coffee text-xs font-medium whitespace-nowrap"
                            >
                              Cafe Profile
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Recent Organization Audit Events */}
              <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-brand-charcoal">Recent Activity</h2>
                  <Link
                    to="/organization/settings"
                    className="text-xs font-medium text-brand-coffee hover:underline whitespace-nowrap"
                  >
                    Full Log
                  </Link>
                </div>

                {auditPreview.length === 0 ? (
                  <p className="text-xs text-stone-500 py-6 text-center">
                    No organization audit events recorded yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {auditPreview.map((ev) => (
                      <div key={ev.id} className="border-b border-stone-100 pb-3 last:border-0 last:pb-0">
                        <p className="text-xs font-medium text-brand-charcoal">
                          {ev.description || ev.action}
                        </p>
                        <p className="text-[11px] text-stone-500 mt-0.5">
                          {ev.actorUser?.name || 'System'} ·{' '}
                          <span className="tabular-nums">
                            {new Date(ev.createdAt).toLocaleDateString()}
                          </span>
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-2 border-t border-stone-100 grid grid-cols-2 gap-2 text-xs">
                  <Link
                    to="/organization/inventory"
                    className="p-2.5 rounded-lg border border-stone-200 hover:border-brand-coffee text-center font-medium text-brand-charcoal"
                  >
                    Stock Transfers
                  </Link>
                  <Link
                    to="/organization/analytics"
                    className="p-2.5 rounded-lg border border-stone-200 hover:border-brand-coffee text-center font-medium text-brand-charcoal"
                  >
                    Consolidated BI
                  </Link>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </OrganizationShell>
  );
}
