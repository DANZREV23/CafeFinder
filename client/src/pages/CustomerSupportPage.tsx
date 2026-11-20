import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LifeBuoy,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  MessageSquare,
  ChevronRight,
  Loader2,
  Package,
  Store,
  RefreshCw,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { supportService } from '@/services/supportService';
import {
  SupportCase,
  SUPPORT_CATEGORY_OPTIONS,
  SUPPORT_STATUS_OPTIONS,
} from '@/types/support';
import toast from 'react-hot-toast';

function getStatusBadgeClass(status: string) {
  switch (status) {
    case 'RESOLVED':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'CLOSED':
      return 'bg-stone-100 text-stone-700 border-stone-200';
    case 'CANCELLED':
      return 'bg-stone-100 text-stone-500 border-stone-200';
    case 'WAITING_FOR_CUSTOMER':
      return 'bg-amber-50 text-amber-900 border-amber-300';
    case 'ESCALATED':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-brand-cream text-brand-coffee-dark border-brand-border';
  }
}

function getPriorityTextClass(priority: string) {
  switch (priority) {
    case 'URGENT':
      return 'text-rose-700 font-extrabold';
    case 'HIGH':
      return 'text-amber-800 font-bold';
    case 'LOW':
      return 'text-brand-muted font-medium';
    default:
      return 'text-brand-charcoal font-semibold';
  }
}

export default function CustomerSupportPage() {
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadCases = async () => {
    setLoading(true);
    try {
      const res = await supportService.listMyCases({
        status: statusFilter || undefined,
        category: categoryFilter || undefined,
        page,
        limit: 15,
      });
      if (res.success && res.data) {
        setCases(res.data.cases);
        setTotalPages(res.data.pagination.totalPages || 1);
        setTotal(res.data.pagination.total || 0);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Unable to load your support cases');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCases();
  }, [statusFilter, categoryFilter, page]);

  const waitingOnMe = cases.filter((c) => c.status === 'WAITING_FOR_CUSTOMER').length;
  const activeCount = cases.filter(
    (c) => !['RESOLVED', 'CLOSED', 'CANCELLED'].includes(c.status)
  ).length;
  const resolvedCount = cases.filter(
    (c) => c.status === 'RESOLVED' || c.status === 'CLOSED'
  ).length;

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-brand-coffee">
                <LifeBuoy className="w-4 h-4" />
                <span>Customer Support &amp; Dispute Resolution Center</span>
              </div>
              <h1 className="text-3xl font-serif font-bold text-brand-charcoal">
                My Support Cases
              </h1>
              <p className="text-sm text-brand-muted max-w-2xl">
                Report order, delivery, pickup, return, refund, loyalty, or gift card issues and track official resolutions.
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={loadCases}
                disabled={loading}
                className="p-2.5 rounded-xl border border-brand-border bg-white hover:bg-brand-cream/40 text-brand-charcoal transition cursor-pointer"
                title="Refresh support cases"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <Link
                to="/dashboard/support/new"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-sm font-bold shadow-xs transition whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>New Support Case</span>
              </Link>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-brand-border rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                Total Matching Cases
              </div>
              <div className="text-2xl font-extrabold text-brand-charcoal mt-1 tabular-nums">
                {total}
              </div>
            </div>
            <div className="bg-white border border-brand-border rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                Active Open Cases
              </div>
              <div className="text-2xl font-extrabold text-brand-coffee mt-1 tabular-nums">
                {activeCount}
              </div>
            </div>
            <div className="bg-white border border-brand-border rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                Action Needed from You
              </div>
              <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
                {waitingOnMe}
              </div>
            </div>
            <div className="bg-white border border-brand-border rounded-2xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                Resolved / Closed
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
                {resolvedCount}
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white border border-brand-border rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="px-3.5 py-2 rounded-xl border border-brand-border bg-white text-sm text-brand-charcoal"
              aria-label="Filter by case status"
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
              className="px-3.5 py-2 rounded-xl border border-brand-border bg-white text-sm text-brand-charcoal"
              aria-label="Filter by category"
            >
              <option value="">All Categories</option>
              {SUPPORT_CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {(statusFilter || categoryFilter) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('');
                  setCategoryFilter('');
                  setPage(1);
                }}
                className="text-xs font-bold text-brand-coffee hover:underline px-2 cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>

          {/* Case List */}
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
              <p className="text-sm text-brand-muted">Loading your support cases...</p>
            </div>
          ) : cases.length === 0 ? (
            <div className="bg-white border border-dashed border-brand-border rounded-3xl p-12 text-center space-y-4">
              <LifeBuoy className="w-12 h-12 text-brand-coffee/30 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                  No support cases found
                </h2>
                <p className="text-sm text-brand-muted max-w-md mx-auto">
                  {statusFilter || categoryFilter
                    ? 'No support cases match your selected filters.'
                    : 'Need help with an order, refund, return, delivery, or loyalty reward? Open a case and our team will review it.'}
                </p>
              </div>
              <Link
                to="/dashboard/support/new"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold hover:bg-brand-coffee-dark transition"
              >
                <Plus className="w-4 h-4" /> Submit Support Case
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {cases.map((c) => {
                const categoryLabel =
                  SUPPORT_CATEGORY_OPTIONS.find((opt) => opt.value === c.category)?.label ||
                  c.category.replace(/_/g, ' ');

                return (
                  <Link
                    key={c.id}
                    to={`/dashboard/support/${c.id}`}
                    className="block bg-white border border-brand-border hover:border-brand-coffee/50 rounded-2xl p-5 transition shadow-xs hover:shadow-sm"
                  >
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-brand-charcoal">
                            {c.caseNumber}
                          </span>
                          <span
                            className={`px-2.5 py-0.5 rounded-md border text-[11px] font-bold ${getStatusBadgeClass(
                              c.status
                            )}`}
                          >
                            {c.status.replace(/_/g, ' ')}
                          </span>
                          <span className="text-brand-muted font-medium">{categoryLabel}</span>
                          <span className="text-brand-border">•</span>
                          <span className={getPriorityTextClass(c.priority)}>
                            {c.priority} Priority
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-brand-charcoal truncate">
                          {c.subject}
                        </h3>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-brand-muted">
                          {c.cafe && (
                            <span className="inline-flex items-center gap-1 text-brand-charcoal font-medium">
                              <Store className="w-3.5 h-3.5 text-brand-coffee" />
                              {c.cafe.name}
                            </span>
                          )}
                          {c.order && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Package className="w-3.5 h-3.5 text-brand-coffee" />
                              Order {c.order.orderNumber}
                            </span>
                          )}
                          {c.returnRequest && (
                            <span className="font-mono">
                              Return {c.returnRequest.returnNumber}
                            </span>
                          )}
                          {c.refund && (
                            <span className="font-mono">
                              Refund {c.refund.refundNumber}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock className="w-3.5 h-3.5" />
                            Updated {new Date(c.updatedAt).toLocaleDateString('en-PH')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        {c.resolution && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            {c.resolution.outcome.replace(/_/g, ' ')}
                          </span>
                        )}
                        {c.status === 'WAITING_FOR_CUSTOMER' && (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
                            <AlertCircle className="w-4 h-4" />
                            Reply requested
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee">
                          <MessageSquare className="w-3.5 h-3.5" />
                          View Case <ChevronRight className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-3 text-xs text-brand-muted">
                  <span className="tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3.5 py-1.5 rounded-lg border border-brand-border bg-white font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="px-3.5 py-1.5 rounded-lg border border-brand-border bg-white font-semibold disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
