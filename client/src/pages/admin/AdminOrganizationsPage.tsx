import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Eye,
  RotateCcw,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { organizationService } from '@/services/organizationService';
import type { AdminOrganizationSummary, OrganizationStatus } from '@/types/organization';

function statusTextClass(status: OrganizationStatus) {
  switch (status) {
    case 'ACTIVE':
      return 'text-emerald-700 font-semibold';
    case 'SUSPENDED':
      return 'text-red-700 font-semibold';
    case 'PENDING':
      return 'text-amber-700 font-semibold';
    default:
      return 'text-stone-600 font-semibold';
  }
}

export default function AdminOrganizationsPage() {
  const [organizations, setOrganizations] = useState<AdminOrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<OrganizationStatus | ''>('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [detailOrg, setDetailOrg] = useState<any | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [suspendTarget, setSuspendTarget] = useState<AdminOrganizationSummary | null>(null);
  const [suspendReason, setSuspendReason] = useState('');
  const [publicRestrictionsNotes, setPublicRestrictionsNotes] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  const fetchOrganizations = useCallback(async () => {
    try {
      setLoading(true);
      const data = await organizationService.adminListOrganizations({
        status: statusFilter,
        search: searchQuery,
      });
      setOrganizations(data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load organizations');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery]);

  useEffect(() => {
    fetchOrganizations();
  }, [fetchOrganizations]);

  const handleInspect = async (orgId: string) => {
    try {
      setLoadingDetail(true);
      const data = await organizationService.adminGetOrganizationDetail(orgId);
      setDetailOrg(data);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load organization detail');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleApprove = async (org: AdminOrganizationSummary) => {
    try {
      setSubmittingAction(true);
      await organizationService.adminApproveOrganization(org.id);
      toast.success(`Approved "${org.name}".`);
      await fetchOrganizations();
      if (detailOrg?.id === org.id) {
        await handleInspect(org.id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Approval failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSuspendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendTarget) return;
    if (suspendReason.trim().length < 5) {
      toast.error('Suspension reason must be at least 5 characters.');
      return;
    }
    try {
      setSubmittingAction(true);
      await organizationService.adminSuspendOrganization(
        suspendTarget.id,
        suspendReason.trim(),
        publicRestrictionsNotes.trim() || undefined
      );
      toast.success(`Suspended "${suspendTarget.name}". Branches hidden from public discovery.`);
      const targetId = suspendTarget.id;
      setSuspendTarget(null);
      setSuspendReason('');
      setPublicRestrictionsNotes('');
      await fetchOrganizations();
      if (detailOrg?.id === targetId) {
        await handleInspect(targetId);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Suspension failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleRestore = async (org: AdminOrganizationSummary) => {
    try {
      setSubmittingAction(true);
      await organizationService.adminRestoreOrganization(org.id);
      toast.success(`Restored "${org.name}" to ACTIVE.`);
      await fetchOrganizations();
      if (detailOrg?.id === org.id) {
        await handleInspect(org.id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Restoration failed');
    } finally {
      setSubmittingAction(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 tracking-tight">
            Business Organizations &amp; Franchises
          </h1>
          <p className="text-stone-500 text-sm">
            Approve multi-branch cafe organizations, inspect linked branches &amp; members, and enforce platform suspensions.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-5 rounded-xl border border-stone-200 shadow-xs flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <label className="block text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-1">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as OrganizationStatus | '')}
              className="bg-stone-50 border border-stone-200 rounded-lg text-sm px-3 py-2"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">Pending Approval</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchQuery(searchInput.trim());
            }}
            className="flex items-end gap-2"
          >
            <div>
              <label className="block text-[10px] font-bold text-stone-400 uppercase tracking-widest mb-1">
                Search Name / Slug / City
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search organizations..."
                  className="pl-9 pr-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-lg w-64"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-[#ea580c] rounded-lg hover:bg-[#d94d05] cursor-pointer"
            >
              Filter
            </button>
          </form>
        </div>

        <div className="text-xs text-stone-500 tabular-nums">
          {organizations.length} organization{organizations.length === 1 ? '' : 's'}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-stone-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Organization</th>
                <th className="px-4 py-3 font-semibold">Owner</th>
                <th className="px-4 py-3 font-semibold">Location &amp; Currency</th>
                <th className="px-4 py-3 font-semibold text-right">Branches</th>
                <th className="px-4 py-3 font-semibold text-right">Members</th>
                <th className="px-4 py-3 font-semibold text-right">Catalog</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-stone-500">
                    Loading organizations...
                  </td>
                </tr>
              ) : organizations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-stone-500">
                    No organizations found matching your filters.
                  </td>
                </tr>
              ) : (
                organizations.map((org) => (
                  <tr key={org.id} className="hover:bg-stone-50/60">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-stone-100 border border-stone-200 flex items-center justify-center text-stone-600 shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-semibold text-stone-900">{org.name}</div>
                          <div className="text-[11px] font-mono text-stone-500">{org.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {org.owner ? (
                        <div>
                          <div className="font-medium text-stone-800">{org.owner.name}</div>
                          <div className="text-[11px] text-stone-500">{org.owner.email}</div>
                        </div>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-stone-600">
                      {[org.city, org.country].filter(Boolean).join(', ') || '—'} ·{' '}
                      <span className="font-mono">{org.defaultCurrency}</span>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{org._count.branches}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{org._count.members}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">{org._count.catalogProducts}</td>
                    <td className="px-4 py-3.5">
                      <span className={statusTextClass(org.status)}>{org.status}</span>
                      {org.suspensionReason && org.status === 'SUSPENDED' && (
                        <div className="text-[11px] text-red-600 max-w-44 truncate" title={org.suspensionReason}>
                          {org.suspensionReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleInspect(org.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Inspect
                      </button>
                      {org.status === 'PENDING' && (
                        <button
                          type="button"
                          disabled={submittingAction}
                          onClick={() => handleApprove(org)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {org.status !== 'SUSPENDED' ? (
                        <button
                          type="button"
                          disabled={submittingAction}
                          onClick={() => setSuspendTarget(org)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Suspend
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={submittingAction}
                          onClick={() => handleRestore(org)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-stone-900 rounded-lg hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restore
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Suspend Modal */}
      {suspendTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-stone-200 max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-stone-900">
                  Suspend Organization: {suspendTarget.name}
                </h2>
                <p className="text-xs text-stone-500 mt-0.5">
                  Suspending hides all linked organization branches from public discovery while preserving historical orders, audits, and analytics.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSuspendTarget(null)}
                className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSuspendSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Suspension Reason (min 5 characters) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={suspendReason}
                  onChange={(e) => setSuspendReason(e.target.value)}
                  placeholder="Describe policy or compliance reason..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-700 mb-1">
                  Public / Owner Restriction Notes (optional)
                </label>
                <input
                  type="text"
                  value={publicRestrictionsNotes}
                  onChange={(e) => setPublicRestrictionsNotes(e.target.value)}
                  placeholder="Remediation instructions..."
                  className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSuspendTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50 cursor-pointer"
                >
                  {submittingAction ? 'Suspending...' : 'Confirm Suspension'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Inspection Panel */}
      {(detailOrg || loadingDetail) && (
        <div className="bg-white rounded-xl border border-stone-200 p-6 space-y-5">
          {loadingDetail ? (
            <div className="text-xs text-stone-500">Loading organization details...</div>
          ) : (
            detailOrg && (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5 text-xs">
                      <span className={statusTextClass(detailOrg.status)}>{detailOrg.status}</span>
                      <span>·</span>
                      <span className="font-mono text-stone-500">{detailOrg.slug}</span>
                      <span>·</span>
                      <span className="font-mono text-stone-500">{detailOrg.defaultCurrency}</span>
                    </div>
                    <h2 className="text-lg font-bold text-stone-900 mt-1">{detailOrg.name}</h2>
                    {detailOrg.owner && (
                      <p className="text-xs text-stone-500">
                        Owner: {detailOrg.owner.name} ({detailOrg.owner.email})
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailOrg(null)}
                    className="p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-stone-100 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                      Linked Branches ({detailOrg.branches?.length || 0})
                    </h3>
                    <div className="border border-stone-200 rounded-lg divide-y divide-stone-200">
                      {!detailOrg.branches?.length ? (
                        <div className="p-4 text-xs text-stone-500">No branches linked yet.</div>
                      ) : (
                        detailOrg.branches.map((b: any) => (
                          <div key={b.id} className="p-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-medium text-stone-900">
                                {b.name} {b.isFlagship ? '· Flagship' : ''}
                              </div>
                              <div className="text-[11px] text-stone-500">
                                {b.branchCode || 'No code'} · {b.city}
                              </div>
                            </div>
                            <span className="text-[11px] font-medium text-stone-600">{b.status}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                      Organization Team ({detailOrg.members?.length || 0})
                    </h3>
                    <div className="border border-stone-200 rounded-lg divide-y divide-stone-200">
                      {!detailOrg.members?.length ? (
                        <div className="p-4 text-xs text-stone-500">No active members.</div>
                      ) : (
                        detailOrg.members.map((m: any) => (
                          <div key={m.id} className="p-3 flex items-center justify-between text-xs">
                            <div>
                              <div className="font-medium text-stone-900">{m.user?.name}</div>
                              <div className="text-[11px] text-stone-500">{m.user?.email}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-medium text-stone-800">{m.role.replace(/_/g, ' ')}</div>
                              <div className="text-[11px] text-stone-500">
                                {m.allBranchesAccess ? 'All branches' : `${m.branchAccess?.length || 0} branches`}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {detailOrg.auditEvents?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
                      Recent Audit Events
                    </h3>
                    <div className="border border-stone-200 rounded-lg divide-y divide-stone-200">
                      {detailOrg.auditEvents.slice(0, 10).map((ev: any) => (
                        <div key={ev.id} className="px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-medium text-stone-800">{ev.action}</span>
                            <span className="text-stone-400 mx-2">·</span>
                            <span className="text-stone-600">{ev.description}</span>
                          </div>
                          <span className="text-[11px] font-mono text-stone-400">
                            {new Date(ev.createdAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}
