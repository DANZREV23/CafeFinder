import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Search,
  Tag,
  Store,
  Sparkles,
  Copy,
  Check,
  ArrowRight,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ShoppingBag,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { SEO } from '@/components/common/SEO';
import { promotionMarketingService } from '@/services/promotionMarketingService';
import { CampaignScope, CampaignType, PromotionalCampaign } from '@/types/promotions';
import { formatDiscountLabel } from '@/components/promotions/PromotionalBanner';
import toast from 'react-hot-toast';

const TYPE_FILTERS: Array<{ value: '' | CampaignType; label: string }> = [
  { value: '', label: 'All Types' },
  { value: 'PERCENTAGE_DISCOUNT', label: '% Discounts' },
  { value: 'FIXED_AMOUNT_DISCOUNT', label: '₱ Off' },
  { value: 'FREE_DELIVERY', label: 'Free Delivery' },
  { value: 'BUY_X_GET_Y', label: 'Buy X Get Y' },
  { value: 'PRODUCT_BUNDLE', label: 'Bundles' },
  { value: 'NEW_CUSTOMER_PROMOTION', label: 'New Customer' },
  { value: 'LOYALTY_MEMBER_PROMOTION', label: 'Loyalty Offers' },
];

export default function PromotionsPage() {
  const { slug: cafeSlug } = useParams<{ slug?: string }>();

  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [scopeFilter, setScopeFilter] = useState<'' | CampaignScope>('');
  const [typeFilter, setTypeFilter] = useState<'' | CampaignType>('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    promotionMarketingService
      .listPublicPromotions({
        cafeSlug: cafeSlug || undefined,
        scope: scopeFilter || undefined,
        campaignType: typeFilter || undefined,
        search: debouncedSearch || undefined,
        page,
        limit: 12,
      })
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setCampaigns(res.data.campaigns || []);
          setTotal(res.data.total || 0);
          setTotalPages(res.data.totalPages || 1);
        }
      })
      .catch(() => {
        if (!cancelled) toast.error('Unable to load active promotions');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cafeSlug, scopeFilter, typeFilter, debouncedSearch, page]);

  const handleCopyCode = async (code: string, campaign: PromotionalCampaign) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      toast.success(`Copied coupon ${code}`);
      setTimeout(() => setCopiedCode(null), 2000);
      promotionMarketingService
        .trackEvent({
          campaignId: campaign.id,
          cafeId: campaign.cafe?.id,
          eventType: 'CAMPAIGN_CLICK',
        })
        .catch(() => {});
    } catch {
      toast.error('Failed to copy coupon code');
    }
  };

  const cafeContextName =
    cafeSlug && campaigns.find((c) => c.cafe?.slug === cafeSlug)?.cafe?.name;

  return (
    <MainLayout>
      <SEO
        title={cafeContextName ? `${cafeContextName} Promotions & Coupons` : 'Cafe Promotions & Coupon Codes'}
        description="Browse active discounts, store bundles, free delivery promos, and verified coupon codes across participating CafeFinder stores."
      />
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          {/* Hero */}
          <div className="rounded-3xl bg-stone-900 text-white p-8 sm:p-10 border border-stone-800 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                {cafeSlug ? 'Cafe Offers' : 'Promotions Directory'}
              </div>
              <h1 className="text-3xl sm:text-4xl font-serif font-bold tracking-tight">
                {cafeContextName
                  ? `${cafeContextName} Promotions`
                  : 'Cafe Discounts, Bundles & Verified Coupons'}
              </h1>
              <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
                Copy an eligible coupon code or open a campaign to inspect participating coffee beans, brewing gear, and checkout terms.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              {cafeSlug && (
                <Link
                  to={`/cafes/${cafeSlug}`}
                  className="px-4 py-2.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-white text-xs font-bold border border-stone-700 transition whitespace-nowrap"
                >
                  Back to Cafe Profile
                </Link>
              )}
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-stone-900 hover:bg-amber-50 text-xs font-bold transition whitespace-nowrap"
              >
                <ShoppingBag className="w-4 h-4 text-brand-coffee" />
                <span>Browse Cafe Store</span>
              </Link>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white border border-brand-border rounded-2xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-brand-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search campaigns by title, discount description, or offer..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-brand-border bg-brand-background/40 text-sm text-brand-charcoal focus:outline-none focus:ring-2 focus:ring-brand-coffee/30"
                />
              </div>

              {!cafeSlug && (
                <div className="flex items-center gap-1 p-1 rounded-xl bg-brand-background/70 border border-brand-border">
                  {(
                    [
                      { value: '', label: 'All Offers' },
                      { value: 'CAFE', label: 'Cafe Specific' },
                      { value: 'PLATFORM', label: 'Platform Wide' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value || 'all'}
                      type="button"
                      onClick={() => {
                        setScopeFilter(opt.value);
                        setPage(1);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                        scopeFilter === opt.value
                          ? 'bg-brand-coffee text-white'
                          : 'text-brand-muted hover:text-brand-charcoal'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {TYPE_FILTERS.map((tf) => (
                <button
                  key={tf.value || 'all-types'}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tf.value);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer whitespace-nowrap ${
                    typeFilter === tf.value
                      ? 'bg-brand-charcoal text-white border-brand-charcoal'
                      : 'bg-brand-cream/40 text-brand-charcoal border-brand-border hover:border-brand-coffee'
                  }`}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-brand-muted font-medium tabular-nums">
            Showing {campaigns.length} of {total} active promotional campaigns
          </div>

          {/* Grid */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
              <p className="text-sm text-brand-muted">Loading active campaigns...</p>
            </div>
          ) : campaigns.length === 0 ? (
            <div className="bg-white border border-dashed border-brand-border rounded-3xl p-12 text-center space-y-4">
              <Tag className="w-10 h-10 text-brand-coffee mx-auto" />
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-xl font-serif font-bold text-brand-charcoal">
                  No active promotions match your filters
                </h2>
                <p className="text-sm text-brand-muted">
                  Try resetting your search filters or check back soon for upcoming cafe seasonal offers.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                  setScopeFilter('');
                  setTypeFilter('');
                  setPage(1);
                }}
                className="px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {campaigns.map((camp) => {
                const showImg = camp.bannerImageUrl && !failedImages[camp.id];
                const discountLabel = formatDiscountLabel(camp);
                return (
                  <div
                    key={camp.id}
                    className="bg-white border border-brand-border rounded-2xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md"
                  >
                    <div>
                      <Link
                        to={`/promotions/${camp.slug}`}
                        className="block relative aspect-[16/9] bg-stone-900 overflow-hidden"
                      >
                        {showImg ? (
                          <img
                            src={camp.bannerImageUrl!}
                            alt={camp.bannerHeadline || camp.name}
                            referrerPolicy="no-referrer"
                            onError={() => setFailedImages((p) => ({ ...p, [camp.id]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-stone-900 via-amber-950 to-stone-800 p-6 flex flex-col justify-end">
                            <span className="text-xs text-amber-200 font-medium">
                              {camp.cafe ? camp.cafe.name : 'CafeFinder Platform Campaign'}
                            </span>
                            <p className="text-lg font-serif font-bold text-white mt-1 line-clamp-2">
                              {camp.bannerHeadline || camp.name}
                            </p>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />
                        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-stone-900 text-xs font-bold tabular-nums">
                            <Tag className="w-3.5 h-3.5 text-brand-coffee" />
                            {camp.badgeText || discountLabel}
                          </span>
                        </div>
                      </Link>

                      <div className="p-5 space-y-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                          <span className="font-semibold text-brand-coffee flex items-center gap-1">
                            {camp.scope === 'PLATFORM' ? (
                              <Sparkles className="w-3.5 h-3.5" />
                            ) : (
                              <Store className="w-3.5 h-3.5" />
                            )}
                            {camp.cafe ? camp.cafe.name : 'Platform-Wide'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{camp.campaignType.replace(/_/g, ' ')}</span>
                        </div>

                        <Link to={`/promotions/${camp.slug}`} className="block">
                          <h2 className="text-lg font-serif font-bold text-brand-charcoal hover:text-brand-coffee transition-colors">
                            {camp.bannerHeadline || camp.name}
                          </h2>
                        </Link>

                        <p className="text-xs text-brand-muted leading-relaxed line-clamp-3">
                          {camp.description}
                        </p>

                        <div className="text-xs text-brand-muted flex flex-wrap gap-2 tabular-nums">
                          <span>
                            Valid until{' '}
                            {new Date(camp.endAt).toLocaleDateString('en-PH', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </span>
                          {camp.minOrderAmount ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Min spend ₱{Number(camp.minOrderAmount).toLocaleString('en-PH')}</span>
                            </>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="px-5 py-4 border-t border-brand-border/60 space-y-3 bg-brand-cream/20">
                      {camp.publicCoupons && camp.publicCoupons.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {camp.publicCoupons.map((cp) => (
                            <button
                              key={cp.id}
                              type="button"
                              onClick={() => handleCopyCode(cp.code, camp)}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-brand-border hover:border-brand-coffee text-xs font-mono font-bold text-brand-charcoal cursor-pointer"
                            >
                              <span>{cp.code}</span>
                              {copiedCode === cp.code ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5 text-brand-coffee" />
                              )}
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2">
                        <Link
                          to={camp.cafe ? `/shop?cafeId=${camp.cafe.id}` : '/shop'}
                          className="text-xs font-semibold text-brand-muted hover:text-brand-charcoal"
                        >
                          Shop eligible items
                        </Link>
                        <Link
                          to={`/promotions/${camp.slug}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee hover:underline whitespace-nowrap"
                        >
                          <span>Full Terms</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-2.5 rounded-xl border border-brand-border bg-white disabled:opacity-40 cursor-pointer"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm font-semibold text-brand-charcoal tabular-nums">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-2.5 rounded-xl border border-brand-border bg-white disabled:opacity-40 cursor-pointer"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
