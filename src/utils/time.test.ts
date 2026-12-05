import { describe, expect, it } from 'vitest';
import { formatUtc8IsoMinute, formatUtc8Minute, formatUtc8ShortMinute } from './time.js';

describe('UTC+8 minute-precision time utilities', () => {
  it('converts UTC Z timestamps to minute-precision +08:00 strings', () => {
    expect(formatUtc8IsoMinute('2026-12-05T15:12:27.779Z')).toBe('2026-12-05T23:12+08:00');
    // Cross-day UTC -> UTC+8 rollover
    expect(formatUtc8IsoMinute('2026-12-05T18:30:45Z')).toBe('2026-12-06T02:30+08:00');
  });

  it('converts non-UTC offsets, keeps +08:00 idempotent, and treats naive datetimes as UTC+8', () => {
    expect(formatUtc8IsoMinute('2026-12-05T04:00:59-06:00')).toBe('2026-12-05T18:00+08:00');
    expect(formatUtc8IsoMinute('2026-12-05T18:15+08:00')).toBe('2026-12-05T18:15+08:00');
    expect(formatUtc8IsoMinute('2026-12-05 18:15:30')).toBe('2026-12-05T18:15+08:00');
    expect(formatUtc8IsoMinute('not-a-date')).toBe('not-a-date');
  });

  it('formats full and short display strings in UTC+8 at minute precision', () => {
    expect(formatUtc8Minute('2026-12-05T15:12:27.779Z')).toBe('2026-12-05 23:12 (UTC+8)');
    expect(formatUtc8ShortMinute('2026-12-05T15:12:27.779Z')).toBe('12-05 23:12 (UTC+8)');
    expect(formatUtc8Minute('')).toBe('--');
    expect(formatUtc8ShortMinute('invalid-ts')).toBe('invalid-ts');
  });
});
