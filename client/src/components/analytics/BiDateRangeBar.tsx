import React from 'react';
import { Calendar, Clock, GitCompare, Layers, RefreshCw } from 'lucide-react';
import type {
  BiCompareMode,
  BiDatePreset,
  BiGranularity,
  BiQueryParams,
} from '@/types/biAnalytics';

const PRESET_OPTIONS: Array<{ value: BiDatePreset; label: string }> = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last_7_days', label: 'Last 7 Days' },
  { value: 'last_30_days', label: 'Last 30 Days' },
  { value: 'last_90_days', label: 'Last 90 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'previous_month', label: 'Previous Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'previous_year', label: 'Previous Year' },
  { value: 'custom', label: 'Custom Range' },
];

const COMPARE_OPTIONS: Array<{ value: BiCompareMode; label: string }> = [
  { value: 'previous_period', label: 'Previous Period' },
  { value: 'previous_month', label: 'Previous Month' },
  { value: 'previous_year', label: 'Previous Year' },
  { value: 'none', label: 'No Comparison' },
];

const GRANULARITY_OPTIONS: Array<{ value: BiGranularity; label: string }> = [
  { value: 'day', label: 'Daily' },
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
  { value: 'year', label: 'Yearly' },
];

interface BiDateRangeBarProps {
  query: BiQueryParams;
  onChange: (next: BiQueryParams) => void;
  resolvedTimezone?: string;
  localStartDate?: string;
  localEndDate?: string;
  comparisonWindow?: { localStartDate: string; localEndDate: string } | null;
  loading?: boolean;
  onRefresh?: () => void;
  darkSurface?: boolean;
}

export const BiDateRangeBar: React.FC<BiDateRangeBarProps> = ({
  query,
  onChange,
  resolvedTimezone,
  localStartDate,
  localEndDate,
  comparisonWindow,
  loading,
  onRefresh,
  darkSurface = false,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);
  const thirtyDaysAgoIso = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);

  const handlePresetChange = (preset: BiDatePreset) => {
    if (preset === 'custom') {
      onChange({
        ...query,
        preset,
        from: query.from || localStartDate || thirtyDaysAgoIso,
        to: query.to || localEndDate || todayIso,
      });
    } else {
      onChange({
        ...query,
        preset,
        from: undefined,
        to: undefined,
      });
    }
  };

  const controlClass = darkSurface
    ? 'bg-stone-900 border border-stone-700 text-stone-100 rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-orange-500/40'
    : 'bg-white border border-brand-border text-brand-charcoal rounded-lg px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-coffee/30';

  const labelClass = darkSurface
    ? 'text-[11px] font-medium text-stone-400 flex items-center gap-1.5'
    : 'text-[11px] font-medium text-brand-muted flex items-center gap-1.5';

  return (
    <div
      className={
        darkSurface
          ? 'bg-[#1a1715] border border-white/[0.08] rounded-2xl p-4 space-y-3'
          : 'bg-white border border-brand-border rounded-2xl p-4 space-y-3'
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1 min-w-[160px]">
          <label className={labelClass}>
            <Calendar className="w-3.5 h-3.5" />
            Date Window
          </label>
          <select
            value={query.preset}
            onChange={(e) => handlePresetChange(e.target.value as BiDatePreset)}
            className={controlClass}
            aria-label="Date preset"
          >
            {PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {query.preset === 'custom' && (
          <>
            <div className="flex flex-col gap-1">
              <label className={labelClass}>From</label>
              <input
                type="date"
                value={query.from || ''}
                max={query.to || todayIso}
                onChange={(e) => onChange({ ...query, from: e.target.value })}
                className={controlClass}
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className={labelClass}>To</label>
              <input
                type="date"
                value={query.to || ''}
                min={query.from || undefined}
                max={todayIso}
                onChange={(e) => onChange({ ...query, to: e.target.value })}
                className={controlClass}
              />
            </div>
          </>
        )}

        <div className="flex flex-col gap-1 min-w-[155px]">
          <label className={labelClass}>
            <GitCompare className="w-3.5 h-3.5" />
            Compare To
          </label>
          <select
            value={query.compareMode}
            onChange={(e) =>
              onChange({ ...query, compareMode: e.target.value as BiCompareMode })
            }
            className={controlClass}
            aria-label="Compare mode"
          >
            {COMPARE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col gap-1 min-w-[125px]">
          <label className={labelClass}>
            <Layers className="w-3.5 h-3.5" />
            Granularity
          </label>
          <select
            value={query.granularity || 'day'}
            onChange={(e) =>
              onChange({ ...query, granularity: e.target.value as BiGranularity })
            }
            className={controlClass}
            aria-label="Granularity"
          >
            {GRANULARITY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className={
              darkSurface
                ? 'ml-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-stone-800 hover:bg-stone-700 text-stone-100 border border-stone-700 transition-colors disabled:opacity-50 cursor-pointer'
                : 'ml-auto inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-brand-charcoal border border-brand-border transition-colors disabled:opacity-50 cursor-pointer'
            }
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing' : 'Refresh'}
          </button>
        )}
      </div>

      <div
        className={
          darkSurface
            ? 'flex flex-wrap items-center gap-4 pt-2 border-t border-white/[0.06] text-[11px] text-stone-400 tabular-nums'
            : 'flex flex-wrap items-center gap-4 pt-2 border-t border-brand-border/60 text-[11px] text-brand-muted tabular-nums'
        }
      >
        {localStartDate && localEndDate && (
          <span>
            Window: <strong className={darkSurface ? 'text-stone-200' : 'text-brand-charcoal'}>{localStartDate}</strong> to{' '}
            <strong className={darkSurface ? 'text-stone-200' : 'text-brand-charcoal'}>{localEndDate}</strong>
          </span>
        )}
        {resolvedTimezone && (
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3" />
            TZ: <strong className={darkSurface ? 'text-stone-200' : 'text-brand-charcoal'}>{resolvedTimezone}</strong>
          </span>
        )}
        {comparisonWindow && (
          <span>
            Baseline: <strong className={darkSurface ? 'text-stone-200' : 'text-brand-charcoal'}>{comparisonWindow.localStartDate}</strong> to{' '}
            <strong className={darkSurface ? 'text-stone-200' : 'text-brand-charcoal'}>{comparisonWindow.localEndDate}</strong>
          </span>
        )}
      </div>
    </div>
  );
};
