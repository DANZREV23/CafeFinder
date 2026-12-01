import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  TicketPercent,
  ShieldCheck,
  History,
  Plus,
  RefreshCw,
  Search,
  PauseCircle,
  PlayCircle,
  XCircle,
  CheckCircle2,
  Sliders,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { promotionMarketingService } from '@/services/promotionMarketingService';
import {
  AdminRedemptionRecord,
  CampaignScope,
  CampaignStatus,
  CampaignType,
  CouponStatus,
  CustomerEligibilityType,
  DiscountValueType,
  PlatformPromotionPolicy,
  PromotionalCampaign,
  PromotionalCoupon,
  RedemptionStatus,
} from '@/types/promotions';
import { cn } from '@/lib/utils';
import {
  formatInstantForZonedInput,
  zonedInputToIso,
  formatZonedDateTime,
} from '@/utils/zonedDateTime';

type AdminPromoTab = 'campaigns' | 'builder' | 'coupons' | 'policies' | 'redemptions';

const TIMEZONE_OPTIONS = [
  'Asia/Manila',
  'Asia/Singapore',
  'Asia/Tokyo',
  'UTC',
  'America/Los_Angeles',
  'America/New_York',
  'Europe/London',
];

function tagClass(status: string): string {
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
    default:
      return 'bg-stone-100 text-stone-600 border-stone-200';
  }
}

export default function AdminPromotionsPage() {
  const [tab, setTab] = useState<AdminPromoTab>('campaigns');
  const [loading, setLoading] = useState(true);

  // Campaigns
  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<CampaignStatus | ''>('');
  const [scopeFilter, setScopeFilter] = useState<CampaignScope | ''>('');
  const [moderationReason, setModerationReason] = useState('');

  // Coupons
  const [coupons, setCoupons] = useState<PromotionalCoupon[]>([]);
  const [couponSearch, setCouponSearch] = useState('');
  const [couponStatusFilter, setCouponStatusFilter] = useState<CouponStatus | ''>('');

  // Policies
  const [policy, setPolicy] = useState<PlatformPromotionPolicy | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Redemptions
  const [redemptions, setRedemptions] = useState<AdminRedemptionRecord[]>([]);
  const [redemptionStatus, setRedemptionStatus] = useState<RedemptionStatus | ''>('');

  // Platform Campaign Builder
  const [creatingPlatform, setCreatingPlatform] = useState(false);
  const [platName, setPlatName] = useState('');
  const [platDesc, setPlatDesc] = useState('');
  const [platType, setPlatType] = useState<CampaignType>('PERCENTAGE_DISCOUNT');
  const [platDiscountType, setPlatDiscountType] = useState<DiscountValueType>('PERCENTAGE');
  const [platDiscountVal, setPlatDiscountVal] = useState('10');
  const [platMaxCap, setPlatMaxCap] = useState('250');
  const [platMinOrder, setPlatMinOrder] = useState('500');
  const [platTimezone, setPlatTimezone] = useState('Asia/Manila');
  const [platStart, setPlatStart] = useState(() =>
    formatInstantForZonedInput(new Date(Date.now() - 60 * 1000), 'Asia/Manila')
  );
  const [platEnd, setPlatEnd] = useState(() =>
    formatInstantForZonedInput(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'Asia/Manila')
  );
  const [platEligibility, setPlatEligibility] = useState<CustomerEligibilityType>('ALL');
  const [platCouponCode, setPlatCouponCode] = useState('');
  const [platStackLoyalty, setPlatStackLoyalty] = useState(true);
  const [platStackGiftCard, setPlatStackGiftCard] = useState(true);
  const [platStackFreeDelivery, setPlatStackFreeDelivery] = useState(false);

  const loadTabData = async () => {
    setLoading(true);
    try {
      if (tab === 'campaigns') {
        const res = await promotionMarketingService.getAdminCampaigns({
          search: searchTerm || undefined,
          status: (statusFilter || undefined) as CampaignStatus | undefined,
          scope: (scopeFilter || undefined) as CampaignScope | undefined,
        });
        setCampaigns(res.data?.campaigns || []);
      } else if (tab === 'coupons') {
        const res = await promotionMarketingService.getAdminCoupons({
          search: couponSearch || undefined,
          status: (couponStatusFilter || undefined) as CouponStatus | undefined,
        });
        setCoupons(res.data || []);
      } else if (tab === 'policies') {
        const res = await promotionMarketingService.getPromotionPolicies();
        setPolicy(res.data || null);
      } else if (tab === 'redemptions') {
        const res = await promotionMarketingService.getAdminRedemptions(
          (redemptionStatus || undefined) as RedemptionStatus | undefined
        );
        setRedemptions(res.data || []);
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load promotions governance data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTabData();
  }, [tab, statusFilter, scopeFilter, couponStatusFilter, redemptionStatus]);

  const handleModerateCampaign = async (
    campaignId: string,
    status: CampaignStatus,
    activateImmediately = false
  ) => {
    try {
      await promotionMarketingService.moderateCampaign(campaignId, {
        status,
        reason:
          moderationReason.trim() ||
          (activateImmediately
            ? 'Administrator activated campaign immediately'
            : `Administrator updated status to ${status}`),
        activateImmediately,
      });
      toast.success(
        activateImmediately ? 'Campaign activated immediately' : `Campaign moderated to ${status}`
      );
      setModerationReason('');
      await loadTabData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to moderate campaign');
    }
  };

  const handleCreatePlatformCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const startIso = zonedInputToIso(platStart, platTimezone);
    const endIso = zonedInputToIso(platEnd, platTimezone);
    if (!startIso || !endIso) {
      toast.error('Please enter valid start and end date/times');
      return;
    }
    setCreatingPlatform(true);
    try {
      await promotionMarketingService.createPlatformCampaign({
        name: platName.trim(),
        description: platDesc.trim(),
        campaignType: platType,
        status: 'ACTIVE',
        startAt: startIso,
        endAt: endIso,
        timezone: platTimezone,
        discountValueType: platDiscountType,
        discountValue: platDiscountType === 'FREE_DELIVERY' ? 0 : Number(platDiscountVal || 0),
        maxDiscountAmount: platMaxCap ? Number(platMaxCap) : null,
        minOrderAmount: platMinOrder ? Number(platMinOrder) : null,
        customerEligibility: platEligibility,
        allowStackWithLoyalty: platStackLoyalty,
        allowStackWithGiftCard: platStackGiftCard,
        allowStackWithFreeDelivery: platStackFreeDelivery,
        couponCode: platCouponCode.trim() || undefined,
        isFeatured: true,
        isPublic: true,
      });
      toast.success('Platform campaign launched');
      setPlatName('');
      setPlatDesc('');
      setPlatCouponCode('');
      setTab('campaigns');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create platform campaign');
    } finally {
      setCreatingPlatform(false);
    }
  };

  const handleCouponModeration = async (
    couponId: string,
    status: CouponStatus,
    activateImmediately = false
  ) => {
    try {
      await promotionMarketingService.adminUpdateCouponStatus(couponId, {
        status,
        reason: activateImmediately
          ? 'Administrator activated coupon immediately'
          : `Admin status change to ${status}`,
        activateImmediately,
      });
      toast.success(
        activateImmediately ? 'Coupon activated immediately' : `Coupon updated to ${status}`
      );
      await loadTabData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update coupon');
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy) return;
    setSavingPolicy(true);
    try {
      const res = await promotionMarketingService.updatePromotionPolicies(policy);
      setPolicy(res.data);
      toast.success('Platform promotion policies saved');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to save promotion policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-stone-900">Promotions, Campaigns &amp; Coupons</h1>
          <p className="text-stone-500 mt-1 text-sm">
            Moderate cafe promotions, publish platform-wide campaigns, enforce global stacking rules,
            and audit redemptions.
          </p>
        </div>
        <button
          type="button"
          onClick={loadTabData}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-stone-200 text-sm font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          <RefreshCw className={cn('w-4 h-4', loading && 'animate-spin')} /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-stone-200 pb-3">
        {[
          { id: 'campaigns', label: 'Campaigns & Moderation', icon: Megaphone },
          { id: 'builder', label: 'Platform Campaign Builder', icon: Plus },
          { id: 'coupons', label: 'Coupons Oversight', icon: TicketPercent },
          { id: 'policies', label: 'Stacking & Consent Policy', icon: Sliders },
          { id: 'redemptions', label: 'Redemption Audit Log', icon: History },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as AdminPromoTab)}
              className={cn(
                'inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer',
                active
                  ? 'bg-stone-900 text-white'
                  : 'bg-white border border-stone-200 text-stone-700 hover:bg-stone-50'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CAMPAIGNS & MODERATION */}
      {tab === 'campaigns' && (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadTabData()}
                placeholder="Search campaign or cafe name..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value as CampaignScope | '')}
              className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
            >
              <option value="">All Scopes</option>
              <option value="CAFE">Cafe Campaigns</option>
              <option value="PLATFORM">Platform Campaigns</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CampaignStatus | '')}
              className="px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
            >
              <option value="">All Statuses</option>
              {['DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED', 'ARCHIVED'].map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <input
              value={moderationReason}
              onChange={(e) => setModerationReason(e.target.value)}
              placeholder="Optional moderation note..."
              className="px-3 py-2 rounded-xl border border-stone-200 text-sm min-w-[220px]"
            />
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-3">Campaign</th>
                    <th className="px-5 py-3">Scope / Cafe</th>
                    <th className="px-5 py-3">Offer</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Redeemed</th>
                    <th className="px-5 py-3 text-right">Moderate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {campaigns.map((c) => (
                    <tr key={c.id} className="hover:bg-stone-50/50">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-stone-900">{c.name}</p>
                        <p className="text-xs text-stone-500 font-mono">{c.slug}</p>
                        <p className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                          {formatZonedDateTime(c.startAt, c.timezone)} – {formatZonedDateTime(c.endAt, c.timezone)} ({c.timezone})
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-stone-100 font-bold text-stone-700 mr-1.5">
                          {c.scope}
                        </span>
                        <span className="text-stone-700">{c.cafe?.name || 'All Platform Cafes'}</span>
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums text-stone-700">
                        {c.discountValueType.replace(/_/g, ' ')}{' '}
                        {c.discountValueType === 'PERCENTAGE'
                          ? `${c.discountValue}%`
                          : c.discountValueType === 'FIXED_AMOUNT'
                          ? `₱${c.discountValue}`
                          : ''}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase',
                            tagClass(c.status)
                          )}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums font-bold text-stone-900">
                        {c.currentRedeemedCount}
                      </td>
                      <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                        {c.status !== 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleModerateCampaign(c.id, 'ACTIVE', c.status === 'SCHEDULED')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                          >
                            <PlayCircle className="w-3.5 h-3.5" />{' '}
                            {c.status === 'SCHEDULED' ? 'Activate Now' : 'Activate'}
                          </button>
                        )}
                        {c.status === 'ACTIVE' && (
                          <button
                            type="button"
                            onClick={() => handleModerateCampaign(c.id, 'PAUSED')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                          >
                            <PauseCircle className="w-3.5 h-3.5" /> Pause
                          </button>
                        )}
                        {c.status !== 'CANCELLED' && (
                          <button
                            type="button"
                            onClick={() => handleModerateCampaign(c.id, 'CANCELLED')}
                            className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:underline cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {campaigns.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-stone-400">
                        No campaigns matched your filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PLATFORM CAMPAIGN BUILDER */}
      {tab === 'builder' && (
        <form
          onSubmit={handleCreatePlatformCampaign}
          className="bg-white border border-stone-200 rounded-2xl p-6 md:p-8 space-y-5 max-w-3xl"
        >
          <h2 className="text-xl font-bold text-stone-900">Launch Platform-Wide Promotional Campaign</h2>
          <p className="text-xs text-stone-500">
            Platform campaigns apply across CafeFinder merchants when permitted by stacking policies.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Campaign Name *</label>
              <input
                required
                value={platName}
                onChange={(e) => setPlatName(e.target.value)}
                placeholder="e.g., Philippine Coffee Week 10% Off"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Optional Coupon Code</label>
              <input
                value={platCouponCode}
                onChange={(e) => setPlatCouponCode(e.target.value.toUpperCase())}
                placeholder="e.g., COFFEEWEEK10"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm font-mono uppercase"
              />
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="text-xs font-bold text-stone-700">Description *</label>
              <textarea
                required
                rows={2}
                value={platDesc}
                onChange={(e) => setPlatDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Campaign Type</label>
              <select
                value={platType}
                onChange={(e) => setPlatType(e.target.value as CampaignType)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
              >
                <option value="PERCENTAGE_DISCOUNT">Percentage Discount</option>
                <option value="FIXED_AMOUNT_DISCOUNT">Fixed Amount Discount</option>
                <option value="FREE_DELIVERY">Free Delivery</option>
                <option value="SEASONAL_PROMOTION">Seasonal Promotion</option>
                <option value="NEW_CUSTOMER_PROMOTION">New Customer Promotion</option>
                <option value="LOYALTY_MEMBER_PROMOTION">Loyalty Member Promotion</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Discount Value Type</label>
              <select
                value={platDiscountType}
                onChange={(e) => setPlatDiscountType(e.target.value as DiscountValueType)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FIXED_AMOUNT">Fixed Amount (₱)</option>
                <option value="FREE_DELIVERY">Free Delivery</option>
              </select>
            </div>

            {platDiscountType !== 'FREE_DELIVERY' && (
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700">Discount Value</label>
                <input
                  type="number"
                  step="0.01"
                  value={platDiscountVal}
                  onChange={(e) => setPlatDiscountVal(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm tabular-nums"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Eligibility</label>
              <select
                value={platEligibility}
                onChange={(e) => setPlatEligibility(e.target.value as CustomerEligibilityType)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
              >
                <option value="ALL">All Customers</option>
                <option value="NEW_CUSTOMERS">New Customers</option>
                <option value="LOYALTY_MEMBERS">Loyalty Members</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Max Discount Cap (₱)</label>
              <input
                type="number"
                step="0.01"
                value={platMaxCap}
                onChange={(e) => setPlatMaxCap(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Minimum Order (₱)</label>
              <input
                type="number"
                step="0.01"
                value={platMinOrder}
                onChange={(e) => setPlatMinOrder(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Timezone</label>
              <select
                value={platTimezone}
                onChange={(e) => setPlatTimezone(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm bg-white"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Start At ({platTimezone})</label>
              <input
                type="datetime-local"
                required
                value={platStart}
                onChange={(e) => setPlatStart(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">End At ({platTimezone})</label>
              <input
                type="datetime-local"
                required
                value={platEnd}
                onChange={(e) => setPlatEnd(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs font-medium text-stone-700 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platStackGiftCard}
                onChange={(e) => setPlatStackGiftCard(e.target.checked)}
              />
              Allow Gift Card payment
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platStackLoyalty}
                onChange={(e) => setPlatStackLoyalty(e.target.checked)}
              />
              Allow Loyalty stacking
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platStackFreeDelivery}
                onChange={(e) => setPlatStackFreeDelivery(e.target.checked)}
              />
              Allow Free Delivery stacking
            </label>
          </div>

          <button
            type="submit"
            disabled={creatingPlatform}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-bold hover:bg-stone-800 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            {creatingPlatform ? 'Publishing...' : 'Publish Platform Campaign'}
          </button>
        </form>
      )}

      {/* TAB 3: COUPONS OVERSIGHT */}
      {tab === 'coupons' && (
        <div className="space-y-4">
          <div className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-wrap gap-3">
            <input
              value={couponSearch}
              onChange={(e) => setCouponSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadTabData()}
              placeholder="Search coupon code or campaign..."
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-stone-200 text-sm"
            />
            <select
              value={couponStatusFilter}
              onChange={(e) => setCouponStatusFilter(e.target.value as CouponStatus | '')}
              className="px-3.5 py-2 rounded-xl border border-stone-200 text-sm bg-white"
            >
              <option value="">All Coupon Statuses</option>
              {['ACTIVE', 'PAUSED', 'EXPIRED', 'CANCELLED', 'ARCHIVED'].map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-3">Coupon Code</th>
                    <th className="px-5 py-3">Campaign</th>
                    <th className="px-5 py-3">Cafe</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Reserved / Redeemed</th>
                    <th className="px-5 py-3 text-right">Moderation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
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

                    return (
                      <tr key={cp.id}>
                        <td className="px-5 py-3">
                          <div className="font-mono font-bold text-stone-900">{cp.code}</div>
                          <div className="text-[11px] text-stone-500 tabular-nums mt-0.5">
                            {cp.startsAt
                              ? `Starts ${formatZonedDateTime(cp.startsAt, tz)}`
                              : 'Immediate start'}
                            {cp.endsAt ? ` · Ends ${formatZonedDateTime(cp.endsAt, tz)}` : ''}
                          </div>
                        </td>
                        <td className="px-5 py-3 text-xs text-stone-700">
                          <div>{cp.campaign?.name || '—'}</div>
                          {cp.campaign && cp.campaign.status !== 'ACTIVE' && (
                            <div className="text-[11px] font-semibold text-amber-700">
                              Campaign {cp.campaign.status}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs text-stone-600">{cp.cafe?.name || 'Platform'}</td>
                        <td className="px-5 py-3">
                          <span
                            className={cn(
                              'px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase',
                              tagClass(effectiveLabel)
                            )}
                          >
                            {effectiveLabel}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right tabular-nums text-xs">
                          {cp.currentReservedCount} / <strong>{cp.currentRedeemedCount}</strong>
                        </td>
                        <td className="px-5 py-3 text-right space-x-2 whitespace-nowrap">
                          {(cp.status !== 'ACTIVE' || isFutureStart) && (
                            <button
                              type="button"
                              onClick={() => handleCouponModeration(cp.id, 'ACTIVE', true)}
                              className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              Activate Now
                            </button>
                          )}
                          {cp.status === 'ACTIVE' && !isFutureStart && (
                            <button
                              type="button"
                              onClick={() => handleCouponModeration(cp.id, 'PAUSED')}
                              className="text-xs font-bold text-amber-700 hover:underline cursor-pointer"
                            >
                              Pause
                            </button>
                          )}
                          {cp.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() => handleCouponModeration(cp.id, 'CANCELLED')}
                              className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                            >
                              Disable
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {coupons.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center text-stone-400">
                        No coupons found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: STACKING & CONSENT POLICIES */}
      {tab === 'policies' && policy && (
        <form
          onSubmit={handleSavePolicy}
          className="bg-white border border-stone-200 rounded-2xl p-6 md:p-8 space-y-5 max-w-2xl"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-700" />
            <h2 className="text-xl font-bold text-stone-900">Global Stacking &amp; Marketing Policies</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Max Coupons Per Order (1–3)</label>
              <input
                type="number"
                min={1}
                max={3}
                value={policy.maxCouponsPerOrder}
                onChange={(e) =>
                  setPolicy({ ...policy, maxCouponsPerOrder: Number(e.target.value || 1) })
                }
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm tabular-nums"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-stone-700">Max Marketing Emails / Week</label>
              <input
                type="number"
                min={0}
                max={14}
                value={policy.maxMarketingEmailsPerWeek}
                onChange={(e) =>
                  setPolicy({ ...policy, maxMarketingEmailsPerWeek: Number(e.target.value || 0) })
                }
                className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-3 text-sm text-stone-700 pt-2">
            {[
              {
                key: 'allowGiftCardWithPromotions',
                label: 'Allow Gift Cards to settle post-discount order balances',
              },
              {
                key: 'allowLoyaltyWithPromotions',
                label: 'Allow Loyalty perks alongside promotional discounts',
              },
              {
                key: 'allowFreeDeliveryStacking',
                label: 'Allow promo codes to stack with delivery zone free-delivery thresholds',
              },
              {
                key: 'allowBundlesWithCoupons',
                label: 'Allow additional coupons on bundle-priced carts',
              },
              {
                key: 'allowPlatformWithCafeStacking',
                label: 'Allow Platform promos alongside Cafe promos',
              },
              {
                key: 'marketingConsentRequired',
                label: 'Require explicit customer marketing opt-in before promo emails',
              },
            ].map((flag) => (
              <label key={flag.key} className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean((policy as any)[flag.key])}
                  onChange={(e) =>
                    setPolicy({ ...policy, [flag.key]: e.target.checked } as PlatformPromotionPolicy)
                  }
                />
                <span>{flag.label}</span>
              </label>
            ))}
          </div>

          <button
            type="submit"
            disabled={savingPolicy}
            className="px-5 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-bold hover:bg-stone-800 cursor-pointer disabled:opacity-50"
          >
            {savingPolicy ? 'Saving Policy...' : 'Save Global Policy'}
          </button>
        </form>
      )}

      {/* TAB 5: REDEMPTION AUDIT LOG */}
      {tab === 'redemptions' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={redemptionStatus}
              onChange={(e) => setRedemptionStatus(e.target.value as RedemptionStatus | '')}
              className="px-3.5 py-2 rounded-xl border border-stone-200 text-sm bg-white"
            >
              <option value="">All Redemption States</option>
              <option value="RESERVED">RESERVED (Pending Payment)</option>
              <option value="REDEEMED">REDEEMED (Verified Paid)</option>
              <option value="RELEASED">RELEASED (Cancelled / Expired)</option>
              <option value="REVERSED">REVERSED (Refunded)</option>
            </select>
          </div>

          <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  <tr>
                    <th className="px-5 py-3">Order</th>
                    <th className="px-5 py-3">Campaign / Coupon</th>
                    <th className="px-5 py-3">Cafe</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Payment</th>
                    <th className="px-5 py-3 text-right">Discount</th>
                    <th className="px-5 py-3 text-right">Order Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {redemptions.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3 font-mono font-bold text-stone-900">{r.order.orderNumber}</td>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-stone-800">{r.campaign.name}</p>
                        {(r.coupon?.code || r.normalizedCode) && (
                          <span className="text-xs font-mono text-stone-500">
                            {r.coupon?.code || r.normalizedCode}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-xs text-stone-600">{r.cafe?.name || 'Platform'}</td>
                      <td className="px-5 py-3">
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase',
                            tagClass(r.status)
                          )}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs font-semibold text-stone-600">
                        {r.order.paymentStatus}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums font-bold text-emerald-700">
                        -₱{r.totalDiscountAmount.toFixed(2)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums font-bold text-stone-900">
                        ₱{r.order.totalAmount.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                  {redemptions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-10 text-center text-stone-400">
                        No promotion redemptions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
