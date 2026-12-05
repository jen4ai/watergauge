import type { SeriesPoint } from '../types/liquidity';

export type TimeRangeKey = '1M' | '3M' | '1Y' | '3Y' | '5Y' | 'MAX';

export const TIME_RANGE_OPTIONS: TimeRangeKey[] = ['1M', '3M', '1Y', '3Y', '5Y', 'MAX'];

export function filterPointsByRange(points: SeriesPoint[], range: TimeRangeKey): SeriesPoint[] {
  if (points.length === 0 || range === 'MAX') return points;
  const latest = points[points.length - 1][0];
  const d = new Date(`${latest}T00:00:00Z`);
  const daysMap: Record<Exclude<TimeRangeKey, 'MAX'>, number> = {
    '1M': 31,
    '3M': 92,
    '1Y': 366,
    '3Y': 365 * 3 + 1,
    '5Y': 365 * 5 + 2,
  };
  d.setUTCDate(d.getUTCDate() - daysMap[range]);
  const cutoff = d.toISOString().slice(0, 10);
  const filtered = points.filter((p) => p[0] >= cutoff);
  return filtered.length >= 2 ? filtered : points;
}
