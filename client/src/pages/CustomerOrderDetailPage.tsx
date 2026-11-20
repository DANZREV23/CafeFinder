import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  Truck,
  Navigation,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Coffee,
  Upload,
  XCircle,
  Receipt,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  RotateCcw,
  Camera,
  X,
  LifeBuoy,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { storeService } from '@/services/storeService';
import {
  CafeOrder,
  CafeStoreSettings,
  ReturnReason,
  ReturnStatus,
} from '@/types/store';
import toast from 'react-hot-toast';

const RETURN_REASON_OPTIONS: Array<{ value: ReturnReason; label: string }> = [
  { value: 'DAMAGED_ITEM', label: 'Damaged Item' },
  { value: 'DEFECTIVE_PRODUCT', label: 'Defective Product' },
  { value: 'WRONG_ITEM', label: 'Wrong Item Received' },
  { value: 'MISSING_ITEM', label: 'Missing Item' },
  { value: 'INCORRECT_DESCRIPTION', label: 'Incorrect Description' },
  { value: 'QUALITY_ISSUE', label: 'Quality Issue' },
  { value: 'OTHER', label: 'Other' },
];

const CANCELLABLE_RETURN_STATUSES: ReturnStatus[] = [
  'REQUESTED',
  'UNDER_REVIEW',
  'APPROVED',
  'RETURN_INSTRUCTIONS_SENT',
];

export default function CustomerOrderDetailPage() {
  const { orderId } = useParams<{ orderId: string }>();

  const [order, setOrder] = useState<CafeOrder | null>(null);
  const [settings, setSettings] = useState<CafeStoreSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Payment proof submission state
  const [proofUrl, setProofUrl] = useState('');
  const [providerRef, setProviderRef] = useState('');
  const [proofNotes, setProofNotes] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  // Cancel confirmation state
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  // Stage 46: Pickup code reveal
  const [revealPickupCode, setRevealPickupCode] = useState(false);

  // Stage 46: Return request modal state
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [selectedReturnQtys, setSelectedReturnQtys] = useState<Record<string, number>>({});
  const [returnReason, setReturnReason] = useState<ReturnReason>('DAMAGED_ITEM');
  const [returnDescription, setReturnDescription] = useState('');
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submittingReturn, setSubmittingReturn] = useState(false);

  // Return customer tracking input per returnId
  const [trackingInputs, setTrackingInputs] = useState<Record<string, string>>({});
  const [busyReturnId, setBusyReturnId] = useState<string | null>(null);

  useEffect(() => {
    if (orderId) {
      loadOrder();
    }
  }, [orderId]);

  const loadOrder = async () => {
    if (!orderId) return;
    setLoading(true);
    setError('');
    try {
      const res = await storeService.getCustomerOrderDetails(orderId);
      if (res.success && res.data) {
        setOrder(res.data);
        if (res.data.cafe?.id) {
          storeService
            .getStoreSettings(res.data.cafe.id)
            .then((sRes) => {
              if (sRes.success && sRes.data) setSettings(sRes.data);
            })
            .catch(() => {});
        }
      } else {
        setError('Order not found');
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load order');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    if (!proofUrl.trim()) {
      toast.error('Please enter a payment receipt link or proof reference URL');
      return;
    }

    setSubmittingProof(true);
    try {
      await storeService.submitPaymentProof(order.id, {
        paymentProofUrl: proofUrl.trim(),
        providerReference: providerRef.trim() || undefined,
        notes: proofNotes.trim() || undefined,
      });
      toast.success('Payment proof submitted for cafe verification!');
      setProofUrl('');
      setProviderRef('');
      setProofNotes('');
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit payment proof');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    setCancelling(true);
    try {
      await storeService.cancelCustomerOrder(order.id, cancelReason.trim() || 'Cancelled by customer');
      toast.success('Order cancelled and reserved stock released');
      setConfirmingCancel(false);
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to cancel order');
    } finally {
      setCancelling(false);
    }
  };

  const handleCopyPickupCode = async () => {
    if (!order?.pickupCode) return;
    try {
      await navigator.clipboard.writeText(order.pickupCode);
      toast.success('Pickup verification code copied');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const openReturnModal = () => {
    if (!order) return;
    const defaults: Record<string, number> = {};
    for (const item of order.items) {
      const remaining =
        item.remainingReturnableQuantity ?? Math.max(0, item.quantity - (item.returnedQuantity ?? 0));
      if (remaining > 0) {
        defaults[item.id] = 0;
      }
    }
    setSelectedReturnQtys(defaults);
    setReturnReason('DAMAGED_ITEM');
    setReturnDescription('');
    setReturnPhotos([]);
    setShowReturnModal(true);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (returnPhotos.length >= 5) {
      toast.error('Maximum 5 photos per return request');
      return;
    }
    setUploadingPhoto(true);
    try {
      const res = await storeService.uploadReturnPhoto(file);
      if (res.success && res.data?.url) {
        setReturnPhotos((prev) => [...prev, res.data.url]);
        toast.success('Photo attached');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload photo');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    const items = Object.entries(selectedReturnQtys)
      .filter(([, qty]) => qty > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));

    if (items.length === 0) {
      toast.error('Please select at least 1 item quantity to return');
      return;
    }
    if (returnDescription.trim().length < 5) {
      toast.error('Please describe the issue (at least 5 characters)');
      return;
    }

    setSubmittingReturn(true);
    try {
      await storeService.createReturnRequest(order.id, {
        reason: returnReason,
        description: returnDescription.trim(),
        items,
        photoUrls: returnPhotos.length > 0 ? returnPhotos : undefined,
        idempotencyKey: `RET-${order.id}-${Date.now()}`,
      });
      toast.success('Return request submitted for cafe review');
      setShowReturnModal(false);
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to submit return request');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const handleCancelReturn = async (returnId: string) => {
    setBusyReturnId(returnId);
    try {
      await storeService.cancelCustomerReturn(returnId, 'Cancelled by customer');
      toast.success('Return request cancelled');
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Could not cancel return request');
    } finally {
      setBusyReturnId(null);
    }
  };

  const handleSubmitReturnTracking = async (returnId: string) => {
    const info = (trackingInputs[returnId] || '').trim();
    if (info.length < 3) {
      toast.error('Please enter your drop-off date or return tracking number');
      return;
    }
    setBusyReturnId(returnId);
    try {
      await storeService.submitCustomerReturnTracking(returnId, info);
      toast.success('Return shipment / drop-off info saved');
      setTrackingInputs((prev) => ({ ...prev, [returnId]: '' }));
      await loadOrder();
    } catch (err: any) {
      toast.error(err?.message || 'Could not submit return tracking info');
    } finally {
      setBusyReturnId(null);
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <PageContainer className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
          <p className="text-sm text-brand-muted">Loading order details...</p>
        </PageContainer>
      </MainLayout>
    );
  }

  if (error || !order) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">Order Not Found</h1>
            <p className="text-sm text-brand-muted">{error || 'Unable to retrieve this order.'}</p>
            <Link
              to="/dashboard/orders"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Back to My Orders
            </Link>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  const latestPayment = order.payments?.[0];
  const needsPaymentProof =
    (order.paymentMethod === 'GCASH_QR_MANUAL' || order.paymentMethod === 'BANK_TRANSFER_VERIFIED') &&
    order.paymentStatus !== 'PAID' &&
    order.status !== 'CANCELLED' &&
    order.status !== 'REFUNDED';

  const canCancel =
    order.canCancel ??
    (order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_CONFIRMED');

  const returnableItems = order.items.filter(
    (item) =>
      (item.remainingReturnableQuantity ?? Math.max(0, item.quantity - (item.returnedQuantity ?? 0))) > 0
  );
  const canRequestReturn = Boolean(order.returnEligibility?.eligible) && returnableItems.length > 0;
  const deliveryFeeValue = order.deliveryFee ?? order.shippingFee ?? 0;
  const effectiveCarrier = order.carrierName || order.shippingCarrier;

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <Link
                to="/dashboard/orders"
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to My Orders
              </Link>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-brand-charcoal">
                  Order <span className="font-mono">{order.orderNumber}</span>
                </h1>
                <span className="px-3 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs font-bold">
                  {order.status.replace(/_/g, ' ')}
                </span>
                {order.fulfillmentStatus && (
                  <span className="px-3 py-1 rounded-lg bg-brand-cream border border-brand-border text-brand-charcoal text-xs font-bold">
                    Fulfillment: {order.fulfillmentStatus.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <p className="text-sm text-brand-muted tabular-nums">
                Placed on{' '}
                {new Date(order.createdAt).toLocaleString('en-PH', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                • Method:{' '}
                <strong className="text-brand-charcoal">{order.fulfillmentMethod.replace(/_/g, ' ')}</strong>
                {' '}• Payment:{' '}
                <strong className="text-brand-charcoal">{order.paymentStatus}</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canRequestReturn && (
                <button
                  type="button"
                  onClick={openReturnModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-brand-coffee bg-white hover:bg-brand-cream text-brand-coffee text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-4 h-4" /> Request Return
                </button>
              )}
              <Link
                to={`/dashboard/support/new?category=ORDER_ISSUE&orderId=${order.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Order Issue: ${order.orderNumber}`)}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-brand-border bg-white hover:bg-brand-cream/40 text-brand-charcoal text-xs font-bold transition whitespace-nowrap shrink-0"
              >
                <LifeBuoy className="w-4 h-4 text-brand-coffee" /> Report Order Issue
              </Link>
              {canCancel && !confirmingCancel && (
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <XCircle className="w-4 h-4" /> Cancel Order
                </button>
              )}
            </div>
          </div>

          {/* Inline Cancel Confirmation */}
          {confirmingCancel && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-5 space-y-3">
              <h3 className="font-bold text-sm text-rose-900">Confirm Order Cancellation</h3>
              <p className="text-xs text-rose-800">
                Cancelling this order will immediately release your reserved items back to the cafe&apos;s inventory.
              </p>
              <input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation (optional)"
                className="w-full px-3.5 py-2 rounded-xl border border-rose-200 bg-white text-sm text-brand-charcoal"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={handleCancelOrder}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  {cancelling && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Confirm Cancellation
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingCancel(false)}
                  className="px-4 py-2 rounded-xl bg-white border border-rose-200 text-rose-800 text-xs font-semibold cursor-pointer"
                >
                  Keep Order
                </button>
              </div>
            </div>
          )}

          {/* Tracking Banner if Shipped */}
          {order.trackingNumber && (
            <div className="bg-sky-50 border border-sky-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Truck className="w-6 h-6 text-sky-700 shrink-0" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-800">
                    Shipment Tracking
                  </div>
                  <div className="text-sm font-bold text-sky-950">
                    {effectiveCarrier ? `${effectiveCarrier} • ` : ''}
                    <span className="font-mono">{order.trackingNumber}</span>
                  </div>
                </div>
              </div>
              {order.shippedAt && (
                <span className="text-xs text-sky-800 font-medium tabular-nums">
                  Shipped {new Date(order.shippedAt).toLocaleDateString('en-PH')}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Details */}
            <div className="lg:col-span-8 space-y-6">
              {/* Secure Pickup Code & Schedule Banner (Customer Pickup Only) */}
              {order.fulfillmentMethod === 'CAFE_PICKUP' && (
                <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <KeyRound className="w-5 h-5 text-brand-coffee" />
                      <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                        Pickup Schedule &amp; Verification
                      </h2>
                    </div>
                    {order.pickupVerifiedAt ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Verified &amp; Picked Up{' '}
                        {new Date(order.pickupVerifiedAt).toLocaleString('en-PH')}
                      </span>
                    ) : order.pickupCodeHint ? (
                      <span className="text-xs font-mono text-brand-muted">
                        Code hint: {order.pickupCodeHint}
                      </span>
                    ) : null}
                    <Link
                      to={`/dashboard/support/new?category=PICKUP_ISSUE&orderId=${order.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Pickup Help: ${order.orderNumber}`)}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee hover:underline"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" /> Pickup Help
                    </Link>
                  </div>

                  {order.pickupSlotStart && (
                    <div className="p-3.5 rounded-2xl bg-brand-cream/50 border border-brand-border text-xs text-brand-charcoal flex flex-wrap items-center gap-4 tabular-nums">
                      <div>
                        <span className="text-brand-muted font-semibold">Scheduled Window: </span>
                        <strong>
                          {new Date(order.pickupSlotStart).toLocaleString('en-PH', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                            timeZone: order.pickupTimezone || 'Asia/Manila',
                          })}
                          {order.pickupSlotEnd &&
                            ` – ${new Date(order.pickupSlotEnd).toLocaleTimeString('en-PH', {
                              timeStyle: 'short',
                              timeZone: order.pickupTimezone || 'Asia/Manila',
                            })}`}
                        </strong>{' '}
                        ({order.pickupTimezone || 'Asia/Manila'})
                      </div>
                      {order.pickupInstructionsNote && (
                        <div>
                          <span className="text-brand-muted font-semibold">Your Note: </span>
                          {order.pickupInstructionsNote}
                        </div>
                      )}
                    </div>
                  )}

                  {!order.pickupVerifiedAt && order.fulfillmentStatus !== 'CANCELLED' && (
                    order.pickupCode ? (
                      <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="text-xs font-bold uppercase tracking-wider text-amber-900">
                            One-Time Counter Pickup Code
                          </div>
                          <div className="font-mono text-xl font-extrabold text-brand-charcoal tracking-wider">
                            {revealPickupCode ? order.pickupCode : 'PK-••••-••••'}
                          </div>
                          <p className="text-[11px] text-amber-900">
                            Show this code only to cafe staff when picking up your items. Do not share publicly.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setRevealPickupCode((r) => !r)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-xs font-bold text-brand-charcoal hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {revealPickupCode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            {revealPickupCode ? 'Hide' : 'Reveal'}
                          </button>
                          <button
                            type="button"
                            onClick={handleCopyPickupCode}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Copy className="w-3.5 h-3.5" /> Copy
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-brand-cream/40 border border-brand-border text-xs text-brand-muted">
                        Your one-time pickup verification code will become available here once your order is confirmed for pickup.
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Payment Proof Card (for GCash / Bank Transfer while unpaid) */}
              {needsPaymentProof && (
                <div className="bg-white border-2 border-amber-300 rounded-3xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-start gap-3">
                    <Receipt className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                        Payment Proof Required ({order.paymentMethod.replace(/_/g, ' ')})
                      </h2>
                      <p className="text-xs text-brand-muted mt-0.5 tabular-nums">
                        Transfer ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })} using the cafe&apos;s instructions below, then submit your receipt link and reference number.
                      </p>
                    </div>
                  </div>

                  {order.paymentMethod === 'GCASH_QR_MANUAL' && (settings?.gcashNumber || settings?.paymentInstructionsGcash) && (
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 space-y-1">
                      {settings.gcashNumber && (
                        <div>
                          GCash Number: <strong className="font-mono">{settings.gcashNumber}</strong>
                        </div>
                      )}
                      {settings.paymentInstructionsGcash && <p>{settings.paymentInstructionsGcash}</p>}
                    </div>
                  )}

                  {order.paymentMethod === 'BANK_TRANSFER_VERIFIED' && (settings?.bankAccountDetails || settings?.paymentInstructionsBank) && (
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                      {settings.bankAccountDetails && (
                        <div className="font-semibold whitespace-pre-line">{settings.bankAccountDetails}</div>
                      )}
                      {settings.paymentInstructionsBank && <p>{settings.paymentInstructionsBank}</p>}
                    </div>
                  )}

                  {latestPayment?.paymentProofUrl && (
                    <div className="p-3.5 rounded-xl bg-brand-cream/60 border border-brand-border text-xs space-y-1">
                      <div className="font-bold text-brand-charcoal flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-amber-700" /> Latest Submitted Proof
                      </div>
                      <div className="text-brand-muted break-all">
                        URL: <span className="text-brand-charcoal font-medium">{latestPayment.paymentProofUrl}</span>
                      </div>
                      {latestPayment.providerReference && (
                        <div className="text-brand-muted">
                          Reference: <span className="font-mono text-brand-charcoal">{latestPayment.providerReference}</span>
                        </div>
                      )}
                      {latestPayment.failureReason && (
                        <div className="text-rose-700 font-semibold">
                          Rejected Note: {latestPayment.failureReason}
                        </div>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleSubmitProof} className="space-y-3 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1">
                          Receipt Image URL / Proof Link *
                        </label>
                        <input
                          type="url"
                          required
                          value={proofUrl}
                          onChange={(e) => setProofUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1">
                          Transaction Reference Number
                        </label>
                        <input
                          type="text"
                          value={providerRef}
                          onChange={(e) => setProviderRef(e.target.value)}
                          placeholder="e.g. GCASH-9823412"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm font-mono text-brand-charcoal"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-brand-charcoal mb-1">
                        Notes for Cafe Staff (Optional)
                      </label>
                      <input
                        type="text"
                        value={proofNotes}
                        onChange={(e) => setProofNotes(e.target.value)}
                        placeholder="Account sender name or payment time"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={submittingProof}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold transition cursor-pointer"
                    >
                      {submittingProof ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                      <span>Submit Payment Proof</span>
                    </button>
                  </form>
                </div>
              )}

              {/* Order Items */}
              <div className="bg-white border border-brand-border rounded-3xl overflow-hidden shadow-xs">
                <div className="px-6 py-4 bg-brand-cream/40 border-b border-brand-border flex items-center justify-between">
                  <h2 className="font-serif font-bold text-lg text-brand-charcoal">Items Ordered</h2>
                  {order.cafe && (
                    <Link
                      to={`/cafes/${order.cafe.slug}`}
                      className="text-xs font-bold text-brand-coffee hover:underline flex items-center gap-1"
                    >
                      <Store className="w-3.5 h-3.5" /> {order.cafe.name}
                    </Link>
                  )}
                </div>

                <div className="divide-y divide-brand-border/60">
                  {order.items.map((item) => (
                    <div key={item.id} className="p-5 flex items-center gap-4">
                      <div className="w-16 h-16 rounded-xl bg-brand-cream border border-brand-border overflow-hidden shrink-0">
                        {item.coverImage ? (
                          <img src={item.coverImage} alt={item.productName} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                            <Coffee className="w-6 h-6" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        {item.productSlug ? (
                          <Link
                            to={`/shop/${item.productSlug}`}
                            className="font-bold text-sm text-brand-charcoal hover:text-brand-coffee transition"
                          >
                            {item.productName}
                          </Link>
                        ) : (
                          <div className="font-bold text-sm text-brand-charcoal">{item.productName}</div>
                        )}
                        {item.variantName && (
                          <div className="text-xs text-brand-coffee font-semibold">{item.variantName}</div>
                        )}
                        <div className="text-xs text-brand-muted mt-0.5 tabular-nums">
                          {item.quantity} × ₱{item.unitPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          {(item.returnedQuantity ?? 0) > 0 && (
                            <span className="ml-2 text-amber-800 font-semibold">
                              • Returned: {item.returnedQuantity}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5 tabular-nums">
                        <div className="font-extrabold text-sm text-brand-charcoal">
                          ₱{item.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </div>
                        {(item.discountAmount ?? 0) > 0 && (
                          <div className="text-[11px] font-semibold text-emerald-700">
                            Saved ₱{Number(item.discountAmount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Public Delivery & Fulfillment Tracking Timeline */}
              {order.trackingEvents && order.trackingEvents.length > 0 && (
                <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-serif font-bold text-lg text-brand-charcoal">
                      Delivery &amp; Fulfillment Tracking
                    </h2>
                    <Link
                      to={`/dashboard/support/new?category=${order.fulfillmentMethod === 'CAFE_PICKUP' ? 'PICKUP_ISSUE' : 'DELIVERY_ISSUE'}&orderId=${order.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Tracking Issue: ${order.orderNumber}`)}`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee hover:underline"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" /> Report Delivery / Tracking Issue
                    </Link>
                  </div>
                  <div className="space-y-4">
                    {order.trackingEvents.map((ev, idx) => (
                      <div key={ev.id} className="flex items-start gap-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            idx === order.trackingEvents!.length - 1
                              ? 'bg-brand-coffee text-white'
                              : 'bg-brand-cream text-brand-coffee'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-brand-charcoal">
                            {ev.eventType.replace(/_/g, ' ')}
                          </div>
                          <p className="text-xs text-brand-charcoal">{ev.description}</p>
                          {ev.location && (
                            <div className="text-xs text-brand-muted flex items-center gap-1">
                              <MapPin className="w-3 h-3" /> {ev.location}
                            </div>
                          )}
                          <div className="text-[11px] text-stone-400 tabular-nums">
                            {new Date(ev.createdAt).toLocaleString('en-PH')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Legacy Status Timeline */}
              {order.statusHistory && order.statusHistory.length > 0 && (
                <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                  <h2 className="font-serif font-bold text-lg text-brand-charcoal">Order Status History</h2>
                  <div className="space-y-4">
                    {order.statusHistory.map((step, idx) => (
                      <div key={step.id} className="flex items-start gap-3">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                            idx === order.statusHistory!.length - 1
                              ? 'bg-brand-coffee text-white'
                              : 'bg-brand-cream text-brand-coffee'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                        <div className="space-y-0.5">
                          <div className="text-sm font-bold text-brand-charcoal">
                            {step.status.replace(/_/g, ' ')}
                          </div>
                          {step.notes && <p className="text-xs text-brand-muted">{step.notes}</p>}
                          <div className="text-[11px] text-stone-400 tabular-nums">
                            {new Date(step.createdAt).toLocaleString('en-PH')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Returns & Refunds Section */}
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-serif font-bold text-lg text-brand-charcoal">
                      Returns &amp; Refunds
                    </h2>
                    {order.returnEligibility && (
                      <p className="text-xs text-brand-muted">
                        {order.returnEligibility.returnsEnabled
                          ? `Return window: ${order.returnEligibility.returnWindowDays} days${
                              order.returnEligibility.deadline
                                ? ` (until ${new Date(order.returnEligibility.deadline).toLocaleDateString('en-PH')})`
                                : ''
                            }`
                          : 'Returns are disabled for this cafe store.'}
                      </p>
                    )}
                  </div>
                  {canRequestReturn && (
                    <button
                      type="button"
                      onClick={openReturnModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Request Return
                    </button>
                  )}
                </div>

                {order.returnEligibility?.returnPolicyText && (
                  <div className="p-3.5 rounded-xl bg-brand-cream/40 border border-brand-border text-xs text-brand-charcoal">
                    <span className="font-bold block mb-0.5">Cafe Return Policy</span>
                    {order.returnEligibility.returnPolicyText}
                  </div>
                )}

                {order.returnEligibility && !order.returnEligibility.eligible && order.returnEligibility.reason && (
                  <p className="text-xs text-brand-muted">{order.returnEligibility.reason}</p>
                )}

                {/* Existing return requests */}
                {order.returnRequests && order.returnRequests.length > 0 && (
                  <div className="space-y-4 pt-2">
                    {order.returnRequests.map((ret) => {
                      const canCustomerCancel = CANCELLABLE_RETURN_STATUSES.includes(ret.status);
                      const canAddTracking =
                        ret.status === 'APPROVED' || ret.status === 'RETURN_INSTRUCTIONS_SENT';

                      return (
                        <div
                          key={ret.id}
                          className="p-4 rounded-2xl border border-brand-border bg-brand-cream/20 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-sm text-brand-charcoal">
                                {ret.returnNumber}
                              </span>
                              <span className="px-2.5 py-0.5 rounded-md border border-brand-border bg-white text-xs font-bold text-brand-charcoal">
                                {ret.status.replace(/_/g, ' ')}
                              </span>
                              <span className="text-xs text-brand-muted">
                                {ret.reason.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <span className="text-xs text-brand-muted tabular-nums">
                              {new Date(ret.createdAt).toLocaleDateString('en-PH')}
                            </span>
                          </div>

                          <p className="text-xs text-brand-charcoal">{ret.description}</p>

                          <div className="space-y-1 text-xs">
                            {ret.items.map((ri) => (
                              <div key={ri.id} className="flex flex-wrap justify-between gap-2 text-brand-muted">
                                <span className="text-brand-charcoal font-medium">
                                  {ri.quantity} × {ri.orderItem?.productName || ri.productName || 'Item'}
                                  {(ri.orderItem?.variantName || ri.variantName) &&
                                    ` (${ri.orderItem?.variantName || ri.variantName})`}
                                </span>
                                <span>
                                  Inspection: <strong>{ri.inspectionOutcome.replace(/_/g, ' ')}</strong>
                                </span>
                              </div>
                            ))}
                          </div>

                          {ret.photoUrls && ret.photoUrls.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {ret.photoUrls.map((url, i) => (
                                <a
                                  key={`${ret.id}-p-${i}`}
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="w-14 h-14 rounded-lg overflow-hidden border border-brand-border bg-white block"
                                >
                                  <img src={url} alt={`Return evidence ${i + 1}`} className="w-full h-full object-cover" />
                                </a>
                              ))}
                            </div>
                          )}

                          {ret.returnInstructions && (
                            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                              <strong>Return Instructions from Cafe:</strong> {ret.returnInstructions}
                            </div>
                          )}

                          {ret.customerTrackingInfo && (
                            <div className="text-xs text-brand-charcoal">
                              <strong>Your Return Drop-off / Tracking:</strong>{' '}
                              <span className="font-mono">{ret.customerTrackingInfo}</span>
                            </div>
                          )}

                          {canAddTracking && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              <input
                                type="text"
                                value={trackingInputs[ret.id] || ''}
                                onChange={(e) =>
                                  setTrackingInputs((prev) => ({ ...prev, [ret.id]: e.target.value }))
                                }
                                placeholder="Enter return courier tracking # or drop-off note"
                                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-brand-border bg-white text-xs text-brand-charcoal"
                              />
                              <button
                                type="button"
                                disabled={busyReturnId === ret.id}
                                onClick={() => handleSubmitReturnTracking(ret.id)}
                                className="px-3.5 py-1.5 rounded-lg bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Save Return Tracking
                              </button>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-4 pt-1">
                            {canCustomerCancel && (
                              <button
                                type="button"
                                disabled={busyReturnId === ret.id}
                                onClick={() => handleCancelReturn(ret.id)}
                                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
                              >
                                Cancel Return Request
                              </button>
                            )}
                            <Link
                              to={`/dashboard/support/new?category=RETURN_ISSUE&orderId=${order.id}&returnRequestId=${ret.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Return Issue: ${ret.returnNumber}`)}`}
                              className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee hover:underline"
                            >
                              <LifeBuoy className="w-3.5 h-3.5" /> Dispute / Get Help with Return
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Refunds History */}
                {order.refunds && order.refunds.length > 0 && (
                  <div className="pt-3 border-t border-brand-border space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                      Recorded Refunds
                    </h3>
                    {order.refunds.map((rf) => (
                      <div
                        key={rf.id}
                        className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-brand-charcoal">{rf.refundNumber}</span>{' '}
                          • <span>{rf.status.replace(/_/g, ' ')}</span> •{' '}
                          <span>{rf.refundType.replace(/_/g, ' ')}</span>
                          <div className="text-brand-muted">
                            {rf.reason}
                            {rf.externalRefundRef && ` • Ref: ${rf.externalRefundRef}`}
                          </div>
                        </div>
                        <div className="text-right space-y-1">
                          <div className="font-extrabold text-emerald-800 tabular-nums">
                            ₱{rf.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                          </div>
                          <Link
                            to={`/dashboard/support/new?category=REFUND_ISSUE&orderId=${order.id}&refundId=${rf.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Refund Inquiry: ${rf.refundNumber}`)}`}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-coffee hover:underline"
                          >
                            <LifeBuoy className="w-3 h-3" /> Refund Help
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Summary Sidebar */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                <h2 className="font-serif font-bold text-lg text-brand-charcoal">Payment &amp; Totals</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-brand-muted">
                    <span>Payment Method</span>
                    <span className="font-bold text-brand-charcoal">{order.paymentMethod.replace(/_/g, ' ')}</span>
                  </div>
                  <div className="flex justify-between text-brand-muted">
                    <span>Payment Status</span>
                    <span className="font-bold text-brand-charcoal">{order.paymentStatus}</span>
                  </div>
                  <div className="pt-2 border-t border-brand-border flex justify-between text-brand-muted">
                    <span>Subtotal</span>
                    <span className="font-semibold text-brand-charcoal tabular-nums">
                      ₱{order.subtotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-brand-muted">
                    <span>{order.fulfillmentMethod === 'LOCAL_DELIVERY' ? 'Local Delivery' : 'Shipping'}</span>
                    <span className="font-semibold text-brand-charcoal tabular-nums">
                      ₱{deliveryFeeValue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {(order.promotionDiscountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>
                        Promo Discount
                        {order.appliedCouponCode ? ` (${order.appliedCouponCode})` : ''}
                      </span>
                      <span className="tabular-nums font-semibold">
                        -₱{Number(order.promotionDiscountAmount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {(order.deliveryDiscountAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Free Delivery Promo</span>
                      <span className="tabular-nums font-semibold">
                        -₱{Number(order.deliveryDiscountAmount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}
                  {order.discountAmount > 0 &&
                    (order.promotionDiscountAmount ?? 0) === 0 &&
                    (order.deliveryDiscountAmount ?? 0) === 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="tabular-nums">
                          -₱{order.discountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                  {order.promotionSnapshotJson?.campaignName && (
                    <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                      Applied Offer: <strong>{order.promotionSnapshotJson.campaignName}</strong>
                      {order.appliedCouponCode && (
                        <span className="font-mono ml-1.5">[{order.appliedCouponCode}]</span>
                      )}
                    </div>
                  )}
                  <div className="pt-2 border-t border-brand-border flex justify-between items-baseline">
                    <span className="font-bold text-brand-charcoal">Total</span>
                    <span className="text-xl font-extrabold text-brand-coffee-dark tabular-nums">
                      ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {(order.totalRefundedAmount ?? 0) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-bold text-xs pt-1 tabular-nums">
                      <span>Total Refunded</span>
                      <span>₱{Number(order.totalRefundedAmount).toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  <div className="pt-3 border-t border-brand-border">
                    <Link
                      to={`/dashboard/support/new?category=PAYMENT_ISSUE&orderId=${order.id}${order.cafe?.id ? `&cafeId=${order.cafe.id}` : ''}&subject=${encodeURIComponent(`Payment Issue: ${order.orderNumber}`)}`}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-coffee hover:underline"
                    >
                      <LifeBuoy className="w-3.5 h-3.5" /> Report Payment or Billing Issue
                    </Link>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-3 shadow-xs">
                <h2 className="font-serif font-bold text-lg text-brand-charcoal flex items-center gap-2">
                  {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                    <>
                      <Store className="w-4 h-4 text-brand-coffee" /> Pickup Information
                    </>
                  ) : order.fulfillmentMethod === 'LOCAL_DELIVERY' ? (
                    <>
                      <Navigation className="w-4 h-4 text-brand-coffee" /> Local Delivery Snapshot
                    </>
                  ) : (
                    <>
                      <Truck className="w-4 h-4 text-brand-coffee" /> Shipping Details
                    </>
                  )}
                </h2>
                {order.fulfillmentMethod === 'CAFE_PICKUP' ? (
                  <div className="text-xs text-brand-muted space-y-2">
                    <p className="font-semibold text-brand-charcoal flex items-center gap-1.5">
                      <Store className="w-4 h-4 text-brand-coffee" /> {order.cafe?.name}
                    </p>
                    {order.cafe?.address && (
                      <p className="flex items-start gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-coffee shrink-0" />
                        <span>{order.cafe.address}, {order.cafe.city}</span>
                      </p>
                    )}
                    <p className="p-3 rounded-xl bg-brand-cream/50 text-brand-charcoal">
                      {order.pickupInstructions || 'Present your order number and pickup code at the cafe counter when ready.'}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-brand-muted space-y-1.5">
                    {order.deliveryZoneName && (
                      <div className="font-bold text-brand-coffee">Zone: {order.deliveryZoneName}</div>
                    )}
                    <div className="font-bold text-brand-charcoal">{order.shippingRecipient}</div>
                    <div>{order.shippingPhone}</div>
                    <div>{order.shippingAddressLine1}</div>
                    {order.shippingAddressLine2 && <div>{order.shippingAddressLine2}</div>}
                    <div>
                      {order.shippingCity} {order.shippingPostalCode}
                    </div>
                    {order.estimatedDeliveryAt && (
                      <div className="pt-1 text-brand-charcoal tabular-nums">
                        <strong>Estimated Delivery:</strong>{' '}
                        {new Date(order.estimatedDeliveryAt).toLocaleString('en-PH', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </div>
                    )}
                    {order.deliveryInstructions && (
                      <div className="p-2.5 rounded-xl bg-brand-cream/50 text-brand-charcoal mt-2">
                        {order.deliveryInstructions}
                      </div>
                    )}
                    {order.deliveryProvider && (
                      <div className="pt-1 text-[11px] text-brand-muted">
                        Dispatch: {order.deliveryProvider === 'WEBHOOK_CUSTOM' ? 'Connected Delivery Partner' : 'Manual Cafe Delivery'}
                        {order.deliveryProviderRef ? ` (${order.deliveryProviderRef})` : ''}
                      </div>
                    )}
                  </div>
                )}

                {order.customerNotes && (
                  <div className="pt-3 border-t border-brand-border text-xs">
                    <span className="font-bold text-brand-charcoal block mb-0.5">Order Notes:</span>
                    <span className="text-brand-muted">{order.customerNotes}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </PageContainer>

      {/* Customer Return Request Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-brand-border pb-4">
              <div>
                <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                  Request Return — {order.orderNumber}
                </h2>
                <p className="text-xs text-brand-muted">
                  All return requests are reviewed by the cafe before approval or refund.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="p-2 rounded-full hover:bg-brand-cream text-brand-muted cursor-pointer"
                aria-label="Close return modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                  Select Items &amp; Quantities to Return *
                </label>
                <div className="divide-y divide-brand-border border border-brand-border rounded-2xl overflow-hidden">
                  {returnableItems.map((item) => {
                    const maxQty =
                      item.remainingReturnableQuantity ??
                      Math.max(0, item.quantity - (item.returnedQuantity ?? 0));
                    const currentQty = selectedReturnQtys[item.id] ?? 0;
                    return (
                      <div key={item.id} className="p-3.5 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-brand-charcoal truncate">
                            {item.productName}
                          </div>
                          <div className="text-xs text-brand-muted tabular-nums">
                            {item.variantName ? `${item.variantName} • ` : ''}Max returnable: {maxQty}
                          </div>
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          value={currentQty}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(maxQty, Number(e.target.value) || 0));
                            setSelectedReturnQtys((prev) => ({ ...prev, [item.id]: val }));
                          }}
                          className="w-20 px-2.5 py-1.5 rounded-lg border border-brand-border text-sm font-bold text-center text-brand-charcoal tabular-nums"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                  Return Reason *
                </label>
                <select
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value as ReturnReason)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal bg-white"
                >
                  {RETURN_REASON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                  Issue Description * (min 5 characters)
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={5}
                  value={returnDescription}
                  onChange={(e) => setReturnDescription(e.target.value)}
                  placeholder="Describe what was wrong, damaged, or missing..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-brand-charcoal">
                  Supporting Photos (Optional, up to 5)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {returnPhotos.map((url, idx) => (
                    <div key={url} className="relative w-16 h-16 rounded-xl overflow-hidden border border-brand-border">
                      <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setReturnPhotos((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 bg-black/70 text-white rounded-full p-0.5 cursor-pointer"
                        aria-label="Remove photo"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                  {returnPhotos.length < 5 && (
                    <label className="w-16 h-16 rounded-xl border border-dashed border-brand-coffee/50 flex flex-col items-center justify-center text-[10px] font-bold text-brand-coffee hover:bg-brand-cream/40 cursor-pointer">
                      {uploadingPhoto ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                      <span>Add</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowReturnModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-brand-border text-xs font-bold text-brand-charcoal cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReturn}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold cursor-pointer"
                >
                  {submittingReturn && <Loader2 className="w-4 h-4 animate-spin" />}
                  Submit Return Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
