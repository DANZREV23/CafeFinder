import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Coffee, MapPin, ShoppingBag, Star } from 'lucide-react';
import { advertisingApiService } from '@/services/advertisingService';
import type { AdPlacementType, SponsoredAdItem } from '@/types/advertising';
import { cn } from '@/lib/utils';

interface SponsoredAdSlotProps {
  placementKey: AdPlacementType;
  city?: string;
  category?: string;
  query?: string;
  cafeId?: string;
  excludeCafeIds?: string[];
  limit?: number;
  className?: string;
  title?: string;
  compact?: boolean;
}

const FALLBACK_AD_IMG =
  'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800&auto=format&fit=crop&q=80';

function SponsoredAdCard({ ad, compact }: { ad: SponsoredAdItem; compact?: boolean }) {
  const navigate = useNavigate();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const impressionSentRef = useRef(false);
  const [imgError, setImgError] = useState(false);

  // Genuine viewability tracking via IntersectionObserver:
  // requires >= 50% of creative visible continuously for >= 1000ms.
  useEffect(() => {
    const el = cardRef.current;
    if (!el || impressionSentRef.current) return;

    let dwellTimer: number | null = null;
    let visibleSince: number | null = null;
    let maxRatio = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (impressionSentRef.current) return;
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            maxRatio = Math.max(maxRatio, entry.intersectionRatio);
            if (!visibleSince) {
              visibleSince = Date.now();
            }
            if (!dwellTimer) {
              dwellTimer = window.setTimeout(() => {
                if (impressionSentRef.current) return;
                const dwellMs = visibleSince ? Date.now() - visibleSince : 1000;
                impressionSentRef.current = true;
                void advertisingApiService
                  .recordImpression({
                    campaignId: ad.campaignId,
                    creativeId: ad.creativeId,
                    placementId: ad.placementId,
                    visibilityRatio: Math.min(1, Number((maxRatio || 0.5).toFixed(2))),
                    visibleDurationMs: Math.max(1000, dwellMs),
                    pagePath: window.location.pathname,
                  })
                  .catch(() => {
                    // Non-blocking metrics call
                  });
              }, 1000);
            }
          } else {
            visibleSince = null;
            if (dwellTimer) {
              window.clearTimeout(dwellTimer);
              dwellTimer = null;
            }
          }
        }
      },
      { threshold: [0.5, 0.75] }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (dwellTimer) window.clearTimeout(dwellTimer);
    };
  }, [ad.campaignId, ad.creativeId, ad.placementId]);

  const handleAdClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      await advertisingApiService.recordClick({
        campaignId: ad.campaignId,
        creativeId: ad.creativeId,
        pagePath: window.location.pathname,
      });
    } catch {
      // Proceed to destination even if telemetry fails
    }

    const dest = ad.destinationUrl;
    if (dest.startsWith('/')) {
      navigate(dest);
    } else if (/^https?:\/\//i.test(dest)) {
      window.open(dest, '_blank', 'noopener,noreferrer');
    }
  };

  const displayImage = imgError ? FALLBACK_AD_IMG : ad.imageUrl || FALLBACK_AD_IMG;

  if (ad.format === 'IMAGE_BANNER') {
    return (
      <div
        ref={cardRef}
        data-testid={`sponsored-ad-${ad.campaignId}`}
        className={cn(
          'group relative overflow-hidden rounded-2xl border border-brand-border bg-white shadow-sm hover:shadow-md transition-all',
          compact ? 'min-h-[140px]' : 'min-h-[190px]'
        )}
      >
        <a
          href={ad.destinationUrl}
          onClick={handleAdClick}
          className="grid grid-cols-1 md:grid-cols-12 h-full"
        >
          <div className="md:col-span-5 relative aspect-[16/9] md:aspect-auto md:h-full overflow-hidden bg-brand-cream">
            <img
              src={displayImage}
              alt={ad.altText || ad.headline}
              onError={() => setImgError(true)}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              referrerPolicy="no-referrer"
            />
            <span className="hidden" aria-hidden="true" />
            <div className="absolute top-3 left-3 px-2 py-0.5 rounded-md bg-brand-charcoal/90 text-brand-cream text-[11px] font-semibold tracking-wide uppercase">
              {ad.sponsoredLabel || 'Sponsored'}
            </div>
          </div>
          <div className="md:col-span-7 p-5 md:p-6 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-brand-muted">
                <span className="font-semibold text-brand-coffee">{ad.cafe.name}</span>
                <span>{ad.cafe.city}</span>
              </div>
              <h3 className="font-serif text-xl font-bold text-brand-charcoal group-hover:text-brand-coffee transition-colors">
                {ad.headline}
              </h3>
              {ad.subheadline && (
                <p className="text-sm font-medium text-brand-charcoal/80">{ad.subheadline}</p>
              )}
              {ad.bodyText && (
                <p className="text-xs text-brand-muted line-clamp-2">{ad.bodyText}</p>
              )}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-brand-border/60">
              <span className="text-xs text-brand-muted">
                Promoted listing &middot; {ad.cafe.ratingAverage > 0 ? `${ad.cafe.ratingAverage.toFixed(1)} rating` : 'Featured cafe'}
              </span>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-brand-coffee group-hover:translate-x-0.5 transition-transform">
                {ad.ctaText || 'Explore Cafe'} <ArrowUpRight className="w-4 h-4" />
              </span>
            </div>
          </div>
        </a>
      </div>
    );
  }

  if (ad.format === 'TEXT_SPONSORED_LISTING') {
    return (
      <div
        ref={cardRef}
        data-testid={`sponsored-ad-${ad.campaignId}`}
        className="rounded-2xl border border-brand-border bg-white p-4 sm:p-5 shadow-xs hover:border-brand-coffee transition-all"
      >
        <a href={ad.destinationUrl} onClick={handleAdClick} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 text-xs">
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 font-semibold uppercase tracking-wide text-[10px]">
                {ad.sponsoredLabel || 'Sponsored'}
              </span>
              <span className="font-semibold text-brand-coffee">{ad.cafe.name}</span>
              <span className="text-brand-muted">&middot; {ad.cafe.city}</span>
            </div>
            <h3 className="font-serif text-lg font-bold text-brand-charcoal">{ad.headline}</h3>
            {(ad.subheadline || ad.bodyText) && (
              <p className="text-xs text-brand-muted line-clamp-2">{ad.subheadline || ad.bodyText}</p>
            )}
          </div>
          <span className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-coffee text-white text-xs font-bold hover:bg-brand-coffee-dark transition-colors">
            {ad.ctaText || 'Visit'} <ArrowUpRight className="w-3.5 h-3.5" />
          </span>
        </a>
      </div>
    );
  }

  // CAFE_CARD or PRODUCT_CARD
  return (
    <div
      ref={cardRef}
      data-testid={`sponsored-ad-${ad.campaignId}`}
      className="group rounded-2xl border border-brand-border bg-white overflow-hidden shadow-xs hover:shadow-md hover:border-brand-coffee/50 transition-all flex flex-col justify-between"
    >
      <a href={ad.destinationUrl} onClick={handleAdClick} className="flex flex-col h-full">
        <div className="relative aspect-[16/10] bg-brand-cream overflow-hidden">
          <img
            src={displayImage}
            alt={ad.altText || ad.headline}
            onError={() => setImgError(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            referrerPolicy="no-referrer"
          />
          <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-brand-charcoal/90 text-brand-cream text-[10px] font-semibold uppercase tracking-wider">
            {ad.sponsoredLabel || 'Sponsored'}
          </div>
          {ad.product && (
            <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-white/95 text-brand-charcoal text-xs font-bold tabular-nums shadow-xs">
              ₱{ad.product.price.toFixed(2)}
            </div>
          )}
        </div>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs text-brand-muted">
              <span className="inline-flex items-center gap-1 truncate font-semibold text-brand-coffee">
                {ad.product ? <ShoppingBag className="w-3.5 h-3.5 shrink-0" /> : <Coffee className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate">{ad.cafe.name}</span>
              </span>
              {ad.cafe.ratingAverage > 0 && (
                <span className="inline-flex items-center gap-1 shrink-0 font-semibold text-brand-charcoal tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {ad.cafe.ratingAverage.toFixed(1)}
                </span>
              )}
            </div>
            <h3 className="font-serif text-base font-bold text-brand-charcoal group-hover:text-brand-coffee transition-colors line-clamp-1">
              {ad.headline}
            </h3>
            {(ad.subheadline || ad.bodyText) && (
              <p className="text-xs text-brand-muted line-clamp-2">{ad.subheadline || ad.bodyText}</p>
            )}
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-brand-border/60 text-xs">
            <span className="inline-flex items-center gap-1 text-brand-muted truncate">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {ad.cafe.city}
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-brand-coffee shrink-0">
              {ad.ctaText || 'Explore'} <ArrowUpRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </div>
      </a>
    </div>
  );
}

export const SponsoredAdSlot: React.FC<SponsoredAdSlotProps> = ({
  placementKey,
  city,
  category,
  query,
  cafeId,
  excludeCafeIds,
  limit,
  className,
  title,
  compact = false,
}) => {
  const [ads, setAds] = useState<SponsoredAdItem[]>([]);

  useEffect(() => {
    let active = true;
    advertisingApiService
      .serveAds({
        placementKey,
        city,
        category,
        query,
        cafeId,
        excludeCafeIds,
        limit,
      })
      .then((res) => {
        if (active) setAds(res.ads || []);
      })
      .catch(() => {
        if (active) setAds([]);
      });
    return () => {
      active = false;
    };
  }, [placementKey, city, category, query, cafeId, limit, excludeCafeIds?.join(',')]);

  if (!ads || ads.length === 0) {
    return null;
  }

  return (
    <aside
      aria-label={title || 'Sponsored Promotions'}
      className={cn(
        'rounded-2xl border border-brand-border/80 bg-brand-cream/40 p-4 sm:p-5 space-y-3',
        className
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-brand-charcoal text-brand-cream text-[10px] font-bold uppercase tracking-wider">
            Sponsored
          </span>
          <h2 className="text-sm font-bold text-brand-charcoal">
            {title || 'Promoted Cafes & Specialty Picks'}
          </h2>
        </div>
        <span className="text-[11px] text-brand-muted">Paid partner placement</span>
      </div>

      <div
        className={cn(
          'grid gap-4',
          ads.length === 1 || ads.some((a) => a.format === 'IMAGE_BANNER')
            ? 'grid-cols-1'
            : ads.length === 2
            ? 'grid-cols-1 md:grid-cols-2'
            : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
        )}
      >
        {ads.map((ad) => (
          <SponsoredAdCard key={`${ad.campaignId}-${ad.creativeId}`} ad={ad} compact={compact} />
        ))}
      </div>
    </aside>
  );
};
