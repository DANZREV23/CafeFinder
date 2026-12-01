import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Megaphone,
  TicketPercent,
  BarChart3,
  Plus,
  RefreshCw,
  Upload,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  XCircle,
  Archive,
  Edit3,
  Sparkles,
  Copy,
  AlertCircle,
  ArrowLeft,
  Calendar,
  Tag,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { ownerService, OwnerCafeSummary } from '@/services/ownerService';
import { storeService } from '@/services/storeService';
import { promotionMarketingService, CampaignUpsertInput } from '@/services/promotionMarketingService';
import { CafeProduct, CafeProductCategory } from '@/types/store';
import {
  CampaignStatus,
  CampaignType,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  OwnerMarketingAnalytics,
  PromotionalCampaign,
  PromotionalCoupon,
} from '@/types/promotions';
import { cn } from '@/lib/utils';
import {
  formatInstantForZonedInput,
  zonedInputToIso,
  formatZonedDateTime,
} from '@/utils/zonedDateTime';

type OwnerTab = 'campaigns' | 'coupons' | 'analytics';

const CAMPAIGN_TYPES: { value: CampaignType; label: string }[] = [
  { value: 'PERCENTAGE_DISCOUNT', label: 'Percentage Discount' },
  { value: 'FIXED_AMOUNT_DISCOUNT', label: 'Fixed Amount Off' },
  { value: 'FREE_DELIVERY', label: 'Free Local Delivery' },
  { value: 'BUY_X_GET_Y', label: 'Buy X Get Y' },
  { value: 'PRODUCT_BUNDLE', label: 'Product Bundle' },
  { value: 'SEASONAL_PROMOTION', label: 'Seasonal Promotion' },
  { value: 'NEW_CUSTOMER_PROMOTION', label: 'New Customer Offer' },
  { value: 'LOYALTY_MEMBER_PROMOTION', label: 'Loyalty Member Exclusive' },
  { value: 'OTHER', label: 'Other Campaign' },
];

const DISCOUNT_VALUE_TYPES: { value: DiscountValueType; label: string }[] = [
  { value: 'PERCENTAGE', label: 'Percentage (%)' },
  { value: 'FIXED_AMOUNT', label: 'Fixed Amount (₱)' },
  { value: 'FREE_DELIVERY', label: 'Free Local Delivery' },
  { value: 'BUY_X_GET_Y', label: 'Buy X Get Y' },
  { value: 'BUNDLE_FIXED_PRICE', label: 'Bundle Fixed Price (₱)' },
];

const TIMEZONE_OPTIONS = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
  'Europe/London',
];

function defaultStartLocal(timeZone = 'Asia/Manila'): string {
  // 1 minute in the past in campaign timezone ensures immediate activation on submit
  return formatInstantForZonedInput(new Date(Date.now() - 60 * 1000), timeZone);
}

function defaultEndLocal(timeZone = 'Asia/Manila'): string {
  return formatInstantForZonedInput(new Date(Date.now() + 14 * 24 * 60 * 60 * 1000), timeZone);
}

function statusTagClass(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'REDEEMED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'SCHEDULED':
    case 'RESERVED':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'PAUSED':
    case 'DRAFT':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'CANCELLED':
    case 'REVERSED':
    case 'EXPIRED':
    case 'RELEASED':
      return 'bg-stone-100 text-stone-600 border-stone-200';
    default:
      return 'bg-stone-100 text-stone-700 border-stone-200';
  }
}

export default function OwnerMarketingPage() {
  const [cafes, setCafes] = useState<OwnerCafeSummary[]>([]);
  const [selectedCafeId, setSelectedCafeId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<OwnerTab>('campaigns');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [coupons, setCoupons] = useState<PromotionalCoupon[]>([]);
  const [analytics, setAnalytics] = useState<OwnerMarketingAnalytics | null>(null);
  const [products, setProducts] = useState<CafeProduct[]>([]);
  const [categories, setCategories] = useState<CafeProductCategory[]>([]);

  // Campaign Builder Form State
  const [showCampaignForm, setShowCampaignForm] = useState(false);
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);

  const [campName, setCampName] = useState('');
  const [campDescription, setCampDescription] = useState('');
  const [campType, setCampType] = useState<CampaignType>('PERCENTAGE_DISCOUNT');
  const [campStatus, setCampStatus] = useState<CampaignStatus>('ACTIVE');
  const [campStartAt, setCampStartAt] = useState(defaultStartLocal());
  const [campEndAt, setCampEndAt] = useState(defaultEndLocal());
  const [campTimezone, setCampTimezone] = useState('Asia/Manila');
  const [discountValueType, setDiscountValueType] = useState<DiscountValueType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [minOrderAmount, setMinOrderAmount] = useState('');
  const [buyQuantity, setBuyQuantity] = useState('2');
  const [getQuantity, setGetQuantity] = useState('1');
  const [getDiscountPercent, setGetDiscountPercent] = useState('100');
  const [bundlePrice, setBundlePrice] = useState('');
  const [bundleRequiredProductIds, setBundleRequiredProductIds] = useState<string[]>([]);
  const [customerEligibility, setCustomerEligibility] = useState<CustomerEligibilityType>('ALL');
  const [usageLimitTotal, setUsageLimitTotal] = useState('');
  const [usageLimitPerCustomer, setUsageLimitPerCustomer] = useState('');
  const [allowStackWithFreeDelivery, setAllowStackWithFreeDelivery] = useState(false);
  const [allowStackWithLoyalty, setAllowStackWithLoyalty] = useState(true);
  const [allowStackWithGiftCard, setAllowStackWithGiftCard] = useState(true);
  const [allowStackWithBundles, setAllowStackWithBundles] = useState(false);
  const [appliesToAllProducts, setAppliesToAllProducts] = useState(true);
  const [eligibleProductIds, setEligibleProductIds] = useState<string[]>([]);
  const [eligibleCategoryIds, setEligibleCategoryIds] = useState<string[]>([]);
  const [bannerImageUrl, setBannerImageUrl] = useState('');
  const [bannerHeadline, setBannerHeadline] = useState('');
  const [badgeText, setBadgeText] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublic, setIsPublic] = useState(true);

  // Coupon Creation / Editing Form State
  const [creatingCoupon, setCreatingCoupon] = useState(false);
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null);
  const [couponCampaignId, setCouponCampaignId] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [couponPrefix, setCouponPrefix] = useState('CAFE');
  const [couponDescription, setCouponDescription] = useState('');
  const [couponMinOrder, setCouponMinOrder] = useState('');
  const [couponMaxDiscount, setCouponMaxDiscount] = useState('');
  const [couponTotalLimit, setCouponTotalLimit] = useState('');
  const [couponPerUserLimit, setCouponPerUserLimit] = useState('1');
  const [couponStartsAt, setCouponStartsAt] = useState('');
  const [couponEndsAt, setCouponEndsAt] = useState('');
  const [generatingPreview, setGeneratingPreview] = useState(false);

  const selectedCafe = useMemo(
    () => cafes.find((c) => c.id === selectedCafeId) || null,
    [cafes, selectedCafeId]
  );

  const selectedCouponCampaign = useMemo(
    () => campaigns.find((c) => c.id === couponCampaignId) || null,
    [campaigns, couponCampaignId]
  );
  const couponFormTimezone = selectedCouponCampaign?.timezone || 'Asia/Manila';

  useEffect(() => {
    ownerService
      .getOwnedCafes()
      .then((res) => {
        const list = res.data || [];
        setCafes(list);
        if (list.length > 0) {
          setSelectedCafeId(list[0].id);
        } else {
          setLoading(false);
        }
      })
      .catch((err) => {
        toast.error(err?.message || 'Failed to load your cafes');
        setLoading(false);
      });
  }, []);

  const loadCafeMarketingData = async (cafeId: string, silent = false) => {
    if (!cafeId) return;
    if (!silent) setLoading(true);
    else setRefreshing(true);
    try {
      const [campRes, coupRes, analRes, prodRes, catRes] = await Promise.all([
        promotionMarketingService.getOwnerCampaigns(cafeId),
        promotionMarketingService.getOwnerCoupons(cafeId),
        promotionMarketingService.getOwnerMarketingAnalytics(cafeId),
        storeService.getOwnerProducts(cafeId),
        storeService.getCategories(cafeId),
      ]);
      const campList = campRes.data || [];
      setCampaigns(campList);
      setCoupons(coupRes.data || []);
      setAnalytics(analRes.data || null);
      setProducts(prodRes.data?.products || []);
      setCategories(catRes.data || []);
      if (campList.length > 0 && !couponCampaignId) {
        setCouponCampaignId(campList[0].id);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load marketing portal data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (selectedCafeId) {
      loadCafeMarketingData(selectedCafeId);
    }
  }, [selectedCafeId]);

  const resetCampaignForm = () => {
    setEditingCampaignId(null);
    setCampName('');
    setCampDescription('');
    setCampType('PERCENTAGE_DISCOUNT');
    setCampStatus('ACTIVE');
    setCampTimezone('Asia/Manila');
    setCampStartAt(defaultStartLocal('Asia/Manila'));
    setCampEndAt(defaultEndLocal('Asia/Manila'));
    setDiscountValueType('PERCENTAGE');
    setDiscountValue('15');
    setMaxDiscountAmount('');
    setMinOrderAmount('');
    setBuyQuantity('2');
    setGetQuantity('1');
    setGetDiscountPercent('100');
    setBundlePrice('');
    setBundleRequiredProductIds([]);
    setCustomerEligibility('ALL');
    setUsageLimitTotal('');
    setUsageLimitPerCustomer('');
    setAllowStackWithFreeDelivery(false);
    setAllowStackWithLoyalty(true);
    setAllowStackWithGiftCard(true);
    setAllowStackWithBundles(false);
    setAppliesToAllProducts(true);
    setEligibleProductIds([]);
    setEligibleCategoryIds([]);
    setBannerImageUrl('');
    setBannerHeadline('');
    setBadgeText('');
    setIsFeatured(false);
    setIsPublic(true);
  };

  const openEditCampaign = (c: PromotionalCampaign) => {
    const tz = c.timezone || 'Asia/Manila';
    setEditingCampaignId(c.id);
    setCampName(c.name);
    setCampDescription(c.description);
    setCampType(c.campaignType);
    setCampStatus(c.status);
    setCampTimezone(tz);
    setCampStartAt(formatInstantForZonedInput(c.startAt, tz));
    setCampEndAt(formatInstantForZonedInput(c.endAt, tz));
    setDiscountValueType(c.discountValueType);
    setDiscountValue(String(c.discountValue ?? 0));
    setMaxDiscountAmount(c.maxDiscountAmount != null ? String(c.maxDiscountAmount) : '');
    setMinOrderAmount(c.minOrderAmount != null ? String(c.minOrderAmount) : '');
    setBuyQuantity(c.buyQuantity != null ? String(c.buyQuantity) : '2');
    setGetQuantity(c.getQuantity != null ? String(c.getQuantity) : '1');
    setGetDiscountPercent(c.getDiscountPercent != null ? String(c.getDiscountPercent) : '100');
    setBundlePrice(c.bundlePrice != null ? String(c.bundlePrice) : '');
    setBundleRequiredProductIds(c.bundleRequiredProductIds || []);
    setCustomerEligibility(c.customerEligibility || 'ALL');
    setUsageLimitTotal(c.usageLimitTotal != null ? String(c.usageLimitTotal) : '');
    setUsageLimitPerCustomer(c.usageLimitPerCustomer != null ? String(c.usageLimitPerCustomer) : '');
    setAllowStackWithFreeDelivery(Boolean(c.allowStackWithFreeDelivery));
    setAllowStackWithLoyalty(Boolean(c.allowStackWithLoyalty));
    setAllowStackWithGiftCard(Boolean(c.allowStackWithGiftCard));
    setAllowStackWithBundles(Boolean(c.allowStackWithBundles));
    setAppliesToAllProducts(Boolean(c.appliesToAllProducts));
    setEligibleProductIds(
      (c.eligibleProducts || []).map((ep: any) => ep.productId || ep.product?.id || ep.id).filter(Boolean)
    );
    setEligibleCategoryIds(
      (c.eligibleCategories || []).map((ec: any) => ec.categoryId || ec.category?.id || ec.id).filter(Boolean)
    );
    setBannerImageUrl(c.bannerImageUrl || '');
    setBannerHeadline(c.bannerHeadline || '');
    setBadgeText(c.badgeText || '');
    setIsFeatured(Boolean(c.isFeatured));
    setIsPublic(Boolean(c.isPublic));
    setShowCampaignForm(true);
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingBanner(true);
    try {
      const res = await promotionMarketingService.uploadCampaignBanner(file, campName || 'Campaign banner');
      setBannerImageUrl(res.data.bannerImageUrl || res.data.url);
      toast.success('Campaign banner uploaded');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to upload banner image');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId) return;

    const startIso = zonedInputToIso(campStartAt, campTimezone);
    const endIso = zonedInputToIso(campEndAt, campTimezone);
    if (!startIso || !endIso) {
      toast.error('Please provide valid start and end date/times');
      return;
    }

    const payload: CampaignUpsertInput = {
      name: campName.trim(),
      description: campDescription.trim(),
      campaignType: campType,
      status: campStatus,
      startAt: startIso,
      endAt: endIso,
      timezone: campTimezone,
      bannerImageUrl: bannerImageUrl.trim() || null,
      bannerHeadline: bannerHeadline.trim() || null,
      badgeText: badgeText.trim() || null,
      isFeatured,
      isPublic,
      discountValueType,
      discountValue: discountValueType === 'FREE_DELIVERY' ? 0 : Number(discountValue || 0),
      maxDiscountAmount: maxDiscountAmount ? Number(maxDiscountAmount) : null,
      minOrderAmount: minOrderAmount ? Number(minOrderAmount) : null,
      buyQuantity: discountValueType === 'BUY_X_GET_Y' ? Number(buyQuantity || 2) : null,
      getQuantity: discountValueType === 'BUY_X_GET_Y' ? Number(getQuantity || 1) : null,
      getDiscountPercent: discountValueType === 'BUY_X_GET_Y' ? Number(getDiscountPercent || 100) : null,
      bundlePrice: discountValueType === 'BUNDLE_FIXED_PRICE' && bundlePrice ? Number(bundlePrice) : null,
      bundleRequiredProductIds: discountValueType === 'BUNDLE_FIXED_PRICE' ? bundleRequiredProductIds : [],
      customerEligibility,
      usageLimitTotal: usageLimitTotal ? Number(usageLimitTotal) : null,
      usageLimitPerCustomer: usageLimitPerCustomer ? Number(usageLimitPerCustomer) : null,
      allowStackWithFreeDelivery,
      allowStackWithLoyalty,
      allowStackWithGiftCard,
      allowStackWithBundles,
      appliesToAllProducts,
      eligibleProductIds: appliesToAllProducts ? [] : eligibleProductIds,
      eligibleCategoryIds: appliesToAllProducts ? [] : eligibleCategoryIds,
    };

    setSavingCampaign(true);
    try {
      if (editingCampaignId) {
        await promotionMarketingService.updateOwnerCampaign(editingCampaignId, payload);
        toast.success('Campaign updated');
      } else {
        await promotionMarketingService.createOwnerCampaign(selectedCafeId, payload);
        toast.success('Promotional campaign created');
      }
      setShowCampaignForm(false);
      resetCampaignForm();
      await loadCafeMarketingData(selectedCafeId, true);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save campaign');
    } finally {
      setSavingCampaign(false);
    }
  };

  const handleTransitionCampaignStatus = async (
    campaignId: string,
    status: CampaignStatus,
    activateImmediately = false
  ) => {
    try {
      await promotionMarketingService.updateOwnerCampaignStatus(campaignId, status, {
        activateImmediately,
      });
      toast.success(
        activateImmediately ? 'Campaign activated immediately' : `Campaign status updated to ${status}`
      );
      await loadCafeMarketingData(selectedCafeId, true);
    } catch (err: any) {
      toast.error(err?.message || 'Unable to update campaign status');
    }
  };

  const handleGeneratePreviewCode = async () => {
    setGeneratingPreview(true);
    try {
      const res = await promotionMarketingService.previewGeneratedCouponCode(couponPrefix || 'CAFE');
      setCouponCode(res.data.code);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to generate code');
    } finally {
      setGeneratingPreview(false);
    }
  };

  const resetCouponForm = () => {
    setEditingCouponId(null);
    setCouponCode('');
    setCouponDescription('');
    setCouponMinOrder('');
    setCouponMaxDiscount('');
    setCouponTotalLimit('');
    setCouponPerUserLimit('1');
    setCouponStartsAt('');
    setCouponEndsAt('');
  };

  const openEditCoupon = (cp: PromotionalCoupon) => {
    const tz = cp.campaign?.timezone || 'Asia/Manila';
    setEditingCouponId(cp.id);
    setCouponCampaignId(cp.campaignId);
    setCouponCode(cp.code);
    setCouponDescription(cp.description || '');
    setCouponMinOrder(cp.minOrderAmount != null ? String(cp.minOrderAmount) : '');
    setCouponMaxDiscount(cp.maxDiscountAmount != null ? String(cp.maxDiscountAmount) : '');
    setCouponTotalLimit(cp.usageLimitTotal != null ? String(cp.usageLimitTotal) : '');
    setCouponPerUserLimit(cp.usageLimitPerCustomer != null ? String(cp.usageLimitPerCustomer) : '');
    setCouponStartsAt(formatInstantForZonedInput(cp.startsAt, tz));
    setCouponEndsAt(formatInstantForZonedInput(cp.endsAt, tz));
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCafeId || !couponCampaignId) {
      toast.error('Please select a campaign for this coupon');
      return;
    }

    const startsIso = couponStartsAt ? zonedInputToIso(couponStartsAt, couponFormTimezone) : null;
    const endsIso = couponEndsAt ? zonedInputToIso(couponEndsAt, couponFormTimezone) : null;

    setCreatingCoupon(true);
    try {
      if (editingCouponId) {
        await promotionMarketingService.updateOwnerCoupon(editingCouponId, {
          description: couponDescription.trim() || null,
          minOrderAmount: couponMinOrder ? Number(couponMinOrder) : null,
          maxDiscountAmount: couponMaxDiscount ? Number(couponMaxDiscount) : null,
          usageLimitTotal: couponTotalLimit ? Number(couponTotalLimit) : null,
          usageLimitPerCustomer: couponPerUserLimit ? Number(couponPerUserLimit) : null,
          startsAt: startsIso,
          endsAt: endsIso,
        });
        toast.success(`Coupon ${couponCode} updated`);
      } else {
        const res = await promotionMarketingService.createOwnerCoupon(selectedCafeId, {
          campaignId: couponCampaignId,
          code: couponCode.trim() || undefined,
          autoGenerate: !couponCode.trim(),
          codePrefix: couponPrefix || 'CAFE',
          description: couponDescription.trim() || undefined,
          minOrderAmount: couponMinOrder ? Number(couponMinOrder) : null,
          maxDiscountAmount: couponMaxDiscount ? Number(couponMaxDiscount) : null,
          usageLimitTotal: couponTotalLimit ? Number(couponTotalLimit) : null,
          usageLimitPerCustomer: couponPerUserLimit ? Number(couponPerUserLimit) : null,
          startsAt: startsIso,
          endsAt: endsIso,
        });
        toast.success(`Coupon ${res.data.code} created`);
      }
      resetCouponForm();
      await loadCafeMarketingData(selectedCafeId, true);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save coupon');
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleCouponStatusChange = async (
    couponId: string,
    status: CouponStatus,
    activateImmediately = false
  ) => {
    try {
      await promotionMarketingService.updateOwnerCouponStatus(
        couponId,
        status,
        activateImmediately ? 'Activated immediately by owner' : undefined,
        { activateImmediately }
      );
      toast.success(activateImmediately ? 'Coupon activated for immediate checkout' : `Coupon updated to ${status}`);
      await loadCafeMarketingData(selectedCafeId, true);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update coupon');
    }
  };

  const toggleProductSelection = (id: string, list: string[], setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <MainLayout>
      <PageContainer className="py-10 space-y-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-brand-border pb-6">
          <div className="space-y-2">
            <Link
              to="/owner"
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Owner Dashboard
            </Link>
            <h1 className="text-3xl md:text-4xl font-serif font-bold text-brand-charcoal">
              Marketing, Campaigns &amp; Coupons
            </h1>
            <p className="text-sm text-brand-muted max-w-2xl">
              Launch promotional campaigns, generate cryptographic coupon codes, configure stacking rules,
              and track verified paid revenue without unverified estimates.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cafes.length > 0 && (
              <select
                value={selectedCafeId}
                onChange={(e) => {
                  setSelectedCafeId(e.target.value);
                  setCouponCampaignId('');
                }}
                aria-label="Select Cafe"
                className="px-3.5 py-2.5 rounded-xl border border-brand-border bg-white text-sm font-semibold text-brand-charcoal"
              >
                {cafes.map((cafe) => (
                  <option key={cafe.id} value={cafe.id}>
                    {cafe.name} ({cafe.city})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => selectedCafeId && loadCafeMarketingData(selectedCafeId, true)}
              disabled={refreshing || !selectedCafeId}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-brand-border bg-white text-sm font-semibold text-brand-charcoal hover:bg-stone-50 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
              Refresh
            </button>
          </div>
        </div>

        {cafes.length === 0 && !loading ? (
          <div className="bg-white border border-brand-border rounded-2xl p-10 text-center space-y-3">
            <Megaphone className="w-10 h-10 text-brand-coffee mx-auto" />
            <h2 className="text-xl font-serif font-bold text-brand-charcoal">No Claimed Cafes Yet</h2>
            <p className="text-sm text-brand-muted max-w-md mx-auto">
              Claim or own a published cafe to create promotional campaigns and store coupons.
            </p>
            <Link
              to="/owner/claims"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-charcoal text-white text-sm font-bold"
            >
              View Owner Claims
            </Link>
          </div>
        ) : (
          <>
            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-brand-border pb-3">
              {[
                { id: 'campaigns', label: `Campaigns (${campaigns.length})`, icon: Megaphone },
                { id: 'coupons', label: `Coupons & Generator (${coupons.length})`, icon: TicketPercent },
                { id: 'analytics', label: 'Analytics & Redemptions', icon: BarChart3 },
              ].map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as OwnerTab)}
                    className={cn(
                      'inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer',
                      active
                        ? 'bg-brand-charcoal text-white'
                        : 'bg-white border border-brand-border text-brand-charcoal hover:bg-stone-50'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center">
                <RefreshCw className="w-7 h-7 animate-spin text-brand-coffee" />
              </div>
            ) : (
              <>
                {/* =========================================================
                    TAB 1: CAMPAIGNS
                   ========================================================= */}
                {activeTab === 'campaigns' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                          Campaigns for {selectedCafe?.name}
                        </h2>
                        <p className="text-xs text-brand-muted">
                          All discount math is evaluated exclusively server-side with Decimal precision.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          resetCampaignForm();
                          setShowCampaignForm((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-charcoal text-white text-sm font-bold hover:bg-brand-charcoal/90 cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                        {showCampaignForm ? 'Close Builder' : 'New Promotional Campaign'}
                      </button>
                    </div>

                    {showCampaignForm && (
                      <form
                        onSubmit={handleSaveCampaign}
                        className="bg-white border border-brand-border rounded-2xl p-6 md:p-8 space-y-6 shadow-sm"
                      >
                        <div className="flex items-center justify-between border-b border-brand-border pb-4">
                          <h3 className="text-lg font-serif font-bold text-brand-charcoal">
                            {editingCampaignId ? 'Edit Campaign' : 'Create Promotional Campaign'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => {
                              setShowCampaignForm(false);
                              resetCampaignForm();
                            }}
                            className="text-xs font-bold text-brand-muted hover:text-brand-charcoal cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Campaign Name *
                            </label>
                            <input
                              required
                              value={campName}
                              onChange={(e) => setCampName(e.target.value)}
                              placeholder="e.g., Rainy Season Pour-Over Promo"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Campaign Type *
                            </label>
                            <select
                              value={campType}
                              onChange={(e) => {
                                const val = e.target.value as CampaignType;
                                setCampType(val);
                                if (val === 'FREE_DELIVERY') setDiscountValueType('FREE_DELIVERY');
                                else if (val === 'BUY_X_GET_Y') setDiscountValueType('BUY_X_GET_Y');
                                else if (val === 'PRODUCT_BUNDLE') setDiscountValueType('BUNDLE_FIXED_PRICE');
                                else if (val === 'FIXED_AMOUNT_DISCOUNT') setDiscountValueType('FIXED_AMOUNT');
                                else if (val === 'PERCENTAGE_DISCOUNT') setDiscountValueType('PERCENTAGE');
                              }}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm bg-white"
                            >
                              {CAMPAIGN_TYPES.map((ct) => (
                                <option key={ct.value} value={ct.value}>
                                  {ct.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Description &amp; Customer Terms *
                            </label>
                            <textarea
                              required
                              rows={3}
                              value={campDescription}
                              onChange={(e) => setCampDescription(e.target.value)}
                              placeholder="Explain qualifying products, minimum spend, and offer highlights."
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Discount Calculation Mode *
                            </label>
                            <select
                              value={discountValueType}
                              onChange={(e) => setDiscountValueType(e.target.value as DiscountValueType)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm bg-white"
                            >
                              {DISCOUNT_VALUE_TYPES.map((dt) => (
                                <option key={dt.value} value={dt.value}>
                                  {dt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {discountValueType !== 'FREE_DELIVERY' && discountValueType !== 'BUY_X_GET_Y' && (
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                                {discountValueType === 'PERCENTAGE'
                                  ? 'Percentage Off (%) *'
                                  : discountValueType === 'BUNDLE_FIXED_PRICE'
                                  ? 'Reference Discount / Value'
                                  : 'Fixed Amount Off (₱) *'}
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max={discountValueType === 'PERCENTAGE' ? '100' : undefined}
                                value={discountValue}
                                onChange={(e) => setDiscountValue(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm tabular-nums"
                              />
                            </div>
                          )}

                          {discountValueType === 'BUY_X_GET_Y' && (
                            <div className="grid grid-cols-3 gap-3 md:col-span-2 bg-stone-50 p-4 rounded-xl border border-brand-border">
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-brand-charcoal">Buy Qty (X)</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={buyQuantity}
                                  onChange={(e) => setBuyQuantity(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-brand-border text-sm tabular-nums bg-white"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-brand-charcoal">Get Qty (Y)</label>
                                <input
                                  type="number"
                                  min="1"
                                  value={getQuantity}
                                  onChange={(e) => setGetQuantity(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-brand-border text-sm tabular-nums bg-white"
                                />
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-brand-charcoal">Y Discount (%)</label>
                                <input
                                  type="number"
                                  min="1"
                                  max="100"
                                  value={getDiscountPercent}
                                  onChange={(e) => setGetDiscountPercent(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border border-brand-border text-sm tabular-nums bg-white"
                                />
                              </div>
                            </div>
                          )}

                          {discountValueType === 'BUNDLE_FIXED_PRICE' && (
                            <div className="md:col-span-2 bg-stone-50 p-4 rounded-xl border border-brand-border space-y-3">
                              <div className="space-y-1">
                                <label className="text-xs font-bold text-brand-charcoal">
                                  Bundle Fixed Price (₱) *
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="1"
                                  required
                                  value={bundlePrice}
                                  onChange={(e) => setBundlePrice(e.target.value)}
                                  placeholder="e.g., 899.00"
                                  className="w-full max-w-xs px-3 py-2 rounded-lg border border-brand-border text-sm tabular-nums bg-white"
                                />
                              </div>
                              <div className="space-y-1.5">
                                <label className="text-xs font-bold text-brand-charcoal">
                                  Required Bundle Products (Customer must have all selected products in cart)
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-40 overflow-y-auto p-2 bg-white rounded-lg border border-brand-border">
                                  {products.map((p) => (
                                    <label
                                      key={p.id}
                                      className="flex items-center gap-2 text-xs text-brand-charcoal cursor-pointer p-1 hover:bg-stone-50 rounded"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={bundleRequiredProductIds.includes(p.id)}
                                        onChange={() =>
                                          toggleProductSelection(
                                            p.id,
                                            bundleRequiredProductIds,
                                            setBundleRequiredProductIds
                                          )
                                        }
                                      />
                                      <span className="truncate">{p.name}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Minimum Order Subtotal (₱)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={minOrderAmount}
                              onChange={(e) => setMinOrderAmount(e.target.value)}
                              placeholder="Optional"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm tabular-nums"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Max Discount Cap (₱)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={maxDiscountAmount}
                              onChange={(e) => setMaxDiscountAmount(e.target.value)}
                              placeholder="Optional cap"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm tabular-nums"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Start Date &amp; Time *
                            </label>
                            <input
                              type="datetime-local"
                              required
                              value={campStartAt}
                              onChange={(e) => setCampStartAt(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              End Date &amp; Time *
                            </label>
                            <input
                              type="datetime-local"
                              required
                              value={campEndAt}
                              onChange={(e) => setCampEndAt(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Timezone
                            </label>
                            <select
                              value={campTimezone}
                              onChange={(e) => setCampTimezone(e.target.value)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm bg-white"
                            >
                              {TIMEZONE_OPTIONS.map((tz) => (
                                <option key={tz} value={tz}>
                                  {tz}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Customer Eligibility
                            </label>
                            <select
                              value={customerEligibility}
                              onChange={(e) => setCustomerEligibility(e.target.value as CustomerEligibilityType)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm bg-white"
                            >
                              <option value="ALL">All Customers</option>
                              <option value="NEW_CUSTOMERS">New Customers (No Prior Paid Orders)</option>
                              <option value="LOYALTY_MEMBERS">Loyalty Members Only</option>
                            </select>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Total Usage Cap
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={usageLimitTotal}
                              onChange={(e) => setUsageLimitTotal(e.target.value)}
                              placeholder="Unlimited"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm tabular-nums"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Per-Customer Usage Cap
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={usageLimitPerCustomer}
                              onChange={(e) => setUsageLimitPerCustomer(e.target.value)}
                              placeholder="Unlimited"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm tabular-nums"
                            />
                          </div>

                          {!editingCampaignId && (
                            <div className="space-y-1.5">
                              <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                                Initial Status
                              </label>
                              <select
                                value={campStatus}
                                onChange={(e) => setCampStatus(e.target.value as CampaignStatus)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-brand-border text-sm bg-white"
                              >
                                <option value="ACTIVE">Publish Immediately (or Scheduled if future)</option>
                                <option value="DRAFT">Save as Draft</option>
                              </select>
                            </div>
                          )}
                        </div>

                        {/* Product & Category Targeting */}
                        <div className="border-t border-brand-border pt-5 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-sm font-bold text-brand-charcoal flex items-center gap-2">
                              <Tag className="w-4 h-4 text-brand-coffee" /> Product &amp; Category Targeting
                            </h4>
                            <label className="flex items-center gap-2 text-xs font-bold text-brand-charcoal cursor-pointer">
                              <input
                                type="checkbox"
                                checked={appliesToAllProducts}
                                onChange={(e) => setAppliesToAllProducts(e.target.checked)}
                              />
                              Apply to all store products
                            </label>
                          </div>

                          {!appliesToAllProducts && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-stone-50 p-4 rounded-xl border border-brand-border">
                              <div className="space-y-1.5">
                                <p className="text-xs font-bold text-brand-charcoal">Eligible Categories</p>
                                <div className="max-h-36 overflow-y-auto bg-white p-2 rounded-lg border border-brand-border space-y-1">
                                  {categories.length === 0 ? (
                                    <p className="text-xs text-brand-muted p-1">No store categories yet</p>
                                  ) : (
                                    categories.map((cat) => (
                                      <label
                                        key={cat.id}
                                        className="flex items-center gap-2 text-xs text-brand-charcoal p-1 rounded hover:bg-stone-50 cursor-pointer"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={eligibleCategoryIds.includes(cat.id)}
                                          onChange={() =>
                                            toggleProductSelection(
                                              cat.id,
                                              eligibleCategoryIds,
                                              setEligibleCategoryIds
                                            )
                                          }
                                        />
                                        <span>{cat.name}</span>
                                      </label>
                                    ))
                                  )}
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <p className="text-xs font-bold text-brand-charcoal">Eligible Products</p>
                                <div className="max-h-36 overflow-y-auto bg-white p-2 rounded-lg border border-brand-border space-y-1">
                                  {products.length === 0 ? (
                                    <p className="text-xs text-brand-muted p-1">No store products yet</p>
                                  ) : (
                                    products.map((prod) => (
                                      <label
                                        key={prod.id}
                                        className="flex items-center gap-2 text-xs text-brand-charcoal p-1 rounded hover:bg-stone-50 cursor-pointer"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={eligibleProductIds.includes(prod.id)}
                                          onChange={() =>
                                            toggleProductSelection(
                                              prod.id,
                                              eligibleProductIds,
                                              setEligibleProductIds
                                            )
                                          }
                                        />
                                        <span className="truncate">{prod.name}</span>
                                      </label>
                                    ))
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Stacking Rules & Banner Visuals */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 border-t border-brand-border pt-5">
                          <div className="space-y-3">
                            <h4 className="text-sm font-bold text-brand-charcoal flex items-center gap-2">
                              <Layers className="w-4 h-4 text-brand-coffee" /> Stacking &amp; Visibility Rules
                            </h4>
                            <div className="space-y-2 text-xs font-medium text-brand-charcoal">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={allowStackWithGiftCard}
                                  onChange={(e) => setAllowStackWithGiftCard(e.target.checked)}
                                />
                                Allow paying remaining balance with Gift Card
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={allowStackWithLoyalty}
                                  onChange={(e) => setAllowStackWithLoyalty(e.target.checked)}
                                />
                                Allow loyalty points/perks on orders using this promo
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={allowStackWithFreeDelivery}
                                  onChange={(e) => setAllowStackWithFreeDelivery(e.target.checked)}
                                />
                                Allow stacking with Free Delivery zone perks
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={allowStackWithBundles}
                                  onChange={(e) => setAllowStackWithBundles(e.target.checked)}
                                />
                                Allow stacking on bundle items
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer pt-1">
                                <input
                                  type="checkbox"
                                  checked={isPublic}
                                  onChange={(e) => setIsPublic(e.target.checked)}
                                />
                                Publicly discoverable on Promotions Hub &amp; Cafe Page
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isFeatured}
                                  onChange={(e) => setIsFeatured(e.target.checked)}
                                />
                                Feature on Cafe Shop &amp; Homepage promotional spotlight
                              </label>
                            </div>
                          </div>

                          <div className="space-y-3">
                            <h4 className="text-sm font-bold text-brand-charcoal flex items-center gap-2">
                              <Upload className="w-4 h-4 text-brand-coffee" /> Promotional Banner &amp; Headline
                            </h4>
                            <div className="flex items-center gap-3">
                              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-brand-border bg-stone-50 hover:bg-stone-100 text-xs font-bold text-brand-charcoal cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                {uploadingBanner ? 'Uploading...' : 'Upload Banner Image'}
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={handleBannerUpload}
                                  className="hidden"
                                />
                              </label>
                              {bannerImageUrl && (
                                <button
                                  type="button"
                                  onClick={() => setBannerImageUrl('')}
                                  className="text-xs font-semibold text-red-600 hover:underline cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            {bannerImageUrl && (
                              <img
                                src={bannerImageUrl}
                                alt="Campaign banner preview"
                                className="h-24 w-full object-cover rounded-xl border border-brand-border"
                              />
                            )}
                            <div className="grid grid-cols-2 gap-3">
                              <input
                                value={bannerHeadline}
                                onChange={(e) => setBannerHeadline(e.target.value)}
                                placeholder="Short banner headline"
                                className="px-3 py-2 rounded-xl border border-brand-border text-xs"
                              />
                              <input
                                value={badgeText}
                                onChange={(e) => setBadgeText(e.target.value)}
                                placeholder="Tag e.g., SEASONAL"
                                className="px-3 py-2 rounded-xl border border-brand-border text-xs"
                              />
                            </div>
                          </div>
                        </div>

                        <div className="flex justify-end gap-3 pt-2">
                          <button
                            type="submit"
                            disabled={savingCampaign}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-charcoal text-white text-sm font-bold hover:bg-brand-charcoal/90 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {savingCampaign
                              ? 'Saving...'
                              : editingCampaignId
                              ? 'Update Campaign'
                              : 'Create Campaign'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Campaign List */}
                    {campaigns.length === 0 ? (
                      <div className="bg-white border border-brand-border rounded-2xl p-10 text-center space-y-2">
                        <Megaphone className="w-8 h-8 text-brand-coffee mx-auto" />
                        <p className="font-bold text-brand-charcoal">No promotional campaigns yet</p>
                        <p className="text-xs text-brand-muted">
                          Create your first campaign to run store discounts or attach promo codes.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-4">
                        {campaigns.map((camp) => (
                          <div
                            key={camp.id}
                            className="bg-white border border-brand-border rounded-2xl p-5 md:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs"
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={cn(
                                    'px-2.5 py-0.5 rounded-md border text-[11px] font-bold uppercase tracking-wider',
                                    statusTagClass(camp.status)
                                  )}
                                >
                                  {camp.status}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 text-[11px] font-semibold">
                                  {camp.discountValueType.replace(/_/g, ' ')}
                                  {camp.discountValueType === 'PERCENTAGE'
                                    ? ` (${camp.discountValue}%)`
                                    : camp.discountValueType === 'FIXED_AMOUNT'
                                    ? ` (₱${camp.discountValue})`
                                    : ''}
                                </span>
                                <span className="text-xs font-medium text-brand-muted">
                                  {camp.customerEligibility.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <h3 className="text-lg font-serif font-bold text-brand-charcoal truncate">
                                {camp.name}
                              </h3>
                              <p className="text-xs text-brand-muted line-clamp-2">{camp.description}</p>
                              <div className="flex flex-wrap items-center gap-4 text-xs text-brand-muted tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                  <Calendar className="w-3.5 h-3.5" />
                                  {formatZonedDateTime(camp.startAt, camp.timezone)} –{' '}
                                  {formatZonedDateTime(camp.endAt, camp.timezone)} ({camp.timezone})
                                </span>
                                <span>
                                  Redeemed: <strong className="text-brand-charcoal">{camp.currentRedeemedCount}</strong>
                                  {camp.usageLimitTotal ? ` / ${camp.usageLimitTotal}` : ''}
                                </span>
                                <span>
                                  Reserved: <strong className="text-brand-charcoal">{camp.currentReservedCount}</strong>
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditCampaign(camp)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-xs font-bold text-brand-charcoal hover:bg-stone-50 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" /> Edit
                              </button>
                              {camp.status !== 'ACTIVE' &&
                                camp.status !== 'EXPIRED' &&
                                camp.status !== 'CANCELLED' &&
                                camp.status !== 'ARCHIVED' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTransitionCampaignStatus(
                                        camp.id,
                                        'ACTIVE',
                                        camp.status === 'SCHEDULED'
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                                  >
                                    <PlayCircle className="w-3.5 h-3.5" />{' '}
                                    {camp.status === 'SCHEDULED' ? 'Activate Now' : 'Activate'}
                                  </button>
                                )}
                              {camp.status === 'ACTIVE' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionCampaignStatus(camp.id, 'PAUSED')}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
                                >
                                  <PauseCircle className="w-3.5 h-3.5" /> Pause
                                </button>
                              )}
                              {camp.status !== 'CANCELLED' && camp.status !== 'ARCHIVED' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionCampaignStatus(camp.id, 'CANCELLED')}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-200 text-red-700 text-xs font-bold hover:bg-red-50 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Cancel
                                </button>
                              )}
                              {camp.status !== 'ARCHIVED' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransitionCampaignStatus(camp.id, 'ARCHIVED')}
                                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-brand-border text-brand-muted text-xs font-bold hover:bg-stone-50 cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" /> Archive
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* =========================================================
                    TAB 2: COUPONS & GENERATOR
                   ========================================================= */}
                {activeTab === 'coupons' && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Create / Edit Coupon Form */}
                    <form
                      onSubmit={handleSaveCoupon}
                      className="lg:col-span-1 bg-white border border-brand-border rounded-2xl p-6 space-y-4 h-fit"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-lg font-serif font-bold text-brand-charcoal flex items-center gap-2">
                          <Sparkles className="w-4 h-4 text-brand-coffee" />{' '}
                          {editingCouponId ? `Edit Coupon ${couponCode}` : 'Issue Promo Coupon'}
                        </h3>
                        {editingCouponId && (
                          <button
                            type="button"
                            onClick={resetCouponForm}
                            className="text-xs font-bold text-brand-muted hover:text-brand-charcoal cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                          Parent Campaign *
                        </label>
                        <select
                          required
                          disabled={Boolean(editingCouponId)}
                          value={couponCampaignId}
                          onChange={(e) => setCouponCampaignId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-brand-border text-sm bg-white disabled:bg-stone-100"
                        >
                          <option value="">Select campaign...</option>
                          {campaigns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.status})
                            </option>
                          ))}
                        </select>
                      </div>

                      {!editingCouponId && (
                        <>
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Coupon Code (Blank = Auto Crypto)
                            </label>
                            <div className="flex gap-2">
                              <input
                                value={couponCode}
                                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                                placeholder="e.g., BREW20"
                                className="flex-1 px-3 py-2.5 rounded-xl border border-brand-border text-sm font-mono uppercase"
                              />
                              <button
                                type="button"
                                onClick={handleGeneratePreviewCode}
                                disabled={generatingPreview}
                                className="px-3 py-2 rounded-xl border border-brand-border bg-stone-50 text-xs font-bold text-brand-charcoal hover:bg-stone-100 cursor-pointer"
                              >
                                {generatingPreview ? '...' : 'Generate'}
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                              Generator Prefix
                            </label>
                            <input
                              value={couponPrefix}
                              onChange={(e) => setCouponPrefix(e.target.value.toUpperCase())}
                              maxLength={6}
                              className="w-full px-3 py-2 rounded-xl border border-brand-border text-xs font-mono uppercase"
                            />
                          </div>
                        </>
                      )}

                      <div className="space-y-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                          Description
                        </label>
                        <input
                          value={couponDescription}
                          onChange={(e) => setCouponDescription(e.target.value)}
                          placeholder="Optional public note"
                          className="w-full px-3 py-2 rounded-xl border border-brand-border text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-brand-charcoal">Min Order (₱)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={couponMinOrder}
                            onChange={(e) => setCouponMinOrder(e.target.value)}
                            placeholder="Override"
                            className="w-full px-3 py-2 rounded-xl border border-brand-border text-xs tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-brand-charcoal">Max Cap (₱)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={couponMaxDiscount}
                            onChange={(e) => setCouponMaxDiscount(e.target.value)}
                            placeholder="Override"
                            className="w-full px-3 py-2 rounded-xl border border-brand-border text-xs tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-brand-charcoal">Total Limit</label>
                          <input
                            type="number"
                            min="1"
                            value={couponTotalLimit}
                            onChange={(e) => setCouponTotalLimit(e.target.value)}
                            placeholder="Unlimited"
                            className="w-full px-3 py-2 rounded-xl border border-brand-border text-xs tabular-nums"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-[11px] font-bold text-brand-charcoal">Per Customer</label>
                          <input
                            type="number"
                            min="1"
                            value={couponPerUserLimit}
                            onChange={(e) => setCouponPerUserLimit(e.target.value)}
                            placeholder="1"
                            className="w-full px-3 py-2 rounded-xl border border-brand-border text-xs tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <label className="text-[11px] font-bold text-brand-charcoal">Valid From</label>
                              {couponStartsAt && (
                                <button
                                  type="button"
                                  onClick={() => setCouponStartsAt('')}
                                  className="text-[10px] font-bold text-brand-coffee hover:underline cursor-pointer"
                                >
                                  Make Immediate
                                </button>
                              )}
                            </div>
                            <input
                              type="datetime-local"
                              value={couponStartsAt}
                              onChange={(e) => setCouponStartsAt(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl border border-brand-border text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[11px] font-bold text-brand-charcoal">Expires At</label>
                            <input
                              type="datetime-local"
                              value={couponEndsAt}
                              onChange={(e) => setCouponEndsAt(e.target.value)}
                              className="w-full px-2.5 py-2 rounded-xl border border-brand-border text-xs"
                            />
                          </div>
                        </div>
                        <p className="text-[11px] text-brand-muted">
                          Timezone: <span className="font-semibold">{couponFormTimezone}</span>. Leave Valid From blank for immediate activation.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={creatingCoupon || campaigns.length === 0}
                        className="w-full py-2.5 rounded-xl bg-brand-charcoal text-white text-sm font-bold hover:bg-brand-charcoal/90 cursor-pointer disabled:opacity-50"
                      >
                        {creatingCoupon
                          ? 'Saving...'
                          : editingCouponId
                          ? 'Save Coupon Changes'
                          : 'Create Coupon'}
                      </button>
                    </form>

                    {/* Coupon Ledger Table */}
                    <div className="lg:col-span-2 bg-white border border-brand-border rounded-2xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
                        <h3 className="text-lg font-serif font-bold text-brand-charcoal">
                          Issued Coupons ({coupons.length})
                        </h3>
                      </div>

                      {coupons.length === 0 ? (
                        <div className="p-10 text-center text-sm text-brand-muted">
                          No coupons issued yet for this cafe.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-stone-50 border-b border-brand-border text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                              <tr>
                                <th className="px-5 py-3">Code &amp; Schedule</th>
                                <th className="px-5 py-3">Campaign</th>
                                <th className="px-5 py-3">Status</th>
                                <th className="px-5 py-3 text-right">Reserved / Redeemed</th>
                                <th className="px-5 py-3 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-brand-border">
                              {coupons.map((cp) => {
                                const nowMs = Date.now();
                                const tz = cp.campaign?.timezone || 'Asia/Manila';
                                const isFutureStart =
                                  cp.status === 'ACTIVE' &&
                                  Boolean(cp.startsAt && new Date(cp.startsAt).getTime() > nowMs);
                                const isPastEnd =
                                  cp.status === 'ACTIVE' &&
                                  Boolean(cp.endsAt && new Date(cp.endsAt).getTime() <= nowMs);
                                const effectiveLabel = isFutureStart
                                  ? 'SCHEDULED'
                                  : isPastEnd
                                  ? 'EXPIRED'
                                  : cp.status;
                                const campaignInactive =
                                  cp.campaign && cp.campaign.status !== 'ACTIVE';

                                return (
                                  <tr key={cp.id} className="hover:bg-stone-50/60">
                                    <td className="px-5 py-3.5">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono font-bold text-brand-charcoal">
                                          {cp.code}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            navigator.clipboard.writeText(cp.code);
                                            toast.success(`Copied ${cp.code}`);
                                          }}
                                          className="text-brand-muted hover:text-brand-charcoal cursor-pointer"
                                          title="Copy code"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                      {cp.description && (
                                        <p className="text-xs text-brand-muted mt-0.5">{cp.description}</p>
                                      )}
                                      <p className="text-[11px] text-brand-muted mt-1 tabular-nums">
                                        {cp.startsAt
                                          ? `Starts ${formatZonedDateTime(cp.startsAt, tz)}`
                                          : 'Immediate start'}
                                        {cp.endsAt
                                          ? ` · Ends ${formatZonedDateTime(cp.endsAt, tz)}`
                                          : ''}
                                      </p>
                                    </td>
                                    <td className="px-5 py-3.5 text-xs text-brand-charcoal">
                                      <div>{cp.campaign?.name || '—'}</div>
                                      {campaignInactive && (
                                        <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                                          Campaign {cp.campaign?.status}
                                        </div>
                                      )}
                                    </td>
                                    <td className="px-5 py-3.5">
                                      <span
                                        className={cn(
                                          'px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase',
                                          statusTagClass(effectiveLabel)
                                        )}
                                      >
                                        {effectiveLabel}
                                      </span>
                                    </td>
                                    <td className="px-5 py-3.5 text-right tabular-nums text-xs">
                                      <span className="text-blue-700 font-semibold">
                                        {cp.currentReservedCount}
                                      </span>{' '}
                                      /{' '}
                                      <span className="text-emerald-700 font-bold">
                                        {cp.currentRedeemedCount}
                                      </span>
                                      {cp.usageLimitTotal ? ` (cap ${cp.usageLimitTotal})` : ''}
                                    </td>
                                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                                      <button
                                        type="button"
                                        onClick={() => openEditCoupon(cp)}
                                        className="text-xs font-bold text-brand-charcoal hover:underline cursor-pointer"
                                      >
                                        Edit
                                      </button>
                                      {(cp.status === 'PAUSED' || isFutureStart) && (
                                        <button
                                          type="button"
                                          onClick={() => handleCouponStatusChange(cp.id, 'ACTIVE', true)}
                                          className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                                        >
                                          Activate Now
                                        </button>
                                      )}
                                      {cp.status === 'ACTIVE' && !isFutureStart && (
                                        <button
                                          type="button"
                                          onClick={() => handleCouponStatusChange(cp.id, 'PAUSED')}
                                          className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                                        >
                                          Pause
                                        </button>
                                      )}
                                      {cp.status !== 'CANCELLED' && (
                                        <button
                                          type="button"
                                          onClick={() => handleCouponStatusChange(cp.id, 'CANCELLED')}
                                          className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* =========================================================
                    TAB 3: ANALYTICS & REDEMPTIONS
                   ========================================================= */}
                {activeTab === 'analytics' && analytics && (
                  <div className="space-y-6">
                    <div className="bg-stone-50 border border-brand-border rounded-xl p-4 flex items-start gap-3 text-xs text-brand-charcoal">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                      <p>
                        <strong>Financial Integrity Guarantee:</strong> Paid Promotional Revenue includes
                        only verified <code className="font-mono">PAID</code> orders with{' '}
                        <code className="font-mono">REDEEMED</code> coupon reservations. Pending or
                        unverified orders are isolated separately and customer personal details are excluded.
                      </p>
                    </div>

                    {/* KPI Cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="bg-white border border-brand-border rounded-2xl p-5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                          Verified Paid Revenue
                        </p>
                        <p className="text-2xl font-bold text-brand-charcoal mt-2 tabular-nums">
                          ₱{analytics.summary.verifiedPaidRevenue.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                        <p className="text-xs text-emerald-700 mt-1 tabular-nums">
                          {analytics.summary.verifiedRedemptionsCount} verified redemptions
                        </p>
                      </div>

                      <div className="bg-white border border-brand-border rounded-2xl p-5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                          Pending Unpaid Orders
                        </p>
                        <p className="text-2xl font-bold text-brand-charcoal mt-2 tabular-nums">
                          ₱{analytics.summary.pendingUnpaidOrderValue.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                        <p className="text-xs text-blue-700 mt-1 tabular-nums">
                          {analytics.summary.reservedPendingCount} reserved pending payment
                        </p>
                      </div>

                      <div className="bg-white border border-brand-border rounded-2xl p-5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                          Verified Discounts Granted
                        </p>
                        <p className="text-2xl font-bold text-brand-charcoal mt-2 tabular-nums">
                          ₱{analytics.summary.totalVerifiedDiscountGranted.toLocaleString('en-PH', {
                            minimumFractionDigits: 2,
                          })}
                        </p>
                        <p className="text-xs text-brand-muted mt-1 tabular-nums">
                          Avg ₱{analytics.summary.averageDiscountPerPaidOrder.toFixed(2)} / paid order
                        </p>
                      </div>

                      <div className="bg-white border border-brand-border rounded-2xl p-5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                          Conversion Rate (Views → Paid)
                        </p>
                        <p className="text-2xl font-bold text-brand-charcoal mt-2 tabular-nums">
                          {analytics.summary.conversionRatePercent.toFixed(2)}%
                        </p>
                        <p className="text-xs text-brand-muted mt-1 tabular-nums">
                          {analytics.summary.eventCounts.views} views ·{' '}
                          {analytics.summary.eventCounts.clicks} clicks ·{' '}
                          {analytics.summary.eventCounts.couponAttemptsFailed} failed codes
                        </p>
                      </div>
                    </div>

                    {/* Recent Redemptions Ledger */}
                    <div className="bg-white border border-brand-border rounded-2xl overflow-hidden">
                      <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
                        <h3 className="text-lg font-serif font-bold text-brand-charcoal">
                          Recent Promotion Redemptions
                        </h3>
                        <span className="text-xs text-brand-muted">
                          Released / Reversed: {analytics.summary.releasedOrReversedCount}
                        </span>
                      </div>

                      {analytics.recentRedemptions.length === 0 ? (
                        <div className="p-10 text-center text-sm text-brand-muted">
                          No promotional redemptions recorded for this cafe yet.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-stone-50 border-b border-brand-border text-[11px] font-bold uppercase tracking-wider text-brand-muted">
                              <tr>
                                <th className="px-5 py-3">Order #</th>
                                <th className="px-5 py-3">Campaign &amp; Coupon</th>
                                <th className="px-5 py-3">Redemption</th>
                                <th className="px-5 py-3">Payment</th>
                                <th className="px-5 py-3 text-right">Discount</th>
                                <th className="px-5 py-3 text-right">Order Total</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-brand-border">
                              {analytics.recentRedemptions.map((r) => (
                                <tr key={r.id} className="hover:bg-stone-50/50">
                                  <td className="px-5 py-3 font-mono font-bold text-brand-charcoal">
                                    {r.orderNumber}
                                  </td>
                                  <td className="px-5 py-3">
                                    <p className="font-semibold text-brand-charcoal">{r.campaignName}</p>
                                    {r.couponCode && (
                                      <span className="text-xs font-mono text-brand-coffee">
                                        {r.couponCode}
                                      </span>
                                    )}
                                  </td>
                                  <td className="px-5 py-3">
                                    <span
                                      className={cn(
                                        'px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase',
                                        statusTagClass(r.status)
                                      )}
                                    >
                                      {r.status}
                                    </span>
                                  </td>
                                  <td className="px-5 py-3 text-xs font-semibold text-brand-muted">
                                    {r.paymentStatus}
                                  </td>
                                  <td className="px-5 py-3 text-right font-semibold text-emerald-700 tabular-nums">
                                    -₱{r.totalDiscountAmount.toFixed(2)}
                                  </td>
                                  <td className="px-5 py-3 text-right font-bold text-brand-charcoal tabular-nums">
                                    ₱{r.orderTotalAmount.toFixed(2)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </PageContainer>
    </MainLayout>
  );
}
