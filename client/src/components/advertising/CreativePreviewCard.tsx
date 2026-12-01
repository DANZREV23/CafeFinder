import React, { useState } from 'react';
import { ArrowUpRight, Monitor, Smartphone, Coffee, MapPin } from 'lucide-react';
import type { AdCreativeFormat } from '@/types/advertising';
import { cn } from '@/lib/utils';

interface CreativePreviewCardProps {
  format: AdCreativeFormat;
  headline: string;
  subheadline?: string;
  bodyText?: string;
  ctaText: string;
  imageUrl?: string | null;
  mobileImageUrl?: string | null;
  cafeName: string;
  city: string;
}

const PREVIEW_PLACEHOLDER =
  'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=800&auto=format&fit=crop&q=80';

export const CreativePreviewCard: React.FC<CreativePreviewCardProps> = ({
  format,
  headline,
  subheadline,
  bodyText,
  ctaText,
  imageUrl,
  mobileImageUrl,
  cafeName,
  city,
}) => {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const activeImage =
    device === 'mobile'
      ? mobileImageUrl || imageUrl || PREVIEW_PLACEHOLDER
      : imageUrl || PREVIEW_PLACEHOLDER;

  return (
    <div className="rounded-xl border border-brand-border bg-brand-background/70 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-brand-muted">
          Live Ad Preview
        </span>
        <div className="inline-flex rounded-lg border border-brand-border bg-white p-0.5">
          <button
            type="button"
            onClick={() => setDevice('desktop')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer',
              device === 'desktop' ? 'bg-brand-charcoal text-white' : 'text-brand-muted hover:text-brand-charcoal'
            )}
          >
            <Monitor className="w-3.5 h-3.5" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setDevice('mobile')}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer',
              device === 'mobile' ? 'bg-brand-charcoal text-white' : 'text-brand-muted hover:text-brand-charcoal'
            )}
          >
            <Smartphone className="w-3.5 h-3.5" /> Mobile
          </button>
        </div>
      </div>

      <div className={cn('mx-auto transition-all', device === 'mobile' ? 'max-w-[320px]' : 'w-full')}>
        <div className="rounded-xl border border-brand-border bg-white overflow-hidden shadow-xs">
          {format !== 'TEXT_SPONSORED_LISTING' && (
            <div className="relative aspect-[16/9] bg-brand-cream overflow-hidden">
              <img
                src={activeImage}
                alt={headline || 'Creative preview'}
                className="w-full h-full object-cover"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = PREVIEW_PLACEHOLDER;
                }}
              />
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-brand-charcoal/90 text-brand-cream text-[10px] font-bold uppercase tracking-wider">
                Sponsored
              </span>
            </div>
          )}
          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs text-brand-muted">
              <span className="inline-flex items-center gap-1 font-semibold text-brand-coffee">
                <Coffee className="w-3.5 h-3.5" /> {cafeName || 'Your Cafe'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3" /> {city || 'City'}
              </span>
            </div>
            {format === 'TEXT_SPONSORED_LISTING' && (
              <span className="inline-block px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold uppercase tracking-wider">
                Sponsored
              </span>
            )}
            <h4 className="font-serif text-base font-bold text-brand-charcoal">
              {headline || 'Headline appears here'}
            </h4>
            {subheadline && <p className="text-xs font-medium text-brand-charcoal/80">{subheadline}</p>}
            {bodyText && <p className="text-xs text-brand-muted line-clamp-2">{bodyText}</p>}
            <div className="pt-2 border-t border-brand-border/60 flex justify-end">
              <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-coffee">
                {ctaText || 'Explore Cafe'} <ArrowUpRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
