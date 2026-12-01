import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CheckSquare, Plus, Sparkles, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { ProtectedEvidenceImage } from '@/components/workforce/ProtectedEvidenceImage';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type BranchChecklistRecord,
  type BranchOperationalTaskRecord,
  type ChecklistTemplateItem,
  type ChecklistType,
  type OperationalTaskPriority,
  type OperationalTaskStatus,
  type OrgMemberWorkforceItem,
} from '@/types/workforce';

const CHECKLIST_TYPES: Array<{ value: ChecklistType; label: string }> = [
  { value: 'OPENING', label: 'Opening' },
  { value: 'MID_SHIFT', label: 'Mid-Shift' },
  { value: 'CLOSING', label: 'Closing' },
  { value: 'FOOD_SAFETY', label: 'Food Safety' },
  { value: 'SANITATION', label: 'Sanitation' },
  { value: 'EQUIPMENT', label: 'Equipment' },
  { value: 'CUSTOM', label: 'Custom' },
];

export default function OrganizationChecklistsPage() {
  const { activeOrg, selectedBranchId, accessibleBranches, can } = useOrganization();
  const canManageOpsPerm =
    can('MANAGE_BRANCH_OPERATIONS') && activeOrg?.status !== 'SUSPENDED';

  const [templates, setTemplates] = useState<ChecklistTemplateItem[]>([]);
  const [checklists, setChecklists] = useState<BranchChecklistRecord[]>([]);
  const [tasks, setTasks] = useState<BranchOperationalTaskRecord[]>([]);
  const [members, setMembers] = useState<OrgMemberWorkforceItem[]>([]);
  const [canManageOperations, setCanManageOperations] = useState(canManageOpsPerm);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Create checklist instance
  const [showCreateChecklist, setShowCreateChecklist] = useState(false);
  const [clCafeId, setClCafeId] = useState('');
  const [clTemplateId, setClTemplateId] = useState('');
  const [clTitle, setClTitle] = useState('');
  const [clType, setClType] = useState<ChecklistType>('OPENING');
  const [clDate, setClDate] = useState(new Date().toISOString().slice(0, 10));
  const [clItemsText, setClItemsText] = useState(
    'Verify espresso bar sanitization\nCheck milk fridge temp (1C-4C)'
  );

  // Create operational task
  const [showCreateTask, setShowCreateTask] = useState(false);
  const [taskCafeId, setTaskCafeId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState<OperationalTaskPriority>('MEDIUM');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskDueAt, setTaskDueAt] = useState('');

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const cafeId = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const [tplRes, clRes, taskRes, staffRes] = await Promise.all([
        workforceService.listChecklistTemplates(activeOrg.id, cafeId),
        workforceService.listOrgChecklists(activeOrg.id, { cafeId }),
        workforceService.listOrgTasks(activeOrg.id, { cafeId }),
        workforceService.listStaffAssignments(activeOrg.id, { cafeId }),
      ]);
      setTemplates(tplRes.templates);
      setChecklists(clRes.checklists);
      setTasks(taskRes.tasks);
      setMembers(staffRes.members);
      const editable = clRes.canManageOperations && activeOrg.status !== 'SUSPENDED';
      setCanManageOperations(editable);

      const defCafe = cafeId || accessibleBranches[0]?.id || '';
      if (!clCafeId && defCafe) setClCafeId(defCafe);
      if (!taskCafeId && defCafe) setTaskCafeId(defCafe);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load checklists & tasks');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, activeOrg?.status, selectedBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSeedPresets = async () => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      const cafeId = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const created = await workforceService.seedChecklistPresets(activeOrg.id, cafeId);
      toast.success(
        created.length > 0
          ? `Added ${created.length} standard cafe checklist preset(s)`
          : 'Standard cafe checklist presets already exist'
      );
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to seed presets');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateChecklist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !clCafeId) return;
    setBusy(true);
    try {
      const items = clTemplateId
        ? undefined
        : clItemsText
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean)
            .map((title) => ({ title }));
      await workforceService.instantiateChecklist(activeOrg.id, {
        cafeId: clCafeId,
        templateId: clTemplateId || undefined,
        title: clTemplateId ? undefined : clTitle.trim() || 'Branch Checklist',
        checklistType: clTemplateId ? undefined : clType,
        targetDateLocal: clDate,
        items,
      });
      toast.success('Branch checklist created');
      setShowCreateChecklist(false);
      setClTitle('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create checklist');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChecklist = async (id: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.deleteChecklist(activeOrg.id, id);
      toast.success('Checklist removed');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not delete checklist');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyChecklist = async (id: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.verifyChecklist(activeOrg.id, id, 'Verified by branch manager');
      toast.success('Checklist verified');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not verify checklist');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !taskCafeId || !taskTitle.trim()) return;
    setBusy(true);
    try {
      await workforceService.createTask(activeOrg.id, {
        cafeId: taskCafeId,
        title: taskTitle.trim(),
        description: taskDesc.trim() || undefined,
        priority: taskPriority,
        assignedMemberId: taskAssigneeId || null,
        dueAt: taskDueAt ? new Date(taskDueAt).toISOString() : null,
      });
      toast.success('Operational task assigned to branch');
      setShowCreateTask(false);
      setTaskTitle('');
      setTaskDesc('');
      setTaskAssigneeId('');
      setTaskDueAt('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create operational task');
    } finally {
      setBusy(false);
    }
  };

  const handleTaskStatusChange = async (taskId: string, status: OperationalTaskStatus) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.updateTaskStatusOrg(activeOrg.id, taskId, { status });
      toast.success(`Task set to ${status.replace(/_/g, ' ')}`);
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update task status');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Branch Checklists & Operational Tasks"
      subtitle="Seed standard Opening, Closing & Food Safety presets, schedule daily checklists, verify completed runs, and assign operational tasks."
      headerActions={
        canManageOperations ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleSeedPresets}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Seed Presets
            </button>
            <button
              type="button"
              onClick={() => setShowCreateTask((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-medium text-brand-charcoal hover:border-brand-coffee whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Assign Task
            </button>
            <button
              type="button"
              onClick={() => setShowCreateChecklist((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Create Checklist
            </button>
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
          {showCreateChecklist && canManageOperations && (
            <form
              onSubmit={handleCreateChecklist}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Create Daily Branch Checklist
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateChecklist(false)}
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
                    value={clCafeId}
                    onChange={(e) => setClCafeId(e.target.value)}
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
                  <label className="block font-medium text-stone-700 mb-1">
                    From Template (optional)
                  </label>
                  <select
                    value={clTemplateId}
                    onChange={(e) => setClTemplateId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Custom checklist</option>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.checklistType.replace(/_/g, ' ')})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Target Date *</label>
                  <input
                    required
                    type="date"
                    value={clDate}
                    onChange={(e) => setClDate(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                {!clTemplateId && (
                  <>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Title *</label>
                      <input
                        required
                        type="text"
                        value={clTitle}
                        onChange={(e) => setClTitle(e.target.value)}
                        placeholder="Mid-day Bar Check"
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-stone-700 mb-1">Type</label>
                      <select
                        value={clType}
                        onChange={(e) => setClType(e.target.value as ChecklistType)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                      >
                        {CHECKLIST_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="md:col-span-3">
                      <label className="block font-medium text-stone-700 mb-1">
                        Checklist Items (one per line)
                      </label>
                      <textarea
                        rows={3}
                        value={clItemsText}
                        onChange={(e) => setClItemsText(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateChecklist(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Create Checklist
                </button>
              </div>
            </form>
          )}

          {showCreateTask && canManageOperations && (
            <form
              onSubmit={handleCreateTask}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Assign Operational Task
                </h2>
                <button
                  type="button"
                  onClick={() => setShowCreateTask(false)}
                  className="text-stone-500 hover:text-stone-700"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
                    value={taskCafeId}
                    onChange={(e) => setTaskCafeId(e.target.value)}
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
                  <label className="block font-medium text-stone-700 mb-1">Priority</label>
                  <select
                    value={taskPriority}
                    onChange={(e) => setTaskPriority(e.target.value as OperationalTaskPriority)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                    <option value="URGENT">Urgent</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">
                    Assignee (optional)
                  </label>
                  <select
                    value={taskAssigneeId}
                    onChange={(e) => setTaskAssigneeId(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                  >
                    <option value="">Any Branch Staff</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.user.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Due At (optional)</label>
                  <input
                    type="datetime-local"
                    value={taskDueAt}
                    onChange={(e) => setTaskDueAt(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block font-medium text-stone-700 mb-1">Task Title *</label>
                  <input
                    required
                    type="text"
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="e.g., Deep clean pastry display glass before 14:00"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block font-medium text-stone-700 mb-1">Details</label>
                  <textarea
                    rows={2}
                    value={taskDesc}
                    onChange={(e) => setTaskDesc(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCreateTask(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Create Task
                </button>
              </div>
            </form>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-stone-500">
              Loading checklists &amp; tasks...
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Checklists */}
              <section className="space-y-4">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Branch Checklists ({checklists.length})
                </h2>
                {checklists.length === 0 ? (
                  <div className="border border-stone-200 bg-white rounded-xl p-8 text-center text-xs text-stone-500">
                    <CheckSquare className="w-7 h-7 text-stone-400 mx-auto mb-2" />
                    No checklists created yet. Seed presets or create a branch checklist.
                  </div>
                ) : (
                  checklists.map((cl) => {
                    const done = cl.items.filter((i) => i.isCompleted).length;
                    const isMutable = cl.status !== 'COMPLETED' && cl.status !== 'VERIFIED';
                    return (
                      <div
                        key={cl.id}
                        className="border border-stone-200 bg-white rounded-xl overflow-hidden text-xs"
                      >
                        <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-brand-charcoal">{cl.title}</div>
                            <div className="text-stone-500 tabular-nums mt-0.5">
                              {cl.cafe.name} · {cl.targetDateLocal} · {done}/{cl.items.length} items ·{' '}
                              <span
                                className={
                                  cl.status === 'VERIFIED' || cl.status === 'COMPLETED'
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-amber-700 font-semibold'
                                }
                              >
                                {cl.status}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {canManageOperations && cl.status === 'COMPLETED' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleVerifyChecklist(cl.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                Verify
                              </button>
                            )}
                            {canManageOperations && isMutable && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteChecklist(cl.id)}
                                title="Delete uncompleted checklist"
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="divide-y divide-stone-100">
                          {cl.items.map((item) => (
                            <div
                              key={item.id}
                              className="px-5 py-2.5 flex items-start justify-between gap-3"
                            >
                              <div>
                                <div
                                  className={
                                    item.isCompleted
                                      ? 'line-through text-stone-400'
                                      : 'text-brand-charcoal font-medium'
                                  }
                                >
                                  {item.title}
                                </div>
                                {item.completionNotes && (
                                  <div className="text-stone-500 mt-0.5">
                                    Note: {item.completionNotes}
                                  </div>
                                )}
                                {item.photoEvidenceUrl && (
                                  <div className="mt-1.5">
                                    <ProtectedEvidenceImage
                                      src={item.photoEvidenceUrl}
                                      alt={item.title}
                                    />
                                  </div>
                                )}
                              </div>
                              <span
                                className={`text-[11px] font-medium shrink-0 ${
                                  item.isCompleted ? 'text-emerald-700' : 'text-stone-500'
                                }`}
                              >
                                {item.isCompleted ? 'Done' : 'Open'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </section>

              {/* Operational Tasks */}
              <section className="space-y-4">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Operational Tasks ({tasks.length})
                </h2>
                <div className="border border-stone-200 bg-white rounded-xl divide-y divide-stone-100 text-xs">
                  {tasks.length === 0 ? (
                    <div className="p-8 text-center text-stone-500">
                      No operational tasks assigned yet.
                    </div>
                  ) : (
                    tasks.map((t) => (
                      <div key={t.id} className="p-4 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-semibold text-brand-charcoal">{t.title}</div>
                          <span className="font-semibold text-stone-700 shrink-0">
                            {t.priority} · {t.status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-stone-500 tabular-nums">
                          {t.cafe.name}
                          {t.assignedMember ? ` · Assigned: ${t.assignedMember.user.name}` : ''}
                          {t.dueAt ? ` · Due ${formatLocalDateTime(t.dueAt)}` : ''}
                        </div>
                        {t.description && <p className="text-stone-600">{t.description}</p>}
                        {t.completionNotes && (
                          <div className="text-stone-600">Note: {t.completionNotes}</div>
                        )}
                        {t.evidenceUrl && (
                          <ProtectedEvidenceImage src={t.evidenceUrl} alt={t.title} />
                        )}
                        {canManageOperations &&
                          t.status !== 'COMPLETED' &&
                          t.status !== 'CANCELLED' && (
                            <div className="flex items-center gap-2 pt-1">
                              {t.status === 'TODO' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleTaskStatusChange(t.id, 'IN_PROGRESS')}
                                  className="px-2.5 py-1 rounded border border-stone-300 font-medium text-stone-700 hover:bg-stone-50"
                                >
                                  Start
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTaskStatusChange(t.id, 'COMPLETED')}
                                className="px-2.5 py-1 rounded bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark"
                              >
                                Mark Complete
                              </button>
                            </div>
                          )}
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}
    </OrganizationShell>
  );
}
