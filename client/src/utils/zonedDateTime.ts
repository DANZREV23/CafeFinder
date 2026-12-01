/**
 * Timezone-aware datetime-local conversion utilities.
 * Ensures wall-clock strings from <input type="datetime-local"> ("YYYY-MM-DDTHH:mm")
 * are interpreted and formatted in the selected IANA campaign/cafe timezone
 * (e.g., "Asia/Manila") rather than the user's browser OS timezone.
 */

function extractZonedParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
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

/**
 * Formats an ISO string or Date into "YYYY-MM-DDTHH:mm" in the specified IANA timezone.
 */
export function formatInstantForZonedInput(
  isoOrDate?: string | Date | null,
  timeZone = 'Asia/Manila'
): string {
  if (!isoOrDate) return '';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';

  const pad = (n: number) => String(n).padStart(2, '0');
  try {
    const parts = extractZonedParts(d, timeZone);
    return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
  } catch {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

/**
 * Converts a "YYYY-MM-DDTHH:mm" wall-clock value from <input type="datetime-local">
 * in the specified IANA timezone to a true UTC ISO-8601 timestamp string.
 */
export function zonedInputToIso(
  localDateTimeStr: string,
  timeZone = 'Asia/Manila'
): string {
  const trimmed = String(localDateTimeStr || '').trim();
  if (!trimmed) return '';

  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? '' : fallback.toISOString();
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] || '0');

  try {
    const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
    // Iterative offset convergence handles DST and arbitrary IANA zones cleanly
    let guessMs = targetUtcMs;
    for (let i = 0; i < 3; i++) {
      const actual = extractZonedParts(new Date(guessMs), timeZone);
      const actualUtcMs = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        actual.second,
        0
      );
      const diffMs = targetUtcMs - actualUtcMs;
      if (diffMs === 0) break;
      guessMs += diffMs;
    }
    return new Date(guessMs).toISOString();
  } catch {
    const fallback = new Date(trimmed);
    return Number.isNaN(fallback.getTime()) ? '' : fallback.toISOString();
  }
}

/**
 * Formats an ISO timestamp in a target IANA timezone for human-readable schedules.
 */
export function formatZonedDateTime(
  isoOrDate?: string | Date | null,
  timeZone = 'Asia/Manila'
): string {
  if (!isoOrDate) return '—';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat('en-PH', {
      timeZone,
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toLocaleString('en-PH');
  }
}
