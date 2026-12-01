import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ClipboardList, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { ProtectedEvidenceImage } from '@/components/workforce/ProtectedEvidenceImage';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type BranchChecklistRecord,
  type BranchOperationalTaskRecord,
  type IncidentCategory,
  type IncidentReportRecord,
  type IncidentSeverity,
  type OperationalTaskStatus,
  type WorkforceBranchOption,
} from '@/types/workforce';

const StaffTasksPage: React.FC = () => {
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [checklists, setChecklists] = useState<BranchChecklistRecord[]>([]);
  const [tasks, setTasks] = useState<BranchOperationalTaskRecord[]>([]);
  const [incidents, setIncidents] = useState<IncidentReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Item completion modal state
  const [completingItem, setCompletingItem] = useState<{
    checklistId: string;
    checklistTitle: string;
    item: BranchChecklistRecord['items'][number];
  } | null>(null);
  const [itemNote, setItemNote] = useState('');
  const [itemPhotoUrl, setItemPhotoUrl] = useState('');

  // Task completion note/evidence modal
  const [completingTask, setCompletingTask] = useState<BranchOperationalTaskRecord | null>(null);
  const [taskNote, setTaskNote] = useState('');
  const [taskPhotoUrl, setTaskPhotoUrl] = useState('');

  // Incident form modal
  const [showIncidentForm, setShowIncidentForm] = useState(false);
  const [incCafeId, setIncCafeId] = useState('');
  const [incCategory, setIncCategory] = useState<IncidentCategory>('EQUIPMENT_FAILURE');
  const [incSeverity, setIncSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [incTitle, setIncTitle] = useState('');
  const [incDescription, setIncDescription] = useState('');
  const [incSensitive, setIncSensitive] = useState(false);
  const [incPhotos, setIncPhotos] = useState<string[]>([]);

  const load = useCallback(
    async (cafeIdFilter?: string) => {
      setLoading(true);
      try {
        const effectiveCafe = cafeIdFilter !== undefined ? cafeIdFilter : selectedCafeId;
        const [opsData, incData] = await Promise.all([
          workforceService.getMyTasksAndChecklists(effectiveCafe || undefined),
          workforceService.getMyIncidents(effectiveCafe || undefined),
        ]);
        setOrganizationId(opsData.organizationId);
        setBranches(opsData.branches);
        if (!incCafeId && opsData.branches.length > 0) {
          setIncCafeId(opsData.branches[0].id);
        }
        setChecklists(opsData.checklists);
        setTasks(opsData.tasks);
        setIncidents(incData.incidents);
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load tasks, checklists & incidents');
      } finally {
        setLoading(false);
      }
    },
    [selectedCafeId, incCafeId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleCafeFilterChange = (val: string) => {
    setSelectedCafeId(val);
    load(val);
  };

  const handlePhotoUpload = async (file: File, onSuccess: (url: string) => void) => {
    setBusy(true);
    try {
      const uploaded = await workforceService.uploadEvidencePhotoStaff(
        file,
        organizationId || undefined
      );
      onSuccess(uploaded.url);
      toast.success('Evidence photo uploaded to private storage');
    } catch (err: any) {
      toast.error(err?.message || 'Photo upload failed');
    } finally {
      setBusy(false);
    }
  };

  const toggleItemQuick = async (
    checklist: BranchChecklistRecord,
    item: BranchChecklistRecord['items'][number]
  ) => {
    if (!item.isCompleted && (item.requiresNote || item.requiresPhoto)) {
      setCompletingItem({ checklistId: checklist.id, checklistTitle: checklist.title, item });
      setItemNote(item.completionNotes || '');
      setItemPhotoUrl(item.photoEvidenceUrl || '');
      return;
    }

    setBusy(true);
    try {
      await workforceService.completeChecklistItemStaff(
        checklist.id,
        item.id,
        {
          isCompleted: !item.isCompleted,
          completionNotes: !item.isCompleted ? item.completionNotes || undefined : '',
          photoEvidenceUrl: !item.isCompleted ? item.photoEvidenceUrl || undefined : '',
        },
        organizationId || undefined
      );
      toast.success(!item.isCompleted ? 'Checklist item completed' : 'Checklist item reopened');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update checklist item');
    } finally {
      setBusy(false);
    }
  };

  const submitItemWithEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingItem) return;
    if (completingItem.item.requiresNote && !itemNote.trim()) {
      return toast.error('A completion note is required for this checklist item');
    }
    if (completingItem.item.requiresPhoto && !itemPhotoUrl) {
      return toast.error('An evidence photo is required for this checklist item');
    }
    setBusy(true);
    try {
      await workforceService.completeChecklistItemStaff(
        completingItem.checklistId,
        completingItem.item.id,
        {
          isCompleted: true,
          completionNotes: itemNote.trim() || undefined,
          photoEvidenceUrl: itemPhotoUrl || undefined,
        },
        organizationId || undefined
      );
      toast.success('Checklist item completed with verification');
      setCompletingItem(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to complete item');
    } finally {
      setBusy(false);
    }
  };

  const updateTaskStatus = async (
    task: BranchOperationalTaskRecord,
    status: OperationalTaskStatus
  ) => {
    if (status === 'COMPLETED') {
      setCompletingTask(task);
      setTaskNote(task.completionNotes || '');
      setTaskPhotoUrl(task.evidenceUrl || '');
      return;
    }
    setBusy(true);
    try {
      await workforceService.updateTaskStatusStaff(
        task.id,
        { status },
        organizationId || undefined
      );
      toast.success(`Task marked ${status.replace(/_/g, ' ').toLowerCase()}`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update task');
    } finally {
      setBusy(false);
    }
  };

  const submitTaskCompletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!completingTask) return;
    setBusy(true);
    try {
      await workforceService.updateTaskStatusStaff(
        completingTask.id,
        {
          status: 'COMPLETED',
          completionNotes: taskNote.trim() || undefined,
          evidenceUrl: taskPhotoUrl || undefined,
        },
        organizationId || undefined
      );
      toast.success('Operational task completed');
      setCompletingTask(null);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to complete task');
    } finally {
      setBusy(false);
    }
  };

  const submitIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!incCafeId) return toast.error('Select a branch');
    setBusy(true);
    try {
      await workforceService.createIncidentStaff(
        {
          cafeId: incCafeId,
          category: incCategory,
          severity: incSeverity,
          title: incTitle.trim(),
          description: incDescription.trim(),
          isSensitive: incSensitive,
          evidenceUrls: incPhotos,
        },
        organizationId || undefined
      );
      toast.success('Incident report submitted');
      setShowIncidentForm(false);
      setIncTitle('');
      setIncDescription('');
      setIncSensitive(false);
      setIncPhotos([]);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to report incident');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell
      title="Branch Tasks, Checklists & Incidents"
      subtitle="Complete daily opening, closing, cleaning, and food-safety checklists with verification notes or photos, and report branch issues."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCafeId}
            onChange={(e) => handleCafeFilterChange(e.target.value)}
            className="px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
          >
            <option value="">All My Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setShowIncidentForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 whitespace-nowrap shrink-0"
          >
            <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            Report Incident
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {showIncidentForm && (
          <form
            onSubmit={submitIncident}
            className="border border-stone-200 rounded-xl bg-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Submit Branch Incident / Issue Report
              </h2>
              <button
                type="button"
                onClick={() => setShowIncidentForm(false)}
                className="text-xs text-stone-500 hover:text-stone-700"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                <select
                  required
                  value={incCafeId}
                  onChange={(e) => setIncCafeId(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                >
                  {branches.map((b) => (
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
                  <option value="EQUIPMENT_FAILURE">Equipment Failure</option>
                  <option value="INVENTORY_ISSUE">Inventory Issue</option>
                  <option value="CUSTOMER_INCIDENT">Customer Incident</option>
                  <option value="SAFETY_HAZARD">Safety Hazard</option>
                  <option value="FACILITY">Facility</option>
                  <option value="STAFFING">Staffing</option>
                  <option value="SECURITY">Security</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Severity *</label>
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
                  placeholder="Brief summary of the issue..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block font-medium text-stone-700 mb-1">Details *</label>
                <textarea
                  required
                  rows={3}
                  value={incDescription}
                  onChange={(e) => setIncDescription(e.target.value)}
                  placeholder="Describe what happened, affected area or machine, and immediate steps taken..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer text-stone-700">
                  <input
                    type="checkbox"
                    checked={incSensitive}
                    onChange={(e) => setIncSensitive(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Mark as sensitive / confidential (restricted to managers and reporter)</span>
                </label>

                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer font-medium">
                  <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Attach Evidence Photo</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(f, (url) => setIncPhotos((prev) => [...prev, url]));
                    }}
                  />
                </label>
              </div>
              {incPhotos.length > 0 && (
                <div className="md:col-span-3 flex flex-wrap gap-2">
                  {incPhotos.map((u) => (
                    <ProtectedEvidenceImage key={u} src={u} alt="Incident evidence preview" />
                  ))}
                </div>
              )}
              <div className="md:col-span-3 flex justify-end gap-2">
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
                  className="px-4 py-2 rounded-lg bg-red-700 text-white font-semibold hover:bg-red-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {busy ? 'Submitting...' : 'Submit Incident Report'}
                </button>
              </div>
            </div>
          </form>
        )}

        {loading ? (
          <div className="py-12 text-center text-sm text-stone-500">
            Loading branch checklists and tasks...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Branch Checklists */}
            <section className="space-y-4">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Branch Operational Checklists ({checklists.length})
              </h2>
              {checklists.length === 0 ? (
                <div className="border border-stone-200 rounded-xl bg-white p-8 text-center text-xs text-stone-500">
                  No checklists assigned to your branches right now.
                </div>
              ) : (
                checklists.map((cl) => {
                  const doneCount = cl.items.filter((i) => i.isCompleted).length;
                  return (
                    <div
                      key={cl.id}
                      className="border border-stone-200 rounded-xl bg-white overflow-hidden"
                    >
                      <div className="px-5 py-3.5 border-b border-stone-200 flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm font-semibold text-brand-charcoal">{cl.title}</div>
                          <div className="text-xs text-stone-500 tabular-nums mt-0.5">
                            {cl.cafe.name} · {cl.targetDateLocal} · {doneCount}/{cl.items.length}{' '}
                            completed
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold shrink-0 ${
                            cl.status === 'COMPLETED' || cl.status === 'VERIFIED'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {cl.status}
                        </span>
                      </div>

                      <div className="divide-y divide-stone-100">
                        {cl.items.map((item) => (
                          <div key={item.id} className="px-5 py-3 flex items-start gap-3 text-xs">
                            <input
                              type="checkbox"
                              checked={item.isCompleted}
                              disabled={busy || cl.status === 'VERIFIED'}
                              onChange={() => toggleItemQuick(cl, item)}
                              className="mt-0.5 rounded border-stone-300 text-brand-coffee focus:ring-brand-coffee cursor-pointer"
                            />
                            <div className="flex-1 min-w-0">
                              <div
                                className={`font-medium ${
                                  item.isCompleted
                                    ? 'line-through text-stone-400'
                                    : 'text-brand-charcoal'
                                }`}
                              >
                                {item.title}
                              </div>
                              {item.description && (
                                <div className="text-stone-500 mt-0.5">{item.description}</div>
                              )}
                              <div className="text-[11px] text-stone-500 mt-0.5">
                                {item.requiresNote ? 'Note required' : ''}
                                {item.requiresNote && item.requiresPhoto ? ' · ' : ''}
                                {item.requiresPhoto ? 'Photo required' : ''}
                                {item.completionNotes ? ` · Note: "${item.completionNotes}"` : ''}
                              </div>
                              {item.photoEvidenceUrl && (
                                <div className="mt-2">
                                  <ProtectedEvidenceImage
                                    src={item.photoEvidenceUrl}
                                    alt={item.title}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </section>

            {/* Operational Tasks + Recent Incidents */}
            <div className="space-y-6">
              <section className="border border-stone-200 rounded-xl bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-brand-charcoal">
                    Operational Tasks ({tasks.length})
                  </h2>
                </div>
                {tasks.length === 0 ? (
                  <div className="p-8 text-center text-xs text-stone-500">
                    <ClipboardList className="w-6 h-6 text-stone-400 mx-auto mb-2" />
                    No operational tasks for your branches.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {tasks.map((t) => (
                      <div key={t.id} className="px-5 py-3.5 space-y-2 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="font-semibold text-brand-charcoal">{t.title}</div>
                            <div className="text-stone-500 mt-0.5 tabular-nums">
                              {t.cafe.name} · Priority: {t.priority}
                              {t.dueAt ? ` · Due ${formatLocalDateTime(t.dueAt)}` : ''}
                            </div>
                            {t.description && (
                              <div className="text-stone-600 mt-1">{t.description}</div>
                            )}
                            {t.completionNotes && (
                              <div className="text-stone-600 mt-1">
                                Completion note: {t.completionNotes}
                              </div>
                            )}
                          </div>
                          <span
                            className={`font-semibold shrink-0 ${
                              t.status === 'COMPLETED'
                                ? 'text-emerald-700'
                                : t.status === 'CANCELLED'
                                ? 'text-stone-500'
                                : 'text-amber-700'
                            }`}
                          >
                            {t.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        {t.evidenceUrl && (
                          <ProtectedEvidenceImage src={t.evidenceUrl} alt={t.title} />
                        )}
                        {t.status !== 'COMPLETED' && t.status !== 'CANCELLED' && (
                          <div className="flex items-center gap-2 pt-1">
                            {t.status === 'TODO' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => updateTaskStatus(t, 'IN_PROGRESS')}
                                className="px-3 py-1 rounded border border-stone-300 font-medium text-stone-700 hover:bg-stone-50 whitespace-nowrap shrink-0"
                              >
                                Start Task
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => updateTaskStatus(t, 'COMPLETED')}
                              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              Complete Task
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="border border-stone-200 rounded-xl bg-white overflow-hidden">
                <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
                  Visible Branch Incident Reports ({incidents.length})
                </div>
                {incidents.length === 0 ? (
                  <div className="p-6 text-center text-xs text-stone-500">
                    No incident reports visible for your branches.
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100 text-xs">
                    {incidents.map((inc) => (
                      <div key={inc.id} className="px-5 py-3.5 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-brand-charcoal">
                            {inc.title}
                            {inc.isSensitive ? (
                              <span className="text-red-700"> · Confidential</span>
                            ) : null}
                          </div>
                          <span className="font-semibold text-stone-700 shrink-0">
                            {inc.severity} · {inc.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-stone-500 tabular-nums">
                          {inc.cafe.name} · {inc.category.replace(/_/g, ' ')} · Reported by{' '}
                          {inc.reportedBy.name} · {formatLocalDateTime(inc.occurredAt)}
                        </div>
                        <p className="text-stone-700">{inc.description}</p>
                        {inc.evidenceUrls.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {inc.evidenceUrls.map((u) => (
                              <ProtectedEvidenceImage key={u} src={u} alt={inc.title} />
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}

        {/* Checklist Item Verification Modal */}
        {completingItem && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={submitItemWithEvidence}
              className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
            >
              <h3 className="text-sm font-semibold text-brand-charcoal">
                Complete Item: {completingItem.item.title}
              </h3>
              <p className="text-stone-500">{completingItem.checklistTitle}</p>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Completion Note {completingItem.item.requiresNote ? '*' : '(optional)'}
                </label>
                <textarea
                  rows={3}
                  required={completingItem.item.requiresNote}
                  value={itemNote}
                  onChange={(e) => setItemNote(e.target.value)}
                  placeholder="Record verification details, readings, or observations..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-2">
                <label className="block font-medium text-stone-700">
                  Evidence Photo {completingItem.item.requiresPhoto ? '*' : '(optional)'}
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer font-medium">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{itemPhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(f, setItemPhotoUrl);
                    }}
                  />
                </label>
                {itemPhotoUrl && (
                  <div className="pt-1">
                    <ProtectedEvidenceImage src={itemPhotoUrl} alt="Checklist item evidence" />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompletingItem(null)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Save &amp; Complete
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Operational Task Completion Modal */}
        {completingTask && (
          <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
            <form
              onSubmit={submitTaskCompletion}
              className="bg-white border border-stone-200 rounded-xl max-w-md w-full p-6 space-y-4 text-xs"
            >
              <h3 className="text-sm font-semibold text-brand-charcoal">
                Complete Task: {completingTask.title}
              </h3>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Completion Note (optional)
                </label>
                <textarea
                  rows={3}
                  value={taskNote}
                  onChange={(e) => setTaskNote(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Photo Proof (optional)
                </label>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 cursor-pointer font-medium">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{taskPhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handlePhotoUpload(f, setTaskPhotoUrl);
                    }}
                  />
                </label>
                {taskPhotoUrl && (
                  <div className="mt-2">
                    <ProtectedEvidenceImage src={taskPhotoUrl} alt="Task evidence" />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCompletingTask(null)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Mark Completed
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </StaffShell>
  );
};

export default StaffTasksPage;
