import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Check,
  Coffee,
  Copy,
  Loader2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  AlertCircle,
} from 'lucide-react';
import { MainLayout } from '@/components/layout/MainLayout';
import { PageContainer } from '@/components/layout/PageContainer';
import { SEO } from '@/components/common/SEO';
import { promotionMarketingService } from '@/services/promotionMarketingService';
import { PromotionalCampaign } from '@/types/promotions';
import { formatDiscountLabel } from '@/components/promotions/PromotionalBanner';
import toast from 'react-hot-toast';

export default function PromotionDetailPage() {
  const { slug } = useParams<{ slug: string }>();

  const [campaign, setCampaign] = useState<PromotionalCampaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    setError('');
    promotionMarketingService
      .getPublicPromotionBySlug(slug)
      .then((res) => {
        if (res.success && res.data) {
          setCampaign(res.data);
        } else {
          setError('Promotional campaign not found');
        }
      })
      .catch((err) => {
        setError(err?.message || 'This promotion is no longer active or could not be found.');
      })
      .finally(() => setLoading(false));
  }, [slug]);

  const handleCopyCode = async (code: string) => {
    if (!campaign) return;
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
      toast.error('Unable to copy coupon code');
    }
  };

  if (loading) {
    return (
      <MainLayout>
        <PageContainer className="py-20 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-8 h-8 animate-spin text-brand-coffee" />
          <p className="text-sm text-brand-muted">Loading promotional campaign details...</p>
        </PageContainer>
      </MainLayout>
    );
  }

  if (error || !campaign) {
    return (
      <MainLayout>
        <PageContainer className="py-16">
          <div className="max-w-lg mx-auto bg-white border border-brand-border rounded-3xl p-10 text-center space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h1 className="text-2xl font-serif font-bold text-brand-charcoal">Promotion Unavailable</h1>
            <p className="text-sm text-brand-muted">{error}</p>
            <Link
              to="/promotions"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-coffee text-white text-xs font-bold"
            >
              <ArrowLeft className="w-4 h-4" /> Browse All Promotions
            </Link>
          </div>
        </PageContainer>
      </MainLayout>
    );
  }

  const discountLabel = formatDiscountLabel(campaign);
  const eligibilityLabel =
    campaign.customerEligibility === 'NEW_CUSTOMERS'
      ? 'First-Time Store Customers'
      : campaign.customerEligibility === 'LOYALTY_MEMBERS'
      ? 'Active Loyalty Program Members'
      : 'All Customers';

  return (
    <MainLayout>
      <SEO
        title={campaign.bannerHeadline || campaign.name}
        description={campaign.description}
      />
      <PageContainer className="py-8 sm:py-12">
        <div className="space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/promotions"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-muted hover:text-brand-coffee"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Promotions
            </Link>
            {campaign.cafe && (
              <Link
                to={`/cafes/${campaign.cafe.slug}`}
                className="text-xs font-bold text-brand-coffee hover:underline inline-flex items-center gap-1.5"
              >
                <Store className="w-4 h-4" /> Visit {campaign.cafe.name}
              </Link>
            )}
          </div>

          {/* Campaign Hero */}
          <div className="bg-white border border-brand-border rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-6 relative min-h-[260px] bg-stone-900">
              {campaign.bannerImageUrl && !imgFailed ? (
                <img
                  src={campaign.bannerImageUrl}
                  alt={campaign.bannerHeadline || campaign.name}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-stone-900 via-amber-950 to-stone-800 p-8 flex flex-col justify-end">
                  <span className="text-xs font-semibold text-amber-200">
                    {campaign.cafe ? campaign.cafe.name : 'CafeFinder Platform Campaign'}
                  </span>
                  <h2 className="text-2xl font-serif font-bold text-white mt-2">
                    {campaign.bannerHeadline || campaign.name}
                  </h2>
                </div>
              )}
              <div className="absolute bottom-4 left-4">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-stone-900 text-xs font-bold tabular-nums">
                  <Tag className="w-3.5 h-3.5 text-brand-coffee" />
                  {campaign.badgeText || discountLabel}
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                  <span className="font-semibold text-brand-coffee inline-flex items-center gap-1">
                    {campaign.scope === 'PLATFORM' ? (
                      <Sparkles className="w-3.5 h-3.5" />
                    ) : (
                      <Store className="w-3.5 h-3.5" />
                    )}
                    {campaign.cafe ? campaign.cafe.name : 'Platform-Wide'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{campaign.campaignType.replace(/_/g, ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span>{eligibilityLabel}</span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-serif font-bold text-brand-charcoal">
                  {campaign.bannerHeadline || campaign.name}
                </h1>

                <p className="text-sm text-brand-muted leading-relaxed whitespace-pre-line">
                  {campaign.description}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-xs">
                  <div className="p-3 rounded-xl bg-brand-cream/40 border border-brand-border space-y-1">
                    <span className="text-brand-muted font-medium flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-brand-coffee" /> Active Window ({campaign.timezone})
                    </span>
                    <div className="font-semibold text-brand-charcoal tabular-nums">
                      {new Date(campaign.startAt).toLocaleDateString('en-PH', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}{' '}
                      –{' '}
                      {new Date(campaign.endAt).toLocaleDateString('en-PH', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-brand-cream/40 border border-brand-border space-y-1">
                    <span className="text-brand-muted font-medium flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-brand-coffee" /> Requirements
                    </span>
                    <div className="font-semibold text-brand-charcoal tabular-nums">
                      {campaign.minOrderAmount
                        ? `Minimum order ₱${Number(campaign.minOrderAmount).toLocaleString('en-PH')}`
                        : 'No minimum spend'}
                    </div>
                  </div>
                </div>

                {/* Public Coupon Codes */}
                {campaign.publicCoupons && campaign.publicCoupons.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-brand-charcoal">
                      Active Coupon Codes (Enter at Checkout)
                    </div>
                    <div className="space-y-2">
                      {campaign.publicCoupons.map((cp) => (
                        <div
                          key={cp.id}
                          className="p-3 rounded-xl border border-brand-border bg-brand-cream/30 flex items-center justify-between gap-3"
                        >
                          <div>
                            <div className="font-mono font-bold text-sm text-brand-charcoal">{cp.code}</div>
                            {cp.description && (
                              <div className="text-xs text-brand-muted">{cp.description}</div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCopyCode(cp.code)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {copiedCode === cp.code ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copy Code
                              </>
                            )}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-brand-border flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-brand-muted space-y-0.5">
                  <div>
                    Stacking: Gift Card ({campaign.allowStackWithGiftCard ? 'Allowed' : 'Excluded'}) · Loyalty ({campaign.allowStackWithLoyalty ? 'Allowed' : 'Excluded'})
                  </div>
                  <div>
                    {campaign.appliesToAllProducts
                      ? 'Applies across eligible store products'
                      : 'Applies to selected products / categories below'}
                  </div>
                </div>
                <Link
                  to={campaign.cafe ? `/shop?cafeId=${campaign.cafe.id}` : '/shop'}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-coffee hover:bg-brand-coffee-dark text-white text-xs font-bold transition whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Shop Eligible Items</span>
                </Link>
              </div>
            </div>
          </div>

          {/* Eligible Products */}
          {campaign.eligibleProducts && campaign.eligibleProducts.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-2xl font-serif font-bold text-brand-charcoal">
                Featured Participating Products
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {campaign.eligibleProducts.map((prod) => (
                  <Link
                    key={prod.id}
                    to={`/shop/${prod.slug}`}
                    className="group bg-white border border-brand-border rounded-2xl overflow-hidden hover:shadow-md transition"
                  >
                    <div className="aspect-[4/3] bg-brand-cream overflow-hidden">
                      {prod.coverImageUrl ? (
                        <img
                          src={prod.coverImageUrl}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-brand-coffee/30">
                          <Coffee className="w-10 h-10" />
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <div className="font-serif font-bold text-base text-brand-charcoal group-hover:text-brand-coffee line-clamp-1">
                        {prod.name}
                      </div>
                      <div className="text-sm font-bold text-brand-charcoal tabular-nums">
                        ₱{Number(prod.price).toLocaleString('en-PH', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </PageContainer>
    </MainLayout>
  );
}
