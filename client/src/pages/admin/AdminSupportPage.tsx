import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LifeBuoy,
  Search,
  RefreshCw,
  Loader2,
  Clock,
  ShieldAlert,
  UserCheck,
  Send,
  Lock,
  ShieldCheck,
  Settings,
  X,
  Package,
  AlertTriangle,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { supportService } from '@/services/supportService';
import {
  SupportAnalytics,
  SupportCase,
  SupportCaseStatus,
  SupportPriority,
  SupportResolutionOutcome,
  SupportSlaConfiguration,
  SUPPORT_CATEGORY_OPTIONS,
  SUPPORT_PRIORITY_OPTIONS,
  SUPPORT_RESOLUTION_OUTCOMES,
  SUPPORT_STATUS_OPTIONS,
} from '@/types/support';
import { SupportAttachmentGallery } from '@/components/support/SupportAttachmentGallery';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function AdminSupportPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCaseId = searchParams.get('caseId');

  const [analytics, setAnalytics] = useState<SupportAnalytics | null>(null);
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [staffAdmins, setStaffAdmins] = useState<{ id: string; name: string; email: string }[]>([]);
  const [cafes, setCafes] = useState<
    { id: string; name: string; city: string; ownerId?: string | null }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [cafeFilter, setCafeFilter] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Selected Case Investigation State
  const [selectedCase, setSelectedCase] = useState<SupportCase | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Controls
  const [assignAdminId, setAssignAdminId] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [savingAssign, setSavingAssign] = useState(false);

  const [nextStatus, setNextStatus] = useState<SupportCaseStatus>('IN_PROGRESS');
  const [nextPriority, setNextPriority] = useState<SupportPriority>('NORMAL');
  const [statusReason, setStatusReason] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  // Message composer
  const [msgMode, setMsgMode] = useState<
    'PUBLIC_REPLY' | 'INTERNAL_OWNER_ADMIN' | 'INTERNAL_ADMIN_ONLY'
  >('PUBLIC_REPLY');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Resolution form
  const [showResolveForm, setShowResolveForm] = useState(false);
  const [resOutcome, setResOutcome] = useState<SupportResolutionOutcome>('INFORMATION_PROVIDED');
  const [resSummary, setResSummary] = useState('');
  const [resCustomerNotes, setResCustomerNotes] = useState('');
  const [resInvestigationNotes, setResInvestigationNotes] = useState('');
  const [resRecommendedRefund, setResRecommendedRefund] = useState('');
  const [resApprovedRefund, setResApprovedRefund] = useState('');
  const [savingResolution, setSavingResolution] = useState(false);

  // SLA Configuration modal
  const [showSlaModal, setShowSlaModal] = useState(false);
  const [slaConfigs, setSlaConfigs] = useState<SupportSlaConfiguration[]>([]);
  const [savingSlaPriority, setSavingSlaPriority] = useState<string | null>(null);

  const loadCases = async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        supportService.listAdminCases({
          search: search.trim() || undefined,
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          priority: priorityFilter || undefined,
          assignedAdminId: assigneeFilter || undefined,
          cafeId: cafeFilter || undefined,
          overdueOnly: overdueOnly || undefined,
          page,
          limit: 15,
        }),
        supportService.getAdminAnalytics(cafeFilter || undefined),
      ]);

      if (listRes.success && listRes.data) {
        setCases(listRes.data.cases);
        setTotalPages(listRes.data.pagination.totalPages || 1);
        setTotal(listRes.data.pagination.total || 0);
        setStaffAdmins(listRes.data.staffAdmins || []);
        setCafes(listRes.data.cafes || []);
      }
      if (statsRes.success && statsRes.data) {
        setAnalytics(statsRes.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load support queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, [page, statusFilter, categoryFilter, priorityFilter, assigneeFilter, cafeFilter, overdueOnly]);

  useEffect(() => {
    if (initialCaseId) {
      openCase(initialCaseId);
    }
  }, [initialCaseId]);

  const openCase = async (caseId: string) => {
    setLoadingDetail(true);
    try {
      const res = await supportService.getAdminCaseById(caseId);
      if (res.success && res.data) {
        const c = res.data;
        setSelectedCase(c);
        setAssignAdminId(c.assignedAdminId || '');
        setAssignNotes('');
        setNextStatus(c.status);
        setNextPriority(c.priority);
        setStatusReason('');
        setShowResolveForm(false);
        if (c.resolution) {
          setResOutcome(c.resolution.outcome);
          setResSummary(c.resolution.summary);
          setResCustomerNotes(c.resolution.customerVisibleNotes || '');
          setResInvestigationNotes(c.resolution.investigationNotes || '');
          setResRecommendedRefund(
            c.resolution.recommendedRefundAmount !== null &&
              c.resolution.recommendedRefundAmount !== undefined
              ? String(c.resolution.recommendedRefundAmount)
              : ''
          );
          setResApprovedRefund(
            c.resolution.approvedRefundAmount !== null &&
              c.resolution.approvedRefundAmount !== undefined
              ? String(c.resolution.approvedRefundAmount)
              : ''
          );
        } else {
          setResOutcome('INFORMATION_PROVIDED');
          setResSummary('');
          setResCustomerNotes('');
          setResInvestigationNotes('');
          setResRecommendedRefund('');
          setResApprovedRefund('');
        }
        if (searchParams.get('caseId') !== c.id) {
          setSearchParams({ caseId: c.id }, { replace: true });
        }
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load case investigation details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setSavingAssign(true);
    try {
      await supportService.assignAdminCase(selectedCase.id, {
        assignedAdminId: assignAdminId || null,
        notes: assignNotes.trim() || undefined,
      });
      toast.success('Case assignment updated');
      setAssignNotes('');
      await Promise.all([openCase(selectedCase.id), loadCases()]);
    } catch (err: any) {
      toast.error(err?.message || 'Could not assign case');
    } finally {
      setSavingAssign(false);
    }
  };

  const handleUpdateMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase) return;
    setSavingUpdate(true);
    try {
      await supportService.adminUpdateCase(selectedCase.id, {
        status: nextStatus !== selectedCase.status ? nextStatus : undefined,
        priority: nextPriority !== selectedCase.priority ? nextPriority : undefined,
        statusReason: statusReason.trim() || undefined,
      });
      toast.success('Case status & priority updated');
      setStatusReason('');
      await Promise.all([openCase(selectedCase.id), loadCases()]);
    } catch (err: any) {
      toast.error(err?.message || 'Update failed');
    } finally {
      setSavingUpdate(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || msgBody.trim().length < 2) return;
    setSendingMsg(true);
    try {
      await supportService.addAdminMessage(selectedCase.id, msgBody.trim(), msgMode);
      toast.success(
        msgMode === 'PUBLIC_REPLY' ? 'Public response sent' : 'Internal note added'
      );
      setMsgBody('');
      await Promise.all([openCase(selectedCase.id), loadCases()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to add message');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleRecordResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || resSummary.trim().length < 5) {
      toast.error('Please enter a resolution summary (at least 5 characters)');
      return;
    }
    setSavingResolution(true);
    try {
      await supportService.recordResolution(selectedCase.id, {
        outcome: resOutcome,
        summary: resSummary.trim(),
        customerVisibleNotes: resCustomerNotes.trim() || undefined,
        investigationNotes: resInvestigationNotes.trim() || undefined,
        recommendedRefundAmount: resRecommendedRefund !== '' ? Number(resRecommendedRefund) : null,
        approvedRefundAmount: resApprovedRefund !== '' ? Number(resApprovedRefund) : null,
        linkedOrderId: selectedCase.orderId || null,
        linkedReturnId: selectedCase.returnRequestId || null,
        linkedRefundId: selectedCase.refundId || null,
        markResolved: true,
      });
      toast.success('Resolution recorded and case marked Resolved');
      setShowResolveForm(false);
      await Promise.all([openCase(selectedCase.id), loadCases()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record resolution');
    } finally {
      setSavingResolution(false);
    }
  };

  const openSlaModal = async () => {
    setShowSlaModal(true);
    try {
      const res = await supportService.getAdminSlaConfigs();
      if (res.success && res.data) {
        setSlaConfigs(res.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load SLA targets');
    }
  };

  const handleSaveSla = async (cfg: SupportSlaConfiguration) => {
    setSavingSlaPriority(cfg.priority);
    try {
      await supportService.updateAdminSlaConfig(cfg.priority, {
        firstResponseTargetMinutes: Number(cfg.firstResponseTargetMinutes),
        resolutionTargetMinutes: Number(cfg.resolutionTargetMinutes),
        isBusinessHoursTarget: cfg.isBusinessHoursTarget,
        businessHoursStart: cfg.businessHoursStart,
        businessHoursEnd: cfg.businessHoursEnd,
        businessTimezone: cfg.businessTimezone,
      });
      toast.success(`${cfg.priority} SLA target saved`);
      await loadCases();
    } catch (err: any) {
      toast.error(err?.message || 'Could not update SLA target');
    } finally {
      setSavingSlaPriority(null);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-serif font-bold text-stone-900">
            Support &amp; Dispute Resolution Center
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Triage customer support cases, inspect linked orders/payments/returns, enforce SLAs, and record dispute settlements.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={openSlaModal}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-stone-800 cursor-pointer"
          >
            <Settings className="w-4 h-4" /> SLA Targets
          </button>
          <button
            type="button"
            onClick={loadCases}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      {analytics && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Open Queue
            </div>
            <div className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
              {analytics.openCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {analytics.unassignedCount} unassigned
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
              Urgent Active
            </div>
            <div className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
              {analytics.urgentCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {analytics.escalatedCount} escalated
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
              Overdue SLA
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {analytics.overdueCasesCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              Active breaches
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Awaiting Replies
            </div>
            <div className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
              {analytics.awaitingCustomerCount + analytics.awaitingCafeCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              {analytics.awaitingCustomerCount} cust / {analytics.awaitingCafeCount} cafe
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Resolved (7d)
            </div>
            <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
              {analytics.recentlyResolvedCount}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              Total {analytics.totalCases} cases
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
              Avg Response / Res
            </div>
            <div className="text-2xl font-extrabold text-stone-900 mt-1 tabular-nums">
              {analytics.avgFirstResponseMinutes !== null
                ? `${analytics.avgFirstResponseMinutes}m`
                : '—'}
            </div>
            <div className="text-[11px] text-stone-500 mt-0.5 tabular-nums">
              Res:{' '}
              {analytics.avgResolutionMinutes !== null
                ? `${analytics.avgResolutionMinutes}m`
                : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Multi-Filter Toolbar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          loadCases();
        }}
        className="bg-white border border-stone-200 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search case #, order #, customer email/name, or cafe..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-sm text-stone-900"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 bg-white"
          >
            <option value="">All Statuses</option>
            {SUPPORT_STATUS_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 bg-white"
          >
            <option value="">All Categories</option>
            {SUPPORT_CATEGORY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 bg-white"
          >
            <option value="">All Priorities</option>
            {SUPPORT_PRIORITY_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => {
              setAssigneeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 bg-white"
          >
            <option value="">All Assignees</option>
            <option value="UNASSIGNED">Unassigned Only</option>
            {staffAdmins.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>

          <select
            value={cafeFilter}
            onChange={(e) => {
              setCafeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-800 bg-white max-w-[180px]"
          >
            <option value="">All Cafes</option>
            {cafes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-800 cursor-pointer px-2">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setPage(1);
              }}
              className="rounded border-stone-300"
            />
            Overdue SLA Only
          </label>

          <button
            type="submit"
            className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold hover:bg-stone-800 cursor-pointer"
          >
            Apply
          </button>
        </div>
      </form>

      {/* Main Queue + Investigation Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Queue Table / List */}
        <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-stone-200 bg-stone-50 flex items-center justify-between text-xs font-bold text-stone-700">
            <span className="tabular-nums">Support Queue ({total})</span>
            <span className="text-stone-400 font-normal">Click row to investigate</span>
          </div>

          {loading ? (
            <div className="py-16 text-center">
              <Loader2 className="w-7 h-7 animate-spin text-amber-600 mx-auto" />
            </div>
          ) : cases.length === 0 ? (
            <div className="py-16 text-center px-6 space-y-2">
              <LifeBuoy className="w-8 h-8 text-stone-300 mx-auto" />
              <div className="text-sm font-bold text-stone-700">No support cases match</div>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {cases.map((c) => {
                const isSelected = selectedCase?.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openCase(c.id)}
                    className={`w-full text-left p-4 transition cursor-pointer ${
                      isSelected ? 'bg-amber-50/70' : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-mono font-bold text-stone-900">{c.caseNumber}</span>
                      <div className="flex items-center gap-1.5">
                        {c.sla?.isSlaOverdue && (
                          <span className="text-[10px] font-bold uppercase text-rose-700">
                            Overdue
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md border border-stone-200 bg-white text-[10px] font-bold text-stone-700">
                          {c.status.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>

                    <div className="font-bold text-sm text-stone-900 line-clamp-1">{c.subject}</div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-stone-500 mt-1 tabular-nums">
                      <span className="font-semibold text-stone-700">{c.priority}</span>
                      <span>{c.customer?.name || 'Customer'}</span>
                      {c.cafe && <span>• {c.cafe.name}</span>}
                      {c.assignedAdmin ? (
                        <span className="text-emerald-700">• {c.assignedAdmin.name}</span>
                      ) : (
                        <span className="text-amber-700">• Unassigned</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="p-3 border-t border-stone-200 bg-stone-50 flex items-center justify-between text-xs text-stone-600">
              <span className="tabular-nums">
                Page {page} / {totalPages}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-2.5 py-1 rounded-lg border border-stone-200 bg-white font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Investigation Panel */}
        <div className="lg:col-span-7">
          {loadingDetail ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-20 text-center">
              <Loader2 className="w-8 h-8 animate-spin text-amber-600 mx-auto" />
            </div>
          ) : !selectedCase ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-16 text-center text-sm text-stone-500">
              Select a support case from the queue to inspect linked order history, communicate internally or publicly, and resolve disputes.
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-6">
              {/* Case Header */}
              <div className="space-y-3 border-b border-stone-200 pb-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-base text-stone-900">
                      {selectedCase.caseNumber}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-md bg-stone-100 border border-stone-200 text-xs font-bold text-stone-800">
                      {selectedCase.status.replace(/_/g, ' ')}
                    </span>
                    <span className="text-xs font-bold text-amber-800">
                      {selectedCase.priority}
                    </span>
                    <span className="text-xs text-stone-500">
                      {selectedCase.category.replace(/_/g, ' ')}
                    </span>
                  </div>
                  {selectedCase.sla?.isSlaOverdue && (
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                      <ShieldAlert className="w-4 h-4" /> SLA Overdue
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-bold text-stone-900">{selectedCase.subject}</h2>

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600 tabular-nums">
                  <span>
                    Customer: <strong>{selectedCase.customer?.name}</strong> (
                    {selectedCase.customer?.email})
                  </span>
                  {selectedCase.cafe && (
                    <span>
                      Cafe: <strong>{selectedCase.cafe.name}</strong>
                    </span>
                  )}
                  <span>
                    Created: {new Date(selectedCase.createdAt).toLocaleString('en-PH')}
                  </span>
                </div>

                {selectedCase.escalationReason && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <strong>Escalation Reason:</strong> {selectedCase.escalationReason}
                    </div>
                  </div>
                )}
              </div>

              {/* Assignment & Status/Priority Controls */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <form
                  onSubmit={handleAssign}
                  className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5"
                >
                  <div className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                    <UserCheck className="w-3.5 h-3.5" /> Staff Assignment
                  </div>
                  <select
                    value={assignAdminId}
                    onChange={(e) => setAssignAdminId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                  >
                    <option value="">Unassigned</option>
                    {staffAdmins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.email})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    placeholder="Handoff note (optional)"
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    disabled={savingAssign}
                    className="px-3.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingAssign ? 'Saving...' : 'Update Assignee'}
                  </button>
                </form>

                <form
                  onSubmit={handleUpdateMeta}
                  className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5"
                >
                  <div className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Status &amp; Priority
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value as SupportCaseStatus)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                    >
                      {SUPPORT_STATUS_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={nextPriority}
                      onChange={(e) => setNextPriority(e.target.value as SupportPriority)}
                      className="px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                    >
                      {SUPPORT_PRIORITY_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Reason for status/priority change"
                    className="w-full px-3 py-1.5 rounded-lg border border-stone-200 bg-white text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    disabled={savingUpdate}
                    className="px-3.5 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingUpdate ? 'Saving...' : 'Save Status / Priority'}
                  </button>
                </form>
              </div>

              {/* Linked Order Investigation Snapshot */}
              {selectedCase.orderInvestigationSnapshot && (
                <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-amber-700" />
                      Order Snapshot:{' '}
                      <span className="font-mono">
                        {selectedCase.orderInvestigationSnapshot.orderNumber}
                      </span>
                    </div>
                    <Link
                      to="/admin/orders"
                      className="text-xs font-bold text-amber-700 hover:underline"
                    >
                      Open Orders &amp; Refunds Console →
                    </Link>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
                    <div>
                      <span className="text-stone-500 block">Order / Fulfillment</span>
                      <strong>
                        {selectedCase.orderInvestigationSnapshot.status} /{' '}
                        {selectedCase.orderInvestigationSnapshot.fulfillmentStatus}
                      </strong>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Payment</span>
                      <strong>
                        {selectedCase.orderInvestigationSnapshot.paymentMethod} (
                        {selectedCase.orderInvestigationSnapshot.paymentStatus})
                      </strong>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Total Amount</span>
                      <strong>
                        ₱{selectedCase.orderInvestigationSnapshot.totalAmount.toFixed(2)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-stone-500 block">Refunded So Far</span>
                      <strong className="text-emerald-700">
                        ₱{selectedCase.orderInvestigationSnapshot.totalRefundedAmount.toFixed(2)}
                      </strong>
                    </div>
                  </div>

                  {selectedCase.orderInvestigationSnapshot.items?.length > 0 && (
                    <div className="text-xs text-stone-700 space-y-0.5 border-t border-stone-200 pt-2">
                      {selectedCase.orderInvestigationSnapshot.items.map((item: any) => (
                        <div key={item.id} className="flex justify-between tabular-nums">
                          <span>
                            {item.quantity}× {item.productName}{' '}
                            {item.variantName ? `(${item.variantName})` : ''}
                          </span>
                          <span>₱{item.lineTotal.toFixed(2)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Dispute Resolution Section */}
              <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    Official Dispute Resolution &amp; Settlement Record
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowResolveForm((s) => !s)}
                    className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                  >
                    {selectedCase.resolution ? 'Update Resolution' : 'Record Resolution'}
                  </button>
                </div>

                {selectedCase.resolution && !showResolveForm && (
                  <div className="text-xs text-emerald-950 space-y-1">
                    <div>
                      <strong>Outcome:</strong>{' '}
                      {selectedCase.resolution.outcome.replace(/_/g, ' ')}
                    </div>
                    <p>{selectedCase.resolution.summary}</p>
                    {selectedCase.resolution.investigationNotes && (
                      <div className="p-2 rounded-lg bg-amber-50 border border-amber-200 text-amber-950">
                        <strong>Internal Investigation Notes:</strong>{' '}
                        {selectedCase.resolution.investigationNotes}
                      </div>
                    )}
                  </div>
                )}

                {showResolveForm && (
                  <form onSubmit={handleRecordResolution} className="space-y-3 pt-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-emerald-900">
                      Recording a refund outcome logs the approved decision here without auto-charging or creating an unverified refund transaction. Execute approved refunds separately in{' '}
                      <Link to="/admin/orders" className="font-bold underline">
                        Orders &amp; Returns
                      </Link>
                      .
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-1">
                        <label className="block font-bold text-stone-800 mb-1">Outcome *</label>
                        <select
                          value={resOutcome}
                          onChange={(e) =>
                            setResOutcome(e.target.value as SupportResolutionOutcome)
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-stone-900"
                        >
                          {SUPPORT_RESOLUTION_OUTCOMES.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-stone-800 mb-1">
                          Recommended Refund (₱)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={resRecommendedRefund}
                          onChange={(e) => setResRecommendedRefund(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-stone-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-stone-800 mb-1">
                          Approved Refund (₱)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={resApprovedRefund}
                          onChange={(e) => setResApprovedRefund(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border border-stone-200 bg-white text-stone-900 tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-bold text-stone-800 mb-1">
                        Public Resolution Summary *
                      </label>
                      <textarea
                        rows={2}
                        required
                        minLength={5}
                        value={resSummary}
                        onChange={(e) => setResSummary(e.target.value)}
                        placeholder="Clear explanation shared with customer and cafe owner..."
                        className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white text-stone-900"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-stone-800 mb-1">
                          Customer-Visible Notes
                        </label>
                        <textarea
                          rows={2}
                          value={resCustomerNotes}
                          onChange={(e) => setResCustomerNotes(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-200 bg-white text-stone-900"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-amber-900 mb-1">
                          Internal Investigation Notes (Hidden from Customer)
                        </label>
                        <textarea
                          rows={2}
                          value={resInvestigationNotes}
                          onChange={(e) => setResInvestigationNotes(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-amber-50/40 text-stone-900"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowResolveForm(false)}
                        className="px-3.5 py-1.5 rounded-lg border border-stone-200 bg-white font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingResolution}
                        className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {savingResolution ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        Save &amp; Mark Resolved
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Attachments */}
              <SupportAttachmentGallery
                caseId={selectedCase.id}
                attachments={selectedCase.attachments || []}
                canUpload={!['CLOSED', 'CANCELLED'].includes(selectedCase.status)}
                currentUserId={user?.id}
                isAdmin={true}
                allowVisibilityChoice={true}
                allowVisibilityAdminOnly={true}
                onChanged={() => openCase(selectedCase.id)}
              />

              {/* Conversation & 3-Mode Composer */}
              <div className="space-y-3 border-t border-stone-200 pt-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                  Full Conversation &amp; Audit Notes
                </h3>
                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {selectedCase.messages.map((msg) => {
                    if (msg.messageType === 'SYSTEM_EVENT') {
                      return (
                        <div
                          key={msg.id}
                          className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-500 flex justify-between gap-2"
                        >
                          <span>{msg.body}</span>
                          <span className="tabular-nums shrink-0">
                            {new Date(msg.createdAt).toLocaleString('en-PH')}
                          </span>
                        </div>
                      );
                    }

                    const isAdminOnly = msg.visibilityScope === 'ADMIN_ONLY';
                    const isOwnerAdmin = msg.visibilityScope === 'OWNER_AND_ADMIN';
                    return (
                      <div
                        key={msg.id}
                        className={`p-3.5 rounded-xl border ${
                          isAdminOnly
                            ? 'bg-rose-50/70 border-rose-200'
                            : isOwnerAdmin
                            ? 'bg-amber-50/70 border-amber-200'
                            : 'bg-white border-stone-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                          <div className="flex items-center gap-2 text-xs font-bold text-stone-900">
                            <span>{msg.authorName}</span>
                            {isAdminOnly ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-rose-800">
                                <Lock className="w-3 h-3" /> ADMIN ONLY
                              </span>
                            ) : isOwnerAdmin ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-amber-800">
                                <Lock className="w-3 h-3" /> OWNER &amp; ADMIN
                              </span>
                            ) : (
                              <span className="text-[10px] text-emerald-700">PUBLIC</span>
                            )}
                          </div>
                          <span className="text-[11px] text-stone-500 tabular-nums">
                            {new Date(msg.createdAt).toLocaleString('en-PH')}
                          </span>
                        </div>
                        <p className="text-sm text-stone-800 whitespace-pre-wrap">{msg.body}</p>
                      </div>
                    );
                  })}
                </div>

                {!['CLOSED', 'CANCELLED'].includes(selectedCase.status) && (
                  <form onSubmit={handleSendMessage} className="pt-3 space-y-2.5">
                    <div className="flex flex-wrap gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setMsgMode('PUBLIC_REPLY')}
                        className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          msgMode === 'PUBLIC_REPLY'
                            ? 'bg-stone-900 text-white border-stone-900'
                            : 'bg-white text-stone-700 border-stone-200'
                        }`}
                      >
                        Public Reply
                      </button>
                      <button
                        type="button"
                        onClick={() => setMsgMode('INTERNAL_OWNER_ADMIN')}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          msgMode === 'INTERNAL_OWNER_ADMIN'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-white text-amber-800 border-amber-200'
                        }`}
                      >
                        <Lock className="w-3 h-3" /> Internal (Owner + Admin)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMsgMode('INTERNAL_ADMIN_ONLY')}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                          msgMode === 'INTERNAL_ADMIN_ONLY'
                            ? 'bg-rose-700 text-white border-rose-700'
                            : 'bg-white text-rose-800 border-rose-200'
                        }`}
                      >
                        <Lock className="w-3 h-3" /> Confidential (Admin Only)
                      </button>
                    </div>

                    <textarea
                      rows={3}
                      required
                      value={msgBody}
                      onChange={(e) => setMsgBody(e.target.value)}
                      placeholder={
                        msgMode === 'PUBLIC_REPLY'
                          ? 'Write a public support message visible to customer & cafe owner...'
                          : msgMode === 'INTERNAL_OWNER_ADMIN'
                          ? 'Write an internal coordination note for cafe owner and admins...'
                          : 'Write a confidential admin-only investigation note...'
                      }
                      className={`w-full px-3.5 py-2.5 rounded-xl border text-sm text-stone-900 ${
                        msgMode === 'INTERNAL_ADMIN_ONLY'
                          ? 'border-rose-300 bg-rose-50/40'
                          : msgMode === 'INTERNAL_OWNER_ADMIN'
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-stone-200 bg-white'
                      }`}
                    />

                    <div className="flex items-center justify-between">
                      {!selectedCase.orderId && !selectedCase.returnRequestId && !selectedCase.refundId ? (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`Archive support case ${selectedCase.caseNumber}?`)) return;
                            try {
                              await supportService.deleteAdminCase(selectedCase.id);
                              toast.success('Case archived');
                              setSelectedCase(null);
                              await loadCases();
                            } catch (err: any) {
                              toast.error(err?.message || 'Could not archive case');
                            }
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Archive Case
                        </button>
                      ) : (
                        <span className="text-[11px] text-stone-400">
                          Linked to financial/order record (protected from deletion)
                        </span>
                      )}

                      <button
                        type="submit"
                        disabled={sendingMsg || msgBody.trim().length < 2}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {sendingMsg ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Post Message
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SLA Targets Modal */}
      {showSlaModal && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowSlaModal(false)}
        >
          <div
            className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[85vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <div>
                <h2 className="text-lg font-bold text-stone-900">Support SLA Target Policies</h2>
                <p className="text-xs text-stone-500">
                  Configure first-response and resolution targets per priority tier.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSlaModal(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {slaConfigs.map((cfg) => (
                <div
                  key={cfg.id}
                  className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-stone-900">{cfg.priority} Tier</span>
                    <button
                      type="button"
                      disabled={savingSlaPriority === cfg.priority}
                      onClick={() => handleSaveSla(cfg)}
                      className="px-3 py-1 rounded-lg bg-stone-900 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {savingSlaPriority === cfg.priority ? 'Saving...' : 'Save Tier'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold text-stone-600 mb-1">
                        First Response (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cfg.firstResponseTargetMinutes}
                        onChange={(e) =>
                          setSlaConfigs((prev) =>
                            prev.map((item) =>
                              item.id === cfg.id
                                ? { ...item, firstResponseTargetMinutes: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-stone-600 mb-1">
                        Resolution Target (min)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={cfg.resolutionTargetMinutes}
                        onChange={(e) =>
                          setSlaConfigs((prev) =>
                            prev.map((item) =>
                              item.id === cfg.id
                                ? { ...item, resolutionTargetMinutes: Number(e.target.value) }
                                : item
                            )
                          )
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white tabular-nums"
                      />
                    </div>
                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 font-semibold text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={cfg.isBusinessHoursTarget}
                          onChange={(e) =>
                            setSlaConfigs((prev) =>
                              prev.map((item) =>
                                item.id === cfg.id
                                  ? { ...item, isBusinessHoursTarget: e.target.checked }
                                  : item
                              )
                            )
                          }
                        />
                        Business Hours Only
                      </label>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
