import React, { useEffect, useState } from 'react';
import {
  Truck,
  Search,
  RefreshCw,
  Loader2,
  Eye,
  X,
  RotateCcw,
  ShieldCheck,
  DollarSign,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { storeService } from '@/services/storeService';
import {
  CafeOrder,
  CafeReturnRequest,
  FulfillmentAnalyticsSummary,
  FulfillmentMethod,
  FulfillmentStatus,
  OrderPaymentStatus,
  RefundType,
  ReturnStatus,
} from '@/types/store';
import toast from 'react-hot-toast';

const RETURN_STATUS_OPTIONS: ReturnStatus[] = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'RETURN_INSTRUCTIONS_SENT',
  'ITEM_IN_TRANSIT',
  'ITEM_RECEIVED',
  'INSPECTION_REQUIRED',
  'ACCEPTED',
  'REFUND_PENDING',
  'REFUNDED',
  'COMPLETED',
  'CANCELLED',
];

const FULFILLMENT_STATUS_OPTIONS: FulfillmentStatus[] = [
  'UNFULFILLED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'READY_FOR_DISPATCH',
  'OUT_FOR_DELIVERY',
  'SHIPPED',
  'DELIVERED',
  'PICKED_UP',
  'FULFILLMENT_FAILED',
  'CANCELLED',
];

export default function AdminOrdersPage() {
  const [summary, setSummary] = useState<FulfillmentAnalyticsSummary | null>(null);
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<FulfillmentMethod | ''>('');
  const [fulfillmentFilter, setFulfillmentFilter] = useState<FulfillmentStatus | ''>('');
  const [paymentFilter, setPaymentFilter] = useState<OrderPaymentStatus | ''>('');
  const [hasReturnOnly, setHasReturnOnly] = useState(false);

  // Detail modal
  const [selectedOrder, setSelectedOrder] = useState<CafeOrder | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Admin fulfillment override form
  const [overrideStatus, setOverrideStatus] = useState<FulfillmentStatus>('PREPARING');
  const [overrideNote, setOverrideNote] = useState('');
  const [savingFulfillment, setSavingFulfillment] = useState(false);

  // Admin return dispute override modal
  const [disputeReturn, setDisputeReturn] = useState<CafeReturnRequest | null>(null);
  const [disputeStatus, setDisputeStatus] = useState<ReturnStatus>('APPROVED');
  const [disputePublicNotes, setDisputePublicNotes] = useState('');
  const [disputeInstructions, setDisputeInstructions] = useState('');
  const [disputeAdminNotes, setDisputeAdminNotes] = useState('');
  const [savingDispute, setSavingDispute] = useState(false);

  // Admin refund modal
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundType, setRefundType] = useState<RefundType>('PARTIAL');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundExtRef, setRefundExtRef] = useState('');
  const [refundMarkVerified, setRefundMarkVerified] = useState(true);
  const [savingRefund, setSavingRefund] = useState(false);

  useEffect(() => {
    loadData();
  }, [page, methodFilter, fulfillmentFilter, paymentFilter, hasReturnOnly]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [ordersRes, summaryRes] = await Promise.all([
        storeService.getAdminOrders({
          search: search.trim() || undefined,
          fulfillmentMethod: methodFilter || undefined,
          fulfillmentStatus: fulfillmentFilter || undefined,
          paymentStatus: paymentFilter || undefined,
          hasReturn: hasReturnOnly || undefined,
          page,
          limit: 15,
        }),
        storeService.getAdminFulfillmentAnalytics(),
      ]);
      if (ordersRes.success && ordersRes.data) {
        setOrders(ordersRes.data.orders);
        setTotalPages(ordersRes.data.totalPages || 1);
        setTotal(ordersRes.data.total || 0);
      }
      if (summaryRes.success && summaryRes.data) {
        setSummary(summaryRes.data);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load orders overview');
    } finally {
      setLoading(false);
    }
  };

  const openOrderDetail = async (orderId: string) => {
    setLoadingDetail(true);
    try {
      const res = await storeService.getAdminOrderDetail(orderId);
      if (res.success && res.data) {
        setSelectedOrder(res.data);
        setOverrideStatus(res.data.fulfillmentStatus || 'PREPARING');
        setOverrideNote('');
        setShowRefundForm(false);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load order detail');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleFulfillmentOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    setSavingFulfillment(true);
    try {
      await storeService.adminTransitionFulfillment(selectedOrder.id, {
        fulfillmentStatus: overrideStatus,
        description: overrideNote.trim() || undefined,
        internalNotes: overrideNote.trim() || 'Admin fulfillment intervention',
      });
      toast.success('Fulfillment status updated');
      await openOrderDetail(selectedOrder.id);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Transition failed');
    } finally {
      setSavingFulfillment(false);
    }
  };

  const handleDisputeOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeReturn) return;
    setSavingDispute(true);
    try {
      await storeService.adminOverrideReturnDispute(disputeReturn.id, {
        status: disputeStatus,
        returnInstructions: disputeInstructions.trim() || undefined,
        publicNotes: disputePublicNotes.trim() || undefined,
        adminDisputeNotes: disputeAdminNotes.trim() || undefined,
      });
      toast.success(`Return ${disputeReturn.returnNumber} updated by Admin`);
      setDisputeReturn(null);
      if (selectedOrder) await openOrderDetail(selectedOrder.id);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to apply dispute override');
    } finally {
      setSavingDispute(false);
    }
  };

  const handleAdminRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrder) return;
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Refund amount must be positive');
      return;
    }
    setSavingRefund(true);
    try {
      await storeService.adminInitiateRefund(selectedOrder.id, {
        refundType,
        amount: amt,
        reason: refundReason.trim() || 'Admin dispute refund',
        externalRefundRef: refundExtRef.trim() || undefined,
        markAsManualVerified: refundMarkVerified,
        idempotencyKey: `ADM-REF-${selectedOrder.id}-${Date.now()}`,
      });
      toast.success('Admin refund recorded');
      setShowRefundForm(false);
      await openOrderDetail(selectedOrder.id);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Refund failed');
    } finally {
      setSavingRefund(false);
    }
  };

  const handleVerifyRefund = async (refundId: string) => {
    try {
      await storeService.adminConfirmManualRefund(refundId, {
        externalRefundRef: `ADM-${Date.now().toString().slice(-6)}`,
        notes: 'Verified by platform administrator',
      });
      toast.success('Refund verified');
      if (selectedOrder) await openOrderDetail(selectedOrder.id);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Could not verify refund');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#ea580c]">
            Admin Order &amp; Dispute Oversight
          </p>
          <h1 className="text-2xl sm:text-3xl font-serif font-bold text-stone-900">
            Orders, Fulfillment &amp; Returns ({total})
          </h1>
          <p className="text-sm text-stone-600">
            Monitor cross-cafe fulfillment SLAs, failed deliveries, return disputes, and refund records.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-stone-300 bg-white text-xs font-bold text-stone-800 hover:bg-stone-50 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Platform KPI Summary */}
      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-stone-500">Pickup Completion</div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums mt-1">
              {summary.pickupCompletionRate}%
            </div>
            <div className="text-xs text-stone-600 tabular-nums">
              {summary.ordersByFulfillmentMethod.CUSTOMER_PICKUP} pickup orders
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-stone-500">Delivery Completion</div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums mt-1">
              {summary.deliveryCompletionRate}%
            </div>
            <div className="text-xs text-stone-600 tabular-nums">
              {summary.ordersByFulfillmentMethod.LOCAL_DELIVERY} local • {summary.ordersByFulfillmentMethod.SHIPPING} shipping
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-stone-500">Failed Deliveries</div>
            <div className="text-2xl font-extrabold text-rose-700 tabular-nums mt-1">
              {summary.failedDeliveriesCount}
            </div>
            <div className="text-xs text-stone-600 tabular-nums">
              Avg {summary.averageFulfillmentHours}h fulfillment
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-stone-500">Return Approval</div>
            <div className="text-2xl font-extrabold text-stone-900 tabular-nums mt-1">
              {summary.returnApprovalRate}%
            </div>
            <div className="text-xs text-stone-600 tabular-nums">
              {summary.returnsCount} total returns
            </div>
          </div>
          <div className="bg-white border border-stone-200 rounded-2xl p-4">
            <div className="text-[11px] font-bold uppercase text-stone-500">Restocked Units</div>
            <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
              {summary.restockedQuantities}
            </div>
            <div className="text-xs text-stone-600 tabular-nums">
              {summary.nonRestockableQuantities} non-restockable
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-white border border-stone-200 rounded-2xl p-4">
        <div className="lg:col-span-2 relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setPage(1);
                loadData();
              }
            }}
            placeholder="Search order #, customer email, or cafe..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
          />
        </div>

        <select
          value={methodFilter}
          onChange={(e) => {
            setMethodFilter(e.target.value as any);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
        >
          <option value="">All Methods</option>
          <option value="CAFE_PICKUP">Pickup</option>
          <option value="LOCAL_DELIVERY">Local Delivery</option>
          <option value="SHIPPING">Shipping</option>
        </select>

        <select
          value={fulfillmentFilter}
          onChange={(e) => {
            setFulfillmentFilter(e.target.value as any);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
        >
          <option value="">All Fulfillment Statuses</option>
          {FULFILLMENT_STATUS_OPTIONS.map((st) => (
            <option key={st} value={st}>
              {st.replace(/_/g, ' ')}
            </option>
          ))}
        </select>

        <select
          value={paymentFilter}
          onChange={(e) => {
            setPaymentFilter(e.target.value as any);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
        >
          <option value="">All Payment Statuses</option>
          <option value="PAID">Paid</option>
          <option value="PENDING">Pending</option>
          <option value="REFUNDED">Refunded</option>
          <option value="FAILED">Failed</option>
        </select>

        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 cursor-pointer">
          <input
            type="checkbox"
            checked={hasReturnOnly}
            onChange={(e) => {
              setHasReturnOnly(e.target.checked);
              setPage(1);
            }}
          />
          With Returns Only
        </label>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#ea580c]" />
          </div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-600">
            No store orders found matching these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-stone-100 border-b border-stone-200 text-stone-700 font-bold uppercase">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Cafe</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Method</th>
                  <th className="px-4 py-3">Fulfillment</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Returns</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200 text-stone-800">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-stone-50">
                    <td className="px-4 py-3 font-mono font-bold text-stone-900 whitespace-nowrap">
                      {order.orderNumber}
                    </td>
                    <td className="px-4 py-3 font-semibold">{order.cafe?.name || '—'}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{order.customer?.name || order.customerName}</div>
                      <div className="text-[11px] text-stone-500">{order.customer?.email || order.customerEmail}</div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{order.fulfillmentMethod.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 whitespace-nowrap font-bold">
                      {(order.fulfillmentStatus || 'UNFULFILLED').replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{order.paymentStatus}</td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">
                      ₱{order.totalAmount.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      {order.returnRequests && order.returnRequests.length > 0 ? (
                        <span className="inline-flex items-center gap-1 font-bold text-amber-800">
                          <RotateCcw className="w-3 h-3" /> {order.returnRequests.length}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openOrderDetail(order.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-stone-900 text-white font-bold hover:bg-stone-700 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="p-2 rounded-xl border border-stone-300 bg-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold text-stone-800 tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="p-2 rounded-xl border border-stone-300 bg-white disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Order & Dispute Inspection Modal */}
      {(selectedOrder || loadingDetail) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-6 shadow-2xl">
            {loadingDetail || !selectedOrder ? (
              <div className="py-12 flex justify-center">
                <Loader2 className="w-7 h-7 animate-spin text-[#ea580c]" />
              </div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-stone-200 pb-4">
                  <div>
                    <h2 className="text-xl font-serif font-bold text-stone-900">
                      Order <span className="font-mono">{selectedOrder.orderNumber}</span> — {selectedOrder.cafe?.name}
                    </h2>
                    <p className="text-xs text-stone-600 tabular-nums">
                      Customer: {selectedOrder.customer?.name} ({selectedOrder.customer?.email}) • Total: ₱
                      {selectedOrder.totalAmount.toFixed(2)} • Refunded: ₱
                      {Number(selectedOrder.totalRefundedAmount ?? 0).toFixed(2)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOrder(null)}
                    className="p-1.5 text-stone-500 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Fulfillment Override Control */}
                <form
                  onSubmit={handleFulfillmentOverride}
                  className="p-4 rounded-2xl border border-stone-200 bg-stone-50 space-y-3"
                >
                  <div className="text-xs font-bold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#ea580c]" /> Admin Fulfillment Intervention
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={overrideStatus}
                      onChange={(e) => setOverrideStatus(e.target.value as FulfillmentStatus)}
                      className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-bold text-stone-900"
                    >
                      {FULFILLMENT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={overrideNote}
                      onChange={(e) => setOverrideNote(e.target.value)}
                      placeholder="Intervention reason / tracking note"
                      className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                    />
                    <button
                      type="submit"
                      disabled={savingFulfillment}
                      className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer"
                    >
                      {savingFulfillment ? 'Updating...' : 'Apply Status'}
                    </button>
                  </div>
                </form>

                {/* Return Requests & Dispute Resolution */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-800">
                      Return Requests ({selectedOrder.returnRequests?.length || 0})
                    </h3>
                    {selectedOrder.paymentStatus === 'PAID' && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowRefundForm((s) => !s);
                          setRefundAmount(
                            String(
                              Math.max(
                                0,
                                selectedOrder.totalAmount - (selectedOrder.totalRefundedAmount ?? 0)
                              )
                            )
                          );
                          setRefundReason('Admin dispute refund');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-bold text-stone-800 hover:border-stone-900 cursor-pointer"
                      >
                        <DollarSign className="w-3.5 h-3.5" /> Issue Admin Refund
                      </button>
                    )}
                  </div>

                  {showRefundForm && (
                    <form
                      onSubmit={handleAdminRefund}
                      className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 space-y-3 text-xs"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <select
                          value={refundType}
                          onChange={(e) => setRefundType(e.target.value as RefundType)}
                          className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                        >
                          <option value="PARTIAL">Partial</option>
                          <option value="FULL">Full</option>
                          <option value="ITEM_LEVEL">Item Level</option>
                          <option value="DELIVERY_FEE">Delivery Fee</option>
                        </select>
                        <input
                          type="number"
                          min={0.01}
                          step="0.01"
                          required
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          placeholder="Amount"
                          className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900 tabular-nums"
                        />
                        <input
                          type="text"
                          value={refundExtRef}
                          onChange={(e) => setRefundExtRef(e.target.value)}
                          placeholder="External Ref"
                          className="px-3 py-2 rounded-xl border border-stone-300 bg-white font-mono text-stone-900"
                        />
                      </div>
                      <input
                        type="text"
                        required
                        value={refundReason}
                        onChange={(e) => setRefundReason(e.target.value)}
                        placeholder="Reason for refund"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-stone-900"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 font-semibold text-stone-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={refundMarkVerified}
                            onChange={(e) => setRefundMarkVerified(e.target.checked)}
                          />
                          Mark as MANUAL_VERIFIED immediately
                        </label>
                        <button
                          type="submit"
                          disabled={savingRefund}
                          className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          {savingRefund ? 'Saving...' : 'Submit Refund'}
                        </button>
                      </div>
                    </form>
                  )}

                  {selectedOrder.returnRequests && selectedOrder.returnRequests.length > 0 ? (
                    selectedOrder.returnRequests.map((ret) => (
                      <div key={ret.id} className="p-4 rounded-2xl border border-stone-200 space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-bold text-stone-900">{ret.returnNumber}</span> •{' '}
                            <strong>{ret.status.replace(/_/g, ' ')}</strong> •{' '}
                            <span>{ret.reason.replace(/_/g, ' ')}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setDisputeReturn(ret);
                              setDisputeStatus(ret.status);
                              setDisputePublicNotes('');
                              setDisputeInstructions(ret.returnInstructions || '');
                              setDisputeAdminNotes(ret.adminDisputeNotes || '');
                            }}
                            className="px-3 py-1 rounded-lg bg-[#ea580c] text-white font-bold cursor-pointer"
                          >
                            Dispute Override
                          </button>
                        </div>
                        <p className="text-stone-700">{ret.description}</p>
                        {ret.adminDisputeNotes && (
                          <div className="p-2 rounded bg-purple-50 border border-purple-200 text-purple-950">
                            <strong>Admin Note:</strong> {ret.adminDisputeNotes}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-stone-500">No returns filed on this order.</p>
                  )}
                </div>

                {/* Refunds List */}
                {selectedOrder.refunds && selectedOrder.refunds.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-800">
                      Refunds
                    </h3>
                    {selectedOrder.refunds.map((rf) => (
                      <div
                        key={rf.id}
                        className="p-3 rounded-xl border border-stone-200 bg-stone-50 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-bold">{rf.refundNumber}</span> •{' '}
                          <strong>{rf.status}</strong> • ₱{rf.amount.toFixed(2)} • {rf.reason}
                        </div>
                        {(rf.status === 'REQUESTED' || rf.status === 'PENDING_PROVIDER') && (
                          <button
                            type="button"
                            onClick={() => handleVerifyRefund(rf.id)}
                            className="px-3 py-1 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
                          >
                            Verify Payout
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Tracking Timeline */}
                {selectedOrder.trackingEvents && selectedOrder.trackingEvents.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-stone-800">
                      Tracking Events
                    </h3>
                    {selectedOrder.trackingEvents.map((ev) => (
                      <div key={ev.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-0.5">
                        <div className="flex justify-between font-bold text-stone-900">
                          <span>{ev.eventType.replace(/_/g, ' ')}</span>
                          <span className="text-stone-500 font-normal tabular-nums">
                            {new Date(ev.createdAt).toLocaleString('en-PH')}
                          </span>
                        </div>
                        <p className="text-stone-700">{ev.description}</p>
                        {ev.internalNotes && (
                          <p className="text-amber-900">Internal: {ev.internalNotes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Admin Dispute Override Modal */}
      {disputeReturn && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleDisputeOverride}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Dispute Resolution — {disputeReturn.returnNumber}
              </h3>
              <button
                type="button"
                onClick={() => setDisputeReturn(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Set Return Status *</label>
              <select
                value={disputeStatus}
                onChange={(e) => setDisputeStatus(e.target.value as ReturnStatus)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white text-stone-900"
              >
                {RETURN_STATUS_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    {st.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Public Decision Note</label>
              <input
                type="text"
                value={disputePublicNotes}
                onChange={(e) => setDisputePublicNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Return Instructions</label>
              <input
                type="text"
                value={disputeInstructions}
                onChange={(e) => setDisputeInstructions(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Admin Dispute Resolution Notes *
              </label>
              <textarea
                rows={3}
                required
                value={disputeAdminNotes}
                onChange={(e) => setDisputeAdminNotes(e.target.value)}
                placeholder="Document escalation decision and evidence review"
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setDisputeReturn(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingDispute}
                className="px-4 py-2 rounded-xl bg-[#ea580c] text-white text-xs font-bold cursor-pointer"
              >
                {savingDispute ? 'Applying...' : 'Apply Override'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
