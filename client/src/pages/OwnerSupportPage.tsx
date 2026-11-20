import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  LifeBuoy,
  Search,
  RefreshCw,
  Loader2,
  Send,
  Lock,
  AlertTriangle,
  Package,
  Store,
  Clock,
  ShieldCheck,
  User,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { supportService } from '@/services/supportService';
import {
  SupportAnalytics,
  SupportCase,
  SUPPORT_CATEGORY_OPTIONS,
  SUPPORT_PRIORITY_OPTIONS,
  SUPPORT_STATUS_OPTIONS,
} from '@/types/support';
import { SupportAttachmentGallery } from '@/components/support/SupportAttachmentGallery';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';

export default function OwnerSupportPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialCaseId = searchParams.get('caseId');

  const [cafes, setCafes] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [analytics, setAnalytics] = useState<SupportAnalytics | null>(null);
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [selectedCase, setSelectedCase] = useState<SupportCase | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [replyBody, setReplyBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);

  const [showEscalateBox, setShowEscalateBox] = useState(false);
  const [escalationReason, setEscalationReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const [listRes, statsRes] = await Promise.all([
        supportService.listOwnerCases({
          cafeId: selectedCafeId || undefined,
          status: statusFilter || undefined,
          category: categoryFilter || undefined,
          priority: priorityFilter || undefined,
          search: searchQuery.trim() || undefined,
          page,
          limit: 15,
        }),
        supportService.getOwnerAnalytics(selectedCafeId || undefined),
      ]);

      if (listRes.success && listRes.data) {
        setCafes(listRes.data.cafes);
        setCases(listRes.data.cases);
        setTotalPages(listRes.data.pagination.totalPages || 1);

        const targetId = initialCaseId || selectedCase?.id;
        if (targetId) {
          await loadCaseDetail(targetId, true);
        } else if (listRes.data.cases.length > 0 && !selectedCase) {
          await loadCaseDetail(listRes.data.cases[0].id, true);
        }
      }
      if (statsRes.success && statsRes.data) {
        setAnalytics(statsRes.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load owner support workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [selectedCafeId, statusFilter, categoryFilter, priorityFilter, page]);

  const loadCaseDetail = async (caseId: string, silent = false) => {
    if (!silent) setLoadingDetail(true);
    try {
      const res = await supportService.getOwnerCaseById(caseId);
      if (res.success && res.data) {
        setSelectedCase(res.data);
        setShowEscalateBox(false);
        setEscalationReason('');
        if (searchParams.get('caseId') !== caseId) {
          setSearchParams({ caseId }, { replace: true });
        }
      }
    } catch (err: any) {
      if (!silent) toast.error(err?.message || 'Could not load case details');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCase || replyBody.trim().length < 2) return;
    setSendingMsg(true);
    try {
      await supportService.addOwnerMessage(selectedCase.id, replyBody.trim(), isInternalNote);
      toast.success(isInternalNote ? 'Internal staff note recorded' : 'Reply sent to customer');
      setReplyBody('');
      await Promise.all([loadCaseDetail(selectedCase.id), loadWorkspace()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to post message');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleStatusChange = async (
    nextStatus: 'IN_PROGRESS' | 'WAITING_FOR_CUSTOMER' | 'ESCALATED',
    reason?: string
  ) => {
    if (!selectedCase) return;
    setUpdatingStatus(true);
    try {
      await supportService.updateOwnerCaseStatus(selectedCase.id, nextStatus, reason);
      toast.success(`Status updated to ${nextStatus.replace(/_/g, ' ')}`);
      setShowEscalateBox(false);
      setEscalationReason('');
      await Promise.all([loadCaseDetail(selectedCase.id), loadWorkspace()]);
    } catch (err: any) {
      toast.error(err?.message || 'Could not update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <Link
                to="/owner"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Owner Dashboard
              </Link>
              <div className="flex items-center gap-2">
                <LifeBuoy className="w-6 h-6 text-brand-coffee" />
                <h1 className="text-3xl font-serif font-bold text-brand-charcoal">
                  Cafe Support &amp; Disputes
                </h1>
              </div>
              <p className="text-sm text-brand-muted">
                Respond to customer cases linked to your cafes, leave internal staff notes, or escalate complex disputes to platform administrators.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {cafes.length > 0 && (
                <select
                  value={selectedCafeId}
                  onChange={(e) => {
                    setSelectedCafeId(e.target.value);
                    setPage(1);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-brand-border bg-white text-sm text-brand-charcoal"
                  aria-label="Filter by cafe"
                >
                  <option value="">All My Cafes ({cafes.length})</option>
                  {cafes.map((cafe) => (
                    <option key={cafe.id} value={cafe.id}>
                      {cafe.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={loadWorkspace}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-brand-border bg-white hover:bg-brand-cream/40 text-xs font-bold text-brand-charcoal cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          {analytics && (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="bg-white border border-brand-border rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                  Open Cases
                </div>
                <div className="text-2xl font-extrabold text-brand-coffee mt-1 tabular-nums">
                  {analytics.openCount}
                </div>
              </div>
              <div className="bg-white border border-brand-border rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                  Waiting on Cafe
                </div>
                <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                  {analytics.awaitingCafeCount}
                </div>
              </div>
              <div className="bg-white border border-brand-border rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-800">
                  Overdue SLA
                </div>
                <div className="text-2xl font-extrabold text-rose-700 mt-1 tabular-nums">
                  {analytics.overdueCasesCount}
                </div>
              </div>
              <div className="bg-white border border-brand-border rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                  Resolved (7d)
                </div>
                <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                  {analytics.recentlyResolvedCount}
                </div>
              </div>
              <div className="bg-white border border-brand-border rounded-2xl p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                  Avg First Response
                </div>
                <div className="text-2xl font-extrabold text-brand-charcoal mt-1 tabular-nums">
                  {analytics.avgFirstResponseMinutes !== null
                    ? `${analytics.avgFirstResponseMinutes}m`
                    : '—'}
                </div>
              </div>
            </div>
          )}

          {/* Filters */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              loadWorkspace();
            }}
            className="bg-white border border-brand-border rounded-2xl p-4 flex flex-wrap items-center gap-3"
          >
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-brand-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search case #, order #, customer, or subject..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-brand-border text-sm text-brand-charcoal"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-brand-border text-xs font-semibold text-brand-charcoal bg-white"
            >
              <option value="">All Statuses</option>
              {SUPPORT_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-brand-border text-xs font-semibold text-brand-charcoal bg-white"
            >
              <option value="">All Categories</option>
              {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-brand-border text-xs font-semibold text-brand-charcoal bg-white"
            >
              <option value="">All Priorities</option>
              {SUPPORT_PRIORITY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark cursor-pointer"
            >
              Search
            </button>
          </form>

          {/* Main Split View */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Case List */}
            <div className="lg:col-span-5 space-y-3">
              {loading && cases.length === 0 ? (
                <div className="bg-white border border-brand-border rounded-2xl p-12 text-center">
                  <Loader2 className="w-7 h-7 animate-spin text-brand-coffee mx-auto" />
                </div>
              ) : cases.length === 0 ? (
                <div className="bg-white border border-dashed border-brand-border rounded-2xl p-10 text-center space-y-2">
                  <LifeBuoy className="w-8 h-8 text-brand-muted mx-auto" />
                  <div className="font-bold text-sm text-brand-charcoal">
                    No customer support cases found
                  </div>
                  <p className="text-xs text-brand-muted">
                    Cases linked to your cafes will appear here.
                  </p>
                </div>
              ) : (
                <>
                  {cases.map((c) => {
                    const isSelected = selectedCase?.id === c.id;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => loadCaseDetail(c.id)}
                        className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                          isSelected
                            ? 'bg-brand-cream/50 border-brand-coffee shadow-xs'
                            : 'bg-white border-brand-border hover:border-brand-coffee/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <span className="font-mono font-bold text-brand-charcoal">
                            {c.caseNumber}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {c.sla?.isSlaOverdue && (
                              <span className="text-[10px] font-bold uppercase text-rose-700">
                                Overdue
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-white border border-brand-border text-[10px] font-bold text-brand-charcoal">
                              {c.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>

                        <div className="font-bold text-sm text-brand-charcoal line-clamp-1">
                          {c.subject}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-brand-muted mt-1.5 tabular-nums">
                          {c.customer && <span>{c.customer.name}</span>}
                          {c.order && <span className="font-mono">{c.order.orderNumber}</span>}
                          <span>{c.priority}</span>
                          <span>{new Date(c.updatedAt).toLocaleDateString('en-PH')}</span>
                        </div>
                      </button>
                    );
                  })}

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between pt-2 text-xs text-brand-muted">
                      <span className="tabular-nums">
                        Page {page} / {totalPages}
                      </span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="px-3 py-1 rounded-lg border border-brand-border bg-white font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          className="px-3 py-1 rounded-lg border border-brand-border bg-white font-semibold disabled:opacity-40 cursor-pointer"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Detail Panel */}
            <div className="lg:col-span-7">
              {loadingDetail ? (
                <div className="bg-white border border-brand-border rounded-3xl p-16 text-center">
                  <Loader2 className="w-8 h-8 animate-spin text-brand-coffee mx-auto" />
                </div>
              ) : !selectedCase ? (
                <div className="bg-white border border-brand-border rounded-3xl p-16 text-center text-sm text-brand-muted">
                  Select a support case on the left to view the full thread and respond.
                </div>
              ) : (
                <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-6">
                  {/* Case Header */}
                  <div className="space-y-3 border-b border-brand-border pb-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-base text-brand-charcoal">
                          {selectedCase.caseNumber}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-md bg-brand-cream border border-brand-border text-xs font-bold text-brand-charcoal">
                          {selectedCase.status.replace(/_/g, ' ')}
                        </span>
                        <span className="text-xs font-semibold text-brand-muted">
                          {selectedCase.priority} Priority
                        </span>
                      </div>
                      {selectedCase.sla?.isSlaOverdue && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                          <Clock className="w-3.5 h-3.5" /> SLA Target Overdue
                        </span>
                      )}
                    </div>

                    <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                      {selectedCase.subject}
                    </h2>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-brand-muted">
                      {selectedCase.customer && (
                        <span className="inline-flex items-center gap-1 text-brand-charcoal font-medium">
                          <User className="w-3.5 h-3.5 text-brand-coffee" />
                          {selectedCase.customer.name}
                        </span>
                      )}
                      {selectedCase.cafe && (
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3.5 h-3.5 text-brand-coffee" />
                          {selectedCase.cafe.name}
                        </span>
                      )}
                      {selectedCase.order && (
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Package className="w-3.5 h-3.5 text-brand-coffee" />
                          Order {selectedCase.order.orderNumber} (₱
                          {selectedCase.order.totalAmount.toFixed(2)})
                        </span>
                      )}
                    </div>

                    {/* Owner Actions */}
                    {!['CLOSED', 'CANCELLED', 'RESOLVED'].includes(selectedCase.status) && (
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <button
                          type="button"
                          disabled={updatingStatus || selectedCase.status === 'IN_PROGRESS'}
                          onClick={() => handleStatusChange('IN_PROGRESS')}
                          className="px-3 py-1.5 rounded-xl border border-brand-border bg-white hover:bg-brand-cream/40 text-xs font-bold text-brand-charcoal disabled:opacity-40 cursor-pointer"
                        >
                          Mark In Progress
                        </button>
                        <button
                          type="button"
                          disabled={
                            updatingStatus || selectedCase.status === 'WAITING_FOR_CUSTOMER'
                          }
                          onClick={() => handleStatusChange('WAITING_FOR_CUSTOMER')}
                          className="px-3 py-1.5 rounded-xl border border-brand-border bg-white hover:bg-brand-cream/40 text-xs font-bold text-brand-charcoal disabled:opacity-40 cursor-pointer"
                        >
                          Wait for Customer
                        </button>
                        <button
                          type="button"
                          disabled={updatingStatus || selectedCase.status === 'ESCALATED'}
                          onClick={() => setShowEscalateBox((s) => !s)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-800 disabled:opacity-40 cursor-pointer"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" /> Escalate to Admin
                        </button>
                      </div>
                    )}

                    {showEscalateBox && (
                      <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 space-y-2.5">
                        <label className="block text-xs font-bold text-rose-900">
                          Escalation Reason * (min 5 characters)
                        </label>
                        <input
                          type="text"
                          value={escalationReason}
                          onChange={(e) => setEscalationReason(e.target.value)}
                          placeholder="Explain why platform admin intervention is needed..."
                          className="w-full px-3 py-2 rounded-xl border border-rose-200 bg-white text-sm text-brand-charcoal"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={updatingStatus || escalationReason.trim().length < 5}
                            onClick={() =>
                              handleStatusChange('ESCALATED', escalationReason.trim())
                            }
                            className="px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Confirm Escalation
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowEscalateBox(false)}
                            className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-semibold text-brand-charcoal cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Governance notice */}
                  <div className="p-3.5 rounded-xl bg-brand-cream/40 border border-brand-border text-xs text-brand-charcoal">
                    <strong>Refunds &amp; Financial Governance:</strong> Official dispute settlements are recorded by Platform Support Administration. To process standard order returns or manual refunds for your cafe, use the{' '}
                    <Link to="/owner/returns" className="text-brand-coffee font-bold hover:underline">
                      Returns &amp; Refunds
                    </Link>{' '}
                    queue.
                  </div>

                  {/* Official Resolution if recorded */}
                  {selectedCase.resolution && (
                    <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5 text-xs">
                      <div className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" />
                        Resolution: {selectedCase.resolution.outcome.replace(/_/g, ' ')}
                      </div>
                      <p className="text-emerald-950">{selectedCase.resolution.summary}</p>
                    </div>
                  )}

                  {/* Evidence */}
                  <SupportAttachmentGallery
                    caseId={selectedCase.id}
                    attachments={selectedCase.attachments || []}
                    canUpload={!['CLOSED', 'CANCELLED'].includes(selectedCase.status)}
                    currentUserId={user?.id}
                    allowVisibilityChoice={true}
                    allowVisibilityAdminOnly={false}
                    onChanged={() => loadCaseDetail(selectedCase.id)}
                  />

                  {/* Messages */}
                  <div className="space-y-3 border-t border-brand-border pt-5">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-brand-charcoal">
                      Case Timeline &amp; Notes
                    </h3>
                    <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                      {selectedCase.messages.map((msg) => {
                        if (msg.messageType === 'SYSTEM_EVENT') {
                          return (
                            <div
                              key={msg.id}
                              className="p-2.5 rounded-xl bg-stone-50 border border-brand-border text-[11px] text-brand-muted flex justify-between gap-2"
                            >
                              <span>{msg.body}</span>
                              <span className="tabular-nums shrink-0">
                                {new Date(msg.createdAt).toLocaleString('en-PH')}
                              </span>
                            </div>
                          );
                        }

                        const isInternal = msg.visibilityScope !== 'PUBLIC';
                        return (
                          <div
                            key={msg.id}
                            className={`p-3.5 rounded-2xl border ${
                              isInternal
                                ? 'bg-amber-50/70 border-amber-300'
                                : msg.messageType === 'CUSTOMER_MESSAGE'
                                ? 'bg-white border-brand-border'
                                : 'bg-brand-cream/40 border-brand-coffee/25'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <div className="flex items-center gap-2 text-xs font-bold text-brand-charcoal">
                                <span>{msg.authorName}</span>
                                {isInternal && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-900">
                                    <Lock className="w-3 h-3" /> Internal Staff Note (Hidden from Customer)
                                  </span>
                                )}
                              </div>
                              <span className="text-[11px] text-brand-muted tabular-nums">
                                {new Date(msg.createdAt).toLocaleString('en-PH')}
                              </span>
                            </div>
                            <p className="text-sm text-brand-charcoal whitespace-pre-wrap">
                              {msg.body}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {!['CLOSED', 'CANCELLED'].includes(selectedCase.status) && (
                      <form onSubmit={handleSendMessage} className="pt-3 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(false)}
                            className={`px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                              !isInternalNote
                                ? 'bg-brand-coffee text-white border-brand-coffee'
                                : 'bg-white text-brand-charcoal border-brand-border'
                            }`}
                          >
                            Public Reply to Customer
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsInternalNote(true)}
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border font-bold cursor-pointer ${
                              isInternalNote
                                ? 'bg-amber-600 text-white border-amber-600'
                                : 'bg-white text-amber-900 border-amber-200'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5" /> Internal Note (Owner &amp; Admin Only)
                          </button>
                        </div>

                        <textarea
                          rows={3}
                          required
                          value={replyBody}
                          onChange={(e) => setReplyBody(e.target.value)}
                          placeholder={
                            isInternalNote
                              ? 'Write an internal note visible only to cafe staff and platform support admins...'
                              : 'Write a helpful response visible to the customer...'
                          }
                          className={`w-full px-4 py-3 rounded-xl border text-sm text-brand-charcoal ${
                            isInternalNote
                              ? 'border-amber-300 bg-amber-50/40'
                              : 'border-brand-border bg-white'
                          }`}
                        />

                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={sendingMsg || replyBody.trim().length < 2}
                            className={`inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer disabled:opacity-50 ${
                              isInternalNote
                                ? 'bg-amber-600 hover:bg-amber-700'
                                : 'bg-brand-coffee hover:bg-brand-coffee-dark'
                            }`}
                          >
                            {sendingMsg ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Send className="w-3.5 h-3.5" />
                            )}
                            <span>
                              {isInternalNote ? 'Save Internal Note' : 'Send Customer Reply'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </PageContainer>
    </MainLayout>
  );
}
