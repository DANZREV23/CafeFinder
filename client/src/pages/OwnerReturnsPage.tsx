import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  RotateCcw,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  XCircle,
  PackageCheck,
  DollarSign,
  X,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { ownerService } from '@/services/ownerService';
import { storeService } from '@/services/storeService';
import {
  CafeReturnRequest,
  RefundType,
  ReturnInspectionOutcome,
  ReturnReason,
  ReturnStatus,
} from '@/types/store';
import toast from 'react-hot-toast';

function getOwnerReturnTransitions(status: ReturnStatus): ReturnStatus[] {
  switch (status) {
    case 'REQUESTED':
      return ['UNDER_REVIEW', 'APPROVED', 'REJECTED'];
    case 'UNDER_REVIEW':
      return ['APPROVED', 'REJECTED'];
    case 'APPROVED':
      return ['RETURN_INSTRUCTIONS_SENT', 'ITEM_IN_TRANSIT', 'ITEM_RECEIVED', 'REJECTED'];
    case 'RETURN_INSTRUCTIONS_SENT':
      return ['ITEM_IN_TRANSIT', 'ITEM_RECEIVED'];
    case 'ITEM_IN_TRANSIT':
      return ['ITEM_RECEIVED', 'REJECTED'];
    default:
      return [];
  }
}

export default function OwnerReturnsPage() {
  const [cafes, setCafes] = useState<any[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [loadingCafes, setLoadingCafes] = useState(true);

  const [statusFilter, setStatusFilter] = useState<ReturnStatus | ''>('');
  const [reasonFilter, setReasonFilter] = useState<ReturnReason | ''>('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [returns, setReturns] = useState<CafeReturnRequest[]>([]);
  const [loading, setLoading] = useState(false);

  // Status update modal
  const [statusModalReturn, setStatusModalReturn] = useState<CafeReturnRequest | null>(null);
  const [nextStatus, setNextStatus] = useState<ReturnStatus>('APPROVED');
  const [instructions, setInstructions] = useState('');
  const [publicNotes, setPublicNotes] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [savingStatus, setSavingStatus] = useState(false);

  // Inspection & restock modal
  const [inspectModalReturn, setInspectModalReturn] = useState<CafeReturnRequest | null>(null);
  const [inspections, setInspections] = useState<
    Record<
      string,
      {
        outcome: ReturnInspectionOutcome;
        inspectedQuantity: number;
        conditionNotes: string;
        nonRestockableReason: string;
      }
    >
  >({});
  const [acceptReturn, setAcceptReturn] = useState(true);
  const [inspectInternalNotes, setInspectInternalNotes] = useState('');
  const [savingInspection, setSavingInspection] = useState(false);

  // Refund modal
  const [refundReturn, setRefundReturn] = useState<CafeReturnRequest | null>(null);
  const [refundType, setRefundType] = useState<RefundType>('ITEM_LEVEL');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundDeliveryFee, setRefundDeliveryFee] = useState('0');
  const [refundReason, setRefundReason] = useState('');
  const [refundExtRef, setRefundExtRef] = useState('');
  const [markVerified, setMarkVerified] = useState(true);
  const [savingRefund, setSavingRefund] = useState(false);

  // Photo lightbox
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  useEffect(() => {
    ownerService
      .getCafes()
      .then((res) => {
        const list = res.data || [];
        setCafes(list);
        if (list.length > 0) setSelectedCafeId(list[0].id);
      })
      .catch((err) => toast.error(err?.message || 'Failed to load cafes'))
      .finally(() => setLoadingCafes(false));
  }, []);

  useEffect(() => {
    if (selectedCafeId) loadReturns();
  }, [selectedCafeId, statusFilter, reasonFilter]);

  const loadReturns = async () => {
    if (!selectedCafeId) return;
    setLoading(true);
    try {
      const res = await storeService.getOwnerReturns(selectedCafeId, {
        status: statusFilter || undefined,
        reason: reasonFilter || undefined,
        search: search.trim() || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        limit: 50,
      });
      if (res.success && res.data) {
        setReturns(res.data.returns);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load return requests');
    } finally {
      setLoading(false);
    }
  };

  const openStatusModal = (ret: CafeReturnRequest) => {
    const valid = getOwnerReturnTransitions(ret.status);
    if (valid.length === 0) return;
    setStatusModalReturn(ret);
    setNextStatus(valid[0]);
    setInstructions(ret.returnInstructions || '');
    setPublicNotes('');
    setInternalNotes('');
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalReturn) return;
    setSavingStatus(true);
    try {
      await storeService.updateReturnStatus(statusModalReturn.id, {
        status: nextStatus,
        returnInstructions: instructions.trim() || undefined,
        publicNotes: publicNotes.trim() || undefined,
        internalNotes: internalNotes.trim() || undefined,
      });
      toast.success(`Return ${statusModalReturn.returnNumber} updated to ${nextStatus.replace(/_/g, ' ')}`);
      setStatusModalReturn(null);
      await loadReturns();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update return status');
    } finally {
      setSavingStatus(false);
    }
  };

  const openInspectModal = (ret: CafeReturnRequest) => {
    const map: Record<
      string,
      {
        outcome: ReturnInspectionOutcome;
        inspectedQuantity: number;
        conditionNotes: string;
        nonRestockableReason: string;
      }
    > = {};
    for (const item of ret.items) {
      map[item.id] = {
        outcome: item.inspectionOutcome === 'NON_RESTOCKABLE' ? 'NON_RESTOCKABLE' : 'RESTOCKABLE',
        inspectedQuantity: item.inspectedQuantity ?? item.quantity,
        conditionNotes: item.conditionNotes || '',
        nonRestockableReason: item.nonRestockableReason || '',
      };
    }
    setInspections(map);
    setAcceptReturn(true);
    setInspectInternalNotes('');
    setInspectModalReturn(ret);
  };

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectModalReturn) return;
    const itemInspections = inspectModalReturn.items.map((it) => {
      const cfg = inspections[it.id];
      return {
        returnItemId: it.id,
        outcome: cfg?.outcome || 'RESTOCKABLE',
        inspectedQuantity: cfg?.inspectedQuantity ?? it.quantity,
        conditionNotes: cfg?.conditionNotes.trim() || undefined,
        nonRestockableReason:
          cfg?.outcome === 'NON_RESTOCKABLE' ? cfg.nonRestockableReason.trim() : undefined,
      };
    });

    for (const item of itemInspections) {
      if (item.outcome === 'NON_RESTOCKABLE' && !item.nonRestockableReason) {
        toast.error('Please specify a reason for every non-restockable item');
        return;
      }
    }

    setSavingInspection(true);
    try {
      const res = await storeService.inspectAndRestockReturn(inspectModalReturn.id, {
        itemInspections,
        internalNotes: inspectInternalNotes.trim() || undefined,
        acceptReturn,
      });
      toast.success(
        `Inspection complete: ${res.data.restockedCount} restocked unit(s), ${res.data.nonRestockableCount} non-restockable`
      );
      setInspectModalReturn(null);
      await loadReturns();
    } catch (err: any) {
      toast.error(err?.message || 'Inspection failed');
    } finally {
      setSavingInspection(false);
    }
  };

  const openRefundModal = (ret: CafeReturnRequest) => {
    const itemValueTotal = ret.items.reduce(
      (sum, it) => sum + Number(it.unitPriceSnapshot || 0) * it.quantity,
      0
    );
    const maxRemaining = ret.order
      ? Math.max(0, Number(ret.order.totalAmount) - Number(ret.order.totalRefundedAmount ?? 0))
      : itemValueTotal;
    setRefundReturn(ret);
    setRefundType('ITEM_LEVEL');
    setRefundAmount(String(Math.min(itemValueTotal || maxRemaining, maxRemaining)));
    setRefundDeliveryFee('0');
    setRefundReason(`Return accepted (${ret.returnNumber})`);
    setRefundExtRef('');
    setMarkVerified(true);
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundReturn?.order?.id && !refundReturn?.orderId) return;
    const orderId = refundReturn.order?.id || refundReturn.orderId;
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Refund amount must be greater than zero');
      return;
    }

    setSavingRefund(true);
    try {
      await storeService.initiateRefund(orderId, {
        returnRequestId: refundReturn.id,
        refundType,
        amount: amt,
        deliveryFeeRefunded: Number(refundDeliveryFee || 0),
        reason: refundReason.trim(),
        externalRefundRef: refundExtRef.trim() || undefined,
        markAsManualVerified: markVerified,
        idempotencyKey: `RET-REF-${refundReturn.id}-${Date.now()}`,
      });
      toast.success('Refund recorded and linked to return request');
      setRefundReturn(null);
      await loadReturns();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to initiate refund');
    } finally {
      setSavingRefund(false);
    }
  };

  const handleVerifyPendingRefund = async (refundId: string) => {
    const extRef = `MAN-${Date.now().toString().slice(-6)}`;
    try {
      await storeService.confirmManualRefund(refundId, {
        externalRefundRef: extRef,
        notes: 'Confirmed by cafe management',
      });
      toast.success('Manual refund verified');
      await loadReturns();
    } catch (err: any) {
      toast.error(err?.message || 'Could not verify refund');
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-border pb-6">
            <div className="space-y-1.5">
              <Link
                to="/owner"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Owner Dashboard
              </Link>
              <p className="text-xs font-bold uppercase tracking-widest text-brand-coffee">
                Owner Returns &amp; Inspection
              </p>
              <h1 className="text-3xl font-serif font-bold text-stone-900">
                Customer Returns &amp; Refunds
              </h1>
              <p className="text-sm text-stone-600">
                Review return evidence, issue instructions, inspect &amp; restock returned inventory, and verify refunds.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {!loadingCafes && cafes.length > 0 && (
                <div className="flex items-center gap-2 bg-white border border-stone-300 rounded-xl px-3 py-2">
                  <Store className="w-4 h-4 text-brand-coffee" />
                  <select
                    value={selectedCafeId}
                    onChange={(e) => setSelectedCafeId(e.target.value)}
                    aria-label="Select cafe"
                    className="bg-transparent text-sm font-bold text-stone-900 focus:outline-none"
                  >
                    {cafes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <Link
                to="/owner/fulfillment"
                className="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-xs font-bold text-stone-900 whitespace-nowrap shrink-0"
              >
                Fulfillment Queue
              </Link>
              <Link
                to="/owner/store"
                className="px-4 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Store &amp; Settings
              </Link>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-white border border-stone-200 rounded-2xl p-4">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadReturns()}
                placeholder="Search return # or order #..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
            >
              <option value="">All Statuses</option>
              <option value="REQUESTED">Requested</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="APPROVED">Approved</option>
              <option value="RETURN_INSTRUCTIONS_SENT">Instructions Sent</option>
              <option value="ITEM_IN_TRANSIT">In Transit</option>
              <option value="ITEM_RECEIVED">Item Received</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="REFUND_PENDING">Refund Pending</option>
              <option value="REFUNDED">Refunded</option>
              <option value="REJECTED">Rejected</option>
              <option value="CANCELLED">Cancelled</option>
            </select>

            <select
              value={reasonFilter}
              onChange={(e) => setReasonFilter(e.target.value as any)}
              className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
            >
              <option value="">All Reasons</option>
              <option value="DAMAGED_ITEM">Damaged Item</option>
              <option value="DEFECTIVE_PRODUCT">Defective Product</option>
              <option value="WRONG_ITEM">Wrong Item</option>
              <option value="MISSING_ITEM">Missing Item</option>
              <option value="INCORRECT_DESCRIPTION">Incorrect Description</option>
              <option value="QUALITY_ISSUE">Quality Issue</option>
              <option value="OTHER">Other</option>
            </select>

            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
            />

            <div className="flex gap-2">
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="To date"
                className="flex-1 px-2.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
              <button
                type="button"
                onClick={loadReturns}
                className="px-3 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Return Requests List */}
          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
            </div>
          ) : returns.length === 0 ? (
            <div className="bg-white border border-dashed border-stone-300 rounded-3xl p-12 text-center space-y-2">
              <RotateCcw className="w-8 h-8 text-stone-400 mx-auto" />
              <h2 className="font-serif font-bold text-lg text-stone-900">No Return Requests Found</h2>
              <p className="text-xs text-stone-600">
                Customer return submissions for this cafe will appear here for review and inspection.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {returns.map((ret) => {
                const nextStatuses = getOwnerReturnTransitions(ret.status);
                const canInspect =
                  ret.status === 'ITEM_RECEIVED' || ret.status === 'INSPECTION_REQUIRED';
                const canRefund =
                  (ret.status === 'ACCEPTED' || ret.status === 'REFUND_PENDING') &&
                  ret.order?.paymentStatus === 'PAID';

                return (
                  <div
                    key={ret.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-stone-200">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-base text-stone-900">
                            {ret.returnNumber}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-950 text-xs font-bold">
                            {ret.status.replace(/_/g, ' ')}
                          </span>
                          <span className="text-xs font-semibold text-stone-700">
                            • Reason: {ret.reason.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <div className="text-xs text-stone-600 tabular-nums">
                          Order <span className="font-mono font-bold">{ret.order?.orderNumber}</span> • Customer:{' '}
                          <strong>{ret.user?.name}</strong> ({ret.user?.email}) •{' '}
                          {new Date(ret.createdAt).toLocaleString('en-PH')}
                        </div>
                      </div>
                      {ret.order && (
                        <div className="text-right text-xs tabular-nums">
                          <div className="text-stone-500">Order Total</div>
                          <div className="font-bold text-stone-900">
                            ₱{Number(ret.order.totalAmount).toFixed(2)}
                          </div>
                        </div>
                      )}
                    </div>

                    <p className="text-sm text-stone-800">{ret.description}</p>

                    {/* Items & Inspection Results */}
                    <div className="space-y-1.5 text-xs">
                      {ret.items.map((item) => (
                        <div
                          key={item.id}
                          className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="font-bold text-stone-900">
                            {item.quantity} × {item.orderItem?.productName || item.productName || 'Product'}
                            {(item.orderItem?.variantName || item.variantName) &&
                              ` (${item.orderItem?.variantName || item.variantName})`}
                            <span className="font-normal text-stone-600 ml-2 tabular-nums">
                              @ ₱{Number(item.unitPriceSnapshot).toFixed(2)}
                            </span>
                          </span>
                          <div className="flex items-center gap-3">
                            <span
                              className={`font-bold ${
                                item.inspectionOutcome === 'RESTOCKABLE'
                                  ? 'text-emerald-700'
                                  : item.inspectionOutcome === 'NON_RESTOCKABLE'
                                  ? 'text-rose-700'
                                  : 'text-stone-600'
                              }`}
                            >
                              {item.inspectionOutcome.replace(/_/g, ' ')}
                            </span>
                            {item.restockedAt && (
                              <span className="text-emerald-700 font-semibold">Restocked to Inventory</span>
                            )}
                            {item.nonRestockableReason && (
                              <span className="text-rose-700">({item.nonRestockableReason})</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Photos */}
                    {ret.photoUrls && ret.photoUrls.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {ret.photoUrls.map((url, idx) => (
                          <button
                            key={url}
                            type="button"
                            onClick={() => setPreviewPhoto(url)}
                            className="w-16 h-16 rounded-xl overflow-hidden border border-stone-300 cursor-pointer"
                          >
                            <img src={url} alt={`Evidence ${idx + 1}`} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Notes & Tracking */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {ret.customerTrackingInfo && (
                        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-950">
                          <strong>Customer Return Tracking:</strong>{' '}
                          <span className="font-mono">{ret.customerTrackingInfo}</span>
                        </div>
                      )}
                      {ret.returnInstructions && (
                        <div className="p-3 rounded-xl bg-stone-50 border border-stone-200 text-stone-800">
                          <strong>Return Instructions Sent:</strong> {ret.returnInstructions}
                        </div>
                      )}
                      {ret.internalNotes && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950">
                          <strong>Internal Staff Notes:</strong> {ret.internalNotes}
                        </div>
                      )}
                      {ret.adminDisputeNotes && (
                        <div className="p-3 rounded-xl bg-purple-50 border border-purple-200 text-purple-950">
                          <strong>Admin Dispute Notes:</strong> {ret.adminDisputeNotes}
                        </div>
                      )}
                    </div>

                    {/* Refunds attached */}
                    {ret.refunds && ret.refunds.length > 0 && (
                      <div className="space-y-1.5 text-xs">
                        {ret.refunds.map((rf) => (
                          <div
                            key={rf.id}
                            className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <span className="font-mono font-bold text-stone-900">{rf.refundNumber}</span> •{' '}
                              <strong>{rf.status.replace(/_/g, ' ')}</strong> •{' '}
                              <span className="tabular-nums">₱{rf.amount.toFixed(2)}</span>
                              {rf.externalRefundRef && ` (Ref: ${rf.externalRefundRef})`}
                            </div>
                            {(rf.status === 'REQUESTED' || rf.status === 'PENDING_PROVIDER') && (
                              <button
                                type="button"
                                onClick={() => handleVerifyPendingRefund(rf.id)}
                                className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                              >
                                Confirm Manual Payout
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-200">
                      {nextStatuses.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openStatusModal(ret)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer"
                        >
                          Review / Update Status
                        </button>
                      )}

                      {canInspect && (
                        <button
                          type="button"
                          onClick={() => openInspectModal(ret)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5" /> Inspect &amp; Restock
                        </button>
                      )}

                      {canRefund && (
                        <button
                          type="button"
                          onClick={() => openRefundModal(ret)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer"
                        >
                          <DollarSign className="w-3.5 h-3.5" /> Initiate Refund
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PageContainer>

      {/* Update Status Modal */}
      {statusModalReturn && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleStatusSubmit}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Review Return — {statusModalReturn.returnNumber}
              </h3>
              <button
                type="button"
                onClick={() => setStatusModalReturn(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Next Status *</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as ReturnStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
              >
                {getOwnerReturnTransitions(statusModalReturn.status).map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Return Instructions for Customer
              </label>
              <textarea
                rows={2}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                placeholder="Where and how to bring or ship the item back"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Public Note</label>
              <input
                type="text"
                value={publicNotes}
                onChange={(e) => setPublicNotes(e.target.value)}
                placeholder="Visible in customer return history"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Internal Staff Note (Private)
              </label>
              <textarea
                rows={2}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setStatusModalReturn(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingStatus}
                className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {savingStatus && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Decision
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect & Restock Modal */}
      {inspectModalReturn && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleInspectSubmit}
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Inspect &amp; Restock — {inspectModalReturn.returnNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInspectModalReturn(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {inspectModalReturn.items.map((item) => {
                const state = inspections[item.id] || {
                  outcome: 'RESTOCKABLE',
                  inspectedQuantity: item.quantity,
                  conditionNotes: '',
                  nonRestockableReason: '',
                };
                return (
                  <div key={item.id} className="p-4 rounded-2xl border border-stone-200 bg-stone-50 space-y-3 text-xs">
                    <div className="font-bold text-sm text-stone-900">
                      {item.orderItem?.productName || item.productName} (Qty returned: {item.quantity})
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-stone-700 mb-1">Inspection Outcome *</label>
                        <select
                          value={state.outcome}
                          onChange={(e) =>
                            setInspections((prev) => ({
                              ...prev,
                              [item.id]: { ...state, outcome: e.target.value as ReturnInspectionOutcome },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                        >
                          <option value="RESTOCKABLE">RESTOCKABLE (Add back to stock)</option>
                          <option value="NON_RESTOCKABLE">NON_RESTOCKABLE (Damaged / Do not restock)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-stone-700 mb-1">Inspected Qty *</label>
                        <input
                          type="number"
                          min={0}
                          max={item.quantity}
                          value={state.inspectedQuantity}
                          onChange={(e) =>
                            setInspections((prev) => ({
                              ...prev,
                              [item.id]: {
                                ...state,
                                inspectedQuantity: Math.max(0, Math.min(item.quantity, Number(e.target.value) || 0)),
                              },
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 tabular-nums"
                        />
                      </div>
                    </div>
                    {state.outcome === 'NON_RESTOCKABLE' && (
                      <div>
                        <label className="block font-bold text-rose-800 mb-1">
                          Reason Not Restockable *
                        </label>
                        <input
                          type="text"
                          required
                          value={state.nonRestockableReason}
                          onChange={(e) =>
                            setInspections((prev) => ({
                              ...prev,
                              [item.id]: { ...state, nonRestockableReason: e.target.value },
                            }))
                          }
                          placeholder="e.g. Opened bag / broken ceramic mug"
                          className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white text-stone-900"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block font-bold text-stone-700 mb-1">Condition Notes</label>
                      <input
                        type="text"
                        value={state.conditionNotes}
                        onChange={(e) =>
                          setInspections((prev) => ({
                            ...prev,
                            [item.id]: { ...state, conditionNotes: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-stone-900 cursor-pointer">
              <input
                type="checkbox"
                checked={acceptReturn}
                onChange={(e) => setAcceptReturn(e.target.checked)}
              />
              Accept return after inspection (unlocks refund)
            </label>

            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Internal Inspection Notes
              </label>
              <textarea
                rows={2}
                value={inspectInternalNotes}
                onChange={(e) => setInspectInternalNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>

            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setInspectModalReturn(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingInspection}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {savingInspection && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Inspection &amp; Stock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Modal */}
      {refundReturn && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleRefundSubmit}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Refund Return — {refundReturn.returnNumber}
              </h3>
              <button
                type="button"
                onClick={() => setRefundReturn(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Refund Type</label>
                <select
                  value={refundType}
                  onChange={(e) => setRefundType(e.target.value as RefundType)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs bg-white text-stone-900"
                >
                  <option value="ITEM_LEVEL">Item Level</option>
                  <option value="PARTIAL">Partial</option>
                  <option value="FULL">Full Order</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Refund Amount (₱) *</label>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900 tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Includes Delivery Fee Refund (₱)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={refundDeliveryFee}
                onChange={(e) => setRefundDeliveryFee(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Reason *</label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                External Refund / Payout Ref
              </label>
              <input
                type="text"
                value={refundExtRef}
                onChange={(e) => setRefundExtRef(e.target.value)}
                placeholder="Required if marking verified now"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm font-mono text-stone-900"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={markVerified}
                onChange={(e) => setMarkVerified(e.target.checked)}
              />
              Confirm payout now as MANUAL_VERIFIED
            </label>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setRefundReturn(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingRefund}
                className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {savingRefund && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Record Refund
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Photo Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <img
            src={previewPhoto}
            alt="Return evidence preview"
            className="max-w-full max-h-[85vh] rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </MainLayout>
  );
}
