import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckSquare, ClipboardCheck, Megaphone, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type AnnouncementScope,
  type StaffAnnouncementRecord,
  type WorkforceAnalyticsResponse,
} from '@/types/workforce';

export default function OrganizationOperationsPage() {
  const { activeOrg, selectedBranchId, accessibleBranches, can } = useOrganization();
  const canManageOpsPerm =
    can('MANAGE_BRANCH_OPERATIONS') && activeOrg?.status !== 'SUSPENDED';

  const [analytics, setAnalytics] = useState<WorkforceAnalyticsResponse | null>(null);
  const [announcements, setAnnouncements] = useState<StaffAnnouncementRecord[]>([]);
  const [canManageOperations, setCanManageOperations] = useState(canManageOpsPerm);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Announcement composer
  const [showComposer, setShowComposer] = useState(false);
  const [scope, setScope] = useState<AnnouncementScope>('ORGANIZATION');
  const [cafeId, setCafeId] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [requiresAck, setRequiresAck] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const branchFilter = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const [kpiRes, annRes] = await Promise.all([
        workforceService.getWorkforceAnalytics(activeOrg.id, { cafeId: branchFilter }),
        workforceService.listOrgAnnouncements(activeOrg.id, branchFilter),
      ]);
      setAnalytics(kpiRes);
      setAnnouncements(annRes.announcements);
      setCanManageOperations(annRes.canManageOperations && activeOrg.status !== 'SUSPENDED');
      if (!cafeId && accessibleBranches.length > 0) {
        setCafeId(branchFilter || accessibleBranches[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load branch operations hub');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, activeOrg?.status, selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !title.trim() || !content.trim()) return;
    setBusy(true);
    try {
      await workforceService.createOrgAnnouncement(activeOrg.id, {
        scope,
        cafeId: scope === 'BRANCH' ? cafeId || accessibleBranches[0]?.id : null,
        title: title.trim(),
        content: content.trim(),
        isPinned,
        requiresAck,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : null,
      });
      toast.success('Announcement published to scoped staff');
      setShowComposer(false);
      setTitle('');
      setContent('');
      setIsPinned(false);
      setRequiresAck(false);
      setExpiresAt('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to publish announcement');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Branch Operations Hub & Announcements"
      subtitle="Coordinate daily checklists, shift handovers, equipment maintenance, incidents, and scoped staff briefings."
      headerActions={
        canManageOperations ? (
          <button
            type="button"
            onClick={() => setShowComposer((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Post Announcement
          </button>
        ) : undefined
      }
    >
      <OrgWorkforceSubnav section="operations" />

      {!activeOrg ? (
        <div className="border border-stone-200 rounded-xl bg-white p-10 text-center text-sm text-stone-500">
          Select an organization first.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Quick Operations KPIs & Navigation */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Link
              to="/organization/operations/checklists"
              className="border border-stone-200 bg-white rounded-xl p-5 hover:border-brand-coffee transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-500">Checklists &amp; Tasks</span>
                <CheckSquare className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
              </div>
              <div className="text-2xl font-bold font-serif text-brand-charcoal tabular-nums">
                {analytics ? `${analytics.totals.checklistCompletionPercent}%` : '—'}
              </div>
              <div className="text-xs text-stone-600 tabular-nums">
                {analytics
                  ? `${analytics.totals.scheduledShiftsCount} shifts · ${analytics.totals.workedHours.toFixed(1)}h worked`
                  : 'Manage daily opening, closing & food safety'}
              </div>
            </Link>

            <Link
              to="/organization/operations/handovers"
              className="border border-stone-200 bg-white rounded-xl p-5 hover:border-brand-coffee transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-500">Shift Handovers</span>
                <ClipboardCheck className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
              </div>
              <div className="text-2xl font-bold font-serif text-brand-charcoal tabular-nums">
                Branch Handoffs
              </div>
              <div className="text-xs text-stone-600">
                Review outgoing inventory, equipment, and customer follow-up logs
              </div>
            </Link>

            <Link
              to="/organization/operations/incidents"
              className="border border-stone-200 bg-white rounded-xl p-5 hover:border-brand-coffee transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-stone-500">
                  Incidents &amp; Maintenance
                </span>
                <AlertTriangle className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
              </div>
              <div className="text-2xl font-bold font-serif text-brand-charcoal tabular-nums">
                {analytics ? `${analytics.totals.openIncidentsCount} Open` : '—'}
              </div>
              <div className="text-xs text-stone-600 tabular-nums">
                {analytics
                  ? `${analytics.totals.overdueMaintenanceCount} overdue maintenance tasks`
                  : 'Review escalated incidents and equipment maintenance'}
              </div>
            </Link>
          </div>

          {showComposer && canManageOperations && (
            <form
              onSubmit={handlePublish}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Publish Scoped Staff Announcement
                </h2>
                <button
                  type="button"
                  onClick={() => setShowComposer(false)}
                  className="text-stone-500 hover:text-stone-700"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Audience Scope *</label>
                  <select
                    value={scope}
                    onChange={(e) => setScope(e.target.value as AnnouncementScope)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="ORGANIZATION">Entire Organization</option>
                    <option value="BRANCH">Specific Branch</option>
                  </select>
                </div>

                {scope === 'BRANCH' && (
                  <div>
                    <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                    <select
                      value={cafeId}
                      onChange={(e) => setCafeId(e.target.value)}
                      className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                    >
                      {accessibleBranches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Expires At (optional)
                  </label>
                  <input
                    type="datetime-local"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Title *</label>
                  <input
                    required
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Updated Cold Brew Sanitization Protocol"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Message *</label>
                  <textarea
                    required
                    rows={3}
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Provide clear operational guidance for your branch teams..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                    <input
                      type="checkbox"
                      checked={isPinned}
                      onChange={(e) => setIsPinned(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Pin announcement at top of feed</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                    <input
                      type="checkbox"
                      checked={requiresAck}
                      onChange={(e) => setRequiresAck(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Require explicit staff acknowledgement</span>
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowComposer(false)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Publish Announcement
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Announcements Feed */}
          <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
              Staff Announcements ({announcements.length})
            </div>
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">
                Loading announcements...
              </div>
            ) : announcements.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-stone-500">
                <Megaphone className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p>No announcements published yet.</p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 text-xs">
                {announcements.map((a) => {
                  const ackCount = a.reads?.filter((r) => r.acknowledgedAt).length ?? 0;
                  const readCount = a.reads?.length ?? 0;
                  const isExpired = a.expiresAt ? new Date(a.expiresAt) < new Date() : false;
                  return (
                    <div key={a.id} className="p-5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-stone-500 tabular-nums">
                        <div>
                          {a.isPinned && (
                            <span className="font-semibold text-brand-coffee">Pinned · </span>
                          )}
                          {a.requiresAck && (
                            <span className="font-semibold text-amber-700">Ack Required · </span>
                          )}
                          {a.scope}
                          {a.cafe ? ` · ${a.cafe.name}` : ' · All Branches'} · Posted by{' '}
                          {a.createdBy.name} · {formatLocalDateTime(a.createdAt)}
                        </div>
                        <div className="tabular-nums text-stone-600">
                          Reads: {readCount}
                          {a.requiresAck ? ` · Acked: ${ackCount}` : ''}
                          {isExpired ? ' · Expired' : ''}
                        </div>
                      </div>
                      <div className="text-sm font-semibold text-brand-charcoal">{a.title}</div>
                      <p className="text-stone-700 whitespace-pre-line">{a.content}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </OrganizationShell>
  );
}
