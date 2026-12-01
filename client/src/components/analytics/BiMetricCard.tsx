import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { MetricDelta } from '@/types/biAnalytics';

interface BiMetricCardProps {
  label: string;
  value: string | number;
  delta?: MetricDelta | null;
  sublabel?: string;
  loading?: boolean;
  darkSurface?: boolean;
  invertDeltaColor?: boolean;
}

export const BiMetricCard: React.FC<BiMetricCardProps> = ({
  label,
  value,
  delta,
  sublabel,
  loading = false,
  darkSurface = false,
  invertDeltaColor = false,
}) => {
  const renderDelta = () => {
    if (!delta) return null;
    const isUp = delta.direction === 'UP';
    const isDown = delta.direction === 'DOWN';

    let colorClass = darkSurface ? 'text-stone-400' : 'text-brand-muted';
    if (isUp) {
      colorClass = invertDeltaColor ? 'text-rose-600' : 'text-emerald-600';
    } else if (isDown) {
      colorClass = invertDeltaColor ? 'text-emerald-600' : 'text-rose-600';
    }

    const Icon = isUp ? ArrowUpRight : isDown ? ArrowDownRight : Minus;
    const hasPct = typeof delta.percentChange === 'number' && Number.isFinite(delta.percentChange);
    const deltaVal = typeof delta.delta === 'number' && Number.isFinite(delta.delta) ? delta.delta : 0;
    const pctText = hasPct
      ? `${delta.percentChange! > 0 ? '+' : ''}${delta.percentChange!.toFixed(1)}%`
      : `${deltaVal > 0 ? '+' : ''}${deltaVal.toLocaleString()}`;
    const prevVal = typeof delta.previous === 'number' && Number.isFinite(delta.previous) ? delta.previous : 0;

    return (
      <div className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${colorClass}`}>
        <Icon className="w-3.5 h-3.5" />
        <span>{pctText}</span>
        <span className={darkSurface ? 'text-stone-500 font-normal' : 'text-brand-muted font-normal'}>
          vs {prevVal.toLocaleString()}
        </span>
      </div>
    );
  };

  return (
    <div
      className={
        darkSurface
          ? 'bg-[#1a1715] border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-3'
          : 'bg-white border border-brand-border rounded-2xl p-5 flex flex-col justify-between gap-3'
      }
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={
            darkSurface
              ? 'text-xs font-semibold uppercase tracking-wider text-stone-400'
              : 'text-xs font-semibold uppercase tracking-wider text-brand-muted'
          }
        >
          {label}
        </span>
      </div>

      {loading ? (
        <div
          className={
            darkSurface
              ? 'h-8 w-28 rounded bg-stone-800 animate-pulse'
              : 'h-8 w-28 rounded bg-stone-200 animate-pulse'
          }
        />
      ) : (
        <div
          className={
            darkSurface
              ? 'text-2xl font-bold text-white tabular-nums tracking-tight'
              : 'text-2xl font-bold text-brand-charcoal tabular-nums tracking-tight'
          }
        >
          {value}
        </div>
      )}

      <div className="flex flex-col gap-1 min-h-[18px]">
        {!loading && renderDelta()}
        {sublabel && (
          <p className={darkSurface ? 'text-xs text-stone-400' : 'text-xs text-brand-muted'}>
            {sublabel}
          </p>
        )}
      </div>
    </div>
  );
};
