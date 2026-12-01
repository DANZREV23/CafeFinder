import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CreditCard,
  DollarSign,
  ExternalLink,
  Layers,
  Loader2,
  Megaphone,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { advertisingApiService } from '@/services/advertisingService';
import type {
  AdPlacement,
  AdvertisingCampaignDTO,
  AdvertisingInvoiceDTO,
  AdvertisingPaymentDTO,
} from '@/types/advertising';
import { cn } from '@/lib/utils';

type AdminAdTab = 'moderation' | 'billing' | 'placements' | 'advertisers';

interface AdminOverviewData {
  summary: {
    totalCampaigns: number;
    pendingReviewCampaigns: number;
    activeCampaigns: number;
    pendingVerificationPayments: number;
    verifiedPaidRevenue: number;
    pendingUnpaidInvoicesTotal: number;
    refundedRevenueTotal: number;
    suspiciousEventsCount: number;
    platformImpressions: number;
    platformClicks: number;
    platformCtrPercent: number;
    platformConversions: number;
  };
  placements: AdPlacement[];
  campaigns: AdvertisingCampaignDTO[];
  invoices: AdvertisingInvoiceDTO[];
  payments: AdvertisingPaymentDTO[];
  suspiciousEvents: Array<{
    id: string;
    campaignId: string;
    campaignName: string;
    cafeId: string;
    cafeName: string;
    placementKey: string;
    eventType: string;
    isValid: boolean;
    isDuplicate: boolean;
    isSuspicious: boolean;
    suspiciousReason?: string | null;
    visitorHash: string;
    chargedAmount: number;
    pagePath?: string | null;
    createdAt: string;
  }>;
  advertisers: Array<{
    id: string;
    name: string;
    slug: string;
    city: string;
    status: string;
    advertiserSettings?: {
      status: 'ACTIVE' | 'SUSPENDED';
      suspensionReason?: string | null;
      maxActiveCampaigns: number;
      dailySpendLimitCap?: number | null;
      notes?: string | null;
    } | null;
    _count: { advertisingCampaigns: number; advertisingInvoices: number };
  }>;
}

function tagClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'APPROVED':
    case 'PAID':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'PENDING_REVIEW':
    case 'PROCESSING':
    case 'PENDING':
    case 'ISSUED':
    case 'SCHEDULED':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'PAUSED':
    case 'DRAFT':
    case 'PARTIALLY_REFUNDED':
      return 'bg-stone-100 text-stone-700 border-stone-200';
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
}

function formatPhp(v: number): string {
  return `₱${Number(v || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function AdminAdvertisingPage() {
  const [tab, setTab] = useState<AdminAdTab>('moderation');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<AdminOverviewData | null>(null);

  // Moderation filters & action inputs
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [moderationReasonById, setModerationReasonById] = useState<Record<string, string>>({});
  const [compOverrideById, setCompOverrideById] = useState<Record<string, { enabled: boolean; reason: string }>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Billing filters & refund input
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [refundInputs, setRefundInputs] = useState<Record<string, { amount: string; reason: string }>>({});

  // Placement edits
  const [placementEdits, setPlacementEdits] = useState<Record<string, Partial<AdPlacement>>>({});

  // Advertiser suspension edits
  const [advReasonById, setAdvReasonById] = useState<Record<string, string>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await advertisingApiService.getAdminOverview();
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load admin advertising console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleModerate = async (
    campaignId: string,
    decision: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES' | 'PAUSE' | 'SUSPEND'
  ) => {
    const reason = (moderationReasonById[campaignId] || '').trim();
    const comp = compOverrideById[campaignId];
    if ((decision === 'REJECT' || decision === 'REQUEST_CHANGES' || decision === 'SUSPEND') && !reason) {
      toast.error(`Please enter a moderation reason before ${decision.toLowerCase()}ing`);
      return;
    }
    if (decision === 'APPROVE' && comp?.enabled && !comp.reason.trim()) {
      toast.error('Please enter an administrator fee-waiver reason');
      return;
    }

    setProcessingId(campaignId);
    try {
      await advertisingApiService.moderateCampaign(campaignId, {
        decision,
        reason: reason || undefined,
        adminCompApproved: Boolean(comp?.enabled),
        adminCompReason: comp?.enabled ? comp.reason.trim() : undefined,
      });
      toast.success(`Campaign moderation updated (${decision})`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Moderation action failed');
    } finally {
      setProcessingId(null);
    }
  };

  const handleVerifyPayment = async (payment: AdvertisingPaymentDTO, approved: boolean) => {
    const note = (moderationReasonById[payment.id] || '').trim();
    if (!approved && !note) {
      toast.error('Please provide a rejection reason in the note field');
      return;
    }
    setProcessingId(payment.id);
    try {
      await advertisingApiService.verifyPayment(payment.id, {
        approved,
        providerReference: payment.providerReference || undefined,
        reason: approved ? undefined : note,
      });
      toast.success(approved ? 'Payment verified & recorded' : 'Payment proof rejected');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Payment verification failed');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRefundPayment = async (payment: AdvertisingPaymentDTO) => {
    const entry = refundInputs[payment.id];
    const amt = Number(entry?.amount || 0);
    const reason = (entry?.reason || '').trim();
    if (!amt || amt <= 0 || !reason) {
      toast.error('Valid refund amount and reason are required');
      return;
    }
    setProcessingId(payment.id);
    try {
      await advertisingApiService.refundPayment(payment.id, { amount: amt, reason });
      toast.success('Advertising refund processed');
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Refund failed');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSavePlacement = async (pl: AdPlacement) => {
    const patch = placementEdits[pl.id] || {};
    setProcessingId(pl.id);
    try {
      await advertisingApiService.updatePlacementConfig(pl.id, {
        fixedDailyRate: patch.fixedDailyRate ?? pl.fixedDailyRate,
        fixedPlacementRate: patch.fixedPlacementRate ?? pl.fixedPlacementRate,
        cpcRate: patch.cpcRate ?? pl.cpcRate,
        cpmRate: patch.cpmRate ?? pl.cpmRate,
        minBudget: patch.minBudget ?? pl.minBudget,
        maxSlotsPerPage: patch.maxSlotsPerPage ?? pl.maxSlotsPerPage,
        attributionWindowDays: patch.attributionWindowDays ?? pl.attributionWindowDays,
        defaultFreqCapPerSession: patch.defaultFreqCapPerSession ?? pl.defaultFreqCapPerSession,
        isActive: patch.isActive ?? pl.isActive,
      });
      toast.success(`Updated placement "${pl.name}"`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update placement');
    } finally {
      setProcessingId(null);
    }
  };

  const handleToggleAdvertiserStatus = async (
    cafeId: string,
    nextStatus: 'ACTIVE' | 'SUSPENDED',
    maxActive = 5
  ) => {
    const reason = (advReasonById[cafeId] || '').trim();
    if (nextStatus === 'SUSPENDED' && !reason) {
      toast.error('Please enter a suspension reason before suspending an advertiser');
      return;
    }
    setProcessingId(cafeId);
    try {
      await advertisingApiService.updateAdvertiserSettings(cafeId, {
        status: nextStatus,
        suspensionReason: nextStatus === 'SUSPENDED' ? reason : undefined,
        maxActiveCampaigns: maxActive,
      });
      toast.success(`Advertiser account ${nextStatus === 'SUSPENDED' ? 'suspended' : 'reinstated'}`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update advertiser status');
    } finally {
      setProcessingId(null);
    }
  };

  const handleReviewEvent = async (eventId: string, action: 'CONFIRM_INVALID' | 'RESTORE_VALID') => {
    setProcessingId(eventId);
    try {
      await advertisingApiService.reviewSuspiciousEvent(eventId, { action });
      toast.success(`Event marked as ${action === 'CONFIRM_INVALID' ? 'invalid' : 'valid'}`);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update event');
    } finally {
      setProcessingId(null);
    }
  };

  const filteredCampaigns = (data?.campaigns || []).filter((c) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      (c.cafe?.name || '').toLowerCase().includes(q) ||
      (c.placement?.name || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter || c.moderationStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const filteredPayments = (data?.payments || []).filter(
    (p) => paymentFilter === 'ALL' || p.status === paymentFilter
  );

  const summary = data?.summary;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-stone-900">Advertising Governance &amp; Marketplace</h1>
          <p className="text-sm text-stone-500 mt-1">
            Moderate sponsored creatives, verify billing proofs, manage placement rate cards, and audit ad fraud.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-stone-200 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} /> Refresh Data
        </button>
      </header>

      {/* Revenue & Health Summary (Strictly separates Paid vs Pending Unpaid Revenue) */}
      <section className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          {
            label: 'Verified Paid Ad Revenue',
            value: formatPhp(summary?.verifiedPaidRevenue ?? 0),
            sub: 'Confirmed & Paid',
            icon: DollarSign,
            tone: 'text-emerald-700',
          },
          {
            label: 'Pending Unpaid Invoices',
            value: formatPhp(summary?.pendingUnpaidInvoicesTotal ?? 0),
            sub: `${summary?.pendingVerificationPayments ?? 0} awaiting action`,
            icon: CreditCard,
            tone: 'text-amber-700',
          },
          {
            label: 'Refunded Ad Revenue',
            value: formatPhp(summary?.refundedRevenueTotal ?? 0),
            sub: 'Credited back',
            icon: RotateCcw,
            tone: 'text-rose-700',
          },
          {
            label: 'Pending Moderation',
            value: String(summary?.pendingReviewCampaigns ?? 0),
            sub: `${summary?.activeCampaigns ?? 0} currently live`,
            icon: Megaphone,
            tone: 'text-stone-800',
          },
          {
            label: 'Platform CTR',
            value: `${(summary?.platformCtrPercent ?? 0).toFixed(2)}%`,
            sub: `${(summary?.platformClicks ?? 0).toLocaleString()} clicks`,
            icon: ShieldCheck,
            tone: 'text-stone-800',
          },
          {
            label: 'Flagged Fraud Events',
            value: String(summary?.suspiciousEventsCount ?? 0),
            sub: 'Excluded from billing',
            icon: ShieldAlert,
            tone: summary?.suspiciousEventsCount ? 'text-rose-700' : 'text-stone-800',
          },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs space-y-1.5">
            <div className="flex items-center justify-between text-stone-500">
              <span className="text-[11px] font-bold uppercase tracking-wider">{card.label}</span>
              <card.icon className={cn('w-4 h-4', card.tone)} />
            </div>
            <p className={cn('text-xl font-extrabold tabular-nums', card.tone)}>
              {loading && !data ? '...' : card.value}
            </p>
            <p className="text-[11px] text-stone-500">{card.sub}</p>
          </div>
        ))}
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {(
          [
            { id: 'moderation', label: 'Moderation Queue', icon: ShieldCheck },
            { id: 'billing', label: 'Billing & Payments', icon: CreditCard },
            { id: 'placements', label: 'Placements & Pricing', icon: Layers },
            { id: 'advertisers', label: 'Advertisers & Fraud Logs', icon: ShieldAlert },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors',
              tab === t.id
                ? 'bg-stone-900 text-white'
                : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
            )}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {loading && !data ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-amber-600" />
          <p className="text-xs text-stone-500">Loading advertising marketplace governance...</p>
        </div>
      ) : null}

      {/* TAB 1: MODERATION QUEUE */}
      {data && tab === 'moderation' && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search campaign, cafe name, or placement..."
                className="w-full h-10 pl-9 pr-3 rounded-xl border border-stone-200 bg-white text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_REVIEW">Pending Review</option>
              <option value="ACTIVE">Active</option>
              <option value="APPROVED">Approved (Unpaid)</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PAUSED">Paused</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>

          <div className="space-y-4">
            {filteredCampaigns.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-xs text-stone-500">
                No advertising campaigns match your filters.
              </div>
            ) : (
              filteredCampaigns.map((camp) => {
                const creative = camp.creatives?.[0];
                const compState = compOverrideById[camp.id] || { enabled: false, reason: '' };
                const isBusy = processingId === camp.id;

                return (
                  <div
                    key={camp.id}
                    className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 shadow-xs space-y-4"
                  >
                    <div className="flex flex-col lg:flex-row gap-5 justify-between">
                      <div className="flex flex-col sm:flex-row gap-4 min-w-0">
                        {creative?.imageUrl && (
                          <img
                            src={creative.imageUrl}
                            alt={creative.headline}
                            className="w-full sm:w-44 h-28 object-cover rounded-xl border border-stone-200 shrink-0"
                          />
                        )}
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-bold text-stone-900">{camp.name}</h3>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                                tagClass(camp.status)
                              )}
                            >
                              {camp.status.replace(/_/g, ' ')}
                            </span>
                            <span
                              className={cn(
                                'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                                tagClass(camp.adminCompApproved ? 'PAID' : camp.paymentStatus)
                              )}
                            >
                              {camp.adminCompApproved ? 'ADMIN COMP' : `Pay: ${camp.paymentStatus}`}
                            </span>
                          </div>
                          <p className="text-xs text-stone-600 font-medium">
                            Cafe: <strong className="text-stone-900">{camp.cafe?.name}</strong> ({camp.cafe?.city}) &middot;{' '}
                            {camp.placement?.name} &middot; {camp.pricingModel.replace(/_/g, ' ')} &middot; Budget:{' '}
                            <strong className="tabular-nums">{formatPhp(camp.budgetAmount)}</strong>
                          </p>
                          {creative && (
                            <div className="text-xs text-stone-600 space-y-0.5 pt-1">
                              <p>
                                <span className="font-semibold text-stone-800">Headline:</span> {creative.headline}
                              </p>
                              {creative.subheadline && <p>Subheadline: {creative.subheadline}</p>}
                              <p className="font-mono text-[11px] text-amber-800 inline-flex items-center gap-1">
                                Target: {creative.destinationUrl} <ExternalLink className="w-3 h-3" />
                              </p>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="lg:w-96 shrink-0 space-y-2.5">
                        <input
                          type="text"
                          value={moderationReasonById[camp.id] || ''}
                          onChange={(e) =>
                            setModerationReasonById((prev) => ({ ...prev, [camp.id]: e.target.value }))
                          }
                          placeholder="Reason / moderation notes (required for Reject/Suspend)..."
                          className="w-full h-9 px-3 rounded-lg border border-stone-200 text-xs"
                        />

                        {camp.paymentStatus !== 'PAID' && !camp.adminCompApproved && (
                          <div className="rounded-lg bg-stone-50 border border-stone-200 p-2.5 space-y-1.5 text-xs">
                            <label className="flex items-center gap-2 font-semibold text-stone-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={compState.enabled}
                                onChange={(e) =>
                                  setCompOverrideById((prev) => ({
                                    ...prev,
                                    [camp.id]: { ...compState, enabled: e.target.checked },
                                  }))
                                }
                              />
                              Audited Fee-Waiver Override (Activate without payment)
                            </label>
                            {compState.enabled && (
                              <input
                                type="text"
                                value={compState.reason}
                                onChange={(e) =>
                                  setCompOverrideById((prev) => ({
                                    ...prev,
                                    [camp.id]: { ...compState, reason: e.target.value },
                                  }))
                                }
                                placeholder="Mandatory admin comp authorization reason..."
                                className="w-full h-8 px-2.5 rounded border border-stone-300 bg-white text-xs"
                              />
                            )}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(camp.id, 'APPROVE')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(camp.id, 'REQUEST_CHANGES')}
                            className="px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Request Changes
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(camp.id, 'REJECT')}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(camp.id, 'PAUSE')}
                            className="px-3 py-1.5 rounded-lg border border-stone-200 text-stone-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <PauseCircle className="w-3.5 h-3.5" /> Pause
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleModerate(camp.id, 'SUSPEND')}
                            className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-800 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Ban className="w-3.5 h-3.5" /> Suspend
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* TAB 2: BILLING & PAYMENTS */}
      {data && tab === 'billing' && (
        <section className="space-y-6">
          <div className="flex items-center gap-2">
            {(['ALL', 'PROCESSING', 'PENDING', 'PAID', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setPaymentFilter(st)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer',
                    paymentFilter === st
                      ? 'bg-stone-900 text-white'
                      : 'bg-white border border-stone-200 text-stone-700'
                  )}
                >
                  {st.replace(/_/g, ' ')}
                </button>
              )
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200">
              <h2 className="text-lg font-bold text-stone-900">Payment Verification &amp; Refund Queue</h2>
            </div>
            <div className="divide-y divide-stone-200">
              {filteredPayments.length === 0 ? (
                <div className="p-8 text-center text-xs text-stone-500">No payments match this filter.</div>
              ) : (
                filteredPayments.map((pay) => {
                  const refundState = refundInputs[pay.id] || {
                    amount: String(Math.max(0, pay.amount - pay.refundedAmount)),
                    reason: '',
                  };
                  const isBusy = processingId === pay.id;

                  return (
                    <div key={pay.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-stone-900">
                            {pay.invoice?.invoiceNumber || pay.invoiceId}
                          </span>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                              tagClass(pay.status)
                            )}
                          >
                            {pay.status.replace(/_/g, ' ')}
                          </span>
                          <span className="font-bold text-stone-900 tabular-nums">{formatPhp(pay.amount)}</span>
                          {pay.refundedAmount > 0 && (
                            <span className="text-rose-700 font-semibold tabular-nums">
                              (Refunded {formatPhp(pay.refundedAmount)})
                            </span>
                          )}
                        </div>
                        <p className="text-stone-600">
                          <strong>{pay.cafe?.name}</strong> &middot; Campaign: {pay.campaign?.name} &middot; Method:{' '}
                          {pay.paymentMethod.replace(/_/g, ' ')}
                        </p>
                        <p className="font-mono text-[11px] text-stone-500">
                          Ref: {pay.providerReference || 'None submitted'}
                          {pay.paymentProofUrl ? ` • Proof: ${pay.paymentProofUrl}` : ''}
                        </p>
                      </div>

                      {(pay.status === 'PENDING' || pay.status === 'PROCESSING' || pay.status === 'FAILED') && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={moderationReasonById[pay.id] || ''}
                            onChange={(e) =>
                              setModerationReasonById((prev) => ({ ...prev, [pay.id]: e.target.value }))
                            }
                            placeholder="Note / rejection reason..."
                            className="h-9 px-3 rounded-lg border border-stone-200 text-xs w-52"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleVerifyPayment(pay, true)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Verify Paid
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleVerifyPayment(pay, false)}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      )}

                      {(pay.status === 'PAID' || pay.status === 'PARTIALLY_REFUNDED') && (
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min="1"
                            max={pay.amount - pay.refundedAmount}
                            step="0.01"
                            value={refundState.amount}
                            onChange={(e) =>
                              setRefundInputs((prev) => ({
                                ...prev,
                                [pay.id]: { ...refundState, amount: e.target.value },
                              }))
                            }
                            className="h-9 px-2.5 rounded-lg border border-stone-200 text-xs w-28 tabular-nums"
                          />
                          <input
                            type="text"
                            value={refundState.reason}
                            onChange={(e) =>
                              setRefundInputs((prev) => ({
                                ...prev,
                                [pay.id]: { ...refundState, reason: e.target.value },
                              }))
                            }
                            placeholder="Refund reason..."
                            className="h-9 px-3 rounded-lg border border-stone-200 text-xs w-48"
                          />
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRefundPayment(pay)}
                            className="px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Issue Refund
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: PLACEMENTS & PRICING */}
      {data && tab === 'placements' && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {(data.placements || []).map((pl) => {
            const edit = placementEdits[pl.id] || {};
            const isBusy = processingId === pl.id;
            const updateField = (field: keyof AdPlacement, val: any) => {
              setPlacementEdits((prev) => ({
                ...prev,
                [pl.id]: { ...(prev[pl.id] || {}), [field]: val },
              }));
            };

            return (
              <div key={pl.id} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-amber-700">{pl.key}</span>
                    <h3 className="text-lg font-bold text-stone-900">{pl.name}</h3>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={edit.isActive ?? pl.isActive}
                      onChange={(e) => updateField('isActive', e.target.checked)}
                    />
                    Active
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Daily Rate (₱)</label>
                    <input
                      type="number"
                      step="10"
                      value={edit.fixedDailyRate ?? pl.fixedDailyRate}
                      onChange={(e) => updateField('fixedDailyRate', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Package Rate (₱)</label>
                    <input
                      type="number"
                      step="50"
                      value={edit.fixedPlacementRate ?? pl.fixedPlacementRate}
                      onChange={(e) => updateField('fixedPlacementRate', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">CPC Rate (₱)</label>
                    <input
                      type="number"
                      step="0.5"
                      value={edit.cpcRate ?? pl.cpcRate}
                      onChange={(e) => updateField('cpcRate', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">CPM Rate (₱)</label>
                    <input
                      type="number"
                      step="5"
                      value={edit.cpmRate ?? pl.cpmRate}
                      onChange={(e) => updateField('cpmRate', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Min Budget (₱)</label>
                    <input
                      type="number"
                      step="50"
                      value={edit.minBudget ?? pl.minBudget}
                      onChange={(e) => updateField('minBudget', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Max Slots/Page</label>
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={edit.maxSlotsPerPage ?? pl.maxSlotsPerPage}
                      onChange={(e) => updateField('maxSlotsPerPage', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Attribution (Days)</label>
                    <input
                      type="number"
                      min="1"
                      max="90"
                      value={edit.attributionWindowDays ?? pl.attributionWindowDays}
                      onChange={(e) => updateField('attributionWindowDays', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-stone-500 block mb-1">Session Cap</label>
                    <input
                      type="number"
                      min="1"
                      max="20"
                      value={edit.defaultFreqCapPerSession ?? pl.defaultFreqCapPerSession}
                      onChange={(e) => updateField('defaultFreqCapPerSession', Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg border border-stone-200 tabular-nums font-semibold"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleSavePlacement(pl)}
                    className="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" /> Save Placement Settings
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* TAB 4: ADVERTISERS & FRAUD LOGS */}
      {data && tab === 'advertisers' && (
        <section className="space-y-6">
          {/* Advertiser Accounts */}
          <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200">
              <h2 className="text-lg font-bold text-stone-900">Cafe Advertiser Accounts</h2>
              <p className="text-xs text-stone-500">
                Suspend abusive advertisers (immediately pauses live campaigns) or adjust active limits.
              </p>
            </div>
            <div className="divide-y divide-stone-200">
              {(data.advertisers?.length ?? 0) === 0 ? (
                <div className="p-8 text-center text-xs text-stone-500">No advertiser cafes registered yet.</div>
              ) : (
                (data.advertisers || []).map((adv) => {
                  const advStatus = adv.advertiserSettings?.status || 'ACTIVE';
                  const isBusy = processingId === adv.id;
                  return (
                    <div key={adv.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-stone-900 text-sm">{adv.name}</span>
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                              tagClass(advStatus)
                            )}
                          >
                            {advStatus}
                          </span>
                        </div>
                        <p className="text-stone-500">
                          {adv.city} &middot; {adv._count.advertisingCampaigns} campaign(s) &middot;{' '}
                          {adv._count.advertisingInvoices} invoice(s)
                        </p>
                        {adv.advertiserSettings?.suspensionReason && (
                          <p className="text-rose-700 font-medium">
                            Suspension Reason: {adv.advertiserSettings.suspensionReason}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {advStatus === 'ACTIVE' ? (
                          <>
                            <input
                              type="text"
                              value={advReasonById[adv.id] || ''}
                              onChange={(e) =>
                                setAdvReasonById((prev) => ({ ...prev, [adv.id]: e.target.value }))
                              }
                              placeholder="Suspension reason..."
                              className="h-9 px-3 rounded-lg border border-stone-200 text-xs w-56"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleToggleAdvertiserStatus(
                                  adv.id,
                                  'SUSPENDED',
                                  adv.advertiserSettings?.maxActiveCampaigns || 5
                                )
                              }
                              className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Suspend Advertiser
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              handleToggleAdvertiserStatus(
                                adv.id,
                                'ACTIVE',
                                adv.advertiserSettings?.maxActiveCampaigns || 5
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            Reinstate Advertiser
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Suspicious / Invalid Event Inspector */}
          <div className="rounded-2xl border border-stone-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              <h2 className="text-lg font-bold text-stone-900">Suspicious &amp; Filtered Event Audit Log</h2>
            </div>
            {(data.suspiciousEvents?.length ?? 0) === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                No suspicious burst or invalid events detected.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 border-b border-stone-200 text-stone-500 uppercase tracking-wider">
                    <tr>
                      <th className="px-5 py-3">Timestamp</th>
                      <th className="px-5 py-3">Campaign / Cafe</th>
                      <th className="px-5 py-3">Type</th>
                      <th className="px-5 py-3">Reason / Status</th>
                      <th className="px-5 py-3">Visitor Hash</th>
                      <th className="px-5 py-3 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {(data.suspiciousEvents || []).map((ev) => (
                      <tr key={ev.id}>
                        <td className="px-5 py-3 text-stone-500 tabular-nums">
                          {new Date(ev.createdAt).toLocaleString()}
                        </td>
                        <td className="px-5 py-3">
                          <span className="font-bold text-stone-900 block">{ev.campaignName}</span>
                          <span className="text-stone-500">{ev.cafeName} &middot; {ev.placementKey}</span>
                        </td>
                        <td className="px-5 py-3 font-mono font-semibold">{ev.eventType}</td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase',
                              ev.isSuspicious
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-stone-100 text-stone-600 border-stone-200'
                            )}
                          >
                            {ev.suspiciousReason || (ev.isDuplicate ? 'DUPLICATE_DEDUPED' : 'INVALID')}
                          </span>
                        </td>
                        <td className="px-5 py-3 font-mono text-[11px] text-stone-500">{ev.visitorHash.slice(0, 14)}...</td>
                        <td className="px-5 py-3 text-right space-x-2">
                          <button
                            type="button"
                            disabled={processingId === ev.id}
                            onClick={() => handleReviewEvent(ev.id, 'CONFIRM_INVALID')}
                            className="px-2.5 py-1 rounded border border-rose-200 text-rose-700 font-semibold cursor-pointer"
                          >
                            Confirm Invalid
                          </button>
                          <button
                            type="button"
                            disabled={processingId === ev.id}
                            onClick={() => handleReviewEvent(ev.id, 'RESTORE_VALID')}
                            className="px-2.5 py-1 rounded border border-emerald-200 text-emerald-700 font-semibold cursor-pointer"
                          >
                            Restore Valid
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
