import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Coffee,
  Upload,
  XCircle,
  Receipt,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { storeService } from '@/services/storeService';
import { CafeOrder, CafeStoreSettings } from '@/types/store';
import toast from 'react-hot-toast';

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

  const canCancel = order.status === 'PENDING_PAYMENT' || order.status === 'PAYMENT_CONFIRMED';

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
              </div>
              <p className="text-sm text-brand-muted">
                Placed on{' '}
                {new Date(order.createdAt).toLocaleString('en-PH', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}{' '}
                • Fulfillment:{' '}
                <strong className="text-brand-charcoal">{order.fulfillmentMethod}</strong>
              </p>
            </div>

            {canCancel && !confirmingCancel && (
              <button
                type="button"
                onClick={() => setConfirmingCancel(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer"
              >
                <XCircle className="w-4 h-4" /> Cancel Order
              </button>
            )}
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
                    {order.shippingCarrier ? `${order.shippingCarrier} • ` : ''}
                    <span className="font-mono">{order.trackingNumber}</span>
                  </div>
                </div>
              </div>
              {order.shippedAt && (
                <span className="text-xs text-sky-800 font-medium">
                  Shipped {new Date(order.shippedAt).toLocaleDateString('en-PH')}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Details */}
            <div className="lg:col-span-8 space-y-6">
              {/* Payment Proof Card (for GCash / Bank Transfer while unpaid) */}
              {needsPaymentProof && (
                <div className="bg-white border-2 border-amber-300 rounded-3xl p-6 space-y-4 shadow-xs">
                  <div className="flex items-start gap-3">
                    <Receipt className="w-6 h-6 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <h2 className="text-lg font-serif font-bold text-brand-charcoal">
                        Payment Proof Required ({order.paymentMethod.replace(/_/g, ' ')})
                      </h2>
                      <p className="text-xs text-brand-muted mt-0.5">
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
                        <div className="text-xs text-brand-muted mt-0.5">
                          {item.quantity} × ₱{item.unitPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                      <div className="font-extrabold text-sm text-brand-charcoal shrink-0">
                        ₱{item.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Status Timeline */}
              {order.statusHistory && order.statusHistory.length > 0 && (
                <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                  <h2 className="font-serif font-bold text-lg text-brand-charcoal">Order Timeline</h2>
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
                          <div className="text-[11px] text-stone-400">
                            {new Date(step.createdAt).toLocaleString('en-PH')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Summary Sidebar */}
            <div className="lg:col-span-4 space-y-6">
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                <h2 className="font-serif font-bold text-lg text-brand-charcoal">Payment & Totals</h2>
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
                    <span className="font-semibold text-brand-charcoal">
                      ₱{order.subtotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-brand-muted">
                    <span>Shipping</span>
                    <span className="font-semibold text-brand-charcoal">
                      ₱{order.shippingFee.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  {order.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span>-₱{order.discountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
                    </div>
                  )}
                  <div className="pt-2 border-t border-brand-border flex justify-between items-baseline">
                    <span className="font-bold text-brand-charcoal">Total</span>
                    <span className="text-xl font-extrabold text-brand-coffee-dark">
                      ₱{order.totalAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-3 shadow-xs">
                <h2 className="font-serif font-bold text-lg text-brand-charcoal">
                  {order.fulfillmentMethod === 'CAFE_PICKUP' ? 'Pickup Information' : 'Delivery Details'}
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
                      {order.pickupInstructions || 'Present your order number at the cafe counter when ready.'}
                    </p>
                  </div>
                ) : (
                  <div className="text-xs text-brand-muted space-y-1.5">
                    <div className="font-bold text-brand-charcoal">{order.shippingRecipient}</div>
                    <div>{order.shippingPhone}</div>
                    <div>{order.shippingAddressLine1}</div>
                    {order.shippingAddressLine2 && <div>{order.shippingAddressLine2}</div>}
                    <div>
                      {order.shippingCity} {order.shippingPostalCode}
                    </div>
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
    </MainLayout>
  );
}
