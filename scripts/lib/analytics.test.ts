import { describe, expect, it } from 'vitest';
import { INDICATORS } from '../../src/config/indicators.js';
import type { IndicatorSnapshot, ManifestData, SeriesPoint } from '../../src/types/liquidity.js';
import {
  analyzeVixVxn,
  buildIndicatorSnapshot,
  classifyVixVxnQuadrant,
  combineAligned,
  computeDeltas,
  computeEasingPercentile,
  computeMarketScores,
  detectAlerts,
} from './analytics.js';
import { generateWeeklyReport, upsertWeeklyReports } from './weekly-report.js';

describe('Liquidity analytics engine', () => {
  it('aligns weekly and daily series and computes Fed Net Liquidity in billions', () => {
    // WALCL & WTREGEN in Millions, RRPONTSYD in Billions
    const walcl: SeriesPoint[] = [
      ['2026-11-04', 7_000_000], // 7000 B
      ['2026-11-11', 7_100_000], // 7100 B
    ];
    const tga: SeriesPoint[] = [
      ['2026-11-04', 800_000], // 800 B
      ['2026-11-11', 750_000], // 750 B
    ];
    const rrp: SeriesPoint[] = [
      ['2026-11-03', 200],
      ['2026-11-10', 150],
    ];

    const res = combineAligned([walcl, tga, rrp], ([w, t, r]) => w / 1000 - t / 1000 - r, {
      maxStaleDays: 10,
      baseSeriesIndex: 0,
    });

    expect(res).toEqual([
      ['2026-11-04', 6000],
      ['2026-11-11', 6200],
    ]);
  });

  it('computes 3Y easing percentile correctly for both up and down directions', () => {
    const pts: SeriesPoint[] = Array.from({ length: 20 }, (_, i) => [
      `2026-01-${String(i + 1).padStart(2, '0')}`,
      10 + i, // strictly increasing; latest = 29 (highest)
    ]);

    expect(computeEasingPercentile(pts, 'up', 3)).toBe(100);
    expect(computeEasingPercentile(pts, 'down', 3)).toBe(0);
  });

  it('computes 1D, 1W, and 1M deltas accurately', () => {
    const pts: SeriesPoint[] = [
      ['2026-10-01', 100],
      ['2026-10-25', 110],
      ['2026-10-31', 118],
      ['2026-11-01', 120],
    ];
    const deltas = computeDeltas(pts);
    expect(deltas.delta1d).toBe(2);
    expect(deltas.delta1w).toBe(10); // 2026-10-25 is <= 2026-10-25 (latest - 7d)
    expect(deltas.delta1m).toBe(20); // 2026-10-01 is <= 2026-10-02 (latest - 30d)
  });

  it('classifies VIX vs VXN 4 quadrants and analyzes co-movement & divergence', () => {
    expect(classifyVixVxnQuadrant(2.0, 3.0, 1.0).quadrant).toBe('co_rising');
    expect(classifyVixVxnQuadrant(-1.5, -2.0, -0.5).quadrant).toBe('co_falling');
    expect(classifyVixVxnQuadrant(-0.1, 2.2, 2.3).quadrant).toBe('tech_stress_divergence');
    expect(classifyVixVxnQuadrant(1.8, 0.1, -1.7).quadrant).toBe('tech_haven_divergence');

    const vix: SeriesPoint[] = [];
    const vxn: SeriesPoint[] = [];
    for (let i = 0; i < 30; i++) {
      const d = `2026-11-${String(i + 1).padStart(2, '0')}`;
      const baseVix = 16 + (i < 24 ? 0 : 0.05);
      const baseVxn = 20 + (i < 24 ? 0 : (i - 23) * 0.6); // VXN surges last 6 days while VIX flat
      vix.push([d, baseVix]);
      vxn.push([d, baseVxn]);
    }

    const analysis = analyzeVixVxn(vix, vxn);
    expect(analysis).not.toBeNull();
    expect(analysis!.quadrant).toBe('tech_stress_divergence');
    expect(analysis!.spread).toBeGreaterThan(5);
  });

  it('detects structural rule alerts and generates a valid weekly report', () => {
    const seriesMap: Record<string, SeriesPoint[]> = {};
    const snapshots: Record<string, IndicatorSnapshot> = {};

    for (const meta of INDICATORS) {
      const pts: SeriesPoint[] = Array.from({ length: 25 }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        let val = meta.easingDirection === 'up' ? 100 + i : 20 - i * 0.2;
        if (meta.id === 'usd_sofr_iorb') val = i === 24 ? 7.5 : 1.0; // triggers > 5 bps rule
        if (meta.id === 'cn_turnover') val = i === 24 ? 7500 : 12000; // triggers < 8000 rule
        return [`2026-11-${day}`, val];
      });
      seriesMap[meta.id] = pts;
      snapshots[meta.id] = buildIndicatorSnapshot(meta, pts, true);
    }

    const marketScores = computeMarketScores(INDICATORS, seriesMap, snapshots);
    const alerts = detectAlerts(INDICATORS, snapshots);
    expect(alerts.some((a) => a.indicatorId === 'usd_sofr_iorb')).toBe(true);
    expect(alerts.some((a) => a.indicatorId === 'cn_turnover')).toBe(true);

    const vixVxn = analyzeVixVxn(seriesMap['us_vix'], seriesMap['us_vxn']);
    const manifest: ManifestData = {
      generatedAt: '2026-11-25T12:00:00Z',
      dataCutoffDate: '2026-11-25',
      totalIndicators: INDICATORS.length,
      healthyIndicators: INDICATORS.length,
      marketScores,
      indicators: snapshots,
      benchmarks: {
        bench_sp500: { latestValue: 6000, latestDate: '2026-11-25', delta1d: 10, delta1w: 50 },
        bench_ndx: { latestValue: 21000, latestDate: '2026-11-25', delta1d: 40, delta1w: 180 },
        bench_csi300: { latestValue: 4000, latestDate: '2026-11-25', delta1d: -10, delta1w: 25 },
      },
      alerts,
      vixVxn,
    };

    const report = generateWeeklyReport(manifest, seriesMap);
    expect(report.weekId).toMatch(/^\d{4}-W\d{2}$/);
    expect(report.generatedAt).toBe('2026-11-25T20:00+08:00');
    expect(report.marketReviews).toHaveLength(3);
    expect(report.nextWeekOutlook).toHaveLength(3);
    expect(report.watchlist.length).toBeGreaterThanOrEqual(4);

    const archived = upsertWeeklyReports([], report);
    expect(archived).toHaveLength(1);
  });
});
