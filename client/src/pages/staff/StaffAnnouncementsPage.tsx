import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { StaffShell } from '@/components/workforce/StaffShell';
import { workforceService } from '@/services/workforceService';
import { formatLocalDateTime, type StaffAnnouncementRecord } from '@/types/workforce';

const StaffAnnouncementsPage: React.FC = () => {
  const [announcements, setAnnouncements] = useState<StaffAnnouncementRecord[]>([]);
  const [organizationId, setOrganizationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await workforceService.getMyAnnouncements();
      setAnnouncements(res.announcements);
      setOrganizationId(res.organizationId);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load staff announcements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAcknowledge = async (id: string) => {
    setBusyId(id);
    try {
      await workforceService.markAnnouncementReadStaff(id, true, organizationId || undefined);
      toast.success('Announcement read & acknowledged');
      await load();
    } catch (err: any) {
      toast.error(err?.message || 'Could not acknowledge announcement');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <StaffShell
      title="Staff Announcements & Briefings"
      subtitle="Organization-wide notices, branch updates, and priority advisories scoped to your branches."
    >
      <div className="border border-stone-200 rounded-xl bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-stone-200 text-sm font-semibold text-brand-charcoal">
          Active Briefings ({announcements.length})
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-stone-500">Loading announcements...</div>
        ) : announcements.length === 0 ? (
          <div className="p-12 text-center space-y-2 text-sm text-stone-500">
            <Megaphone className="w-7 h-7 text-stone-400 mx-auto" aria-hidden="true" />
            <p>No active announcements for your workspace.</p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {announcements.map((a) => {
              const isAcked = Boolean(a.myRead?.acknowledgedAt);
              const isRead = Boolean(a.myRead?.readAt);
              const done = a.requiresAck ? isAcked : isAcked || isRead;
              return (
                <article key={a.id} className="p-5 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                        {a.isPinned && (
                          <>
                            <span className="font-semibold text-brand-coffee">Pinned</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        {a.requiresAck && (
                          <>
                            <span className="font-semibold text-amber-700">Ack Required</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{a.cafe ? a.cafe.name : 'All Organization Branches'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{formatLocalDateTime(a.createdAt)}</span>
                      </div>
                      <h2 className="text-base font-semibold text-brand-charcoal mt-1">
                        {a.title}
                      </h2>
                    </div>

                    {done ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {isAcked ? 'Acknowledged' : 'Read'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => handleAcknowledge(a.id)}
                        className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-semibold hover:bg-brand-coffee-dark disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {a.requiresAck ? 'Acknowledge Briefing' : 'Mark as Read'}
                      </button>
                    )}
                  </div>

                  <p className="text-sm text-stone-700 whitespace-pre-line">{a.content}</p>

                  <div className="text-xs text-stone-500 pt-1">
                    Posted by {a.createdBy.name}
                    {a.expiresAt
                      ? ` · Expires ${formatLocalDateTime(a.expiresAt)}`
                      : ''}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </StaffShell>
  );
};

export default StaffAnnouncementsPage;
