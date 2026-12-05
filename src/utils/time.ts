const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;

const NAIVE_DATETIME_RE =
  /^(\d{4})[-/](\d{2})[-/](\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function parseTimestamp(input: Date | string): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  const trimmed = input.trim();
  if (!trimmed) return null;

  const naiveMatch = NAIVE_DATETIME_RE.exec(trimmed);
  if (naiveMatch) {
    const [, y, m, d, hh = '00', mm = '00', ss = '00'] = naiveMatch;
    const utc8Iso = `${y}-${m}-${d}T${hh}:${mm}:${ss}+08:00`;
    const parsed = new Date(utc8Iso);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getUtc8Parts(d: Date): {
  year: number;
  month: string;
  day: string;
  hour: string;
  minute: string;
} {
  const shifted = new Date(d.getTime() + UTC8_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: pad2(shifted.getUTCMonth() + 1),
    day: pad2(shifted.getUTCDate()),
    hour: pad2(shifted.getUTCHours()),
    minute: pad2(shifted.getUTCMinutes()),
  };
}

/**
 * Format a timestamp as minute-precision UTC+8 ISO string: `YYYY-MM-DDTHH:mm+08:00`.
 */
export function formatUtc8IsoMinute(input: Date | string = new Date()): string {
  const parsed = parseTimestamp(input);
  if (!parsed) {
    return typeof input === 'string' ? input : '';
  }
  const p = getUtc8Parts(parsed);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}+08:00`;
}

/**
 * Format a timestamp for UI display in UTC+8 at minute precision: `YYYY-MM-DD HH:mm (UTC+8)`.
 */
export function formatUtc8Minute(input: Date | string): string {
  const parsed = parseTimestamp(input);
  if (!parsed) {
    return typeof input === 'string' && input.trim() ? input : '--';
  }
  const p = getUtc8Parts(parsed);
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute} (UTC+8)`;
}

/**
 * Format a compact timestamp for narrow badges in UTC+8 at minute precision: `MM-DD HH:mm (UTC+8)`.
 */
export function formatUtc8ShortMinute(input: Date | string): string {
  const parsed = parseTimestamp(input);
  if (!parsed) {
    return typeof input === 'string' && input.trim() ? input : '--';
  }
  const p = getUtc8Parts(parsed);
  return `${p.month}-${p.day} ${p.hour}:${p.minute} (UTC+8)`;
}
