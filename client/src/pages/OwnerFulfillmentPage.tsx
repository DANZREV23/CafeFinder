import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  KeyRound,
  Truck,
  Navigation,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  Clock,
  X,
  RotateCcw,
  Plus,
  DollarSign,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { ownerService } from '@/services/ownerService';
import { storeService } from '@/services/storeService';
import {
  CafeOrder,
  DeliveryTrackingEventType,
  FulfillmentMethod,
  FulfillmentStatus,
  RefundType,
} from '@/types/store';
import toast from 'react-hot-toast';

type QueueKey =
  | 'ALL'
  | 'NEW_ORDERS'
  | 'PREPARING'
  | 'PICKUP_READY'
  | 'DELIVERY_DISPATCH'
  | 'IN_TRANSIT'
  | 'COMPLETED'
  | 'FAILED';

function getNextFulfillmentStatuses(
  current: FulfillmentStatus | undefined,
  method: FulfillmentMethod
): FulfillmentStatus[] {
  const st = current || 'UNFULFILLED';
  switch (st) {
    case 'UNFULFILLED':
      return ['PREPARING', 'CANCELLED'];
    case 'PREPARING':
      if (method === 'CAFE_PICKUP') return ['READY_FOR_PICKUP', 'FULFILLMENT_FAILED', 'CANCELLED'];
      if (method === 'LOCAL_DELIVERY') return ['READY_FOR_DISPATCH', 'SHIPPED', 'FULFILLMENT_FAILED', 'CANCELLED'];
      return ['SHIPPED', 'FULFILLMENT_FAILED', 'CANCELLED'];
    case 'READY_FOR_PICKUP':
      return ['FULFILLMENT_FAILED', 'CANCELLED'];
    case 'READY_FOR_DISPATCH':
      return ['OUT_FOR_DELIVERY', 'FULFILLMENT_FAILED', 'CANCELLED'];
    case 'OUT_FOR_DELIVERY':
    case 'SHIPPED':
      return ['DELIVERED', 'FULFILLMENT_FAILED'];
    case 'FULFILLMENT_FAILED':
      return ['PREPARING', 'READY_FOR_DISPATCH', 'CANCELLED'];
    default:
      return [];
  }
}

const TRACKING_EVENT_OPTIONS: DeliveryTrackingEventType[] = [
  'ORDER_PREPARING',
  'READY_FOR_PICKUP',
  'READY_FOR_DISPATCH',
  'DRIVER_ASSIGNED',
  'PICKED_UP_BY_DRIVER',
  'OUT_FOR_DELIVERY',
  'DELIVERY_ATTEMPTED',
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURNED_TO_CAFE',
  'CARRIER_SHIPPED',
];

export default function OwnerFulfillmentPage() {
  const [cafes, setCafes] = useState<any[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState('');
  const [loadingCafes, setLoadingCafes] = useState(true);

  const [queue, setQueue] = useState<QueueKey>('ALL');
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<FulfillmentMethod | ''>('');
  const [orders, setOrders] = useState<CafeOrder[]>([]);
  const [counts, setCounts] = useState({
    newOrders: 0,
    preparing: 0,
    pickupReady: 0,
    awaitingDispatch: 0,
    inTransit: 0,
    failed: 0,
    openReturns: 0,
    pendingRefunds: 0,
  });
  const [loading, setLoading] = useState(false);

  // Verify pickup code modal
  const [pickupModalOrder, setPickupModalOrder] = useState<CafeOrder | null>(null);
  const [pickupCodeInput, setPickupCodeInput] = useState('');
  const [pickupVerifyNote, setPickupVerifyNote] = useState('');
  const [verifyingPickup, setVerifyingPickup] = useState(false);

  // Transition modal
  const [transitionOrder, setTransitionOrder] = useState<CafeOrder | null>(null);
  const [nextStatus, setNextStatus] = useState<FulfillmentStatus>('PREPARING');
  const [transDesc, setTransDesc] = useState('');
  const [transLocation, setTransLocation] = useState('');
  const [transTracking, setTransTracking] = useState('');
  const [transCarrier, setTransCarrier] = useState('');
  const [transInternalNotes, setTransInternalNotes] = useState('');
  const [submittingTransition, setSubmittingTransition] = useState(false);

  // Add tracking event modal
  const [trackingOrder, setTrackingOrder] = useState<CafeOrder | null>(null);
  const [eventType, setEventType] = useState<DeliveryTrackingEventType>('DRIVER_ASSIGNED');
  const [eventDesc, setEventDesc] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventInternalNotes, setEventInternalNotes] = useState('');
  const [eventPublic, setEventPublic] = useState(true);
  const [submittingEvent, setSubmittingEvent] = useState(false);

  // Refund modal
  const [refundOrder, setRefundOrder] = useState<CafeOrder | null>(null);
  const [refundType, setRefundType] = useState<RefundType>('PARTIAL');
  const [refundAmount, setRefundAmount] = useState<string>('');
  const [refundDeliveryFee, setRefundDeliveryFee] = useState<string>('0');
  const [refundReason, setRefundReason] = useState('');
  const [refundExtRef, setRefundExtRef] = useState('');
  const [markManualVerified, setMarkManualVerified] = useState(true);
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Timeline detail drawer
  const [detailOrder, setDetailOrder] = useState<CafeOrder | null>(null);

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
    if (selectedCafeId) loadQueue();
  }, [selectedCafeId, queue, methodFilter]);

  const loadQueue = async () => {
    if (!selectedCafeId) return;
    setLoading(true);
    try {
      const res = await storeService.getFulfillmentQueue(selectedCafeId, {
        queue,
        fulfillmentMethod: methodFilter || undefined,
        search: search.trim() || undefined,
        limit: 50,
      });
      if (res.success && res.data) {
        setOrders(res.data.orders);
        setCounts(res.data.counts);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load fulfillment queue');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupModalOrder || !pickupCodeInput.trim()) return;
    setVerifyingPickup(true);
    try {
      await storeService.verifyPickupCode(pickupModalOrder.id, {
        code: pickupCodeInput.trim().toUpperCase(),
        note: pickupVerifyNote.trim() || undefined,
      });
      toast.success(`Pickup verified for ${pickupModalOrder.orderNumber}!`);
      setPickupModalOrder(null);
      setPickupCodeInput('');
      setPickupVerifyNote('');
      await loadQueue();
    } catch (err: any) {
      toast.error(err?.message || 'Verification failed');
    } finally {
      setVerifyingPickup(false);
    }
  };

  const openTransitionModal = (order: CafeOrder) => {
    const valid = getNextFulfillmentStatuses(order.fulfillmentStatus, order.fulfillmentMethod);
    if (valid.length === 0) {
      toast.error('No further transitions available for this order.');
      return;
    }
    setTransitionOrder(order);
    setNextStatus(valid[0]);
    setTransDesc('');
    setTransLocation('');
    setTransTracking(order.trackingNumber || '');
    setTransCarrier(order.carrierName || order.shippingCarrier || '');
    setTransInternalNotes('');
  };

  const handleTransitionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transitionOrder) return;
    setSubmittingTransition(true);
    try {
      await storeService.transitionFulfillmentStatus(transitionOrder.id, {
        fulfillmentStatus: nextStatus,
        description: transDesc.trim() || undefined,
        location: transLocation.trim() || undefined,
        trackingNumber: transTracking.trim() || undefined,
        carrierName: transCarrier.trim() || undefined,
        internalNotes: transInternalNotes.trim() || undefined,
      });
      toast.success(`Order ${transitionOrder.orderNumber} moved to ${nextStatus.replace(/_/g, ' ')}`);
      setTransitionOrder(null);
      await loadQueue();
    } catch (err: any) {
      toast.error(err?.message || 'Fulfillment transition failed');
    } finally {
      setSubmittingTransition(false);
    }
  };

  const handleAddTrackingEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackingOrder || !eventDesc.trim()) return;
    setSubmittingEvent(true);
    try {
      await storeService.addTrackingEvent(trackingOrder.id, {
        eventType,
        description: eventDesc.trim(),
        location: eventLocation.trim() || undefined,
        internalNotes: eventInternalNotes.trim() || undefined,
        isPublic: eventPublic,
      });
      toast.success('Tracking event recorded');
      setTrackingOrder(null);
      await loadQueue();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record tracking event');
    } finally {
      setSubmittingEvent(false);
    }
  };

  const handleInitiateRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundOrder) return;
    const amt = Number(refundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Refund amount must be greater than zero');
      return;
    }
    if (refundReason.trim().length < 3) {
      toast.error('Please enter a refund reason');
      return;
    }
    setSubmittingRefund(true);
    try {
      await storeService.initiateRefund(refundOrder.id, {
        refundType,
        amount: amt,
        deliveryFeeRefunded: Number(refundDeliveryFee || 0),
        reason: refundReason.trim(),
        externalRefundRef: refundExtRef.trim() || undefined,
        markAsManualVerified: markManualVerified,
        idempotencyKey: `REF-${refundOrder.id}-${Date.now()}`,
      });
      toast.success('Refund recorded successfully');
      setRefundOrder(null);
      await loadQueue();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to record refund');
    } finally {
      setSubmittingRefund(false);
    }
  };

  const queueTabs: Array<{ key: QueueKey; label: string; count?: number }> = [
    { key: 'ALL', label: 'All Orders' },
    { key: 'NEW_ORDERS', label: 'New', count: counts.newOrders },
    { key: 'PREPARING', label: 'Preparing', count: counts.preparing },
    { key: 'PICKUP_READY', label: 'Pickup Ready', count: counts.pickupReady },
    { key: 'DELIVERY_DISPATCH', label: 'Awaiting Dispatch', count: counts.awaitingDispatch },
    { key: 'IN_TRANSIT', label: 'In Transit', count: counts.inTransit },
    { key: 'COMPLETED', label: 'Completed' },
    { key: 'FAILED', label: 'Failed / Issues', count: counts.failed },
  ];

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
                Owner Fulfillment Operations
              </p>
              <h1 className="text-3xl font-serif font-bold text-stone-900">
                Fulfillment Queue &amp; Delivery Dispatch
              </h1>
              <p className="text-sm text-stone-600">
                Verify customer pickup codes, dispatch local deliveries, record tracking milestones, and manage order refunds.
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
                to="/owner/returns"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-xs font-bold text-stone-900 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 text-brand-coffee" />
                Returns ({counts.openReturns})
              </Link>
              <Link
                to="/owner/store"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold whitespace-nowrap shrink-0"
              >
                Store &amp; Settings
              </Link>
            </div>
          </div>

          {/* Queue Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {queueTabs.map((t) => {
              const active = queue === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setQueue(t.key)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border cursor-pointer ${
                    active
                      ? 'bg-brand-coffee text-white border-brand-coffee'
                      : 'bg-white text-stone-800 border-stone-200 hover:border-brand-coffee'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count !== undefined && t.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-stone-200 rounded-2xl p-4">
            <div className="flex flex-1 min-w-[240px] gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadQueue()}
                  placeholder="Search order number, customer, tracking..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
                />
              </div>
              <button
                type="button"
                onClick={loadQueue}
                className="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-bold cursor-pointer"
              >
                Search
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-900 bg-white"
              >
                <option value="">All Fulfillment Methods</option>
                <option value="CAFE_PICKUP">Customer Pickup</option>
                <option value="LOCAL_DELIVERY">Local Delivery</option>
                <option value="SHIPPING">Courier Shipping</option>
              </select>
              <button
                type="button"
                onClick={loadQueue}
                className="p-2 rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-50 cursor-pointer"
                aria-label="Refresh queue"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Order Cards */}
          {loading ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-7 h-7 animate-spin text-brand-coffee" />
            </div>
          ) : orders.length === 0 ? (
            <div className="bg-white border border-dashed border-stone-300 rounded-3xl p-12 text-center text-sm text-stone-600">
              No orders match this fulfillment queue filter.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => {
                const validNext = getNextFulfillmentStatuses(
                  order.fulfillmentStatus,
                  order.fulfillmentMethod
                );
                const canVerifyPickup =
                  order.fulfillmentMethod === 'CAFE_PICKUP' &&
                  order.fulfillmentStatus !== 'PICKED_UP' &&
                  order.fulfillmentStatus !== 'CANCELLED' &&
                  !order.pickupVerifiedAt;

                return (
                  <div
                    key={order.id}
                    className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-stone-200">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-base text-stone-900">
                            {order.orderNumber}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-950 text-xs font-bold">
                            {(order.fulfillmentStatus || 'UNFULFILLED').replace(/_/g, ' ')}
                          </span>
                          <span className="text-xs font-semibold text-stone-700 inline-flex items-center gap-1">
                            {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                              <>
                                <Store className="w-3.5 h-3.5 text-brand-coffee" /> Pickup
                              </>
                            ) : order.fulfillmentMethod === 'LOCAL_DELIVERY' ? (
                              <>
                                <Navigation className="w-3.5 h-3.5 text-brand-coffee" /> Local Delivery
                              </>
                            ) : (
                              <>
                                <Truck className="w-3.5 h-3.5 text-brand-coffee" /> Shipping
                              </>
                            )}
                          </span>
                          <span className="text-xs font-semibold text-stone-600">
                            • Payment: {order.paymentStatus}
                          </span>
                          {order.fulfillmentOverdueFlaggedAt && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                              <AlertTriangle className="w-3.5 h-3.5" /> Overdue Flagged
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-stone-600 tabular-nums">
                          {order.customer?.name || order.customerName} ({order.customer?.email || order.customerEmail}) •{' '}
                          {new Date(order.createdAt).toLocaleString('en-PH')}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-lg font-extrabold text-stone-900 tabular-nums">
                          ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </div>
                        {(order.totalRefundedAmount ?? 0) > 0 && (
                          <div className="text-xs font-bold text-rose-700 tabular-nums">
                            Refunded: ₱{Number(order.totalRefundedAmount).toFixed(2)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-1">
                        {order.items.map((it) => (
                          <div key={it.id} className="text-stone-900 font-medium">
                            {it.quantity} × {it.productName}
                            {it.variantName ? ` (${it.variantName})` : ''}
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1 text-stone-700">
                        {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                          <>
                            {order.pickupSlotStart && (
                              <div className="flex items-center gap-1 font-semibold text-stone-900 tabular-nums">
                                <Clock className="w-3.5 h-3.5 text-brand-coffee" />
                                Window:{' '}
                                {new Date(order.pickupSlotStart).toLocaleString('en-PH', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                  timeZone: order.pickupTimezone || 'Asia/Manila',
                                })}
                              </div>
                            )}
                            {order.pickupCodeHint && (
                              <div className="font-mono">Pickup Hint: {order.pickupCodeHint}</div>
                            )}
                            {order.pickupVerifiedAt && (
                              <div className="text-emerald-700 font-bold flex items-center gap-1 tabular-nums">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Picked up {new Date(order.pickupVerifiedAt).toLocaleString('en-PH')}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            {order.deliveryZoneName && (
                              <div className="font-bold text-brand-coffee">Zone: {order.deliveryZoneName}</div>
                            )}
                            <div>
                              <strong>{order.shippingRecipient}</strong> • {order.shippingPhone}
                            </div>
                            <div className="flex items-start gap-1">
                              <MapPin className="w-3.5 h-3.5 text-brand-coffee shrink-0 mt-0.5" />
                              <span>
                                {order.shippingAddressLine1}
                                {order.shippingAddressLine2 ? `, ${order.shippingAddressLine2}` : ''},{' '}
                                {order.shippingCity} {order.shippingPostalCode}
                              </span>
                            </div>
                            {order.trackingNumber && (
                              <div className="font-mono font-bold text-sky-800">
                                {order.carrierName || order.shippingCarrier} #{order.trackingNumber}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-200">
                      {canVerifyPickup && (
                        <button
                          type="button"
                          onClick={() => {
                            setPickupModalOrder(order);
                            setPickupCodeInput('');
                            setPickupVerifyNote('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <KeyRound className="w-3.5 h-3.5" /> Verify Pickup Code
                        </button>
                      )}

                      {validNext.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openTransitionModal(order)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Advance Fulfillment
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setTrackingOrder(order);
                          setEventType('DRIVER_ASSIGNED');
                          setEventDesc('');
                          setEventLocation('');
                          setEventInternalNotes('');
                          setEventPublic(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-stone-900 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Tracking Event
                      </button>

                      {order.paymentStatus === 'PAID' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundOrder(order);
                            setRefundType('PARTIAL');
                            setRefundAmount(
                              String(
                                Math.max(0, order.totalAmount - (order.totalRefundedAmount ?? 0))
                              )
                            );
                            setRefundDeliveryFee('0');
                            setRefundReason('');
                            setRefundExtRef('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:border-brand-coffee text-stone-900 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <DollarSign className="w-3.5 h-3.5" /> Issue Refund
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setDetailOrder(order)}
                        className="ml-auto text-xs font-bold text-brand-coffee hover:underline cursor-pointer"
                      >
                        View Timeline &amp; Notes
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </PageContainer>

      {/* Verify Pickup Code Modal */}
      {pickupModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleVerifyPickup}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Verify Pickup Code — {pickupModalOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setPickupModalOrder(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-600">
              Ask the customer for their pickup code ({pickupModalOrder.pickupCodeHint || 'PK-XXXX-XXXX'}). Locked after 5 invalid attempts for 15 minutes.
            </p>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Pickup Code *</label>
              <input
                type="text"
                required
                value={pickupCodeInput}
                onChange={(e) => setPickupCodeInput(e.target.value.toUpperCase())}
                placeholder="PK-XXXX-XXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 font-mono text-base font-bold uppercase text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Staff Note (Optional)</label>
              <input
                type="text"
                value={pickupVerifyNote}
                onChange={(e) => setPickupVerifyNote(e.target.value)}
                placeholder="Handed to customer / courier at counter"
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setPickupModalOrder(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={verifyingPickup}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {verifyingPickup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Verify &amp; Complete Pickup
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transition Fulfillment Modal */}
      {transitionOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransitionSubmit}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Update Fulfillment — {transitionOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setTransitionOrder(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Next Status *</label>
              <select
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as FulfillmentStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
              >
                {getNextFulfillmentStatuses(
                  transitionOrder.fulfillmentStatus,
                  transitionOrder.fulfillmentMethod
                ).map((s) => (
                  <option key={s} value={s}>
                    {s.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            {(nextStatus === 'SHIPPED' || nextStatus === 'OUT_FOR_DELIVERY') && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Carrier / Driver</label>
                  <input
                    type="text"
                    value={transCarrier}
                    onChange={(e) => setTransCarrier(e.target.value)}
                    placeholder="In-House Rider / LBC"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-stone-800 mb-1">Tracking #</label>
                  <input
                    type="text"
                    value={transTracking}
                    onChange={(e) => setTransTracking(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs font-mono text-stone-900"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Public Update Description
              </label>
              <input
                type="text"
                value={transDesc}
                onChange={(e) => setTransDesc(e.target.value)}
                placeholder="Visible on customer tracking timeline"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Location (Optional)</label>
              <input
                type="text"
                value={transLocation}
                onChange={(e) => setTransLocation(e.target.value)}
                placeholder="e.g. Roastery Dispatch Counter"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Internal Staff Notes (Private)
              </label>
              <textarea
                rows={2}
                value={transInternalNotes}
                onChange={(e) => setTransInternalNotes(e.target.value)}
                placeholder="Never exposed to customer"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setTransitionOrder(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingTransition}
                className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {submittingTransition && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Transition
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Tracking Event Modal */}
      {trackingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddTrackingEvent}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Add Tracking Event — {trackingOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Event Type *</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as DeliveryTrackingEventType)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm text-stone-900 bg-white"
              >
                {TRACKING_EVENT_OPTIONS.map((ev) => (
                  <option key={ev} value={ev}>
                    {ev.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Description *</label>
              <input
                type="text"
                required
                value={eventDesc}
                onChange={(e) => setEventDesc(e.target.value)}
                placeholder="e.g. Assigned to local rider Juan for afternoon route"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">Location (Optional)</label>
              <input
                type="text"
                value={eventLocation}
                onChange={(e) => setEventLocation(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                Internal Notes (Staff Only)
              </label>
              <textarea
                rows={2}
                value={eventInternalNotes}
                onChange={(e) => setEventInternalNotes(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-xs text-stone-900"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={eventPublic}
                onChange={(e) => setEventPublic(e.target.checked)}
              />
              Visible to customer on order tracking timeline
            </label>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setTrackingOrder(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingEvent}
                className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {submittingEvent && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Record Event
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Issue Refund Modal */}
      {refundOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleInitiateRefund}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-lg text-stone-900">
                Issue Refund — {refundOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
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
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-stone-900 bg-white"
                >
                  <option value="PARTIAL">Partial</option>
                  <option value="FULL">Full</option>
                  <option value="ITEM_LEVEL">Item Level</option>
                  <option value="DELIVERY_FEE">Delivery Fee</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-800 mb-1">Amount (₱) *</label>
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
                Includes Delivery Fee Portion (₱)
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
                placeholder="e.g. Item out of stock / damaged in transit"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm text-stone-900"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-800 mb-1">
                External Transfer / Receipt Ref
              </label>
              <input
                type="text"
                value={refundExtRef}
                onChange={(e) => setRefundExtRef(e.target.value)}
                placeholder="Required if marking manually verified"
                className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm font-mono text-stone-900"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-800 cursor-pointer">
              <input
                type="checkbox"
                checked={markManualVerified}
                onChange={(e) => setMarkManualVerified(e.target.checked)}
              />
              Mark refund transfer as manually verified now
            </label>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setRefundOrder(null)}
                className="px-4 py-2 rounded-xl border border-stone-300 text-xs font-bold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingRefund}
                className="px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
              >
                {submittingRefund && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Submit Refund
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Timeline & Internal Notes Modal */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-stone-200 pb-3">
              <h3 className="font-serif font-bold text-xl text-stone-900">
                Fulfillment Timeline — {detailOrder.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="p-1.5 text-stone-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                Tracking Events (Including Staff-Only Internal Notes)
              </h4>
              {!detailOrder.trackingEvents || detailOrder.trackingEvents.length === 0 ? (
                <p className="text-xs text-stone-500">No tracking events recorded yet.</p>
              ) : (
                detailOrder.trackingEvents.map((ev) => (
                  <div key={ev.id} className="p-3 rounded-xl border border-stone-200 bg-stone-50 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-900">
                        {ev.eventType.replace(/_/g, ' ')} {ev.isPublic ? '(Public)' : '(Internal Only)'}
                      </span>
                      <span className="text-stone-500 tabular-nums">
                        {new Date(ev.createdAt).toLocaleString('en-PH')}
                      </span>
                    </div>
                    <p className="text-stone-800">{ev.description}</p>
                    {ev.location && <div className="text-stone-600">Location: {ev.location}</div>}
                    {ev.internalNotes && (
                      <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-950">
                        <strong>Staff Internal Note:</strong> {ev.internalNotes}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
