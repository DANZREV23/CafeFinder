import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  Truck,
  CreditCard,
  Gift,
  Banknote,
  Smartphone,
  ShieldCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MapPin,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { storeService } from '@/services/storeService';
import { CafeStoreSettings, FulfillmentMethod, OrderPaymentMethod } from '@/types/store';
import toast from 'react-hot-toast';

export default function CheckoutPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cart, loading: cartLoading, refreshCart } = useCart();

  const requestedCafeId = searchParams.get('cafeId');

  const activeGroup = useMemo(() => {
    if (!cart || cart.cafeGroups.length === 0) return null;
    if (requestedCafeId) {
      return cart.cafeGroups.find((g) => g.cafeId === requestedCafeId) || cart.cafeGroups[0];
    }
    return cart.cafeGroups[0];
  }, [cart, requestedCafeId]);

  const [settings, setSettings] = useState<CafeStoreSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(false);

  const [fulfillmentMethod, setFulfillmentMethod] = useState<FulfillmentMethod>('CAFE_PICKUP');
  const [paymentMethod, setPaymentMethod] = useState<OrderPaymentMethod>('GCASH_QR_MANUAL');
  const [giftCardCode, setGiftCardCode] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  // Shipping address fields
  const [recipientName, setRecipientName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Davao City');
  const [postalCode, setPostalCode] = useState('8000');

  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(() => `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  useEffect(() => {
    if (user?.name && !recipientName) {
      setRecipientName(user.name);
    }
  }, [user?.name]);

  useEffect(() => {
    if (!activeGroup) return;
    if (activeGroup.storeSettings) {
      setSettings(activeGroup.storeSettings);
    }
    setLoadingSettings(true);
    storeService
      .getStoreSettings(activeGroup.cafeId)
      .then((res) => {
        if (res.success && res.data) {
          setSettings(res.data);
          // Default fulfillment method based on store capabilities
          const canPickup = res.data.pickupEnabled && activeGroup.pickupAvailable;
          const canShip = res.data.shippingEnabled;
          if (!canPickup && canShip) {
            setFulfillmentMethod('SHIPPING');
          } else {
            setFulfillmentMethod('CAFE_PICKUP');
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingSettings(false));
  }, [activeGroup?.cafeId]);

  // If switching to SHIPPING, Cash on Pickup cannot stay selected
  useEffect(() => {
    if (fulfillmentMethod !== 'CAFE_PICKUP' && paymentMethod === 'MANUAL_OVER_THE_COUNTER') {
      setPaymentMethod('GCASH_QR_MANUAL');
    }
  }, [fulfillmentMethod, paymentMethod]);

  if (cartLoading && !cart) {
    return (
      <MainLayout>
        <PageContainer className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
          <p className="text-sm text-brand-muted">Preparing your checkout...</p>
        </PageContainer>
      </MainLayout>
    );
  }

  if (!activeGroup) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-brand-coffee mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">Nothing to Checkout</h1>
            <p className="text-sm text-brand-muted">
              Your shopping cart for this cafe is empty. Browse our store to add beans, brewing gear, or merchandise.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-coffee text-white text-sm font-bold"
            >
              Return to Cafe Store
            </Link>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  const pickupAllowed = (settings?.pickupEnabled ?? true) && activeGroup.pickupAvailable;
  const shippingAllowed = settings?.shippingEnabled ?? true;

  const computedShippingFee = (() => {
    if (fulfillmentMethod === 'CAFE_PICKUP') return 0;
    const threshold = settings?.freeShippingThreshold ?? activeGroup.freeShippingThreshold;
    if (threshold !== null && threshold !== undefined && activeGroup.subtotal >= threshold) {
      return 0;
    }
    return settings?.defaultShippingFee ?? activeGroup.defaultShippingFee ?? 100;
  })();

  const computedTotal = activeGroup.subtotal + computedShippingFee;
  const minOrderAmount = settings?.minOrderAmount ?? null;
  const belowMinOrder = minOrderAmount !== null && activeGroup.subtotal < minOrderAmount;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (belowMinOrder) {
      toast.error(`Minimum order for ${activeGroup.cafeName} is ₱${minOrderAmount!.toFixed(2)}`);
      return;
    }

    if (fulfillmentMethod !== 'CAFE_PICKUP') {
      if (!recipientName.trim() || !phone.trim() || !addressLine1.trim() || !city.trim()) {
        toast.error('Please fill in all required shipping address fields');
        return;
      }
    }

    if (paymentMethod === 'GIFT_CARD' && !giftCardCode.trim()) {
      toast.error('Please enter your cafe gift card code');
      return;
    }

    setSubmitting(true);
    try {
      const res = await storeService.checkout({
        cafeId: activeGroup.cafeId,
        fulfillmentMethod,
        shippingAddress:
          fulfillmentMethod !== 'CAFE_PICKUP'
            ? {
                recipientName: recipientName.trim(),
                phone: phone.trim(),
                addressLine1: addressLine1.trim(),
                addressLine2: addressLine2.trim() || undefined,
                city: city.trim(),
                postalCode: postalCode.trim() || undefined,
              }
            : undefined,
        paymentMethod,
        giftCardCode: paymentMethod === 'GIFT_CARD' ? giftCardCode.trim().toUpperCase() : undefined,
        customerNotes: customerNotes.trim() || undefined,
        idempotencyKey,
      });

      if (res.success && res.data?.order) {
        await refreshCart();
        toast.success(`Order ${res.data.order.orderNumber} placed!`);
        navigate(`/dashboard/orders/${res.data.order.id}`);
      } else {
        toast.error('Order could not be completed');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Checkout failed. Please review your details.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <MainLayout>
      <PageContainer className="py-8 sm:py-12">
        <form onSubmit={handlePlaceOrder} className="space-y-8">
          {/* Header */}
          <div className="space-y-1">
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Cart
            </Link>
            <h1 className="text-3xl sm:text-4xl font-serif font-bold text-brand-charcoal">
              Checkout — {activeGroup.cafeName}
            </h1>
            <p className="text-sm text-brand-muted">
              Complete your order directly with {activeGroup.cafeName}. Stock and prices are validated on the server.
            </p>
          </div>

          {settings && !settings.storeEnabled && (
            <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-semibold flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>This cafe&apos;s online store is currently paused and not accepting new orders.</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left Form Column */}
            <div className="lg:col-span-7 space-y-6">
              {/* 1. Fulfillment Method */}
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                <h2 className="text-lg font-serif font-bold text-brand-charcoal flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-brand-coffee text-white text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  Fulfillment Option
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!pickupAllowed}
                    onClick={() => setFulfillmentMethod('CAFE_PICKUP')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      fulfillmentMethod === 'CAFE_PICKUP'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border bg-white hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-sm text-brand-charcoal flex items-center gap-2">
                        <Store className="w-4 h-4 text-brand-coffee" /> Store Pickup
                      </span>
                      <span className="text-xs font-extrabold text-emerald-700">Free</span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      {pickupAllowed
                        ? settings?.pickupInstructions || 'Collect at the cafe counter once ready.'
                        : 'Unavailable for one or more items.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!shippingAllowed}
                    onClick={() => setFulfillmentMethod('SHIPPING')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      fulfillmentMethod !== 'CAFE_PICKUP'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border bg-white hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-sm text-brand-charcoal flex items-center gap-2">
                        <Truck className="w-4 h-4 text-brand-coffee" /> Local Shipping
                      </span>
                      <span className="text-xs font-extrabold text-brand-charcoal">
                        ₱{(settings?.defaultShippingFee ?? activeGroup.defaultShippingFee ?? 100).toFixed(0)}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      {shippingAllowed
                        ? settings?.freeShippingThreshold
                          ? `Free shipping on orders ₱${settings.freeShippingThreshold.toFixed(0)}+`
                          : 'Delivered to your doorstep.'
                        : 'Shipping disabled by this cafe.'}
                    </p>
                  </button>
                </div>

                {/* Shipping Address Form */}
                {fulfillmentMethod !== 'CAFE_PICKUP' && (
                  <div className="pt-4 border-t border-brand-border space-y-4">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-brand-coffee" /> Delivery Address
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          Recipient Name *
                        </label>
                        <input
                          type="text"
                          required
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="Full name"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          Mobile Number *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+63 9XX XXX XXXX"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                        Street Address / Building / Unit *
                      </label>
                      <input
                        type="text"
                        required
                        value={addressLine1}
                        onChange={(e) => setAddressLine1(e.target.value)}
                        placeholder="House no., street, subdivision or barangay"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                        Landmark / Delivery Notes (Optional)
                      </label>
                      <input
                        type="text"
                        value={addressLine2}
                        onChange={(e) => setAddressLine2(e.target.value)}
                        placeholder="Near gate, floor, landmarks"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          City / Municipality *
                        </label>
                        <input
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Davao City"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          Postal Code
                        </label>
                        <input
                          type="text"
                          value={postalCode}
                          onChange={(e) => setPostalCode(e.target.value)}
                          placeholder="8000"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Payment Method */}
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-4 shadow-xs">
                <h2 className="text-lg font-serif font-bold text-brand-charcoal flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-brand-coffee text-white text-xs font-bold flex items-center justify-center">
                    2
                  </span>
                  Payment Method
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('GCASH_QR_MANUAL')}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      paymentMethod === 'GCASH_QR_MANUAL'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-brand-charcoal">
                      <Smartphone className="w-4 h-4 text-blue-600" />
                      <span>GCash / E-Wallet</span>
                    </div>
                    <p className="text-[11px] text-brand-muted mt-1">
                      Pay via GCash transfer and submit proof on order confirmation.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK_TRANSFER_VERIFIED')}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      paymentMethod === 'BANK_TRANSFER_VERIFIED'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-brand-charcoal">
                      <CreditCard className="w-4 h-4 text-emerald-700" />
                      <span>Bank Transfer</span>
                    </div>
                    <p className="text-[11px] text-brand-muted mt-1">
                      InstaPay / PESONet deposit verified by cafe staff.
                    </p>
                  </button>

                  {fulfillmentMethod === 'CAFE_PICKUP' && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('MANUAL_OVER_THE_COUNTER')}
                      className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                        paymentMethod === 'MANUAL_OVER_THE_COUNTER'
                          ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                          : 'border-brand-border hover:border-brand-coffee/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm text-brand-charcoal">
                        <Banknote className="w-4 h-4 text-amber-700" />
                        <span>Cash on Pickup</span>
                      </div>
                      <p className="text-[11px] text-brand-muted mt-1">
                        Pay directly at the barista counter when collecting your items.
                      </p>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('GIFT_CARD')}
                    className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                      paymentMethod === 'GIFT_CARD'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm text-brand-charcoal">
                      <Gift className="w-4 h-4 text-amber-600" />
                      <span>Cafe Gift Card</span>
                    </div>
                    <p className="text-[11px] text-brand-muted mt-1">
                      Redeem an active digital gift card issued for {activeGroup.cafeName}.
                    </p>
                  </button>
                </div>

                {/* Payment Specific Guidance */}
                {paymentMethod === 'GCASH_QR_MANUAL' && (
                  <div className="p-4 rounded-2xl bg-blue-50/80 border border-blue-200 text-xs text-blue-950 space-y-1">
                    <div className="font-bold">GCash Payment Instructions</div>
                    {settings?.gcashNumber && (
                      <div>
                        Account Number: <strong className="font-mono">{settings.gcashNumber}</strong>
                      </div>
                    )}
                    <p className="text-blue-900">
                      {settings?.paymentInstructionsGcash ||
                        'Place your order now, then upload your GCash screenshot or reference number on the order page for quick verification.'}
                    </p>
                  </div>
                )}

                {paymentMethod === 'BANK_TRANSFER_VERIFIED' && (
                  <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                    <div className="font-bold">Bank Deposit / Transfer Details</div>
                    {settings?.bankAccountDetails && (
                      <div className="font-semibold whitespace-pre-line">{settings.bankAccountDetails}</div>
                    )}
                    <p className="text-emerald-900">
                      {settings?.paymentInstructionsBank ||
                        'Place your order now, then upload your bank transfer confirmation on the order detail page.'}
                    </p>
                  </div>
                )}

                {paymentMethod === 'GIFT_CARD' && (
                  <div className="pt-2 space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                      Gift Card Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={giftCardCode}
                      onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
                      placeholder="e.g. CFGC-XXXX-XXXX-XXXX"
                      className="w-full px-4 py-3 rounded-xl border border-brand-border font-mono text-sm text-brand-charcoal uppercase focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                    />
                    <p className="text-[11px] text-brand-muted">
                      Your gift card balance must cover the full order total (₱{computedTotal.toFixed(2)}). Gift cards issued by other cafes cannot be redeemed here.
                    </p>
                  </div>
                )}
              </div>

              {/* 3. Notes */}
              <div className="bg-white border border-brand-border rounded-3xl p-6 space-y-3 shadow-xs">
                <label className="text-sm font-bold text-brand-charcoal block">
                  Order Notes / Grind Preference (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  placeholder="e.g. Please grind beans for pour-over, or call upon arrival..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                />
              </div>
            </div>

            {/* Right Summary Column */}
            <div className="lg:col-span-5">
              <div className="bg-white border border-brand-border rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs lg:sticky lg:top-28">
                <div className="flex items-center justify-between border-b border-brand-border pb-4">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-brand-coffee">
                      Order Summary
                    </span>
                    <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                      {activeGroup.cafeName}
                    </h2>
                  </div>
                  {loadingSettings && <Loader2 className="w-4 h-4 animate-spin text-brand-coffee" />}
                </div>

                {/* Item rows */}
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {activeGroup.items.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <div className="font-semibold text-brand-charcoal line-clamp-1">
                          {item.quantity} × {item.productName}
                        </div>
                        {item.variantName && (
                          <div className="text-xs text-brand-muted">{item.variantName}</div>
                        )}
                      </div>
                      <span className="font-bold text-brand-charcoal shrink-0">
                        ₱{item.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-4 border-t border-brand-border space-y-2.5 text-sm">
                  <div className="flex justify-between text-brand-muted">
                    <span>Items Subtotal</span>
                    <span className="font-semibold text-brand-charcoal">
                      ₱{activeGroup.subtotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-brand-muted">
                    <span>{fulfillmentMethod === 'CAFE_PICKUP' ? 'Store Pickup Fee' : 'Shipping Fee'}</span>
                    <span className="font-semibold text-brand-charcoal">
                      {computedShippingFee === 0
                        ? 'Free'
                        : `₱${computedShippingFee.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                    </span>
                  </div>

                  {belowMinOrder && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                      Minimum order amount is ₱{minOrderAmount!.toFixed(2)}. Please add more items from this cafe.
                    </div>
                  )}

                  <div className="pt-3 border-t border-brand-border flex justify-between items-baseline">
                    <span className="text-base font-bold text-brand-charcoal">Total Payable</span>
                    <span className="text-2xl font-extrabold text-brand-coffee-dark">
                      ₱{computedTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || belowMinOrder || (settings !== null && !settings.storeEnabled)}
                  className="w-full py-4 px-6 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:bg-stone-200 disabled:text-stone-500 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Reserving Stock & Placing Order...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Place Order • ₱{computedTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}</span>
                    </>
                  )}
                </button>

                <div className="flex items-start gap-2.5 text-[11px] text-brand-muted pt-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <span>
                    Inventory is reserved atomically at checkout. Complete your store order to earn loyalty points from participating cafes.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </form>
      </PageContainer>
    </MainLayout>
  );
}
