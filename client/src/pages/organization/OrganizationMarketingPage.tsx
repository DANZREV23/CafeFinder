import React, { useCallback, useEffect, useState } from 'react';
import { Award, Megaphone, Plus, Sparkles } from 'lucide-react';
import toast from 'react-hot-toast';
import { OrganizationShell } from '@/components/organization/OrganizationShell';
import { useOrganization } from '@/contexts/OrganizationContext';
import { organizationService } from '@/services/organizationService';
import { formatMoney } from '@/services/biAnalyticsService';
import type { OrganizationLoyaltyScope } from '@/types/organization';

export default function OrganizationMarketingPage() {
  const { activeOrg, accessibleBranches, selectedBranchId, can, refreshOrganizations } =
    useOrganization();
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [adCampaigns, setAdCampaigns] = useState<any[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Promo Campaign Form
  const [showPromoForm, setShowPromoForm] = useState(false);
  const [promoName, setPromoName] = useState('');
  const [promoDesc, setPromoDesc] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15');
  const [couponCode, setCouponCode] = useState('');
  const [eligibleBranchIds, setEligibleBranchIds] = useState<string[]>([]);
  const [activateImmediately, setActivateImmediately] = useState(true);
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Loyalty Scope Form
  const [loyaltyScope, setLoyaltyScope] = useState<OrganizationLoyaltyScope>('BRANCH_ONLY');
  const [primaryCafeId, setPrimaryCafeId] = useState('');
  const [loyaltyName, setLoyaltyName] = useState('Roaster Rewards');
  const [pointsPerVisit, setPointsPerVisit] = useState('10');
  const [loyaltyBranchIds, setLoyaltyBranchIds] = useState<string[]>([]);
  const [savingLoyalty, setSavingLoyalty] = useState(false);

  const branchParam = selectedBranchId === 'ALL' ? undefined : selectedBranchId;

  const loadData = useCallback(async () => {
    if (!activeOrg) return;
    try {
      setLoading(true);
      const res = await organizationService.listMarketing(activeOrg.id, branchParam);
      setCampaigns(res.campaigns);
      setAdCampaigns(res.adCampaigns);
      setLoyaltyPrograms(res.loyaltyPrograms);
      setLoyaltyScope(res.loyaltyScope || 'BRANCH_ONLY');
    } catch (err: any) {
      toast.error(err?.message || 'Failed to load marketing and loyalty');
    } finally {
      setLoading(false);
    }
  }, [activeOrg?.id, branchParam]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (accessibleBranches.length > 0 && !primaryCafeId) {
      const flagship = accessibleBranches.find((b) => b.isFlagship) || accessibleBranches[0];
      setPrimaryCafeId(flagship.id);
      setLoyaltyBranchIds(accessibleBranches.map((b) => b.id));
    }
  }, [accessibleBranches, primaryCafeId]);

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg) return;
    if (eligibleBranchIds.length === 0) {
      toast.error('Select at least one participating branch explicitly.');
      return;
    }
    try {
      setCreatingPromo(true);
      const now = new Date();
      const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      await organizationService.createPromotionalCampaign(activeOrg.id, {
        name: promoName.trim(),
        description: promoDesc.trim() || promoName.trim(),
        discountValueType: discountType,
        discountValue: Number(discountValue),
        couponCode: couponCode.trim() || undefined,
        eligibleBranchIds,
        activateImmediately,
        startAt: now.toISOString(),
        endAt: in30Days.toISOString(),
      });
      toast.success('Organization promotion campaign created.');
      setPromoName('');
      setPromoDesc('');
      setCouponCode('');
      setShowPromoForm(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create campaign');
    } finally {
      setCreatingPromo(false);
    }
  };

  const handleSaveLoyalty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrg || !primaryCafeId) return;
    try {
      setSavingLoyalty(true);
      await organizationService.configureLoyalty(activeOrg.id, {
        primaryCafeId,
        name: loyaltyName.trim(),
        pointsPerVisit: Math.max(1, Number(pointsPerVisit) || 10),
        loyaltyScope,
        participatingBranchIds: loyaltyBranchIds,
        activateProgram: true,
      });
      toast.success('Organization loyalty scope updated.');
      await Promise.all([loadData(), refreshOrganizations()]);
    } catch (err: any) {
      toast.error(err?.message || 'Failed to configure loyalty');
    } finally {
      setSavingLoyalty(false);
    }
  };

  const canManageMarketing = can('MANAGE_MARKETING');
  const canManageLoyalty = can('MANAGE_LOYALTY');

  return (
    <OrganizationShell
      title="Organization Marketing, Ads & Loyalty"
      subtitle="Run multi-branch coupon campaigns with explicit branch participation, review sponsored ad placements, and configure cross-branch loyalty rules."
      headerActions={
        canManageMarketing ? (
          <button
            type="button"
            onClick={() => setShowPromoForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-brand-coffee hover:bg-brand-coffee-dark rounded-lg whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            New Org Promotion
          </button>
        ) : undefined
      }
    >
      <div className="space-y-8">
        {showPromoForm && canManageMarketing && (
          <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-brand-charcoal">
              Create Multi-Branch Promotional Campaign
            </h2>
            <form onSubmit={handleCreatePromo} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Campaign Name *</label>
                <input
                  type="text"
                  required
                  value={promoName}
                  onChange={(e) => setPromoName(e.target.value)}
                  placeholder="Holiday Roastery 15% Off"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Coupon Code (optional)</label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Discount Type</label>
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT')}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED_AMOUNT">Fixed Amount ({activeOrg?.defaultCurrency || 'PHP'})</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Discount Value *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>
              <div className="md:col-span-2 space-y-1">
                <label className="text-xs font-medium text-stone-700">Description</label>
                <input
                  type="text"
                  value={promoDesc}
                  onChange={(e) => setPromoDesc(e.target.value)}
                  placeholder="Valid across participating branches"
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>

              <div className="md:col-span-2 space-y-2">
                <p className="text-xs font-medium text-stone-700">
                  Explicitly Select Participating Branches *
                </p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {accessibleBranches.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 p-2.5 border border-stone-200 rounded-lg text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={eligibleBranchIds.includes(b.id)}
                        onChange={() =>
                          setEligibleBranchIds((prev) =>
                            prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                          )
                        }
                        className="rounded border-stone-300"
                      />
                      <span className="truncate font-medium">{b.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2 flex items-center justify-between pt-2">
                <label className="inline-flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activateImmediately}
                    onChange={(e) => setActivateImmediately(e.target.checked)}
                    className="rounded border-stone-300"
                  />
                  <span>Activate campaign immediately</span>
                </label>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowPromoForm(false)}
                    className="px-4 py-2 text-xs border border-stone-300 rounded-lg"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creatingPromo}
                    className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                  >
                    {creatingPromo ? 'Creating...' : 'Create Campaign'}
                  </button>
                </div>
              </div>
            </form>
          </section>
        )}

        {/* Promotional Campaigns List */}
        <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
            <h2 className="text-base font-semibold text-brand-charcoal">
              Promotional Campaigns &amp; Coupons ({campaigns.length})
            </h2>
          </div>

          {loading ? (
            <p className="text-xs text-stone-500">Loading campaigns...</p>
          ) : campaigns.length === 0 ? (
            <p className="text-xs text-stone-500 py-6 text-center">
              No organization or branch promotional campaigns found.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                    <th className="py-2.5 px-3">Campaign</th>
                    <th className="py-2.5 px-3">Scope · Branches</th>
                    <th className="py-2.5 px-3">Discount</th>
                    <th className="py-2.5 px-3">Coupons</th>
                    <th className="py-2.5 px-3 text-right">Redemptions</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {campaigns.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-3 font-medium text-brand-charcoal">{c.name}</td>
                      <td className="py-3 px-3 text-stone-600">
                        {c.scope} ·{' '}
                        {c.scope === 'ORGANIZATION'
                          ? c.eligibleBranches?.map((eb: any) => eb.cafe?.name).join(', ') || 'None'
                          : c.cafe?.name || 'Single Cafe'}
                      </td>
                      <td className="py-3 px-3 font-mono tabular-nums">
                        {c.discountValueType === 'PERCENTAGE'
                          ? `${c.discountValue}%`
                          : formatMoney(c.discountValue, activeOrg?.defaultCurrency || 'PHP')}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        {c.coupons?.map((cp: any) => cp.code).join(', ') || '—'}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {c._count?.redemptions ?? 0}
                      </td>
                      <td className="py-3 px-3 font-medium">{c.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Ad Campaigns Overview */}
        <section className="border border-stone-200 bg-white rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
            <h2 className="text-base font-semibold text-brand-charcoal">
              Branch Advertising Campaigns ({adCampaigns.length})
            </h2>
          </div>
          {adCampaigns.length === 0 ? (
            <p className="text-xs text-stone-500 py-4 text-center">
              No active advertising campaigns across accessible branches.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-stone-50 border-b border-stone-200 text-stone-600 font-semibold">
                    <th className="py-2.5 px-3">Campaign</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Placement</th>
                    <th className="py-2.5 px-3 text-right">Budget / Spent</th>
                    <th className="py-2.5 px-3 text-right">Impressions / Clicks</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {adCampaigns.map((ad) => (
                    <tr key={ad.id}>
                      <td className="py-3 px-3 font-medium text-brand-charcoal">{ad.name}</td>
                      <td className="py-3 px-3">{ad.cafe?.name || '—'}</td>
                      <td className="py-3 px-3">{ad.placement?.name || '—'}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {formatMoney(ad.budgetAmount, ad.currency)} /{' '}
                        {formatMoney(ad.spentAmount, ad.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        {ad.impressionsCount} / {ad.clicksCount}
                      </td>
                      <td className="py-3 px-3 font-medium">{ad.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Loyalty Scope Configurator */}
        <section className="border border-stone-200 bg-white rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-brand-coffee" aria-hidden="true" />
            <h2 className="text-base font-semibold text-brand-charcoal">
              Organization Loyalty Program Configuration
            </h2>
          </div>

          {canManageLoyalty && accessibleBranches.length > 0 && (
            <form onSubmit={handleSaveLoyalty} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Host Branch</label>
                <select
                  value={primaryCafeId}
                  onChange={(e) => setPrimaryCafeId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  {accessibleBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Program Scope</label>
                <select
                  value={loyaltyScope}
                  onChange={(e) => setLoyaltyScope(e.target.value as OrganizationLoyaltyScope)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                >
                  <option value="BRANCH_ONLY">Branch Only (Isolated)</option>
                  <option value="SELECTED_BRANCHES">Selected Participating Branches</option>
                  <option value="ORGANIZATION">Organization-Wide (All Org Branches)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Program Name</label>
                <input
                  type="text"
                  required
                  value={loyaltyName}
                  onChange={(e) => setLoyaltyName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-stone-700">Points per Visit</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={pointsPerVisit}
                  onChange={(e) => setPointsPerVisit(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-stone-300 rounded-lg"
                />
              </div>

              {loyaltyScope === 'SELECTED_BRANCHES' && (
                <div className="md:col-span-2 space-y-2">
                  <p className="text-xs font-medium text-stone-700">
                    Participating Loyalty Branches
                  </p>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {accessibleBranches.map((b) => (
                      <label
                        key={b.id}
                        className="flex items-center gap-2 p-2.5 border border-stone-200 rounded-lg text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={loyaltyBranchIds.includes(b.id)}
                          onChange={() =>
                            setLoyaltyBranchIds((prev) =>
                              prev.includes(b.id) ? prev.filter((x) => x !== b.id) : [...prev, b.id]
                            )
                          }
                          className="rounded border-stone-300"
                        />
                        <span className="truncate font-medium">{b.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingLoyalty}
                  className="px-4 py-2 text-xs font-semibold text-white bg-brand-coffee rounded-lg"
                >
                  {savingLoyalty ? 'Saving...' : 'Save Loyalty Configuration'}
                </button>
              </div>
            </form>
          )}

          {loyaltyPrograms.length > 0 && (
            <div className="border-t border-stone-200 pt-4 space-y-2">
              <h3 className="text-xs font-semibold text-stone-700">
                Active / Configured Programs
              </h3>
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg text-xs">
                {loyaltyPrograms.map((lp) => (
                  <div key={lp.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-brand-charcoal">{lp.name}</span>
                      <span className="text-stone-500 ml-2">
                        Scope: {lp.scope} · Host: {lp.cafe?.name} · Eligible Branches:{' '}
                        {lp.eligibleBranches?.length || 1}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-stone-700">
                      {lp._count?.accounts ?? 0} members · {lp.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </OrganizationShell>
  );
}
