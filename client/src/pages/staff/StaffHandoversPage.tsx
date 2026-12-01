import React, { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { useAuth } from '@/contexts/AuthContext';
import { workforceService } from '@/services/workforceService';
import {
  formatLocalDateTime,
  type ShiftHandoverRecord,
  type WorkforceBranchOption,
} from '@/types/workforce';

const StaffHandoversPage: React.FC = () => {
  const { user } = useAuth();
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [handovers, setHandovers] = useState<ShiftHandoverRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Create form
  const [showForm, setShowForm] = useState(false);
  const [cafeId, setCafeId] = useState('');
  const [handoverDateLocal, setHandoverDateLocal] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [shiftLabel, setShiftLabel] = useState('Closing Shift');
  const [summary, setSummary] = useState('');
  const [inventoryIssues, setInventoryIssues] = useState('');
  const [equipmentNotes, setEquipmentNotes] = useState('');
  const [customerFollowUps, setCustomerFollowUps] = useState('');
  const [pendingTasksNote, setPendingTasksNote] = useState('');
  const [followUpNote, setFollowUpNote] = useState('');

  const load = useCallback(
    async (filterCafeId?: string) => {
      setLoading(true);
      try {
        const res = await workforceService.getMyHandovers(
          (filterCafeId !== undefined ? filterCafeId : selectedCafeId) || undefined
        );
        setOrganizationId(res.organizationId);
        setBranches(res.branches);
        setHandovers(res.handovers);
        if (res.branches.length > 0 && !cafeId) {
          setCafeId(res.branches[0].id);
        }
      } catch (err: any) {
        toast.error(err?.message || 'Failed to load shift handovers');
      } finally {
        setLoading(false);
      }
    },
    [selectedCafeId, cafeId]
  );

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cafeId) return toast.error('Select a branch');
    if (!summary.trim()) return toast.error('Summary is required');
    setBusy(true);
    try {
      await workforceService.createHandoverStaff(
        {
          cafeId,
          handoverDateLocal,
          shiftLabel: shiftLabel.trim() || 'Shift Handover',
          summary: summary.trim(),
          inventoryIssues: inventoryIssues.trim() || undefined,
          equipmentNotes: equipmentNotes.trim() || undefined,
          customerFollowUps: customerFollowUps.trim() || undefined,
          pendingTasksNote: pendingTasksNote.trim() || undefined,
          submitNow: true,
          items: followUpNote.trim()
            ? [{ category: 'FOLLOW_UP', note: followUpNote.trim() }]
            : [],
        },
        organizationId || undefined
      );
      toast.success('Shift handover submitted');
      setShowForm(false);
      setSummary('');
      setInventoryIssues('');
      setEquipmentNotes('');
      setCustomerFollowUps('');
      setPendingTasksNote('');
      setFollowUpNote('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit handover');
    } finally {
      setBusy(false);
    }
  };

  const handleAcknowledge = async (handoverId: string) => {
    setBusy(true);
    try {
      await workforceService.acknowledgeHandoverStaff(
        handoverId,
        'Acknowledged by incoming staff',
        organizationId || undefined
      );
      toast.success('Shift handover acknowledged');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not acknowledge handover');
    } finally {
      setBusy(false);
    }
  };

  return (
    <StaffShell
      title="Shift Handovers"
      subtitle="Pass operational context between outgoing and incoming shifts — equipment readiness, stock issues, and customer follow-ups."
      headerActions={
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCafeId}
            onChange={(e) => {
              setSelectedCafeId(e.target.value);
              load(e.target.value);
            }}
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
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Handover
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        {showForm && (
          <form
            onSubmit={handleSubmit}
            className="border border-stone-200 rounded-xl bg-white p-5 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h2 className="text-sm font-semibold text-brand-charcoal">
                Submit Shift Handover Note
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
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
                  value={cafeId}
                  onChange={(e) => setCafeId(e.target.value)}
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
                <label className="block font-medium text-stone-700 mb-1">Shift Date *</label>
                <input
                  required
                  type="date"
                  value={handoverDateLocal}
                  onChange={(e) => setHandoverDateLocal(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Shift Label *</label>
                <input
                  required
                  type="text"
                  value={shiftLabel}
                  onChange={(e) => setShiftLabel(e.target.value)}
                  placeholder="e.g., Morning Opening / Closing"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block font-medium text-stone-700 mb-1">Shift Summary *</label>
                <textarea
                  required
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Key highlights, pending prep, or busy windows..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Inventory / Stock Issues
                </label>
                <input
                  type="text"
                  value={inventoryIssues}
                  onChange={(e) => setInventoryIssues(e.target.value)}
                  placeholder="e.g., Oat milk low, restock beans"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Equipment Notes</label>
                <input
                  type="text"
                  value={equipmentNotes}
                  onChange={(e) => setEquipmentNotes(e.target.value)}
                  placeholder="e.g., Group head 2 backflushed"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">
                  Customer Follow-Ups
                </label>
                <input
                  type="text"
                  value={customerFollowUps}
                  onChange={(e) => setCustomerFollowUps(e.target.value)}
                  placeholder="Reserved tables or pickup follow-ups"
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block font-medium text-stone-700 mb-1">
                  Action Item for Incoming Shift (optional)
                </label>
                <input
                  type="text"
                  value={followUpNote}
                  onChange={(e) => setFollowUpNote(e.target.value)}
                  placeholder="Single concrete follow-up action..."
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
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
                  {busy ? 'Submitting...' : 'Submit Handover'}
                </button>
              </div>
            </div>
          </form>
        )}

        <section className="border border-stone-200 rounded-xl bg-white overflow-hidden">
          <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
            Recent Branch Handovers ({handovers.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading handovers...</div>
          ) : handovers.length === 0 ? (
            <div className="p-10 text-center space-y-2 text-sm text-stone-500">
              <ClipboardCheck className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
              <p>No shift handovers logged yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {handovers.map((h) => (
                <div key={h.id} className="p-5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-brand-charcoal tabular-nums">
                      {h.handoverDateLocal} · {h.shiftLabel} · {h.cafe.name} · Outgoing:{' '}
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
                      {h.status === 'SUBMITTED' && h.submittedBy.id !== user?.id && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAcknowledge(h.id)}
                          className="px-3 py-1 rounded-lg bg-brand-coffee text-white font-semibold hover:bg-brand-coffee-dark whitespace-nowrap shrink-0"
                        >
                          Acknowledge Handover
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-stone-700">{h.summary}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-stone-600 pt-1">
                    {h.inventoryIssues && <div>Inventory: {h.inventoryIssues}</div>}
                    {h.equipmentNotes && <div>Equipment: {h.equipmentNotes}</div>}
                    {h.customerFollowUps && <div>Customers: {h.customerFollowUps}</div>}
                    {h.pendingTasksNote && <div>Pending Tasks: {h.pendingTasksNote}</div>}
                  </div>
                  {h.items.length > 0 && (
                    <ul className="list-disc pl-4 text-stone-600 pt-1 space-y-0.5">
                      {h.items.map((item) => (
                        <li key={item.id}>
                          <span className="font-medium">{item.category}:</span> {item.note}
                        </li>
                      ))}
                    </ul>
                  )}
                  {h.acknowledgedBy && (
                    <div className="text-stone-500 pt-1 tabular-nums">
                      Acknowledged by {h.acknowledgedBy.name} ·{' '}
                      {formatLocalDateTime(h.acknowledgedAt, h.cafe.timezone)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </StaffShell>
  );
};

export default StaffHandoversPage;
