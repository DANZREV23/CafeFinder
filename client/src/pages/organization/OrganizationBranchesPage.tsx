import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, GitBranch, Link2, Plus, Star, Unlink } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import type { OrgBranchDetail } from '@/types/organization';

export default function OrganizationBranchesPage() {
  const { activeOrg, standaloneOwnedCafes, can, refreshOrganizations } = useOrganization();
  const [branches, setBranches] = useState<OrgBranchDetail[]>([]);
  const [loading, setLoading] = useState(false);

  // Create branch form
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [timezone, setTimezone] = useState('Asia/Manila');
  const [isFlagship, setIsFlagship] = useState(false);
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Link existing cafe form
  const [showLink, setShowLink] = useState(false);
  const [linkCafeId, setLinkCafeId] = useState('');
  const [linkCode, setLinkCode] = useState('');

  const fetchBranches = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const res = await organizationService.listBranches(activeOrg.id);
      setBranches(res.branches);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load organization branches');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id]);

  useEffect(() => {
    fetchBranches();
  }, [fetchBranches]);

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    try {
      setSubmitting(true);
      await organizationService.createBranch(activeOrg.id, {
        name: name.trim(),
        branchCode: branchCode.trim() || undefined,
        address: address.trim(),
        city: city.trim(),
        phone: phone.trim() || undefined,
        timezone: timezone.trim() || 'Asia/Manila',
        isFlagship,
        publishImmediately,
      });
      toast.success(`Branch "${name.trim()}" created.`);
      setName('');
      setBranchCode('');
      setAddress('');
      setCity('');
      setPhone('');
      setTimezone(activeOrg.defaultTimezone || 'Asia/Manila');
      setIsFlagship(false);
      setPublishImmediately(false);
      setShowCreate(false);
      await Promise.all([fetchBranches(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create branch');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLinkCafe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !linkCafeId) return;
    try {
      setSubmitting(true);
      await organizationService.linkBranch(activeOrg.id, {
        cafeId: linkCafeId,
        branchCode: linkCode.trim() || undefined,
      });
      toast.success('Existing cafe linked as a branch with all existing data preserved.');
      setLinkCafeId('');
      setLinkCode('');
      setShowLink(false);
      await Promise.all([fetchBranches(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to link cafe');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (branch: OrgBranchDetail) => {
    if (!activeOrg) return;
    const nextStatus = branch.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    try {
      await organizationService.updateBranch(activeOrg.id, branch.id, { status: nextStatus });
      toast.success(`${branch.name} set to ${nextStatus}`);
      await Promise.all([fetchBranches(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update branch status');
    }
  };

  const handleToggleStore = async (branch: OrgBranchDetail) => {
    if (!activeOrg) return;
    const currentlyEnabled = branch.storeSettings?.storeEnabled ?? false;
    try {
      await organizationService.updateBranch(activeOrg.id, branch.id, {
        storeEnabled: !currentlyEnabled,
      });
      toast.success(
        `${branch.name} online store ${!currentlyEnabled ? 'enabled' : 'disabled'}`
      );
      await fetchBranches();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update store toggle');
    }
  };

  const handleSetFlagship = async (branch: OrgBranchDetail) => {
    if (!activeOrg) return;
    try {
      await organizationService.updateBranch(activeOrg.id, branch.id, { isFlagship: true });
      toast.success(`${branch.name} marked as organization flagship branch`);
      await Promise.all([fetchBranches(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update flagship branch');
    }
  };

  const handleUnlink = async (branch: OrgBranchDetail) => {
    if (!activeOrg) return;
    try {
      await organizationService.unlinkBranch(activeOrg.id, branch.id);
      toast.success(`Detached "${branch.name}". Standalone cafe records remain intact.`);
      await Promise.all([fetchBranches(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to unlink branch');
    }
  };

  const canManageBranches = can('MANAGE_BRANCHES');

  return (
    <OrganizationShell
      title="Branches & Physical Locations"
      subtitle="Create new branches, link verified standalone cafes without overwriting data, and control branch operational settings."
      hideBranchSelector
      headerActions={
        canManageBranches ? (
          <div className="flex items-center gap-2">
            {standaloneOwnedCafes.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setShowLink((v) => !v);
                  setShowCreate(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-brand-charcoal bg-white border border-stone-300 hover:border-brand-coffee rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                Link Existing Cafe
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowCreate((v) => !v);
                setShowLink(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add New Branch
            </button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {showCreate && canManageBranches && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">Create New Branch</h2>
            <form onSubmit={handleCreateBranch} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Branch Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Highland Roast — BGC"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Branch Code</label>
                <input
                  type="text"
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value.toUpperCase())}
                  placeholder="e.g., BGC-01"
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+63 ..."
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Street Address *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="High Street South Corporate Plaza"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">City *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Taguig"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Branch Timezone (IANA)</label>
                <input
                  type="text"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  placeholder="Asia/Manila"
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-3 flex flex-wrap items-center gap-6 pt-1 text-xs text-stone-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFlagship}
                    onChange={(e) => setIsFlagship(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Designate as Flagship Branch</span>
                </label>
                {activeOrg?.status === 'ACTIVE' && (
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={publishImmediately}
                      onChange={(e) => setPublishImmediately(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Publish immediately to public directory</span>
                  </label>
                )}
              </div>

              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 rounded-lg"
                >
                  {submitting ? 'Creating...' : 'Create Branch'}
                </button>
              </div>
            </form>
          </section>
        )}

        {showLink && canManageBranches && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-brand-charcoal">
                Link Existing Standalone Cafe
              </h2>
              <p className="text-xs text-stone-500">
                Attaches your verified cafe to this organization while preserving all reviews, products, orders, and loyalty history.
              </p>
            </div>
            <form onSubmit={handleLinkCafe} className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-stone-700">Standalone Cafe</label>
                <select
                  required
                  value={linkCafeId}
                  onChange={(e) => setLinkCafeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  <option value="">Select a standalone cafe you own...</option>
                  {standaloneOwnedCafes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.city} ({c.status})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Optional Branch Code</label>
                <input
                  type="text"
                  value={linkCode}
                  onChange={(e) => setLinkCode(e.target.value.toUpperCase())}
                  placeholder="e.g., MKT-02"
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowLink(false)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !linkCafeId}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark disabled:opacity-50 rounded-lg"
                >
                  Link Cafe as Branch
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Branch Table */}
        <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading branches...</div>
          ) : branches.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <GitBranch className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
              <p className="text-sm text-stone-600">
                No accessible branches in this organization yet.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50 text-stone-600 font-semibold">
                    <th className="py-3 px-4">Branch</th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Directory Status</th>
                    <th className="py-3 px-4">Store Fulfillment</th>
                    <th className="py-3 px-4 text-right">SKUs · Orders</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {branches.map((branch) => (
                    <tr key={branch.id} className="hover:bg-stone-50/70">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-brand-charcoal flex items-center gap-1.5">
                          <span>{branch.name}</span>
                          {branch.isFlagship && (
                            <span className="text-[11px] font-medium text-brand-coffee">
                              · Flagship
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500 mt-0.5">{branch.slug}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-stone-700">
                        {branch.branchCode || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-stone-600">
                        <div>{branch.city}</div>
                        <div className="text-[11px] text-stone-500 truncate max-w-[200px]">
                          {branch.address}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(branch)}
                          className={`font-medium underline-offset-2 hover:underline ${
                            branch.status === 'PUBLISHED' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {branch.status}
                        </button>
                      </td>
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleToggleStore(branch)}
                          className="text-stone-700 hover:text-brand-coffee underline-offset-2 hover:underline"
                        >
                          {branch.storeSettings?.storeEnabled ? 'Store On' : 'Store Off'}
                        </button>
                        <div className="text-[11px] text-stone-500">
                          {branch.timezone || branch.storeSettings?.pickupTimezone || 'Asia/Manila'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-stone-700">
                        {branch._count?.products ?? 0} · {branch._count?.orders ?? 0}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!branch.isFlagship && canManageBranches && (
                            <button
                              type="button"
                              onClick={() => handleSetFlagship(branch)}
                              title="Set as flagship branch"
                              className="p-1.5 text-stone-500 hover:text-brand-coffee rounded border border-stone-200 hover:border-brand-coffee"
                            >
                              <Star className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          <Link
                            to={`/owner/cafes/${branch.id}`}
                            title="Open cafe profile editor"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-brand-charcoal border border-stone-300 rounded-lg hover:border-brand-coffee whitespace-nowrap"
                          >
                            Edit <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </Link>
                          {canManageBranches && (
                            <button
                              type="button"
                              onClick={() => handleUnlink(branch)}
                              title="Detach from organization"
                              className="p-1.5 text-stone-500 hover:text-red-600 rounded border border-stone-200 hover:border-red-300"
                            >
                              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </OrganizationShell>
  );
}
