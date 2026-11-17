import * as React from 'react';
import { Wallet, CreditCard, Banknote, CheckCircle2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CafePaymentModeKey, resolveCafePaymentModes } from '@/utils/paymentModes';

const PAYMENT_ICON_MAP: Record<CafePaymentModeKey, React.ComponentType<{ className?: string }>> = {
  ALL_EWALLETS: Wallet,
  ALL_CARDS: CreditCard,
  OVER_THE_COUNTER: Banknote,
};

interface CafePaymentModesProps {
  modes?: string[] | null;
  variant?: 'compact' | 'sidebar' | 'section';
  className?: string;
}

export const CafePaymentModes: React.FC<CafePaymentModesProps> = ({
  modes,
  variant = 'compact',
  className,
}) => {
  const activeModes = resolveCafePaymentModes(modes);

  if (activeModes.length === 0) {
    if (variant === 'compact') return null;
    return (
      <p className={cn('text-xs italic text-brand-muted', className)}>
        Payment modes not specified.
      </p>
    );
  }

  if (variant === 'compact') {
    return (
      <div className={cn('flex flex-wrap items-center gap-1.5', className)} aria-label="Accepted payment modes">
        {activeModes.map((mode) => {
          const Icon = PAYMENT_ICON_MAP[mode.key];
          return (
            <span
              key={mode.key}
              title={mode.description}
              className="inline-flex items-center gap-1 rounded-md border border-brand-border/80 bg-brand-cream/60 px-2 py-0.5 text-[10px] font-semibold text-brand-charcoal"
            >
              <Icon className="h-3 w-3 text-brand-coffee shrink-0" aria-hidden="true" />
              <span>{mode.shortLabel}</span>
            </span>
          );
        })}
      </div>
    );
  }

  if (variant === 'sidebar') {
    return (
      <div className={cn('space-y-3', className)}>
        <h3 className="text-sm font-bold uppercase tracking-widest text-brand-accent-warm">
          Accepted Payments
        </h3>
        <div className="flex flex-wrap gap-2">
          {activeModes.map((mode) => {
            const Icon = PAYMENT_ICON_MAP[mode.key];
            return (
              <div
                key={mode.key}
                title={mode.description}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Icon className="h-3.5 w-3.5 text-brand-accent-warm shrink-0" aria-hidden="true" />
                <span>{mode.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className={cn('grid grid-cols-1 sm:grid-cols-3 gap-4', className)}>
      {activeModes.map((mode) => {
        const Icon = PAYMENT_ICON_MAP[mode.key];
        return (
          <div
            key={mode.key}
            className="flex items-start gap-3.5 p-5 rounded-3xl border border-brand-border bg-white hover:border-brand-coffee/30 transition-all group"
          >
            <div
              className="w-10 h-10 bg-brand-background rounded-2xl flex items-center justify-center text-brand-coffee group-hover:bg-brand-coffee group-hover:text-white transition-colors shrink-0"
              aria-hidden="true"
            >
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-sm text-brand-charcoal">{mode.label}</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-xs text-brand-muted mt-1 leading-relaxed">
                {mode.description}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
