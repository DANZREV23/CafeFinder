import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, Wrench } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { ProtectedEvidenceImage } from '@/components/workforce/ProtectedEvidenceImage';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type IncidentCategory,
  type IncidentReportRecord,
  type IncidentSeverity,
  type IncidentStatus,
  type MaintenanceTaskRecord,
} from '@/types/workforce';

const INCIDENT_CATEGORIES: Array<{ value: IncidentCategory; label: string }> = [
  { value: 'EQUIPMENT_FAILURE', label: 'Equipment Failure' },
  { value: 'SAFETY_HAZARD', label: 'Safety Hazard' },
  { value: 'CUSTOMER_INCIDENT', label: 'Customer Incident' },
  { value: 'INVENTORY_ISSUE', label: 'Inventory Issue' },
  { value: 'FACILITY', label: 'Facility' },
  { value: 'STAFFING', label: 'Staffing' },
  { value: 'SECURITY', label: 'Security' },
  { value: 'OTHER', label: 'Other' },
];

export default function OrganizationIncidentsPage() {
  const { activeOrg, selectedBranchId, accessibleBranches, can } = useOrganization();
  const canManageOpsPerm =
    can('MANAGE_BRANCH_OPERATIONS') && activeOrg?.status !== 'SUSPENDED';

  const [incidents, setIncidents] = useState<IncidentReportRecord[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceTaskRecord[]>([]);
  const [canManageOperations, setCanManageOperations] = useState(canManageOpsPerm);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Review incident modal
  const [reviewing, setReviewing] = useState<IncidentReportRecord | null>(null);
  const [reviewStatus, setReviewStatus] = useState<IncidentStatus>('INVESTIGATING');
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Report incident modal/form
  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incCafeId, setIncCafeId] = useState('');
  const [incCategory, setIncCategory] = useState<IncidentCategory>('EQUIPMENT_FAILURE');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incTitle, setIncTitle] = useState('');
  const [incDescription, setIncDescription] = useState('');
  const [incSensitive, setIncSensitive] = useState(false);
  const [incEvidenceUrls, setIncEvidenceUrls] = useState<string[]>([]);

  // Maintenance task form
  const [showMaintForm, setShowMaintForm] = useState(false);
  const [maintCafeId, setMaintCafeId] = useState('');
  const [equipmentName, setEquipmentName] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [maintDesc, setMaintDesc] = useState('');
  const [frequencyLabel, setFrequencyLabel] = useState('');
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    return d.toISOString().slice(0, 16);
  });

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const cafeId = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const [incRes, maintRes] = await Promise.all([
        workforceService.listOrgIncidents(activeOrg.id, { cafeId }),
        workforceService.listMaintenanceTasks(activeOrg.id, { cafeId }),
      ]);
      setIncidents(incRes.incidents);
      setMaintenance(maintRes.tasks);
      setCanManageOperations(incRes.canManageOperations && activeOrg.status !== 'SUSPENDED');

      const defCafe = cafeId || accessibleBranches[0]?.id || '';
      if (!maintCafeId && defCafe) setMaintCafeId(defCafe);
      if (!incCafeId && defCafe) setIncCafeId(defCafe);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load incidents & maintenance');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, activeOrg?.status, selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleReviewIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !reviewing) return;
    setBusy(true);
    try {
      await workforceService.updateIncidentStatus(activeOrg.id, reviewing.id, {
        status: reviewStatus,
        resolutionNotes: resolutionNotes.trim() || undefined,
      });
      toast.success(`Incident updated to ${reviewStatus}`);
      setReviewing(null);
      setResolutionNotes('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update incident');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !incCafeId) return;
    setBusy(true);
    try {
      await workforceService.createIncidentOrg(activeOrg.id, {
        cafeId: incCafeId,
        category: incCategory,
        severity: incSeverity,
        isSensitive: incSensitive,
        title: incTitle.trim(),
        description: incDescription.trim(),
        evidenceUrls: incEvidenceUrls,
      });
      toast.success('Incident report logged');
      setShowIncidentForm(false);
      setIncTitle('');
      setIncDescription('');
      setIncSensitive(false);
      setIncEvidenceUrls([]);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create incident report');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadEvidence = async (file: File) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      const res = await workforceService.uploadEvidenceOrg(activeOrg.id, file);
      setIncEvidenceUrls((prev) => [...prev, res.url]);
      toast.success('Evidence image uploaded to private storage');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload evidence image');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !maintCafeId || !dueAt) return;
    setBusy(true);
    try {
      await workforceService.createMaintenanceTask(activeOrg.id, {
        cafeId: maintCafeId,
        equipmentName: equipmentName.trim(),
        taskTitle: taskTitle.trim(),
        description: maintDesc.trim() || undefined,
        frequencyLabel: frequencyLabel.trim() || undefined,
        dueAt: new Date(dueAt).toISOString(),
      });
      toast.success('Equipment maintenance task scheduled');
      setShowMaintForm(false);
      setEquipmentName('');
      setTaskTitle('');
      setMaintDesc('');
      setFrequencyLabel('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create maintenance task');
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteMaintenance = async (taskId: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.completeMaintenanceTask(
        activeOrg.id,
        taskId,
        'Completed via operations console'
      );
      toast.success('Maintenance task marked completed');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to complete maintenance task');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Incident Reports & Equipment Maintenance"
      subtitle="Triage branch safety, customer, and equipment incidents (including confidential reports) and schedule preventive maintenance."
      headerActions={
        activeOrg && activeOrg.status !== 'SUSPENDED' ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowIncidentForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
            >
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              Log Incident
            </button>
            {canManageOperations && (
              <button
                type="button"
                onClick={() => setShowMaintForm((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                Schedule Maintenance
              </button>
            )}
          </div>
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
          {showIncidentForm && (
            <form
              onSubmit={handleCreateIncident}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Submit Incident Report
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIncidentForm(false)}
                  className="text-stone-500 hover:text-stone-700"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={incCafeId}
                    onChange={(e) => setIncCafeId(e.target.value)}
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
                  <label className="block font-medium text-stone-700 mb-1">Category *</label>
                  <select
                    value={incCategory}
                    onChange={(e) => setIncCategory(e.target.value as IncidentCategory)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    {INCIDENT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Severity</label>
                  <select
                    value={incSeverity}
                    onChange={(e) => setIncSeverity(e.target.value as IncidentSeverity)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="CRITICAL">Critical</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Title *</label>
                  <input
                    required
                    type="text"
                    value={incTitle}
                    onChange={(e) => setIncTitle(e.target.value)}
                    placeholder="Concise summary of the incident"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">Description *</label>
                  <textarea
                    required
                    rows={3}
                    value={incDescription}
                    onChange={(e) => setIncDescription(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                    <input
                      type="checkbox"
                      checked={incSensitive}
                      onChange={(e) => setIncSensitive(e.target.checked)}
                      className="rounded border-stone-300"
                    />
                    <span>Sensitive / confidential (hidden from general branch staff)</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer font-medium">
                    <span>Attach Evidence Image</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadEvidence(f);
                      }}
                    />
                  </label>
                </div>
                {incEvidenceUrls.length > 0 && (
                  <div className="md:col-span-3 flex flex-wrap gap-2">
                    {incEvidenceUrls.map((u) => (
                      <ProtectedEvidenceImage key={u} src={u} alt="Uploaded evidence" />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowIncidentForm(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Submit Incident
                </button>
              </div>
            </form>
          )}

          {showMaintForm && canManageOperations && (
            <form
              onSubmit={handleCreateMaintenance}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Schedule Equipment Maintenance Task
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMaintForm(false)}
                  className="text-stone-500 hover:text-stone-700"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={maintCafeId}
                    onChange={(e) => setMaintCafeId(e.target.value)}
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
                  <label className="block font-medium text-stone-700 mb-1">Equipment Name *</label>
                  <input
                    required
                    type="text"
                    value={equipmentName}
                    onChange={(e) => setEquipmentName(e.target.value)}
                    placeholder="e.g., La Marzocco Linea PB"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Due Date & Time *</label>
                  <input
                    required
                    type="datetime-local"
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">Task Title *</label>
                  <input
                    required
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Replace group gasket & calibrate pressure"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Cadence (optional)
                  </label>
                  <input
                    type="text"
                    value={frequencyLabel}
                    onChange={(e) => setFrequencyLabel(e.target.value)}
                    placeholder="e.g., Monthly"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block font-medium text-stone-700 mb-1">
                    Notes / Instructions
                  </label>
                  <textarea
                    rows={2}
                    value={maintDesc}
                    onChange={(e) => setMaintDesc(e.target.value)}
                    placeholder="Describe repair scope, technician contact, or replacement part..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowMaintForm(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Schedule Maintenance
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-stone-500">
              Loading incidents &amp; maintenance tasks...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Incidents */}
              <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
                  Incident Reports ({incidents.length})
                </div>
                {incidents.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-500">
                    <AlertTriangle className="w-6 h-6 text-stone-400 mx-auto mb-2" />
                    No incident reports found.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100 text-xs">
                    {incidents.map((inc) => (
                      <div key={inc.id} className="p-5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-brand-charcoal">
                              {inc.title}
                              {inc.isSensitive ? (
                                <span className="text-red-700"> · Confidential</span>
                              ) : null}
                            </div>
                            <div className="text-stone-500 tabular-nums mt-0.5">
                              {inc.cafe.name} · {inc.category.replace(/_/g, ' ')} · Reported by{' '}
                              {inc.reportedBy.name} · {formatLocalDateTime(inc.occurredAt)}
                            </div>
                          </div>
                          <span className="font-semibold text-stone-700 shrink-0">
                            {inc.severity} · {inc.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="text-stone-700">{inc.description}</p>
                        {inc.resolutionNotes && (
                          <div className="text-stone-600">Resolution: {inc.resolutionNotes}</div>
                        )}
                        {inc.evidenceUrls.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {inc.evidenceUrls.map((u) => (
                              <ProtectedEvidenceImage key={u} src={u} alt={inc.title} />
                            ))}
                          </div>
                        )}
                        {canManageOperations && (
                          <div className="pt-1 flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewing(inc);
                                setReviewStatus(inc.status);
                                setResolutionNotes(inc.resolutionNotes || '');
                              }}
                              className="text-brand-coffee font-medium hover:underline"
                            >
                              Update Status / Resolve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setShowMaintForm(true);
                                setMaintCafeId(inc.cafeId);
                                setEquipmentName(inc.title);
                                setTaskTitle(`Inspect: ${inc.title}`);
                                setMaintDesc(inc.description);
                              }}
                              className="text-stone-600 font-medium hover:underline"
                            >
                              Schedule Maintenance
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Equipment Maintenance */}
              <section className="border border-stone-200 bg-white rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
                  Equipment Maintenance Tasks ({maintenance.length})
                </div>
                {maintenance.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-500">
                    <Wrench className="w-6 h-6 text-stone-400 mx-auto mb-2" />
                    No equipment maintenance tasks logged.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100 text-xs">
                    {maintenance.map((m) => (
                      <div key={m.id} className="p-5 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-brand-charcoal">
                              {m.equipmentName} — {m.taskTitle}
                            </div>
                            <div className="text-stone-500 tabular-nums mt-0.5">
                              {m.cafe.name} · Due {formatLocalDateTime(m.dueAt)}
                              {m.frequencyLabel ? ` · ${m.frequencyLabel}` : ''}
                            </div>
                          </div>
                          <span
                            className={`font-semibold shrink-0 ${
                              m.status === 'COMPLETED'
                                ? 'text-emerald-700'
                                : m.status === 'OVERDUE'
                                ? 'text-red-700'
                                : 'text-stone-700'
                            }`}
                          >
                            {m.status}
                          </span>
                        </div>
                        {m.description && <p className="text-stone-700">{m.description}</p>}
                        {m.completionNotes && (
                          <div className="text-stone-600">Completion: {m.completionNotes}</div>
                        )}
                        {canManageOperations &&
                          m.status !== 'COMPLETED' &&
                          m.status !== 'CANCELLED' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleCompleteMaintenance(m.id)}
                                className="px-3 py-1 rounded bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                              >
                                Mark Completed
                              </button>
                            </div>
                          )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Review Modal */}
          {reviewing && (
            <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
              <form
                onSubmit={handleReviewIncident}
                className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
              >
                <h3 className="text-sm font-semibold text-brand-charcoal">
                  Update Incident: {reviewing.title}
                </h3>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Status</label>
                  <select
                    value={reviewStatus}
                    onChange={(e) => setReviewStatus(e.target.value as IncidentStatus)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="OPEN">Open</option>
                    <option value="INVESTIGATING">Investigating</option>
                    <option value="RESOLVED">Resolved</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Resolution Notes</label>
                  <textarea
                    rows={3}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Document corrective actions taken..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewing(null)}
                    className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                  >
                    Save Status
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
