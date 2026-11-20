import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Copy, Check, Tag, Store, Sparkles } from 'lucide-react';
import { promotionMarketingService } from '@/services/promotionMarketingService';
import { PromotionalCampaign } from '@/types/promotions';
import { PageContainer } from '@/components/layout/PageContainer';
import toast from 'react-hot-toast';

interface PromotionalBannerProps {
  cafeId?: string;
  cafeSlug?: string;
  featuredOnly?: boolean;
  limit?: number;
  title?: string;
  subtitle?: string;
  compact?: boolean;
  contained?: boolean;
}

export function formatDiscountLabel(campaign: Pick<
  PromotionalCampaign,
  'discountValueType' | 'discountValue' | 'maxDiscountAmount' | 'buyQuantity' | 'getQuantity' | 'getDiscountPercent' | 'bundlePrice'
>): string {
  switch (campaign.discountValueType) {
    case 'PERCENTAGE':
      return `${Number(campaign.discountValue)}% OFF${
        campaign.maxDiscountAmount ? ` (Up to ₱${Number(campaign.maxDiscountAmount).toLocaleString('en-PH')})` : ''
      }`;
    case 'FIXED_AMOUNT':
      return `₱${Number(campaign.discountValue).toLocaleString('en-PH')} OFF`;
    case 'FREE_DELIVERY':
      return 'Free Delivery & Shipping';
    case 'BUY_X_GET_Y': {
      const pct = campaign.getDiscountPercent ?? 100;
      const reward = pct >= 100 ? 'Free' : `${pct}% Off`;
      return `Buy ${campaign.buyQuantity ?? 1}, Get ${campaign.getQuantity ?? 1} ${reward}`;
    }
    case 'BUNDLE_FIXED_PRICE':
      return campaign.bundlePrice
        ? `Bundle ₱${Number(campaign.bundlePrice).toLocaleString('en-PH')}`
        : 'Product Bundle';
    default:
      return 'Special Offer';
  }
}

export const PromotionalBanner: React.FC<PromotionalBannerProps> = ({
  cafeId,
  cafeSlug,
  featuredOnly = false,
  limit = 3,
  title = 'Active Cafe Offers & Promotions',
  subtitle = 'Verified seasonal discounts, store bundles, and cafe coupons ready at checkout.',
  compact = false,
  contained = true,
}) => {
  const [campaigns, setCampaigns] = useState<PromotionalCampaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    promotionMarketingService
      .listPublicPromotions({
        cafeId,
        cafeSlug,
        featured: featuredOnly ? true : undefined,
        limit,
      })
      .then((res) => {
        if (!cancelled && res.success && res.data) {
          setCampaigns(res.data.campaigns || []);
        }
      })
      .catch(() => {
        if (!cancelled) setCampaigns([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cafeId, cafeSlug, featuredOnly, limit]);

  if (loading || campaigns.length === 0) {
    return null;
  }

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
      toast.error('Unable to copy code');
    }
  };

  const handleTrackClick = (campaign: PromotionalCampaign) => {
    promotionMarketingService
      .trackEvent({
        campaignId: campaign.id,
        cafeId: campaign.cafe?.id,
        eventType: 'CAMPAIGN_CLICK',
      })
      .catch(() => {});
  };

  const content = (
    <div className={compact ? 'space-y-4' : 'space-y-6'}>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2
            className={
              compact
                ? 'text-xl font-serif font-bold text-brand-charcoal'
                : 'text-2xl sm:text-3xl font-serif font-bold text-brand-charcoal'
            }
          >
            {title}
          </h2>
          {subtitle && <p className="text-sm text-brand-muted mt-1">{subtitle}</p>}
        </div>
        <Link
          to={cafeSlug ? `/cafes/${cafeSlug}/promotions` : '/promotions'}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-coffee hover:underline whitespace-nowrap shrink-0"
        >
          <span>View All Offers</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div
        className={`grid gap-5 ${
          campaigns.length === 1
            ? 'grid-cols-1'
            : campaigns.length === 2
            ? 'grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {campaigns.map((camp) => {
          const primaryCoupon = camp.publicCoupons?.[0];
          const showImg = camp.bannerImageUrl && !failedImages[camp.id];
          const discountSummary = formatDiscountLabel(camp);

          return (
            <div
              key={camp.id}
              className="group bg-white border border-brand-border rounded-2xl overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-md"
            >
              <div>
                <Link
                  to={`/promotions/${camp.slug}`}
                  onClick={() => handleTrackClick(camp)}
                  className="block relative aspect-[16/9] bg-stone-900 overflow-hidden"
                >
                  {showImg ? (
                    <img
                      src={camp.bannerImageUrl!}
                      alt={camp.bannerHeadline || camp.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [camp.id]: true }))}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-stone-900 via-amber-950 to-stone-800 p-6 flex flex-col justify-end">
                      <span className="text-xs font-medium text-amber-200">
                        {camp.scope === 'PLATFORM' ? 'CafeFinder Platform Offer' : camp.cafe?.name || 'Cafe Promotion'}
                      </span>
                      <p className="text-xl font-serif font-bold text-white mt-1 line-clamp-2">
                        {camp.bannerHeadline || camp.name}
                      </p>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-stone-900 text-xs font-bold tabular-nums">
                      <Tag className="w-3.5 h-3.5 text-brand-coffee" />
                      {camp.badgeText || discountSummary}
                    </span>
                  </div>
                </Link>

                <div className="p-5 space-y-2.5">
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
                    <span className="tabular-nums">
                      Ends {new Date(camp.endAt).toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                    </span>
                    {camp.minOrderAmount ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          Min ₱{Number(camp.minOrderAmount).toLocaleString('en-PH')}
                        </span>
                      </>
                    ) : null}
                  </div>

                  <Link
                    to={`/promotions/${camp.slug}`}
                    onClick={() => handleTrackClick(camp)}
                    className="block"
                  >
                    <h3 className="font-serif font-bold text-lg text-brand-charcoal group-hover:text-brand-coffee transition-colors line-clamp-1">
                      {camp.bannerHeadline || camp.name}
                    </h3>
                  </Link>

                  <p className="text-xs text-brand-muted line-clamp-2 leading-relaxed">
                    {camp.description}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 flex items-center justify-between gap-3 border-t border-brand-border/60">
                {primaryCoupon ? (
                  <button
                    type="button"
                    onClick={() => handleCopyCode(primaryCoupon.code, camp)}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-brand-cream border border-brand-border hover:border-brand-coffee text-xs font-mono font-bold text-brand-charcoal transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{primaryCoupon.code}</span>
                    {copiedCode === primaryCoupon.code ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-brand-coffee" />
                    )}
                  </button>
                ) : (
                  <span className="text-xs font-medium text-brand-muted">Applied at checkout</span>
                )}

                <Link
                  to={`/promotions/${camp.slug}`}
                  onClick={() => handleTrackClick(camp)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee hover:underline whitespace-nowrap shrink-0"
                >
                  <span>View Details</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (!contained) {
    return content;
  }

  return (
    <section className={compact ? 'py-4' : 'py-10 bg-brand-cream/30 border-y border-brand-border'}>
      <PageContainer>{content}</PageContainer>
    </section>
  );
};

export default PromotionalBanner;
