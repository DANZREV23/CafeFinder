import React, { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import {
  DAY_OF_WEEK_LABELS,
  type StaffAvailabilityItem,
  type WorkforceBranchOption,
} from '@/types/workforce';

const StaffAvailabilityPage: React.FC = () => {
  const [entries, setEntries] = useState<StaffAvailabilityItem[]>([]);
  const [branches, setBranches] = useState<WorkforceBranchOption[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [cafeId, setCafeId] = useState('');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTimeLocal, setStartTimeLocal] = useState('08:00');
  const [endTimeLocal, setEndTimeLocal] = useState('17:00');
  const [isAvailable, setIsAvailable] = useState(true);
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workforceService.getMyAvailability();
      setOrganizationId(res.organizationId);
      setEntries(res.availability);
      setBranches(res.branches);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load availability');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toSlotPayload = (list: StaffAvailabilityItem[]) =>
    list.map((e) => ({
      cafeId: e.cafeId || null,
      dayOfWeek: e.dayOfWeek,
      startTimeLocal: e.startTimeLocal,
      endTimeLocal: e.endTimeLocal,
      isAvailable: e.isAvailable,
      notes: e.notes || undefined,
    }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!organizationId) return toast.error('Organization required');
    setSubmitting(true);
    try {
      const nextSlots = [
        ...toSlotPayload(entries),
        {
          cafeId: cafeId || null,
          dayOfWeek,
          startTimeLocal,
          endTimeLocal,
          isAvailable,
          notes: notes.trim() || undefined,
        },
      ];
      await workforceService.replaceMyAvailability(nextSlots, organizationId);
      toast.success('Weekly availability saved');
      setNotes('');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save availability');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSubmitting(true);
    try {
      const nextSlots = toSlotPayload(entries.filter((e) => e.id !== id));
      await workforceService.replaceMyAvailability(nextSlots, organizationId || undefined);
      toast.success('Availability slot removed');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to remove entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <StaffShell
      title="My Weekly Availability"
      subtitle="Configure recurring weekly working windows or unavailable days so scheduling managers see accurate advisory warnings."
    >
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="border border-stone-200 rounded-xl bg-white p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-brand-charcoal">Add Availability Window</h2>
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-medium text-stone-700 mb-1">Branch (Optional)</label>
              <select
                value={cafeId}
                onChange={(e) => setCafeId(e.target.value)}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                <option value="">All My Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Day of Week *</label>
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
              >
                {DAY_OF_WEEK_LABELS.map((d, idx) => (
                  <option key={d} value={idx}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-medium text-stone-700 mb-1">From *</label>
                <input
                  required
                  type="time"
                  value={startTimeLocal}
                  onChange={(e) => setStartTimeLocal(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-stone-700 mb-1">Until *</label>
                <input
                  required
                  type="time"
                  value={endTimeLocal}
                  onChange={(e) => setEndTimeLocal(e.target.value)}
                  className="w-full px-3 py-2 border border-stone-300 rounded-lg"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isAvailable}
                onChange={(e) => setIsAvailable(e.target.checked)}
                className="rounded border-stone-300"
              />
              <span>Available to work during this window</span>
            </label>
            <div>
              <label className="block font-medium text-stone-700 mb-1">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note..."
                className="w-full px-3 py-2 border border-stone-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !organizationId}
              className="w-full py-2.5 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50"
            >
              Add Availability Slot
            </button>
          </div>
        </form>

        <div className="lg:col-span-2 border border-stone-200 rounded-xl bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
            Configured Availability Slots ({entries.length})
          </div>
          {loading ? (
            <div className="p-8 text-center text-sm text-stone-500">Loading availability...</div>
          ) : entries.length === 0 ? (
            <div className="p-10 text-center text-sm text-stone-500">
              No weekly availability slots saved yet. Add your preferred or unavailable windows on
              the left.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {entries.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div>
                    <div className="font-semibold text-brand-charcoal">
                      Every {DAY_OF_WEEK_LABELS[item.dayOfWeek] || 'Day'} ·{' '}
                      <span className={item.isAvailable ? 'text-emerald-700' : 'text-red-700'}>
                        {item.isAvailable ? 'Available' : 'Unavailable'}
                      </span>
                    </div>
                    <div className="text-stone-500 mt-0.5 tabular-nums">
                      {item.startTimeLocal} – {item.endTimeLocal}
                      {item.cafe ? ` · ${item.cafe.name}` : ' · All Branches'}
                    </div>
                    {item.notes && <div className="text-stone-600 mt-0.5">{item.notes}</div>}
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDelete(item.id)}
                    className="p-1.5 text-stone-500 hover:text-red-600"
                    aria-label="Delete availability"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </StaffShell>
  );
};

export default StaffAvailabilityPage;
