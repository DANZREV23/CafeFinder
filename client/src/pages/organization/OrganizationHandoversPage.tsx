import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { OrgWorkforceSubnav } from '@/components/workforce/OrgWorkforceSubnav';
import { useOrganization } from '@/contexts/OrganizationContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type HandoverStatus,
  type ShiftHandoverRecord,
} from '@/types/workforce';

export default function OrganizationHandoversPage() {
  const { activeOrg, selectedBranchId, accessibleBranches } = useOrganization();
  const [handovers, setHandovers] = useState<ShiftHandoverRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<HandoverStatus | ''>('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Manager handover creation
  const [showForm, setShowForm] = useState(false);
  const [cafeId, setCafeId] = useState('');
  const [shiftLabel, setShiftLabel] = useState('Closing Shift');
  const [summary, setSummary] = useState('');
  const [inventoryIssues, setInventoryIssues] = useState('');
  const [equipmentNotes, setEquipmentNotes] = useState('');
  const [customerFollowUps, setCustomerFollowUps] = useState('');

  const load = useCallback(async () => {
    if (!activeOrg) return;
    setLoading(true);
    try {
      const cafeFilter = selectedBranchId !== 'ALL' ? selectedBranchId : undefined;
      const res = await workforceService.listOrgHandovers(activeOrg.id, {
        cafeId: cafeFilter,
        status: statusFilter || undefined,
      });
      setHandovers(res.handovers);
      if (!cafeId && (cafeFilter || accessibleBranches[0]?.id)) {
        setCafeId(cafeFilter || accessibleBranches[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load shift handovers');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, selectedBranchId, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !cafeId || !summary.trim()) return;
    setBusy(true);
    try {
      await workforceService.createHandoverOrg(activeOrg.id, {
        cafeId,
        shiftLabel: shiftLabel.trim() || 'Shift Handover',
        summary: summary.trim(),
        inventoryIssues: inventoryIssues.trim() || undefined,
        equipmentNotes: equipmentNotes.trim() || undefined,
        customerFollowUps: customerFollowUps.trim() || undefined,
        submitNow: true,
      });
      toast.success('Shift handover logged');
      setShowForm(false);
      setSummary('');
      setInventoryIssues('');
      setEquipmentNotes('');
      setCustomerFollowUps('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not create shift handover');
    } finally {
      setBusy(false);
    }
  };

  const handleAcknowledge = async (handoverId: string) => {
    if (!activeOrg) return;
    setBusy(true);
    try {
      await workforceService.acknowledgeHandoverOrg(
        activeOrg.id,
        handoverId,
        'Reviewed by management'
      );
      toast.success('Shift handover acknowledged');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to acknowledge handover');
    } finally {
      setBusy(false);
    }
  };

  return (
    <OrganizationShell
      title="Branch Shift Handovers"
      subtitle="Inspect and acknowledge shift-to-shift handoff logs covering equipment readiness, stock issues, and customer follow-ups."
      headerActions={
        activeOrg && activeOrg.status !== 'SUSPENDED' ? (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Log Handover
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
        <div className="space-y-4">
          {showForm && (
            <form
              onSubmit={handleCreate}
              className="border border-stone-200 bg-white rounded-xl p-5 space-y-4 text-xs"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-3">
                <h2 className="text-sm font-semibold text-brand-charcoal">
                  Create Shift Handover Log
                </h2>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="text-stone-500 hover:text-stone-700"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Branch *</label>
                  <select
                    required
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
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Shift Label *</label>
                  <input
                    required
                    type="text"
                    value={shiftLabel}
                    onChange={(e) => setShiftLabel(e.target.value)}
                    placeholder="e.g., Morning Opening / Closing Shift"
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">Summary *</label>
                  <textarea
                    required
                    rows={2}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="Operational notes for incoming team..."
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Inventory Issues</label>
                  <input
                    type="text"
                    value={inventoryIssues}
                    onChange={(e) => setInventoryIssues(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-medium text-stone-700 mb-1">Equipment Notes</label>
                  <input
                    type="text"
                    value={equipmentNotes}
                    onChange={(e) => setEquipmentNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block font-medium text-stone-700 mb-1">
                    Customer Follow-Ups
                  </label>
                  <input
                    type="text"
                    value={customerFollowUps}
                    onChange={(e) => setCustomerFollowUps(e.target.value)}
                    className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-3.5 py-2 rounded-lg border border-stone-300 font-medium whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Submit Handover
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {(['', 'SUBMITTED', 'ACKNOWLEDGED', 'DRAFT'] as const).map((s) => (
              <button
                key={s || 'ALL'}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 ${
                  statusFilter === s
                    ? 'bg-brand-coffee text-white border-brand-coffee'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                {s || 'All Handovers'}
              </button>
            ))}
          </div>

          <div className="border border-stone-200 bg-white rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-stone-500">Loading handovers...</div>
            ) : handovers.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-sm text-stone-500">
                <ClipboardCheck className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
                <p>No shift handovers recorded for this branch scope.</p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 text-xs">
                {handovers.map((h) => (
                  <div key={h.id} className="p-5 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-brand-charcoal tabular-nums">
                        {h.handoverDateLocal} · {h.shiftLabel} · {h.cafe.name} · Submitted by{' '}
                        {h.submittedBy.name}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`font-semibold ${
                            h.status === 'ACKNOWLEDGED' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {h.status}
                        </span>
                        {h.status === 'SUBMITTED' && activeOrg.status !== 'SUSPENDED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAcknowledge(h.id)}
                            className="px-3 py-1 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-stone-700">{h.summary}</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-stone-600">
                      {h.inventoryIssues && <div>Inventory: {h.inventoryIssues}</div>}
                      {h.equipmentNotes && <div>Equipment: {h.equipmentNotes}</div>}
                      {h.customerFollowUps && <div>Customers: {h.customerFollowUps}</div>}
                      {h.pendingTasksNote && <div>Pending Tasks: {h.pendingTasksNote}</div>}
                    </div>
                    {h.items.length > 0 && (
                      <ul className="list-disc pl-4 text-stone-600 space-y-0.5">
                        {h.items.map((item) => (
                          <li key={item.id}>
                            <span className="font-medium">{item.category}:</span> {item.note}
                          </li>
                        ))}
                      </ul>
                    )}
                    {h.acknowledgedBy && (
                      <div className="text-stone-500 tabular-nums">
                        Acknowledged by {h.acknowledgedBy.name} ·{' '}
                        {formatLocalDateTime(h.acknowledgedAt, h.cafe.timezone)}
                        {h.acknowledgementNote ? ` · "${h.acknowledgementNote}"` : ''}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </OrganizationShell>
  );
}
