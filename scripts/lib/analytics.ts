import type {
  DivergenceZone,
  EasingDirection,
  IndicatorMeta,
  IndicatorSnapshot,
  LiquidityAlert,
  LiquidityStatus,
  MarketId,
  MarketScore,
  SeriesPoint,
  VixVxnAnalysis,
  VixVxnQuadrant,
} from '../../src/types/liquidity.js';
import type { RawSeriesPoint } from '../sources/fred.js';
import { MARKET_META } from '../../src/config/indicators.js';

export function toPoints(raw: RawSeriesPoint[]): SeriesPoint[] {
  const map = new Map<string, number>();
  for (const p of raw) {
    if (!p.date || !Number.isFinite(p.value)) continue;
    map.set(p.date, p.value);
  }
  return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Align multiple series onto a target date grid using bounded forward-fill.
 * Useful when combining weekly (WALCL/WTREGEN) with daily (RRPONTSYD) or cross-market series.
 */
export function alignSeries(
  seriesList: SeriesPoint[][],
  options: { maxStaleDays?: number; baseSeriesIndex?: number } = {}
): { dates: string[]; aligned: number[][] } {
  const maxStaleDays = options.maxStaleDays ?? 10;
  const baseIdx = options.baseSeriesIndex ?? 0;
  if (seriesList.length === 0 || seriesList[baseIdx].length === 0) {
    return { dates: [], aligned: [] };
  }

  const baseDates = seriesList[baseIdx].map((p) => p[0]);
  const pointers = seriesList.map(() => 0);
  const dates: string[] = [];
  const aligned: number[][] = [];

  for (const targetDate of baseDates) {
    const row: number[] = [];
    let valid = true;

    for (let sIdx = 0; sIdx < seriesList.length; sIdx++) {
      const series = seriesList[sIdx];
      let ptr = pointers[sIdx];
      while (ptr + 1 < series.length && series[ptr + 1][0] <= targetDate) {
        ptr++;
      }
      pointers[sIdx] = ptr;

      if (ptr >= series.length || series[ptr][0] > targetDate) {
        valid = false;
        break;
      }

      const obsDate = series[ptr][0];
      if (addDays(obsDate, maxStaleDays) < targetDate) {
        valid = false;
        break;
      }
      row.push(series[ptr][1]);
    }

    if (valid) {
      dates.push(targetDate);
      aligned.push(row);
    }
  }

  return { dates, aligned };
}

export function combineAligned(
  seriesList: SeriesPoint[][],
  fn: (values: number[]) => number,
  options: { maxStaleDays?: number; baseSeriesIndex?: number } = {}
): SeriesPoint[] {
  const { dates, aligned } = alignSeries(seriesList, options);
  const out: SeriesPoint[] = [];
  for (let i = 0; i < dates.length; i++) {
    const val = fn(aligned[i]);
    if (Number.isFinite(val)) {
      out.push([dates[i], val]);
    }
  }
  return out;
}

export function computeSMA(points: SeriesPoint[], window: number): SeriesPoint[] {
  if (points.length < window) return [];
  const out: SeriesPoint[] = [];
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    sum += points[i][1];
    if (i >= window) {
      sum -= points[i - window][1];
    }
    if (i >= window - 1) {
      out.push([points[i][0], sum / window]);
    }
  }
  return out;
}

/**
 * Compute 0-100 easing percentile over a rolling N-year window.
 * 100 = easiest liquidity in the window, 0 = tightest liquidity in the window.
 */
export function computeEasingPercentile(
  points: SeriesPoint[],
  direction: EasingDirection,
  windowYears = 3,
  asOfDate?: string
): number {
  if (points.length === 0) return 50;
  const endDate = asOfDate ?? points[points.length - 1][0];
  const cutoffDate = addDays(endDate, -Math.round(windowYears * 365));

  const windowed = points.filter((p) => p[0] >= cutoffDate && p[0] <= endDate);
  const sample = windowed.length >= 12 ? windowed : points.filter((p) => p[0] <= endDate);
  if (sample.length <= 1) return 50;

  const latest = sample[sample.length - 1][1];
  let countLess = 0;
  let countEqual = 0;
  for (const [, val] of sample) {
    if (val < latest) countLess++;
    else if (val === latest) countEqual++;
  }

  const rawPercentile = ((countLess + 0.5 * (countEqual - 1)) / (sample.length - 1)) * 100;
  const clamped = Math.max(0, Math.min(100, rawPercentile));
  const easingScore = direction === 'up' ? clamped : 100 - clamped;
  return Number(easingScore.toFixed(1));
}

export function statusFromScore(score: number): LiquidityStatus {
  if (score >= 75) return 'ample';
  if (score >= 60) return 'loose';
  if (score >= 40) return 'neutral';
  if (score >= 20) return 'tight';
  return 'stress';
}

function findValueOnOrBefore(points: SeriesPoint[], targetDate: string): number | null {
  for (let i = points.length - 1; i >= 0; i--) {
    if (points[i][0] <= targetDate) {
      return points[i][1];
    }
  }
  return null;
}

export function computeDeltas(points: SeriesPoint[]): {
  delta1d: number | null;
  delta1w: number | null;
  delta1m: number | null;
} {
  if (points.length < 2) {
    return { delta1d: null, delta1w: null, delta1m: null };
  }
  const latest = points[points.length - 1];
  const prev = points[points.length - 2];
  const val1w = findValueOnOrBefore(points, addDays(latest[0], -7));
  const val1m = findValueOnOrBefore(points, addDays(latest[0], -30));

  return {
    delta1d: latest[1] - prev[1],
    delta1w: val1w !== null ? latest[1] - val1w : null,
    delta1m: val1m !== null ? latest[1] - val1m : null,
  };
}

export function buildIndicatorSnapshot(
  meta: IndicatorMeta,
  points: SeriesPoint[],
  sourceOk: boolean
): IndicatorSnapshot {
  const latest = points[points.length - 1];
  const deltas = computeDeltas(points);
  const easingPercentile3y = computeEasingPercentile(points, meta.easingDirection, 3);
  return {
    id: meta.id,
    marketId: meta.marketId,
    latestValue: Number(latest[1].toFixed(meta.decimals)),
    latestDate: latest[0],
    delta1d: deltas.delta1d !== null ? Number(deltas.delta1d.toFixed(meta.decimals)) : null,
    delta1w: deltas.delta1w !== null ? Number(deltas.delta1w.toFixed(meta.decimals)) : null,
    delta1m: deltas.delta1m !== null ? Number(deltas.delta1m.toFixed(meta.decimals)) : null,
    easingPercentile3y,
    status: statusFromScore(easingPercentile3y),
    sourceOk,
    sparkline: points.slice(-30).map(([d, v]) => [d, Number(v.toFixed(meta.decimals))]),
  };
}

export function computeMarketScores(
  metas: IndicatorMeta[],
  seriesMap: Record<string, SeriesPoint[]>,
  snapshots: Record<string, IndicatorSnapshot>
): MarketScore[] {
  const markets: MarketId[] = ['usd', 'us_equity', 'cn_equity'];

  return markets.map((marketId) => {
    const marketMetas = metas.filter((m) => m.marketId === marketId && snapshots[m.id]);
    let weightedSum = 0;
    let prevWeightedSum = 0;
    let totalWeight = 0;

    const drivers: { id: string; name: string; percentile: number; delta1w: number | null; easingDelta1w: number }[] = [];

    for (const meta of marketMetas) {
      const snap = snapshots[meta.id];
      const pts = seriesMap[meta.id] ?? [];
      const pct = snap.easingPercentile3y;

      const prevCutoff = addDays(snap.latestDate, -7);
      const prevPct =
        pts.some((p) => p[0] <= prevCutoff)
          ? computeEasingPercentile(pts, meta.easingDirection, 3, prevCutoff)
          : pct;

      weightedSum += pct * meta.weight;
      prevWeightedSum += prevPct * meta.weight;
      totalWeight += meta.weight;

      drivers.push({
        id: meta.id,
        name: meta.shortName,
        percentile: pct,
        delta1w: snap.delta1w,
        easingDelta1w: pct - prevPct,
      });
    }

    const score = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(1)) : 50;
    const prevWeekScore = totalWeight > 0 ? Number((prevWeightedSum / totalWeight).toFixed(1)) : 50;
    const delta1w = Number((score - prevWeekScore).toFixed(1));

    const sortedByEasing = [...drivers].sort((a, b) => b.percentile - a.percentile);
    const topEasingDriver = sortedByEasing[0]
      ? {
          id: sortedByEasing[0].id,
          name: sortedByEasing[0].name,
          percentile: sortedByEasing[0].percentile,
          delta1w: sortedByEasing[0].delta1w,
        }
      : null;
    const tightest = sortedByEasing[sortedByEasing.length - 1];
    const topTighteningDriver = tightest
      ? {
          id: tightest.id,
          name: tightest.name,
          percentile: tightest.percentile,
          delta1w: tightest.delta1w,
        }
      : null;

    return {
      marketId,
      marketName: MARKET_META[marketId].name,
      score,
      prevWeekScore,
      delta1w,
      status: statusFromScore(score),
      topEasingDriver,
      topTighteningDriver,
    };
  });
}

export function detectAlerts(
  metas: IndicatorMeta[],
  snapshots: Record<string, IndicatorSnapshot>
): LiquidityAlert[] {
  const alerts: LiquidityAlert[] = [];

  for (const meta of metas) {
    const snap = snapshots[meta.id];
    if (!snap) continue;

    if (meta.alertRule) {
      const triggered =
        meta.alertRule.operator === 'gt'
          ? snap.latestValue > meta.alertRule.threshold
          : snap.latestValue < meta.alertRule.threshold;
      if (triggered) {
        alerts.push({
          id: `rule_${meta.id}`,
          indicatorId: meta.id,
          marketId: meta.marketId,
          indicatorName: meta.shortName,
          severity: 'critical',
          title: `${meta.shortName} 触发结构预警 (${snap.latestValue} ${meta.unit})`,
          detail: meta.alertRule.message,
          latestValue: snap.latestValue,
          unit: meta.unit,
          latestDate: snap.latestDate,
        });
        continue;
      }
    }

    if (snap.easingPercentile3y < 15) {
      alerts.push({
        id: `pct_${meta.id}`,
        indicatorId: meta.id,
        marketId: meta.marketId,
        indicatorName: meta.shortName,
        severity: 'warning',
        title: `${meta.shortName} 处于近3年极度收紧区间 (分位 ${snap.easingPercentile3y}%)`,
        detail: `最新值 ${snap.latestValue} ${meta.unit}，处于近3年流动性最紧的 15% 分位内，需留意边际压力。`,
        latestValue: snap.latestValue,
        unit: meta.unit,
        latestDate: snap.latestDate,
      });
    }
  }

  return alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'critical' ? -1 : 1));
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 5) return null;
  const n = xs.length;
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den === 0) return null;
  return Number((num / den).toFixed(3));
}

export function classifyVixVxnQuadrant(
  vixDelta5d: number,
  vxnDelta5d: number,
  spreadDelta5d: number
): { quadrant: VixVxnQuadrant; label: string; styleImplication: string } {
  const VIX_MOVE_TH = 0.6;
  const VXN_MOVE_TH = 0.8;

  if (vixDelta5d >= VIX_MOVE_TH && vxnDelta5d >= VXN_MOVE_TH) {
    return {
      quadrant: 'co_rising',
      label: '同向上行 · 系统性避险 (Risk-Off)',
      styleImplication: '大盘与科技股同步去杠杆，市场流动性全面收紧，宜降低净敞口并警惕波动率目标基金被动抛压。',
    };
  }
  if (vixDelta5d <= -VIX_MOVE_TH && vxnDelta5d <= -VXN_MOVE_TH) {
    return {
      quadrant: 'co_falling',
      label: '同向下行 · 风险偏好共振回暖 (Risk-On)',
      styleImplication: '隐含波动率同步压制，做市商深度恢复，利于资金向标普与纳指全面回流。',
    };
  }
  if ((vxnDelta5d - vixDelta5d >= 1.0 && vxnDelta5d > 0.3) || (vxnDelta5d > 0.8 && vixDelta5d <= 0.2)) {
    return {
      quadrant: 'tech_stress_divergence',
      label: '背离A · 科技成长局部承压',
      styleImplication: 'VXN 走强而 VIX 相对稳定，通常对应长端利率抬升或科技拥挤交易回调，资金偏向“高切低”轮动至传统/防御板块。',
    };
  }
  if ((vixDelta5d - vxnDelta5d >= 0.8 && vixDelta5d > 0.3) || (vixDelta5d > 0.6 && vxnDelta5d <= 0.2) || spreadDelta5d <= -1.2) {
    return {
      quadrant: 'tech_haven_divergence',
      label: '背离B · 科技巨头避风港效应',
      styleImplication: 'VIX 抬升而 VXN 相对克制，反映中小盘/周期/金融板块承压，资金抱团大型科技巨头避险。',
    };
  }

  return {
    quadrant: 'neutral',
    label: '平稳震荡 · 无显著背离',
    styleImplication: '标普与纳指隐含波动率保持均衡，场内风险定价温和，风格切换主要由个股基本面驱动。',
  };
}

export function analyzeVixVxn(vixPoints: SeriesPoint[], vxnPoints: SeriesPoint[]): VixVxnAnalysis | null {
  const { dates, aligned } = alignSeries([vixPoints, vxnPoints], { maxStaleDays: 4 });
  if (dates.length < 25) return null;

  const combined = dates.map((date, idx) => {
    const vix = aligned[idx][0];
    const vxn = aligned[idx][1];
    return {
      date,
      vix: Number(vix.toFixed(2)),
      vxn: Number(vxn.toFixed(2)),
      spread: Number((vxn - vix).toFixed(2)),
      ratio: Number((vxn / vix).toFixed(3)),
    };
  });

  const latest = combined[combined.length - 1];
  const prev5 = combined[Math.max(0, combined.length - 6)];
  const prev20 = combined[Math.max(0, combined.length - 21)];

  const vixDelta5d = Number((latest.vix - prev5.vix).toFixed(2));
  const vxnDelta5d = Number((latest.vxn - prev5.vxn).toFixed(2));
  const vixDelta20d = Number((latest.vix - prev20.vix).toFixed(2));
  const vxnDelta20d = Number((latest.vxn - prev20.vxn).toFixed(2));
  const spreadDelta5d = Number((latest.spread - prev5.spread).toFixed(2));

  // 20D rolling correlation of daily changes (returns of volatility)
  const vixChanges: number[] = [];
  const vxnChanges: number[] = [];
  const startCorrIdx = Math.max(1, combined.length - 20);
  for (let i = startCorrIdx; i < combined.length; i++) {
    vixChanges.push(combined[i].vix - combined[i - 1].vix);
    vxnChanges.push(combined[i].vxn - combined[i - 1].vxn);
  }
  const corr20d = pearsonCorrelation(vixChanges, vxnChanges);

  // 3Y spread percentile & 90th percentile threshold
  const spreadSeries: SeriesPoint[] = combined.map((c) => [c.date, c.spread]);
  // Note: higher spread means tech stress (tighter for growth), so compute raw percentile directly
  const cutoff3y = addDays(latest.date, -3 * 365);
  const spreadWindow = spreadSeries.filter((p) => p[0] >= cutoff3y).map((p) => p[1]);
  const sortedSpread = [...spreadWindow].sort((a, b) => a - b);
  const lessCount = sortedSpread.filter((v) => v < latest.spread).length;
  const spreadPercentile3y = sortedSpread.length > 1
    ? Number(((lessCount / (sortedSpread.length - 1)) * 100).toFixed(1))
    : 50;
  const spreadThreshold90 = sortedSpread.length > 0
    ? Number(sortedSpread[Math.min(sortedSpread.length - 1, Math.floor(sortedSpread.length * 0.9))].toFixed(2))
    : 6.0;

  const { quadrant, label, styleImplication } = classifyVixVxnQuadrant(
    vixDelta5d,
    vxnDelta5d,
    spreadDelta5d
  );

  // Identify divergence zones across the recent 250 trading days (~1Y)
  const recent = combined.slice(-250);
  const divergenceZones: DivergenceZone[] = [];
  let activeType: DivergenceZone['type'] | null = null;
  let zoneStart = '';

  for (let i = 5; i < recent.length; i++) {
    const dv = recent[i].vix - recent[i - 5].vix;
    const dn = recent[i].vxn - recent[i - 5].vxn;
    const ds = recent[i].spread - recent[i - 5].spread;
    const q = classifyVixVxnQuadrant(dv, dn, ds).quadrant;
    const divType: DivergenceZone['type'] | null =
      q === 'tech_stress_divergence' || q === 'tech_haven_divergence' ? q : null;

    if (divType !== activeType) {
      if (activeType !== null) {
        divergenceZones.push({ startDate: zoneStart, endDate: recent[i - 1].date, type: activeType });
      }
      activeType = divType;
      zoneStart = recent[i].date;
    }
  }
  if (activeType !== null) {
    divergenceZones.push({
      startDate: zoneStart,
      endDate: recent[recent.length - 1].date,
      type: activeType,
    });
  }

  const corrText = corr20d !== null ? `近20日日变动相关系数 ${corr20d}` : '相关性样本不足';
  const summary = `最新 VIX=${latest.vix}（5日 ${vixDelta5d >= 0 ? '+' : ''}${vixDelta5d}）、VXN=${latest.vxn}（5日 ${vxnDelta5d >= 0 ? '+' : ''}${vxnDelta5d}），VXN-VIX 科技溢价利差为 ${latest.spread} 点（近3年 ${spreadPercentile3y}% 分位，${corrText}）。`;

  return {
    latestDate: latest.date,
    vix: latest.vix,
    vxn: latest.vxn,
    spread: latest.spread,
    ratio: latest.ratio,
    vixDelta5d,
    vxnDelta5d,
    vixDelta20d,
    vxnDelta20d,
    corr20d,
    spreadPercentile3y,
    spreadThreshold90,
    quadrant,
    label,
    summary,
    styleImplication,
    divergenceZones,
    recentSeries: recent.map(({ date, vix, vxn, spread }) => ({ date, vix, vxn, spread })),
  };
}
