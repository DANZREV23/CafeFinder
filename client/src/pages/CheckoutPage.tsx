import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Store,
  Truck,
  Navigation,
  CreditCard,
  Gift,
  Banknote,
  Smartphone,
  ShieldCheck,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Calendar,
  Clock,
  Tag,
  X,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { storeService } from '@/services/storeService';
import { promotionMarketingService } from '@/services/promotionMarketingService';
import {
  CafeStoreSettings,
  DeliveryValidationResult,
  FulfillmentMethod,
  OrderPaymentMethod,
  PickupSlot,
  PickupSlotsResponse,
} from '@/types/store';
import { CheckoutPromotionQuote, PromotionalCampaign } from '@/types/promotions';
import { formatDiscountLabel } from '@/components/promotions/PromotionalBanner';
import toast from 'react-hot-toast';

function formatLocalDateInput(date: Date, timeZone = 'Asia/Manila'): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback below
  }
  return date.toISOString().slice(0, 10);
}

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

  // Stage 46: Pickup scheduling state
  const [pickupDate, setPickupDate] = useState(() => formatLocalDateInput(new Date()));
  const [slotsData, setSlotsData] = useState<PickupSlotsResponse | null>(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<PickupSlot | null>(null);
  const [pickupInstructionsNote, setPickupInstructionsNote] = useState('');

  // Shipping & Local Delivery address fields
  const [recipientName, setRecipientName] = useState(user?.name || '');
  const [phone, setPhone] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Davao City');
  const [barangay, setBarangay] = useState('');
  const [postalCode, setPostalCode] = useState('8000');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');
  const [showCoordinates, setShowCoordinates] = useState(false);

  // Stage 46: Local delivery validation state
  const [deliveryValidation, setDeliveryValidation] = useState<DeliveryValidationResult | null>(null);
  const [validatingDelivery, setValidatingDelivery] = useState(false);

  // Stage 48: Promotional coupon quote state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [selectedCampaignId, setSelectedCampaignId] = useState('');
  const [promoCheckNonce, setPromoCheckNonce] = useState(0);
  const [promoQuote, setPromoQuote] = useState<CheckoutPromotionQuote | null>(null);
  const [validatingPromo, setValidatingPromo] = useState(false);
  const [promoError, setPromoError] = useState('');
  const [availableOffers, setAvailableOffers] = useState<PromotionalCampaign[]>([]);
  const [loadingOffers, setLoadingOffers] = useState(false);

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
          const tz = res.data.pickupTimezone || 'Asia/Manila';
          setPickupDate(formatLocalDateInput(new Date(), tz));

          const canPickup = res.data.pickupEnabled && activeGroup.pickupAvailable;
          const canLocalDelivery = Boolean(
            res.data.allowLocalDelivery ?? res.data.localDeliveryEnabled ?? activeGroup.localDeliveryAvailable
          );
          const canShip = res.data.shippingEnabled;

          if (canPickup) {
            setFulfillmentMethod('CAFE_PICKUP');
          } else if (canLocalDelivery) {
            setFulfillmentMethod('LOCAL_DELIVERY');
          } else if (canShip) {
            setFulfillmentMethod('SHIPPING');
          }
        }
      })
      .catch(() => {})
      .finally(() => setLoadingSettings(false));
  }, [activeGroup?.cafeId]);

  // If switching away from CAFE_PICKUP, Cash on Pickup cannot stay selected
  useEffect(() => {
    if (fulfillmentMethod !== 'CAFE_PICKUP' && paymentMethod === 'MANUAL_OVER_THE_COUNTER') {
      setPaymentMethod('GCASH_QR_MANUAL');
    }
  }, [fulfillmentMethod, paymentMethod]);

  // Load pickup slots whenever CAFE_PICKUP + pickupSchedulingEnabled + date changes
  useEffect(() => {
    if (!activeGroup || fulfillmentMethod !== 'CAFE_PICKUP' || !settings?.pickupSchedulingEnabled || !pickupDate) {
      return;
    }
    let cancelled = false;
    setLoadingSlots(true);
    setSelectedSlot(null);
    storeService
      .getPickupSlots(activeGroup.cafeId, pickupDate)
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setSlotsData(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) setSlotsData(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSlots(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeGroup?.cafeId, fulfillmentMethod, settings?.pickupSchedulingEnabled, pickupDate]);

  // Validate local delivery address whenever relevant fields change
  const runDeliveryValidation = async () => {
    if (!activeGroup) return;
    setValidatingDelivery(true);
    try {
      const lat = latitudeInput.trim() ? Number(latitudeInput.trim()) : undefined;
      const lng = longitudeInput.trim() ? Number(longitudeInput.trim()) : undefined;
      const res = await storeService.validateDeliveryAddress(activeGroup.cafeId, {
        city: city.trim() || undefined,
        barangay: barangay.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        latitude: lat !== undefined && Number.isFinite(lat) ? lat : undefined,
        longitude: lng !== undefined && Number.isFinite(lng) ? lng : undefined,
        subtotal: activeGroup.subtotal,
      });
      if (res.success && res.data) {
        setDeliveryValidation(res.data);
      }
    } catch (err: any) {
      setDeliveryValidation({
        supported: false,
        reason: err?.message || 'Unable to validate delivery address for this cafe.',
      });
    } finally {
      setValidatingDelivery(false);
    }
  };

  useEffect(() => {
    if (!activeGroup || fulfillmentMethod !== 'LOCAL_DELIVERY') {
      return;
    }
    const timer = setTimeout(() => {
      runDeliveryValidation();
    }, 350);
    return () => clearTimeout(timer);
  }, [
    activeGroup?.cafeId,
    activeGroup?.subtotal,
    fulfillmentMethod,
    city,
    barangay,
    postalCode,
    latitudeInput,
    longitudeInput,
  ]);

  const pickupAllowed = activeGroup
    ? (settings?.pickupEnabled ?? true) && activeGroup.pickupAvailable
    : false;
  const localDeliveryAllowed = activeGroup
    ? Boolean(
        settings?.allowLocalDelivery ??
          settings?.localDeliveryEnabled ??
          activeGroup.localDeliveryAvailable ??
          false
      )
    : false;
  const shippingAllowed = activeGroup
    ? settings?.shippingEnabled ?? activeGroup.shippingAvailable ?? true
    : false;

  const computedFulfillmentFee = (() => {
    if (!activeGroup) return 0;
    if (fulfillmentMethod === 'CAFE_PICKUP') return 0;
    if (fulfillmentMethod === 'LOCAL_DELIVERY') {
      if (deliveryValidation?.supported && typeof deliveryValidation.deliveryFee === 'number') {
        return deliveryValidation.deliveryFee;
      }
      return 0;
    }
    const threshold = settings?.freeShippingThreshold ?? activeGroup.freeShippingThreshold;
    if (threshold !== null && threshold !== undefined && activeGroup.subtotal >= threshold) {
      return 0;
    }
    return settings?.defaultShippingFee ?? activeGroup.defaultShippingFee ?? 100;
  })();

  // Stage 48: Prefill coupon from ?coupon= query param when present
  const requestedCoupon = searchParams.get('coupon');
  useEffect(() => {
    if (!requestedCoupon) return;
    const clean = requestedCoupon.trim().toUpperCase().replace(/\s+/g, '');
    if (clean) {
      setCouponInput(clean);
      setSelectedCampaignId('');
      setAppliedCouponCode(clean);
      setPromoError('');
      setPromoCheckNonce((n) => n + 1);
    }
  }, [requestedCoupon]);

  // Stage 48: Load active public offers for this cafe (plus platform offers)
  useEffect(() => {
    if (!activeGroup?.cafeId) {
      setAvailableOffers([]);
      return;
    }
    let cancelled = false;
    setLoadingOffers(true);
    promotionMarketingService
      .listPublicPromotions({ cafeId: activeGroup.cafeId, limit: 8 })
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setAvailableOffers(res.data.campaigns || []);
        }
      })
      .catch(() => {
        if (!cancelled) setAvailableOffers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingOffers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeGroup?.cafeId]);

  // Stage 48: Validate selected coupon or campaign against authoritative server rules
  useEffect(() => {
    if (!activeGroup || (!appliedCouponCode && !selectedCampaignId)) {
      return;
    }
    let cancelled = false;
    setValidatingPromo(true);
    setPromoError('');
    promotionMarketingService
      .validateCheckoutPromotion({
        cafeId: activeGroup.cafeId,
        couponCode: appliedCouponCode || undefined,
        campaignId: !appliedCouponCode && selectedCampaignId ? selectedCampaignId : undefined,
        fulfillmentMethod,
        shippingFeeOverride: computedFulfillmentFee,
        paymentMethod,
      })
      .then((res) => {
        if (cancelled) return;
        if (res.success && res.data) {
          setPromoQuote(res.data);
          if (!res.data.valid) {
            setPromoError(res.data.reason || 'Coupon code is not eligible for this order.');
          } else {
            setPromoError('');
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setPromoQuote(null);
          setPromoError(err?.message || 'Unable to validate coupon code.');
        }
      })
      .finally(() => {
        if (!cancelled) setValidatingPromo(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeGroup?.cafeId,
    activeGroup?.subtotal,
    appliedCouponCode,
    selectedCampaignId,
    fulfillmentMethod,
    computedFulfillmentFee,
    paymentMethod,
    promoCheckNonce,
  ]);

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

  const handleApplyCoupon = (overrideCode?: string) => {
    const raw = typeof overrideCode === 'string' ? overrideCode : couponInput;
    const clean = raw.trim().toUpperCase().replace(/\s+/g, '');
    if (!clean) {
      toast.error('Enter a promotional coupon code first');
      return;
    }
    setCouponInput(clean);
    setSelectedCampaignId('');
    setPromoError('');
    setAppliedCouponCode(clean);
    setPromoCheckNonce((n) => n + 1);
  };

  const handleApplyOffer = (campaign: PromotionalCampaign) => {
    const primaryCoupon = campaign.publicCoupons?.[0];
    if (primaryCoupon) {
      handleApplyCoupon(primaryCoupon.code);
      return;
    }
    setCouponInput('');
    setAppliedCouponCode('');
    setPromoError('');
    setSelectedCampaignId(campaign.id);
    setPromoCheckNonce((n) => n + 1);
  };

  const handleClearCoupon = () => {
    setCouponInput('');
    setAppliedCouponCode('');
    setSelectedCampaignId('');
    setPromoQuote(null);
    setPromoError('');
  };

  const normalizedDraftCoupon = couponInput.trim().toUpperCase().replace(/\s+/g, '');
  const hasUnappliedCouponDraft =
    Boolean(normalizedDraftCoupon) && normalizedDraftCoupon !== appliedCouponCode;

  const appliedProductDiscount = promoQuote?.valid ? promoQuote.productDiscountAmount : 0;
  const appliedDeliveryDiscount = promoQuote?.valid ? promoQuote.deliveryDiscountAmount : 0;
  const appliedTotalDiscount = promoQuote?.valid ? promoQuote.totalDiscountAmount : 0;
  const computedTotal = Math.max(0, activeGroup.subtotal + computedFulfillmentFee - appliedTotalDiscount);
  const minOrderAmount =
    fulfillmentMethod === 'LOCAL_DELIVERY' && deliveryValidation?.minOrderAmount !== undefined
      ? deliveryValidation.minOrderAmount ?? settings?.minOrderAmount ?? null
      : settings?.minOrderAmount ?? null;
  const belowMinOrder = minOrderAmount !== null && activeGroup.subtotal < minOrderAmount;

  const pickupSlotRequired = fulfillmentMethod === 'CAFE_PICKUP' && Boolean(settings?.pickupSchedulingEnabled);
  const missingRequiredPickupSlot = pickupSlotRequired && !selectedSlot;
  const localDeliveryUnsupported =
    fulfillmentMethod === 'LOCAL_DELIVERY' && (!deliveryValidation || !deliveryValidation.supported);

  const tz = settings?.pickupTimezone || 'Asia/Manila';
  const minPickupDate = formatLocalDateInput(new Date(), tz);
  const maxAdvanceDays = settings?.pickupAdvanceDays ?? 7;
  const maxPickupDate = formatLocalDateInput(
    new Date(Date.now() + maxAdvanceDays * 24 * 60 * 60 * 1000),
    tz
  );

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (belowMinOrder) {
      toast.error(`Minimum order for ${activeGroup.cafeName} is ₱${minOrderAmount!.toFixed(2)}`);
      return;
    }

    if (fulfillmentMethod === 'CAFE_PICKUP' && !pickupAllowed) {
      toast.error('Store pickup is not available for this order.');
      return;
    }

    if (missingRequiredPickupSlot) {
      toast.error('Please select a pickup date and time window.');
      return;
    }

    if (fulfillmentMethod !== 'CAFE_PICKUP') {
      if (!recipientName.trim() || !phone.trim() || !addressLine1.trim() || !city.trim()) {
        toast.error('Please fill in all required address fields');
        return;
      }
    }

    if (fulfillmentMethod === 'LOCAL_DELIVERY' && localDeliveryUnsupported) {
      toast.error(deliveryValidation?.reason || 'Please validate a supported local delivery address first.');
      return;
    }

    if (paymentMethod === 'GIFT_CARD' && !giftCardCode.trim()) {
      toast.error('Please enter your cafe gift card code');
      return;
    }

    const lat = latitudeInput.trim() ? Number(latitudeInput.trim()) : undefined;
    const lng = longitudeInput.trim() ? Number(longitudeInput.trim()) : undefined;

    setSubmitting(true);
    try {
      const res = await storeService.checkout({
        cafeId: activeGroup.cafeId,
        fulfillmentMethod,
        pickupSlotStart:
          fulfillmentMethod === 'CAFE_PICKUP' && selectedSlot ? selectedSlot.slotStart : undefined,
        pickupSlotEnd:
          fulfillmentMethod === 'CAFE_PICKUP' && selectedSlot ? selectedSlot.slotEnd : undefined,
        pickupInstructionsNote:
          fulfillmentMethod === 'CAFE_PICKUP' && pickupInstructionsNote.trim()
            ? pickupInstructionsNote.trim()
            : undefined,
        shippingAddress:
          fulfillmentMethod !== 'CAFE_PICKUP'
            ? {
                recipientName: recipientName.trim(),
                phone: phone.trim(),
                addressLine1: addressLine1.trim(),
                addressLine2: addressLine2.trim() || undefined,
                city: city.trim(),
                barangay: barangay.trim() || undefined,
                postalCode: postalCode.trim() || undefined,
                latitude: lat !== undefined && Number.isFinite(lat) ? lat : undefined,
                longitude: lng !== undefined && Number.isFinite(lng) ? lng : undefined,
              }
            : undefined,
        paymentMethod,
        giftCardCode: paymentMethod === 'GIFT_CARD' ? giftCardCode.trim().toUpperCase() : undefined,
        couponCode: promoQuote?.valid && promoQuote.coupon ? promoQuote.coupon.code : undefined,
        campaignId:
          promoQuote?.valid && promoQuote.campaign && !promoQuote.coupon
            ? promoQuote.campaign.id
            : undefined,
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
              Complete your order directly with {activeGroup.cafeName}. Stock, pickup windows, and delivery fees are validated on the server.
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-bold text-sm text-brand-charcoal flex items-center gap-1.5">
                        <Store className="w-4 h-4 text-brand-coffee shrink-0" /> Store Pickup
                      </span>
                      <span className="text-xs font-extrabold text-emerald-700 shrink-0">Free</span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      {pickupAllowed
                        ? settings?.pickupSchedulingEnabled
                          ? `Scheduled pickup (${settings.pickupPrepMinutes ?? 30}m prep)`
                          : settings?.pickupInstructions || 'Collect at the cafe counter once ready.'
                        : 'Unavailable for this order.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!localDeliveryAllowed}
                    onClick={() => setFulfillmentMethod('LOCAL_DELIVERY')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      fulfillmentMethod === 'LOCAL_DELIVERY'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border bg-white hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-bold text-sm text-brand-charcoal flex items-center gap-1.5">
                        <Navigation className="w-4 h-4 text-brand-coffee shrink-0" /> Local Delivery
                      </span>
                      <span className="text-xs font-bold text-brand-charcoal shrink-0 tabular-nums">
                        {deliveryValidation?.supported && typeof deliveryValidation.deliveryFee === 'number'
                          ? deliveryValidation.deliveryFee === 0
                            ? 'Free'
                            : `₱${deliveryValidation.deliveryFee.toFixed(0)}`
                          : 'Zone Rate'}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      {localDeliveryAllowed
                        ? settings?.deliveryEstimatedMinutes
                          ? `Cafe dispatch (~${settings.deliveryEstimatedMinutes} mins)`
                          : 'Same-day local delivery to supported zones.'
                        : 'Local delivery disabled by cafe.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={!shippingAllowed}
                    onClick={() => setFulfillmentMethod('SHIPPING')}
                    className={`p-4 rounded-2xl border text-left transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      fulfillmentMethod === 'SHIPPING'
                        ? 'border-brand-coffee bg-amber-50/70 ring-1 ring-brand-coffee'
                        : 'border-brand-border bg-white hover:border-brand-coffee/50'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1 gap-2">
                      <span className="font-bold text-sm text-brand-charcoal flex items-center gap-1.5">
                        <Truck className="w-4 h-4 text-brand-coffee shrink-0" /> Shipping
                      </span>
                      <span className="text-xs font-extrabold text-brand-charcoal shrink-0 tabular-nums">
                        ₱{(settings?.defaultShippingFee ?? activeGroup.defaultShippingFee ?? 100).toFixed(0)}
                      </span>
                    </div>
                    <p className="text-xs text-brand-muted">
                      {shippingAllowed
                        ? settings?.freeShippingThreshold
                          ? `Free shipping on orders ₱${settings.freeShippingThreshold.toFixed(0)}+`
                          : 'Delivered via courier.'
                        : 'Shipping disabled by cafe.'}
                    </p>
                  </button>
                </div>

                {/* Pickup Scheduling Section */}
                {fulfillmentMethod === 'CAFE_PICKUP' && pickupAllowed && (
                  <div className="pt-4 border-t border-brand-border space-y-4">
                    {settings?.pickupSchedulingEnabled ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h3 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal flex items-center gap-1.5">
                              <Calendar className="w-4 h-4 text-brand-coffee" /> Schedule Pickup Time Window *
                            </h3>
                            <p className="text-xs text-brand-muted mt-0.5">
                              Timezone: {tz} • Minimum prep time: {settings.pickupPrepMinutes ?? 30} minutes
                            </p>
                          </div>
                          <div>
                            <label htmlFor="pickup-date" className="sr-only">
                              Pickup Date
                            </label>
                            <input
                              id="pickup-date"
                              type="date"
                              min={minPickupDate}
                              max={maxPickupDate}
                              value={pickupDate}
                              onChange={(e) => setPickupDate(e.target.value)}
                              className="px-3.5 py-2 rounded-xl border border-brand-border text-sm font-semibold text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                            />
                          </div>
                        </div>

                        {loadingSlots ? (
                          <div className="flex items-center gap-2 py-4 text-xs text-brand-muted">
                            <Loader2 className="w-4 h-4 animate-spin text-brand-coffee" />
                            Checking cafe opening hours & available pickup windows...
                          </div>
                        ) : slotsData && (!slotsData.pickupEnabled || slotsData.slots.length === 0) ? (
                          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            {slotsData.reason || 'No pickup windows are available on this date. Please choose another date.'}
                          </div>
                        ) : slotsData ? (
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                            {slotsData.slots.map((slot) => {
                              const isSelected = selectedSlot?.slotStart === slot.slotStart;
                              return (
                                <button
                                  key={slot.slotStart}
                                  type="button"
                                  disabled={!slot.available}
                                  onClick={() => setSelectedSlot(slot)}
                                  className={`px-3 py-2.5 rounded-xl border text-left transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                    isSelected
                                      ? 'border-brand-coffee bg-brand-coffee text-white'
                                      : 'border-brand-border bg-white text-brand-charcoal hover:border-brand-coffee/60'
                                  }`}
                                >
                                  <div className="text-xs font-bold flex items-center gap-1.5 tabular-nums">
                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                    <span>{slot.label}</span>
                                  </div>
                                  <div
                                    className={`text-[11px] mt-0.5 tabular-nums ${
                                      isSelected ? 'text-amber-100' : 'text-brand-muted'
                                    }`}
                                  >
                                    {!slot.available
                                      ? 'Full / Closed'
                                      : slot.remainingCapacity !== null
                                      ? `${slot.remainingCapacity} spot${slot.remainingCapacity === 1 ? '' : 's'} left`
                                      : 'Available'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}

                        <div>
                          <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                            Pickup Instructions / Arrival Note (Optional)
                          </label>
                          <input
                            type="text"
                            value={pickupInstructionsNote}
                            onChange={(e) => setPickupInstructionsNote(e.target.value)}
                            placeholder="e.g. Will send courier / blue jacket / call upon arrival"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-brand-cream/60 border border-brand-border text-xs text-brand-charcoal">
                        You will receive a secure pickup verification code once your order is confirmed. Present that code at the counter when picking up your order.
                      </div>
                    )}
                  </div>
                )}

                {/* Shipping / Local Delivery Address Form */}
                {fulfillmentMethod !== 'CAFE_PICKUP' && (
                  <div className="pt-4 border-t border-brand-border space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-brand-charcoal flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-brand-coffee" />{' '}
                        {fulfillmentMethod === 'LOCAL_DELIVERY' ? 'Local Delivery Address' : 'Shipping Address'}
                      </h3>
                      {fulfillmentMethod === 'LOCAL_DELIVERY' && (
                        <button
                          type="button"
                          onClick={runDeliveryValidation}
                          disabled={validatingDelivery}
                          className="text-xs font-bold text-brand-coffee hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          {validatingDelivery && <Loader2 className="w-3 h-3 animate-spin" />}
                          Re-check Delivery Zone
                        </button>
                      )}
                    </div>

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
                        placeholder="House no., street, subdivision"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          Barangay / District
                        </label>
                        <input
                          type="text"
                          value={barangay}
                          onChange={(e) => setBarangay(e.target.value)}
                          placeholder="e.g. Poblacion, Matina, Buhangin"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-brand-charcoal mb-1.5">
                          Landmark / Gate Notes (Optional)
                        </label>
                        <input
                          type="text"
                          value={addressLine2}
                          onChange={(e) => setAddressLine2(e.target.value)}
                          placeholder="Near gate, floor, landmarks"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30 focus:border-brand-coffee"
                        />
                      </div>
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

                    {fulfillmentMethod === 'LOCAL_DELIVERY' && (
                      <div className="space-y-3">
                        <button
                          type="button"
                          onClick={() => setShowCoordinates((s) => !s)}
                          className="text-xs font-semibold text-brand-muted hover:text-brand-coffee cursor-pointer"
                        >
                          {showCoordinates ? 'Hide optional GPS coordinates' : '+ Provide optional GPS coordinates for radius-based zones'}
                        </button>

                        {showCoordinates && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 rounded-xl bg-brand-cream/40 border border-brand-border">
                            <div>
                              <label className="block text-xs font-bold text-brand-charcoal mb-1">
                                Latitude
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={latitudeInput}
                                onChange={(e) => setLatitudeInput(e.target.value)}
                                placeholder="e.g. 7.0731"
                                className="w-full px-3 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-charcoal"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-bold text-brand-charcoal mb-1">
                                Longitude
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={longitudeInput}
                                onChange={(e) => setLongitudeInput(e.target.value)}
                                placeholder="e.g. 125.6128"
                                className="w-full px-3 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-charcoal"
                              />
                            </div>
                          </div>
                        )}

                        {/* Authoritative backend validation result */}
                        {validatingDelivery ? (
                          <div className="p-3.5 rounded-xl bg-brand-cream/40 border border-brand-border text-xs text-brand-muted flex items-center gap-2">
                            <Loader2 className="w-4 h-4 animate-spin text-brand-coffee" />
                            Validating local delivery coverage and fee...
                          </div>
                        ) : deliveryValidation ? (
                          deliveryValidation.supported ? (
                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                              <div className="font-bold flex items-center justify-between gap-2">
                                <span className="flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                                  Supported Zone: {deliveryValidation.zoneName}
                                </span>
                                <span className="tabular-nums font-extrabold">
                                  {deliveryValidation.deliveryFee === 0
                                    ? 'Free Delivery'
                                    : `₱${Number(deliveryValidation.deliveryFee ?? 0).toFixed(2)}`}
                                </span>
                              </div>
                              <div className="text-emerald-800 flex flex-wrap gap-3 tabular-nums">
                                {deliveryValidation.estimatedMinutes && (
                                  <span>Est. delivery: ~{deliveryValidation.estimatedMinutes} mins</span>
                                )}
                                {typeof deliveryValidation.distanceKm === 'number' && (
                                  <span>Distance: {deliveryValidation.distanceKm.toFixed(1)} km</span>
                                )}
                                {deliveryValidation.freeDeliveryThreshold && (
                                  <span>
                                    Free delivery at ₱{deliveryValidation.freeDeliveryThreshold.toFixed(0)}+
                                  </span>
                                )}
                              </div>
                              {deliveryValidation.deliveryInstructions && (
                                <p className="text-emerald-900 pt-1">{deliveryValidation.deliveryInstructions}</p>
                              )}
                            </div>
                          ) : (
                            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 space-y-1">
                              <div className="font-bold flex items-center gap-1.5">
                                <AlertCircle className="w-4 h-4 text-rose-700 shrink-0" />
                                Local Delivery Unavailable for This Address
                              </div>
                              <p>{deliveryValidation.reason || 'Address does not match an active local delivery zone.'}</p>
                            </div>
                          )
                        ) : null}
                      </div>
                    )}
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
                      <span className="font-bold text-brand-charcoal shrink-0 tabular-nums">
                        ₱{item.totalPrice.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Promotional Coupon Code */}
                <div className="pt-4 border-t border-brand-border space-y-2.5">
                  <label htmlFor="checkout-coupon-input" className="text-xs font-bold uppercase tracking-wider text-brand-charcoal flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-brand-coffee" /> Promotional Coupon Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="checkout-coupon-input"
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCoupon();
                        }
                      }}
                      placeholder="e.g. BREW20"
                      className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-brand-border text-sm font-mono uppercase text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                    />
                    {(!appliedCouponCode || hasUnappliedCouponDraft || Boolean(promoError)) && (
                      <button
                        type="button"
                        disabled={validatingPromo}
                        onClick={() => handleApplyCoupon()}
                        className="px-4 py-2 rounded-xl bg-brand-charcoal hover:bg-stone-800 text-white text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-50"
                      >
                        {validatingPromo ? 'Checking...' : 'Apply'}
                      </button>
                    )}
                    {(appliedCouponCode || selectedCampaignId || promoQuote) && (
                      <button
                        type="button"
                        onClick={handleClearCoupon}
                        className="px-3 py-2 rounded-xl border border-brand-border text-xs font-bold text-brand-charcoal hover:bg-brand-cream inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </div>
                  {hasUnappliedCouponDraft && !validatingPromo && (
                    <p className="text-[11px] text-amber-800 font-medium">
                      Click Apply or press Enter to validate this coupon code.
                    </p>
                  )}
                  {(appliedCouponCode || selectedCampaignId) && promoQuote?.valid && (
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                      <div className="font-bold flex items-center justify-between gap-2">
                        <span>{promoQuote.campaign?.name || promoQuote.coupon?.code} applied</span>
                        <span className="tabular-nums">
                          -₱{promoQuote.totalDiscountAmount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      {promoQuote.compatibilityNotes.length > 0 && (
                        <ul className="text-[11px] text-emerald-800 space-y-0.5">
                          {promoQuote.compatibilityNotes.map((note, idx) => (
                            <li key={idx}>{note}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {promoError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                      {promoError}
                    </div>
                  )}

                  {!loadingOffers && availableOffers.length > 0 && (
                    <div className="pt-1.5 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                        Available Active Offers
                      </p>
                      <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
                        {availableOffers.map((offer) => {
                          const offerCoupon = offer.publicCoupons?.[0];
                          const isCurrent =
                            (offerCoupon && appliedCouponCode === offerCoupon.code && promoQuote?.valid) ||
                            (!offerCoupon && selectedCampaignId === offer.id && promoQuote?.valid);
                          return (
                            <button
                              key={offer.id}
                              type="button"
                              onClick={() => handleApplyOffer(offer)}
                              className={`w-full text-left px-3 py-2 rounded-lg border transition cursor-pointer flex items-center justify-between gap-2 ${
                                isCurrent
                                  ? 'border-brand-coffee bg-amber-50/70'
                                  : 'border-brand-border bg-brand-cream/40 hover:border-brand-coffee/60'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-brand-charcoal truncate">
                                  {offer.name}
                                </div>
                                <div className="text-[11px] text-brand-muted tabular-nums">
                                  {offer.badgeText || formatDiscountLabel(offer)}
                                  {offer.minOrderAmount
                                    ? ` · Min ₱${Number(offer.minOrderAmount).toLocaleString('en-PH')}`
                                    : ''}
                                </div>
                              </div>
                              <span className="shrink-0 px-2 py-0.5 rounded-md bg-white border border-brand-border text-[11px] font-mono font-bold text-brand-coffee">
                                {offerCoupon ? offerCoupon.code : isCurrent ? 'Applied' : 'Use Offer'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 border-t border-brand-border space-y-2.5 text-sm">
                  <div className="flex justify-between text-brand-muted">
                    <span>Items Subtotal</span>
                    <span className="font-semibold text-brand-charcoal tabular-nums">
                      ₱{activeGroup.subtotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div className="flex justify-between text-brand-muted">
                    <span>
                      {fulfillmentMethod === 'CAFE_PICKUP'
                        ? 'Store Pickup Fee'
                        : fulfillmentMethod === 'LOCAL_DELIVERY'
                        ? 'Local Delivery Fee'
                        : 'Shipping Fee'}
                    </span>
                    <span className="font-semibold text-brand-charcoal tabular-nums">
                      {fulfillmentMethod === 'LOCAL_DELIVERY' && !deliveryValidation?.supported
                        ? 'Validate address'
                        : computedFulfillmentFee === 0
                        ? 'Free'
                        : `₱${computedFulfillmentFee.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                    </span>
                  </div>

                  {appliedProductDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Promotional Discount</span>
                      <span className="tabular-nums">
                        -₱{appliedProductDiscount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {appliedDeliveryDiscount > 0 && (
                    <div className="flex justify-between text-emerald-700 font-semibold">
                      <span>Free Delivery Promo</span>
                      <span className="tabular-nums">
                        -₱{appliedDeliveryDiscount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  )}

                  {selectedSlot && fulfillmentMethod === 'CAFE_PICKUP' && (
                    <div className="flex justify-between text-xs text-brand-muted pt-1">
                      <span>Pickup Window</span>
                      <span className="font-semibold text-brand-charcoal tabular-nums">
                        {pickupDate} • {selectedSlot.label}
                      </span>
                    </div>
                  )}

                  {belowMinOrder && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold">
                      Minimum order amount is ₱{minOrderAmount!.toFixed(2)}. Please add more items from this cafe.
                    </div>
                  )}

                  <div className="pt-3 border-t border-brand-border flex justify-between items-baseline">
                    <span className="text-base font-bold text-brand-charcoal">Total Payable</span>
                    <span className="text-2xl font-extrabold text-brand-coffee-dark tabular-nums">
                      ₱{computedTotal.toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    belowMinOrder ||
                    missingRequiredPickupSlot ||
                    localDeliveryUnsupported ||
                    (settings !== null && !settings.storeEnabled)
                  }
                  className="w-full py-4 px-6 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark disabled:bg-stone-200 disabled:text-stone-500 text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Reserving Stock &amp; Placing Order...</span>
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
                    Inventory, pickup capacity, and delivery charges are validated authoritatively on the server at checkout.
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
