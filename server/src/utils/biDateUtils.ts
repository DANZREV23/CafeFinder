import { AppError } from './AppError.js';

export const DEFAULT_PLATFORM_TIMEZONE = process.env.PLATFORM_TIMEZONE || 'Asia/Manila';

export type BiDatePreset =
  | 'today'
  | 'yesterday'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'this_month'
  | 'previous_month'
  | 'this_year'
  | 'previous_year'
  | 'custom';

export type BiCompareMode = 'none' | 'previous_period' | 'previous_month' | 'previous_year';
export type BiTimeGranularity = 'day' | 'week' | 'month' | 'year';

export interface BiResolvedDateWindow {
  preset: BiDatePreset;
  timezone: string;
  start: Date;
  end: Date;
  localStartDate: string;
  localEndDate: string;
  dayCount: number;
  granularity: BiTimeGranularity;
  compareMode: BiCompareMode;
  comparison?: {
    start: Date;
    end: Date;
    localStartDate: string;
    localEndDate: string;
    dayCount: number;
  };
}

export function validateTimezone(tz?: string | null): string {
  const candidate = (tz || DEFAULT_PLATFORM_TIMEZONE).trim();
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    throw new AppError(`Invalid IANA timezone: ${candidate}`, 400, 'INVALID_TIMEZONE');
  }
}

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const dtfPartsCache = new Map<string, Intl.DateTimeFormat>();
function getPartsFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = dtfPartsCache.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    dtfPartsCache.set(timezone, fmt);
  }
  return fmt;
}

export function getLocalDateParts(date: Date, timezone: string): LocalDateParts {
  const parts = getPartsFormatter(timezone).formatToParts(date);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') {
      map[p.type] = Number(p.value);
    }
  }
  return {
    year: map.year,
    month: map.month,
    day: map.day,
    hour: map.hour === 24 ? 0 : map.hour,
    minute: map.minute,
    second: map.second,
  };
}

export function formatLocalYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseYmdStrict(ymd: string): { year: number; month: number; day: number } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) {
    throw new AppError(`Invalid date format "${ymd}". Expected YYYY-MM-DD.`, 400, 'INVALID_DATE');
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    throw new AppError(`Invalid calendar date "${ymd}".`, 400, 'INVALID_DATE');
  }
  return { year, month, day };
}

/**
 * Converts a local calendar date & time in a specific IANA timezone to an exact UTC Date.
 * Uses iterative offset convergence so DST transitions are handled accurately.
 */
export function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timezone: string
): Date {
  let guessMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  for (let i = 0; i < 3; i++) {
    const parts = getLocalDateParts(new Date(guessMs), timezone);
    const renderedUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second,
      ms
    );
    const targetUtc = Date.UTC(year, month - 1, day, hour, minute, second, ms);
    const diff = targetUtc - renderedUtc;
    if (diff === 0) break;
    guessMs += diff;
  }
  return new Date(guessMs);
}

export function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number
): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function calendarDayDiffInclusive(
  start: { year: number; month: number; day: number },
  end: { year: number; month: number; day: number }
): number {
  const sMs = Date.UTC(start.year, start.month - 1, start.day);
  const eMs = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((eMs - sMs) / 86400000) + 1;
}

export function resolveBiDateWindow(options: {
  preset?: string;
  from?: string;
  to?: string;
  timezone?: string;
  compareMode?: string;
  granularity?: string;
  now?: Date;
}): BiResolvedDateWindow {
  const timezone = validateTimezone(options.timezone);
  const now = options.now || new Date();
  const todayLocal = getLocalDateParts(now, timezone);

  const validPresets: BiDatePreset[] = [
    'today',
    'yesterday',
    'last_7_days',
    'last_30_days',
    'last_90_days',
    'this_month',
    'previous_month',
    'this_year',
    'previous_year',
    'custom',
  ];

  let preset: BiDatePreset = (options.preset as BiDatePreset) || 'last_30_days';
  if (options.from || options.to) {
    preset = options.preset && validPresets.includes(options.preset as BiDatePreset)
      ? (options.preset as BiDatePreset)
      : 'custom';
  }
  if (!validPresets.includes(preset)) {
    throw new AppError(`Unsupported date preset: ${options.preset}`, 400, 'INVALID_PRESET');
  }

  let startCal: { year: number; month: number; day: number };
  let endCal: { year: number; month: number; day: number };

  switch (preset) {
    case 'today':
      startCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      endCal = { ...startCal };
      break;
    case 'yesterday':
      startCal = addCalendarDays(todayLocal.year, todayLocal.month, todayLocal.day, -1);
      endCal = { ...startCal };
      break;
    case 'last_7_days':
      endCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      startCal = addCalendarDays(endCal.year, endCal.month, endCal.day, -6);
      break;
    case 'last_30_days':
      endCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      startCal = addCalendarDays(endCal.year, endCal.month, endCal.day, -29);
      break;
    case 'last_90_days':
      endCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      startCal = addCalendarDays(endCal.year, endCal.month, endCal.day, -89);
      break;
    case 'this_month':
      startCal = { year: todayLocal.year, month: todayLocal.month, day: 1 };
      endCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      break;
    case 'previous_month': {
      const prevMonth = todayLocal.month === 1 ? 12 : todayLocal.month - 1;
      const prevYear = todayLocal.month === 1 ? todayLocal.year - 1 : todayLocal.year;
      startCal = { year: prevYear, month: prevMonth, day: 1 };
      endCal = { year: prevYear, month: prevMonth, day: daysInMonth(prevYear, prevMonth) };
      break;
    }
    case 'this_year':
      startCal = { year: todayLocal.year, month: 1, day: 1 };
      endCal = { year: todayLocal.year, month: todayLocal.month, day: todayLocal.day };
      break;
    case 'previous_year':
      startCal = { year: todayLocal.year - 1, month: 1, day: 1 };
      endCal = { year: todayLocal.year - 1, month: 12, day: 31 };
      break;
    case 'custom':
    default: {
      if (!options.from || !options.to) {
        throw new AppError(
          'Custom date range requires both "from" and "to" (YYYY-MM-DD)',
          400,
          'MISSING_DATE_RANGE'
        );
      }
      startCal = parseYmdStrict(options.from);
      endCal = parseYmdStrict(options.to);
      break;
    }
  }

  const dayCount = calendarDayDiffInclusive(startCal, endCal);
  if (dayCount < 1) {
    throw new AppError('"from" date cannot be after "to" date.', 400, 'INVALID_DATE_RANGE');
  }
  if (dayCount > 366) {
    throw new AppError('Date range cannot exceed 366 days.', 400, 'DATE_RANGE_TOO_LARGE');
  }

  const start = zonedWallTimeToUtc(startCal.year, startCal.month, startCal.day, 0, 0, 0, 0, timezone);
  const end = zonedWallTimeToUtc(endCal.year, endCal.month, endCal.day, 23, 59, 59, 999, timezone);

  const validGranularities: BiTimeGranularity[] = ['day', 'week', 'month', 'year'];
  let granularity: BiTimeGranularity =
    options.granularity && validGranularities.includes(options.granularity as BiTimeGranularity)
      ? (options.granularity as BiTimeGranularity)
      : dayCount > 120
      ? 'month'
      : dayCount > 45
      ? 'week'
      : 'day';

  const validCompareModes: BiCompareMode[] = [
    'none',
    'previous_period',
    'previous_month',
    'previous_year',
  ];
  const compareMode: BiCompareMode =
    options.compareMode && validCompareModes.includes(options.compareMode as BiCompareMode)
      ? (options.compareMode as BiCompareMode)
      : 'previous_period';

  let comparison: BiResolvedDateWindow['comparison'];
  if (compareMode !== 'none') {
    let compStartCal: { year: number; month: number; day: number };
    let compEndCal: { year: number; month: number; day: number };

    if (compareMode === 'previous_month') {
      const prevStartMonth = startCal.month === 1 ? 12 : startCal.month - 1;
      const prevStartYear = startCal.month === 1 ? startCal.year - 1 : startCal.year;
      const clampedStartDay = Math.min(startCal.day, daysInMonth(prevStartYear, prevStartMonth));
      compStartCal = { year: prevStartYear, month: prevStartMonth, day: clampedStartDay };

      const prevEndMonth = endCal.month === 1 ? 12 : endCal.month - 1;
      const prevEndYear = endCal.month === 1 ? endCal.year - 1 : endCal.year;
      const clampedEndDay = Math.min(endCal.day, daysInMonth(prevEndYear, prevEndMonth));
      compEndCal = { year: prevEndYear, month: prevEndMonth, day: clampedEndDay };
    } else if (compareMode === 'previous_year') {
      compStartCal = {
        year: startCal.year - 1,
        month: startCal.month,
        day: Math.min(startCal.day, daysInMonth(startCal.year - 1, startCal.month)),
      };
      compEndCal = {
        year: endCal.year - 1,
        month: endCal.month,
        day: Math.min(endCal.day, daysInMonth(endCal.year - 1, endCal.month)),
      };
    } else {
      compEndCal = addCalendarDays(startCal.year, startCal.month, startCal.day, -1);
      compStartCal = addCalendarDays(compEndCal.year, compEndCal.month, compEndCal.day, -(dayCount - 1));
    }

    comparison = {
      start: zonedWallTimeToUtc(compStartCal.year, compStartCal.month, compStartCal.day, 0, 0, 0, 0, timezone),
      end: zonedWallTimeToUtc(compEndCal.year, compEndCal.month, compEndCal.day, 23, 59, 59, 999, timezone),
      localStartDate: formatLocalYmd(compStartCal.year, compStartCal.month, compStartCal.day),
      localEndDate: formatLocalYmd(compEndCal.year, compEndCal.month, compEndCal.day),
      dayCount: calendarDayDiffInclusive(compStartCal, compEndCal),
    };
  }

  return {
    preset,
    timezone,
    start,
    end,
    localStartDate: formatLocalYmd(startCal.year, startCal.month, startCal.day),
    localEndDate: formatLocalYmd(endCal.year, endCal.month, endCal.day),
    dayCount,
    granularity,
    compareMode,
    comparison,
  };
}

export function getBucketKeyForDate(
  date: Date,
  granularity: BiTimeGranularity,
  timezone: string
): string {
  const parts = getLocalDateParts(date, timezone);
  if (granularity === 'year') {
    return String(parts.year).padStart(4, '0');
  }
  if (granularity === 'month') {
    return `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}`;
  }
  if (granularity === 'week') {
    // Anchor to Monday of the local week
    const utcDay = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
    const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
    const mon = addCalendarDays(parts.year, parts.month, parts.day, diffToMonday);
    return formatLocalYmd(mon.year, mon.month, mon.day);
  }
  return formatLocalYmd(parts.year, parts.month, parts.day);
}

export function generateBucketKeys(
  localStartDate: string,
  localEndDate: string,
  granularity: BiTimeGranularity
): string[] {
  const start = parseYmdStrict(localStartDate);
  const end = parseYmdStrict(localEndDate);
  const keys: string[] = [];
  const seen = new Set<string>();

  let curr = { ...start };
  const endMs = Date.UTC(end.year, end.month - 1, end.day);

  while (Date.UTC(curr.year, curr.month - 1, curr.day) <= endMs) {
    let key: string;
    if (granularity === 'year') {
      key = String(curr.year).padStart(4, '0');
    } else if (granularity === 'month') {
      key = `${String(curr.year).padStart(4, '0')}-${String(curr.month).padStart(2, '0')}`;
    } else if (granularity === 'week') {
      const utcDay = new Date(Date.UTC(curr.year, curr.month - 1, curr.day)).getUTCDay();
      const diffToMonday = utcDay === 0 ? -6 : 1 - utcDay;
      const mon = addCalendarDays(curr.year, curr.month, curr.day, diffToMonday);
      key = formatLocalYmd(mon.year, mon.month, mon.day);
    } else {
      key = formatLocalYmd(curr.year, curr.month, curr.day);
    }

    if (!seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
    curr = addCalendarDays(curr.year, curr.month, curr.day, 1);
  }

  return keys;
}

export interface BiComparisonDelta {
  current: number;
  previous: number;
  delta: number;
  percentChange: number | null;
  direction: 'UP' | 'DOWN' | 'FLAT';
}

export function computeMetricDelta(current: number, previous: number): BiComparisonDelta {
  const delta = Number((current - previous).toFixed(2));
  let percentChange: number | null = null;
  if (previous === 0) {
    percentChange = current === 0 ? 0 : null;
  } else {
    percentChange = Number((((current - previous) / Math.abs(previous)) * 100).toFixed(2));
  }
  const direction = delta > 0 ? 'UP' : delta < 0 ? 'DOWN' : 'FLAT';
  return { current, previous, delta, percentChange, direction };
}
