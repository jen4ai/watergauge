import {
  SHENWAN_31_SECTORS,
  STYLE_GROUP_META,
  STYLE_INDEX_DEFS,
} from '../../src/config/cnSectors.js';
import type {
  CnSectorRotationData,
  ConceptScaleAndSustainability,
  DailyRotationRow,
  HotConceptItem,
  MacroLiquidityContext,
  MacroWaterLevel,
  MarketSentimentSnapshot,
  NextDayActionItem,
  NextDayPlan,
  NextDayStance,
  RotationQuadrant,
  SectorDailyBar,
  SectorMetrics,
  SentimentCycle,
  StyleIndexSnapshot,
  VolumePricePattern,
} from '../../src/types/cnRotation.js';
import type { SeriesPoint } from '../../src/types/liquidity.js';
import { formatUtc8IsoMinute } from '../../src/utils/time.js';
import type {
  EmBoardFlowBar,
  EmBoardKlineBar,
  EmBoardSnapshot,
  EmHotConceptRaw,
  EmIndexKlineBar,
  EmSentimentPoolsRaw,
} from '../sources/eastmoney-sectors.js';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round(v: number, decimals = 2): number {
  if (!Number.isFinite(v)) return 0;
  return Number(v.toFixed(decimals));
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function pctReturnFromClose(closes: number[], lookback: number): number {
  if (closes.length <= lookback) {
    if (closes.length < 2) return 0;
    const first = closes[0];
    const last = closes[closes.length - 1];
    return first > 0 ? ((last - first) / first) * 100 : 0;
  }
  const prev = closes[closes.length - 1 - lookback];
  const curr = closes[closes.length - 1];
  return prev > 0 ? ((curr - prev) / prev) * 100 : 0;
}

function computePercentileRank(values: number[], target: number): number {
  if (values.length <= 1) return 50;
  let less = 0;
  let equal = 0;
  for (const v of values) {
    if (v < target) less++;
    else if (v === target) equal++;
  }
  return round(((less + 0.5 * Math.max(0, equal - 1)) / (values.length - 1)) * 100, 1);
}

export function computeSentimentSnapshot(
  tradeDate: string,
  prevTradeDate: string,
  breadth: { advancers: number; decliners: number; flat: number },
  pools: EmSentimentPoolsRaw
): MarketSentimentSnapshot {
  const totalStocks = Math.max(1, breadth.advancers + breadth.decliners + breadth.flat);
  const advanceRatioPct = round((breadth.advancers / totalStocks) * 100, 1);

  const ztPlusZb = pools.limitUpCount + pools.brokenLimitCount;
  const sealRatePct = ztPlusZb > 0 ? round((pools.limitUpCount / ztPlusZb) * 100, 1) : 50;
  const ztDtRatio =
    pools.limitDownCount > 0
      ? round(pools.limitUpCount / pools.limitDownCount, 2)
      : pools.limitUpCount > 0
      ? round(pools.limitUpCount, 2)
      : 1;
  const promotionRatePct =
    pools.prevZtCount > 0 ? round((pools.consecutiveBoardCount / pools.prevZtCount) * 100, 1) : 0;

  // 4-factor weighted sentiment temperature (0-100)
  const advScore = clamp(((advanceRatioPct - 15) / 65) * 100, 0, 100);
  const sealScore = clamp(((sealRatePct - 40) / 48) * 100, 0, 100);
  const ztDtLog = Math.log10(Math.max(0.1, ztDtRatio)); // -1 to +1.5
  const ztBalanceScore = clamp(((ztDtLog + 0.7) / 1.9) * 100, 0, 100);
  const boardScore = clamp(
    pools.maxConsecutiveBoard * 9 + promotionRatePct * 1.4,
    0,
    100
  );

  const temperature = round(
    advScore * 0.3 + sealScore * 0.2 + ztBalanceScore * 0.25 + boardScore * 0.25,
    1
  );

  let cycle: SentimentCycle;
  let cycleLabel: string;
  let cycleSummary: string;

  if (temperature < 28 || (advanceRatioPct < 22 && pools.limitDownCount >= 30)) {
    cycle = 'freezing_trial';
    cycleLabel = '冰点试错期';
    cycleSummary = `全市场上涨家数仅 ${advanceRatioPct}%、跌停 ${pools.limitDownCount} 家，短线亏钱效应显著，处于情绪冰点；宜控仓等待强修复信号或只轻仓试错抗跌主线。`;
  } else if (
    temperature < 52 &&
    (pools.limitDownCount >= 22 || sealRatePct < 58 || pools.brokenLimitCount > pools.limitUpCount * 0.65)
  ) {
    cycle = 'divergence_ebb';
    cycleLabel = '分歧退潮期';
    cycleSummary = `炸板 ${pools.brokenLimitCount} 家（封板率 ${sealRatePct}%）、跌停 ${pools.limitDownCount} 家，高位接力分歧加大；需去弱留强，防范高位题材退潮补跌。`;
  } else if (temperature >= 65 && advanceRatioPct >= 52 && pools.limitDownCount <= 15) {
    cycle = 'main_euphoria';
    cycleLabel = '主升亢奋期';
    cycleSummary = `赚钱效应外溢（上涨占比 ${advanceRatioPct}%，最高 ${pools.maxConsecutiveBoard} 连板，封板率 ${sealRatePct}%），场内做多容错率高，适合顺势围绕核心主线推进。`;
  } else {
    cycle = 'repair_rebound';
    cycleLabel = '修复回暖期';
    cycleSummary = `情绪温度 ${temperature} 分，涨停 ${pools.limitUpCount} 家、晋级率 ${promotionRatePct}%，资金正尝试回流修复但仍有结构分化，宜聚焦资金率先回流的核心方向低吸。`;
  }

  return {
    tradeDate,
    prevTradeDate,
    advancers: breadth.advancers,
    decliners: breadth.decliners,
    flat: breadth.flat,
    advanceRatioPct,
    limitUpCount: pools.limitUpCount,
    limitDownCount: pools.limitDownCount,
    brokenLimitCount: pools.brokenLimitCount,
    strongStockCount: pools.strongStockCount,
    sealRatePct,
    ztDtRatio,
    maxConsecutiveBoard: pools.maxConsecutiveBoard,
    consecutiveBoardCount: pools.consecutiveBoardCount,
    prevZtCount: pools.prevZtCount,
    promotionRatePct,
    temperature,
    cycle,
    cycleLabel,
    cycleSummary,
  };
}

export function buildMacroLiquidityContext(
  cnTurnoverSeries: SeriesPoint[],
  cnMarginSeries: SeriesPoint[] | null,
  cnLiquidityScore: number | null,
  styleBars: Record<string, EmIndexKlineBar[]>
): MacroLiquidityContext {
  const recent20 = cnTurnoverSeries.slice(-20).map((p) => p[1]);
  const recent5 = cnTurnoverSeries.slice(-5).map((p) => p[1]);
  const latestTurnover = cnTurnoverSeries[cnTurnoverSeries.length - 1]?.[1] ?? 0;
  const ma5 = recent5.length > 0 ? avg(recent5) : latestTurnover;
  const ma20 = recent20.length > 0 ? avg(recent20) : latestTurnover;
  const volumeExpansionRatio = ma20 > 0 ? round(latestTurnover / ma20, 2) : 1;

  let waterLevel: MacroWaterLevel;
  let waterLevelLabel: string;
  if (latestTurnover >= 14000 && volumeExpansionRatio >= 1.05) {
    waterLevel = 'expanding';
    waterLevelLabel = '增量扩张水位';
  } else if (latestTurnover < 9500 || (volumeExpansionRatio < 0.85 && ma5 < ma20 * 0.92)) {
    waterLevel = 'shrinking_defense';
    waterLevelLabel = '缩量防御水位';
  } else {
    waterLevel = 'stock_game';
    waterLevelLabel = '存量博弈水位';
  }

  let marginBalanceBillion: number | null = null;
  let marginDelta5dBillion: number | null = null;
  if (cnMarginSeries && cnMarginSeries.length > 0) {
    const lastM = cnMarginSeries[cnMarginSeries.length - 1][1];
    const prev5M = cnMarginSeries[Math.max(0, cnMarginSeries.length - 6)][1];
    marginBalanceBillion = round(lastM, 1);
    marginDelta5dBillion = round(lastM - prev5M, 1);
  }

  const styleIndices: StyleIndexSnapshot[] = STYLE_INDEX_DEFS.map((def) => {
    const bars = styleBars[def.code] ?? [];
    const closes = bars.map((b) => b.close);
    const last = bars[bars.length - 1];
    return {
      code: def.code,
      name: def.name,
      close: round(last?.close ?? 0, 2),
      pct1d: round(last?.pctChg ?? pctReturnFromClose(closes, 1), 2),
      pct5d: round(pctReturnFromClose(closes, 5), 2),
      pct20d: round(pctReturnFromClose(closes, 20), 2),
      turnoverBillion: round((last?.turnoverYuan ?? 0) / 1e8, 1),
    };
  });

  // Identify dominant style by 5D relative performance
  const sortedStyle = [...styleIndices].sort((a, b) => b.pct5d - a.pct5d);
  const topStyle = sortedStyle[0];
  let dominantStyleLabel = '均衡轮动';
  if (topStyle) {
    if (topStyle.code === '000688' || topStyle.code === '399006') {
      dominantStyleLabel = `科技成长占优（${topStyle.name} 5日 ${topStyle.pct5d >= 0 ? '+' : ''}${topStyle.pct5d}%）`;
    } else if (topStyle.code === '000852') {
      dominantStyleLabel = `中小盘题材占优（中证1000 5日 ${topStyle.pct5d >= 0 ? '+' : ''}${topStyle.pct5d}%）`;
    } else if (topStyle.code === '000922') {
      dominantStyleLabel = `红利防御占优（中证红利 5日 ${topStyle.pct5d >= 0 ? '+' : ''}${topStyle.pct5d}%）`;
    } else {
      dominantStyleLabel = `大盘权重占优（沪深300 5日 ${topStyle.pct5d >= 0 ? '+' : ''}${topStyle.pct5d}%）`;
    }
  }

  return {
    turnoverBillion: round(latestTurnover, 0),
    turnoverMa5Billion: round(ma5, 0),
    turnoverMa20Billion: round(ma20, 0),
    volumeExpansionRatio,
    waterLevel,
    waterLevelLabel,
    marginBalanceBillion,
    marginDelta5dBillion,
    cnLiquidityScore,
    dominantStyleLabel,
    styleIndices,
  };
}

export function classifyVolumePricePattern(params: {
  pct1d: number;
  pct5d: number;
  volumeRatio20d: number;
  biasMa5Pct: number;
  biasMa20Pct: number;
  trendBullish: boolean;
  mainFlow1dBillion: number;
  mainFlow5dBillion: number;
}): { pattern: VolumePricePattern; label: string } {
  const { pct1d, pct5d, volumeRatio20d, biasMa5Pct, biasMa20Pct, trendBullish, mainFlow1dBillion, mainFlow5dBillion } =
    params;

  if ((pct1d >= 1.5 || pct5d >= 3.5) && volumeRatio20d >= 1.25 && mainFlow1dBillion > 0) {
    return { pattern: 'breakout_volume', label: '放量突破' };
  }
  if ((pct5d > 2.5 || biasMa20Pct > 4) && volumeRatio20d >= 1.35 && pct1d <= 0.3 && mainFlow1dBillion < 0) {
    return { pattern: 'stagnant_distribution', label: '放量滞涨/派发' };
  }
  if (trendBullish && pct5d > 0 && volumeRatio20d >= 0.95 && mainFlow5dBillion >= 0) {
    return { pattern: 'healthy_uptrend', label: '温和放量上攻' };
  }
  if (biasMa20Pct > 0 && pct1d <= 0.2 && volumeRatio20d < 0.95 && biasMa5Pct > -3) {
    return { pattern: 'pullback_support', label: '缩量回踩承接' };
  }
  if (!trendBullish && pct5d < -1.5 && mainFlow5dBillion < 0) {
    return { pattern: 'weak_decline', label: '缩量/放量阴跌' };
  }
  return { pattern: 'consolidation', label: '震荡蓄势' };
}

export function classifyRotationQuadrant(
  rrgX: number,
  rrgY: number
): { quadrant: RotationQuadrant; label: string } {
  if (rrgX >= 100 && rrgY >= 100) {
    return { quadrant: 'leading', label: '领涨主升' };
  }
  if (rrgX < 100 && rrgY >= 100) {
    return { quadrant: 'improving', label: '启动轮动' };
  }
  if (rrgX >= 100 && rrgY < 100) {
    return { quadrant: 'weakening', label: '高位分歧' };
  }
  return { quadrant: 'lagging', label: '弱势承压' };
}

export interface SectorRawInput {
  code: string;
  snapshot: EmBoardSnapshot;
  kline: EmBoardKlineBar[];
  flow: EmBoardFlowBar[];
  limitUpCount: number;
}

export function analyzeSectors(
  rawInputs: SectorRawInput[],
  csi300Series: SeriesPoint[],
  cnTurnoverSeries: SeriesPoint[]
): { sectors: SectorMetrics[]; rotationHistory5d: DailyRotationRow[] } {
  const csiCloses = csi300Series.map((p) => p[1]);
  const benchPct5d = pctReturnFromClose(csiCloses, 5);
  const benchPct20d = pctReturnFromClose(csiCloses, 20);

  // Date -> total market turnover (in Yuan)
  const totalTurnoverByDate = new Map<string, number>();
  for (const [d, bil] of cnTurnoverSeries) {
    totalTurnoverByDate.set(d, bil * 1e8);
  }
  const latestMarketTurnoverYuan =
    (cnTurnoverSeries[cnTurnoverSeries.length - 1]?.[1] ?? 10000) * 1e8;

  // First pass: compute raw metrics per sector
  interface IntermediateSector {
    def: (typeof SHENWAN_31_SECTORS)[number];
    snap: EmBoardSnapshot;
    kline: EmBoardKlineBar[];
    flow: EmBoardFlowBar[];
    limitUpCount: number;
    close: number;
    pct1d: number;
    pct3d: number;
    pct5d: number;
    pct10d: number;
    pct20d: number;
    rs5d: number;
    rs20d: number;
    turnoverBillion: number;
    turnoverSharePct: number;
    turnoverShareDelta5d: number;
    turnoverSharePct60d: number;
    volumeRatio20d: number;
    turnoverRate: number;
    ma5: number;
    ma10: number;
    ma20: number;
    biasMa5Pct: number;
    biasMa20Pct: number;
    trendBullish: boolean;
    vp: { pattern: VolumePricePattern; label: string };
    mainFlow1dBillion: number;
    mainFlow3dBillion: number;
    mainFlow5dBillion: number;
    mainFlowRatio1dPct: number;
    mainFlowRatio5dPct: number;
    consecutiveInflowDays: number;
    superLargeFlow1dBillion: number;
    advancers: number;
    decliners: number;
    breadthPct: number;
    momentumAccel: number;
    crowdingPenalty: number;
    overheated: boolean;
    recentSeries: SectorDailyBar[];
  }

  const intermediates: IntermediateSector[] = [];

  for (const input of rawInputs) {
    const def = SHENWAN_31_SECTORS.find((s) => s.code === input.code);
    if (!def || input.kline.length < 5) continue;

    const kline = input.kline;
    const closes = kline.map((b) => b.close);
    const turnovers = kline.map((b) => b.turnoverYuan);
    const latestBar = kline[kline.length - 1];

    const close = input.snapshot.close > 0 ? input.snapshot.close : latestBar.close;
    const pct1d = round(latestBar.pctChg || input.snapshot.pct1d, 2);
    const pct3d = round(pctReturnFromClose(closes, 3), 2);
    const pct5d = round(pctReturnFromClose(closes, 5), 2);
    const pct10d = round(pctReturnFromClose(closes, 10), 2);
    const pct20d = round(pctReturnFromClose(closes, 20), 2);
    const rs5d = round(pct5d - benchPct5d, 2);
    const rs20d = round(pct20d - benchPct20d, 2);

    const ma5 = round(avg(closes.slice(-5)), 2);
    const ma10 = round(avg(closes.slice(-10)), 2);
    const ma20 = round(avg(closes.slice(-20)), 2);
    const biasMa5Pct = ma5 > 0 ? round(((close - ma5) / ma5) * 100, 2) : 0;
    const biasMa20Pct = ma20 > 0 ? round(((close - ma20) / ma20) * 100, 2) : 0;
    const trendBullish = close >= ma5 && ma5 >= ma10 && ma10 >= ma20 * 0.995;

    const latestTurnoverYuan = latestBar.turnoverYuan > 0 ? latestBar.turnoverYuan : input.snapshot.turnoverYuan;
    const turnoverBillion = round(latestTurnoverYuan / 1e8, 1);
    const prev20Turnovers = turnovers.slice(-21, -1);
    const avg20Turnover = prev20Turnovers.length > 0 ? avg(prev20Turnovers) : avg(turnovers.slice(-20));
    const volumeRatio20d = avg20Turnover > 0 ? round(latestTurnoverYuan / avg20Turnover, 2) : 1;

    // Turnover share history for crowding percentile
    const shareSeries = kline.slice(-60).map((b) => {
      const mkt = totalTurnoverByDate.get(b.date) ?? latestMarketTurnoverYuan;
      return mkt > 0 ? (b.turnoverYuan / mkt) * 100 : 0;
    });
    const turnoverSharePct = round(shareSeries[shareSeries.length - 1] ?? 0, 2);
    const share5dAgo = shareSeries[Math.max(0, shareSeries.length - 6)] ?? turnoverSharePct;
    const turnoverShareDelta5d = round(turnoverSharePct - share5dAgo, 2);
    const turnoverSharePct60d = computePercentileRank(shareSeries, turnoverSharePct);

    // Fund flow alignment
    const flowByDate = new Map<string, EmBoardFlowBar>();
    for (const f of input.flow) {
      flowByDate.set(f.date, f);
    }
    const recent5Flow = input.flow.slice(-5);
    const recent3Flow = input.flow.slice(-3);
    const latestFlow = input.flow[input.flow.length - 1];

    const mainFlow1dYuan =
      latestFlow && latestFlow.date === latestBar.date
        ? latestFlow.mainNetYuan
        : input.snapshot.mainFlow1dYuan || latestFlow?.mainNetYuan || 0;
    const mainFlow1dBillion = round(mainFlow1dYuan / 1e8, 2);
    const mainFlow3dBillion = round(
      recent3Flow.reduce((acc, f) => acc + f.mainNetYuan, 0) / 1e8,
      2
    );
    const mainFlow5dBillion = round(
      recent5Flow.reduce((acc, f) => acc + f.mainNetYuan, 0) / 1e8,
      2
    );
    const turnover5dYuan = turnovers.slice(-5).reduce((a, b) => a + b, 0);
    const mainFlowRatio1dPct =
      latestTurnoverYuan > 0
        ? round((mainFlow1dYuan / latestTurnoverYuan) * 100, 2)
        : round(input.snapshot.mainFlowRatio1dPct, 2);
    const mainFlowRatio5dPct =
      turnover5dYuan > 0
        ? round(((mainFlow5dBillion * 1e8) / turnover5dYuan) * 100, 2)
        : mainFlowRatio1dPct;

    let consecutiveInflowDays = 0;
    for (let i = input.flow.length - 1; i >= 0; i--) {
      if (input.flow[i].mainNetYuan > 0) consecutiveInflowDays++;
      else break;
    }

    const superLargeFlow1dBillion = round((latestFlow?.superLargeNetYuan ?? 0) / 1e8, 2);

    const advancers = input.snapshot.advancers;
    const decliners = input.snapshot.decliners;
    const totalMembers = advancers + decliners + input.snapshot.flat;
    const breadthPct = totalMembers > 0 ? round((advancers / totalMembers) * 100, 1) : 50;

    const vp = classifyVolumePricePattern({
      pct1d,
      pct5d,
      volumeRatio20d,
      biasMa5Pct,
      biasMa20Pct,
      trendBullish,
      mainFlow1dBillion,
      mainFlow5dBillion,
    });

    const momentumAccel = pct3d - pct10d * 0.35 + mainFlowRatio1dPct * 0.25;

    let crowdingPenalty = 0;
    if (turnoverSharePct60d >= 92) crowdingPenalty += 8;
    else if (turnoverSharePct60d >= 85) crowdingPenalty += 4;
    if (vp.pattern === 'stagnant_distribution') crowdingPenalty += 7;
    if (biasMa5Pct > 6.5) crowdingPenalty += 5;
    crowdingPenalty = Math.min(20, crowdingPenalty);
    const overheated = turnoverSharePct60d >= 90 || vp.pattern === 'stagnant_distribution' || biasMa5Pct > 6.5;

    // Last 30 bars for drill-down chart
    const recent30Start = Math.max(0, kline.length - 30);
    const recentSeries: SectorDailyBar[] = [];
    for (let i = recent30Start; i < kline.length; i++) {
      const b = kline[i];
      const m5 = i >= 4 ? round(avg(closes.slice(i - 4, i + 1)), 2) : null;
      const m20 = i >= 19 ? round(avg(closes.slice(i - 19, i + 1)), 2) : null;
      const fl = flowByDate.get(b.date);
      recentSeries.push({
        date: b.date,
        close: round(b.close, 2),
        ma5: m5,
        ma20: m20,
        turnoverBillion: round(b.turnoverYuan / 1e8, 2),
        mainFlowBillion: round((fl?.mainNetYuan ?? 0) / 1e8, 2),
      });
    }

    intermediates.push({
      def,
      snap: input.snapshot,
      kline,
      flow: input.flow,
      limitUpCount: input.limitUpCount,
      close,
      pct1d,
      pct3d,
      pct5d,
      pct10d,
      pct20d,
      rs5d,
      rs20d,
      turnoverBillion,
      turnoverSharePct,
      turnoverShareDelta5d,
      turnoverSharePct60d,
      volumeRatio20d,
      turnoverRate: round(latestBar.turnoverRate || input.snapshot.turnoverRate, 2),
      ma5,
      ma10,
      ma20,
      biasMa5Pct,
      biasMa20Pct,
      trendBullish,
      vp,
      mainFlow1dBillion,
      mainFlow3dBillion,
      mainFlow5dBillion,
      mainFlowRatio1dPct,
      mainFlowRatio5dPct,
      consecutiveInflowDays,
      superLargeFlow1dBillion,
      advancers,
      decliners,
      breadthPct,
      momentumAccel,
      crowdingPenalty,
      overheated,
      recentSeries,
    });
  }

  // Second pass: cross-sectional percentile scoring + RRG coordinates
  const flow5dRatios = intermediates.map((s) => s.mainFlowRatio5dPct);
  const flow1dRatios = intermediates.map((s) => s.mainFlowRatio1dPct);
  const rs5dArr = intermediates.map((s) => s.rs5d);
  const rs20dArr = intermediates.map((s) => s.rs20d);
  const breadthArr = intermediates.map((s) => s.breadthPct);
  const accelArr = intermediates.map((s) => s.momentumAccel);

  const sectors: SectorMetrics[] = intermediates.map((s) => {
    const flowRank5d = computePercentileRank(flow5dRatios, s.mainFlowRatio5dPct);
    const flowRank1d = computePercentileRank(flow1dRatios, s.mainFlowRatio1dPct);
    const consecutiveBonus = Math.min(12, s.consecutiveInflowDays * 4);
    const flowScore = clamp(
      round(flowRank5d * 0.65 + flowRank1d * 0.25 + consecutiveBonus, 1),
      0,
      100
    );

    const rs5Rank = computePercentileRank(rs5dArr, s.rs5d);
    const rs20Rank = computePercentileRank(rs20dArr, s.rs20d);
    const maBonus = s.trendBullish ? 10 : s.close >= s.ma20 ? 4 : -6;
    const volBonus = s.pct5d > 0 && s.volumeRatio20d >= 1.05 ? 6 : 0;
    const momentumScore = clamp(
      round(rs5Rank * 0.65 + rs20Rank * 0.25 + maBonus + volBonus, 1),
      0,
      100
    );

    const breadthRank = computePercentileRank(breadthArr, s.breadthPct);
    const ztBonus = Math.min(20, s.limitUpCount * 5);
    const breadthSentimentScore = clamp(
      round(breadthRank * 0.8 + ztBonus, 1),
      0,
      100
    );

    const accelRank = computePercentileRank(accelArr, s.momentumAccel);
    const rotationHealthScore = clamp(
      round(accelRank - s.crowdingPenalty * 1.4 + (s.turnoverShareDelta5d > 0 ? 5 : 0), 1),
      0,
      100
    );

    const compositeScore = round(
      flowScore * 0.3 +
        momentumScore * 0.3 +
        breadthSentimentScore * 0.2 +
        rotationHealthScore * 0.2,
      1
    );

    // RRG centered at 100
    const rrgX = round(
      clamp(100 + s.rs20d * 0.65 + s.rs5d * 0.85 + (s.trendBullish ? 1.5 : -1.0), 86, 114),
      2
    );
    const rrgY = round(
      clamp(100 + s.momentumAccel * 0.75 + s.mainFlowRatio5dPct * 0.35, 86, 114),
      2
    );
    const q = classifyRotationQuadrant(rrgX, rrgY);

    const flowDirectionText =
      s.mainFlow5dBillion >= 0
        ? `5日主力净流入 ${s.mainFlow5dBillion} 亿`
        : `5日主力净流出 ${Math.abs(s.mainFlow5dBillion)} 亿`;
    const ztText = s.limitUpCount > 0 ? `，今日涨停 ${s.limitUpCount} 家` : '';
    const crowdText = s.overheated ? '，短期交易偏拥挤注意分歧' : '';
    const analysisNote = `${s.vp.label}（量比 ${s.volumeRatio20d}x），${flowDirectionText}，内部上涨占比 ${s.breadthPct}%${ztText}${crowdText}。`;

    return {
      code: s.def.code,
      name: s.def.name,
      styleGroup: s.def.styleGroup,
      styleLabel: STYLE_GROUP_META[s.def.styleGroup].label,
      close: s.close,
      pct1d: s.pct1d,
      pct3d: s.pct3d,
      pct5d: s.pct5d,
      pct10d: s.pct10d,
      pct20d: s.pct20d,
      rs5d: s.rs5d,
      rs20d: s.rs20d,
      turnoverBillion: s.turnoverBillion,
      turnoverSharePct: s.turnoverSharePct,
      turnoverShareDelta5d: s.turnoverShareDelta5d,
      turnoverSharePct60d: s.turnoverSharePct60d,
      volumeRatio20d: s.volumeRatio20d,
      turnoverRate: s.turnoverRate,
      ma5: s.ma5,
      ma10: s.ma10,
      ma20: s.ma20,
      biasMa5Pct: s.biasMa5Pct,
      biasMa20Pct: s.biasMa20Pct,
      trendBullish: s.trendBullish,
      volumePricePattern: s.vp.pattern,
      volumePriceLabel: s.vp.label,
      mainFlow1dBillion: s.mainFlow1dBillion,
      mainFlow3dBillion: s.mainFlow3dBillion,
      mainFlow5dBillion: s.mainFlow5dBillion,
      mainFlowRatio1dPct: s.mainFlowRatio1dPct,
      mainFlowRatio5dPct: s.mainFlowRatio5dPct,
      consecutiveInflowDays: s.consecutiveInflowDays,
      superLargeFlow1dBillion: s.superLargeFlow1dBillion,
      advancers: s.advancers,
      decliners: s.decliners,
      breadthPct: s.breadthPct,
      limitUpCount: s.limitUpCount,
      leaderName: s.snap.leaderName,
      leaderCode: s.snap.leaderCode,
      leaderPct: round(s.snap.leaderPct, 2),
      compositeScore,
      subScores: {
        flow: flowScore,
        momentum: momentumScore,
        breadthSentiment: breadthSentimentScore,
        rotationHealth: rotationHealthScore,
      },
      crowdingPenalty: s.crowdingPenalty,
      overheated: s.overheated,
      quadrant: q.quadrant,
      quadrantLabel: q.label,
      rrgX,
      rrgY,
      analysisNote,
      recentSeries: s.recentSeries,
    };
  });

  sectors.sort((a, b) => b.compositeScore - a.compositeScore);

  // Build 5-day rotation rhythm history
  const allDatesSet = new Set<string>();
  for (const inp of rawInputs) {
    for (const b of inp.kline.slice(-5)) {
      allDatesSet.add(b.date);
    }
  }
  const latest5Dates = Array.from(allDatesSet).sort().slice(-5);
  const rotationHistory5d: DailyRotationRow[] = latest5Dates.map((date) => {
    const mktYuan = totalTurnoverByDate.get(date) ?? latestMarketTurnoverYuan;
    const dayRows = rawInputs
      .map((inp) => {
        const def = SHENWAN_31_SECTORS.find((s) => s.code === inp.code);
        const bar = inp.kline.find((b) => b.date === date);
        if (!def || !bar) return null;
        return {
          code: def.code,
          name: def.name,
          pct1d: round(bar.pctChg, 2),
          turnoverSharePct: mktYuan > 0 ? round((bar.turnoverYuan / mktYuan) * 100, 2) : 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.pct1d - a.pct1d)
      .slice(0, 5);

    return { date, topSectors: dayRows };
  });

  return { sectors, rotationHistory5d };
}

function buildConceptScaleAndSustainability(params: {
  snap: EmBoardSnapshot;
  kline: EmBoardKlineBar[];
  flow: EmBoardFlowBar[];
  pct3d: number;
  pct5d: number;
  pct20d: number;
  volumeRatio10d: number;
  mainFlow3dBillion: number;
  breadthPct: number;
  marketTurnoverBillion: number;
}): ConceptScaleAndSustainability {
  const {
    snap,
    kline,
    flow,
    pct3d,
    pct5d,
    pct20d,
    volumeRatio10d,
    mainFlow3dBillion,
    breadthPct,
    marketTurnoverBillion,
  } = params;

  const stockCount = Math.max(1, snap.advancers + snap.decliners + snap.flat);
  const turnoverBillion = round(snap.turnoverYuan / 1e8, 1);
  const marketTurnoverSharePct =
    marketTurnoverBillion > 0 ? round((turnoverBillion / marketTurnoverBillion) * 100, 1) : 0;
  const totalMarketCapTrillion = round(snap.totalMarketCapYuan / 1e12, 2);
  const floatMarketCapTrillion = round(snap.floatMarketCapYuan / 1e12, 2);

  let capacityTier: 'mega_mainline' | 'medium_rotation' | 'small_thematic';
  let capacityLabel: string;
  let scaleSummary: string;

  if ((turnoverBillion >= 800 || floatMarketCapTrillion >= 2.0) && stockCount >= 40) {
    capacityTier = 'mega_mainline';
    capacityLabel = '大容量主线级';
    scaleSummary = `成分股 ${stockCount} 只、流通市值 ${floatMarketCapTrillion} 万亿、单日成交 ${turnoverBillion} 亿（占两市 ${marketTurnoverSharePct}%），容量足够容纳机构与大资金共振，具备成为阶段核心主线的体量基础。`;
  } else if (turnoverBillion >= 220 || floatMarketCapTrillion >= 0.5 || stockCount >= 25) {
    capacityTier = 'medium_rotation';
    capacityLabel = '中容量轮动级';
    scaleSummary = `成分股 ${stockCount} 只、流通市值 ${floatMarketCapTrillion} 万亿、单日成交 ${turnoverBillion} 亿（占两市 ${marketTurnoverSharePct}%），容量适中，适合游资与部分中线资金做波段轮动。`;
  } else {
    capacityTier = 'small_thematic';
    capacityLabel = '小容量题材级';
    scaleSummary = `成分股仅 ${stockCount} 只、流通市值 ${floatMarketCapTrillion} 万亿、单日成交 ${turnoverBillion} 亿，容量偏小，更偏向短线游资事件驱动，若快速缩量或龙头炸板易出现剧烈分歧。`;
  }

  // Sustainability scoring (4 factors)
  const mainFlow1dBillion = round(snap.mainFlow1dYuan / 1e8, 2);
  const inflowDays3 = flow.slice(-3).filter((f) => f.mainNetYuan > 0).length;
  const flowRatio1d = turnoverBillion > 0 ? (mainFlow1dBillion / turnoverBillion) * 100 : 0;
  const flowFactorScore = round(
    clamp(50 + flowRatio1d * 5 + (mainFlow3dBillion > 0 ? 18 : -12) + inflowDays3 * 8, 10, 98),
    0
  );

  const breadthFactorScore = round(
    clamp(breadthPct * 0.85 + (snap.leaderPct >= 9.8 ? 15 : snap.leaderPct >= 5 ? 8 : 0), 10, 98),
    0
  );

  const turnoverRate = snap.turnoverRate || kline[kline.length - 1]?.turnoverRate || 0;
  const volHealthScore = round(
    clamp(
      (volumeRatio10d >= 1.15 && volumeRatio10d <= 2.4 ? 82 : volumeRatio10d > 2.4 ? 62 : 45) -
        (turnoverRate > 8 ? 15 : 0) +
        (snap.pct1d > 0 && mainFlow1dBillion > 0 ? 10 : -8),
      15,
      96
    ),
    0
  );

  const spaceFactorScore = round(
    clamp(
      pct20d < 10 ? 82 : pct20d < 22 ? 66 : 42 - Math.max(0, pct5d - 10) * 1.5,
      15,
      95
    ),
    0
  );

  const sustScore = round(
    flowFactorScore * 0.3 +
      breadthFactorScore * 0.25 +
      volHealthScore * 0.25 +
      spaceFactorScore * 0.2,
    1
  );

  const tier: 'high' | 'medium' | 'low' =
    sustScore >= 70 ? 'high' : sustScore >= 48 ? 'medium' : 'low';
  const tierLabel = tier === 'high' ? '高持续性' : tier === 'medium' ? '中等偏分化' : '持续性存疑';

  const factors = [
    {
      label: '资金持续性 (30%)',
      score: flowFactorScore,
      detail: `今日主力 ${mainFlow1dBillion >= 0 ? '+' : ''}${mainFlow1dBillion} 亿，3日累计 ${mainFlow3dBillion >= 0 ? '+' : ''}${mainFlow3dBillion} 亿（近3日净流入 ${inflowDays3} 天）。`,
    },
    {
      label: '内部广度与梯队 (25%)',
      score: breadthFactorScore,
      detail: `上涨家数占比 ${breadthPct}%（${snap.advancers}涨/${snap.decliners}跌），领涨股 ${snap.leaderName || '--'}（${snap.leaderPct >= 0 ? '+' : ''}${round(snap.leaderPct, 2)}%）。`,
    },
    {
      label: '量能与换手健康 (25%)',
      score: volHealthScore,
      detail: `相对10日均量 ${volumeRatio10d}x，换手率 ${round(turnoverRate, 2)}%${turnoverRate > 8 ? '（换手偏高谨防一致兑现）' : '（筹码换手温和）'}。`,
    },
    {
      label: '20日位置与空间 (20%)',
      score: spaceFactorScore,
      detail: `近3日 ${pct3d >= 0 ? '+' : ''}${pct3d}%，近20日累计 ${pct20d >= 0 ? '+' : ''}${pct20d}%${pct20d > 20 ? '（偏高位防获利回吐）' : '（位置尚处低位/启动区）'}。`,
    },
  ];

  const verdict =
    tier === 'high'
      ? `该新晋概念资金、广度与容量匹配度较高，若次日保持温润放量且核心前排不大幅低开，有望向多日主线纵深演绎。`
      : tier === 'medium'
      ? `具备脉冲轮动特征但内部或换手存在分化迹象，次日宜观察前排封单与中军承接，不建议无脑追高后排杂毛。`
      : `当前偏短线脉冲或资金净流支撑不足，谨防次日冲高回落与“一日游”退潮风险。`;

  const nextDayWatch = `次日盯盘锚：早盘量能能否维持在10日均量 ${volumeRatio10d >= 1.2 ? '1.1x' : '1.0x'} 以上，以及领涨核心 ${snap.leaderName || '前排标的'} 开盘后15分钟承接强弱。`;

  return {
    potentialScale: {
      stockCount,
      turnoverBillion,
      marketTurnoverSharePct,
      totalMarketCapTrillion,
      floatMarketCapTrillion,
      capacityTier,
      capacityLabel,
      summary: scaleSummary,
    },
    sustainability: {
      score: sustScore,
      tier,
      tierLabel,
      factors,
      verdict,
      nextDayWatch,
    },
  };
}

export function analyzeHotConcepts(
  rawConcepts: EmHotConceptRaw[],
  marketTurnoverBillion: number,
  csi300Pct1d: number,
  prevHotConcepts?: { code: string; rank: number }[] | null
): HotConceptItem[] {
  const ranked = rawConcepts
    .map((item) => {
      const snap = item.snapshot;
      const kline = item.kline;
      const closes = kline.map((b) => b.close);
      const turnovers = kline.map((b) => b.turnoverYuan);
      const latestBar = kline[kline.length - 1];

      const pct1d = round(snap.pct1d || latestBar?.pctChg || 0, 2);
      const pct3d = round(pctReturnFromClose(closes, 3), 2);
      const pct5d = round(pctReturnFromClose(closes, 5), 2);
      const pct20d = round(pctReturnFromClose(closes, 20), 2);

      const latestTurnoverYuan = snap.turnoverYuan > 0 ? snap.turnoverYuan : latestBar?.turnoverYuan || 0;
      const turnoverBillion = round(latestTurnoverYuan / 1e8, 1);
      const prev10 = turnovers.slice(-11, -1);
      const avg10 = prev10.length > 0 ? avg(prev10) : avg(turnovers.slice(-10));
      const volumeRatio10d = avg10 > 0 ? round(latestTurnoverYuan / avg10, 2) : 1;

      const mainFlow1dBillion = round(
        (snap.mainFlow1dYuan || item.flow[item.flow.length - 1]?.mainNetYuan || 0) / 1e8,
        2
      );
      const mainFlow3dBillion = round(
        item.flow.slice(-3).reduce((acc, f) => acc + f.mainNetYuan, 0) / 1e8,
        2
      );
      const mainFlowRatio1dPct =
        latestTurnoverYuan > 0 ? round(((mainFlow1dBillion * 1e8) / latestTurnoverYuan) * 100, 2) : 0;

      const stockCount = Math.max(1, snap.advancers + snap.decliners + snap.flat);
      const breadthPct = round((snap.advancers / stockCount) * 100, 1);

      const hotScore = round(
        clamp(
          50 +
            pct1d * 7.5 +
            pct3d * 2.2 +
            mainFlowRatio1dPct * 1.8 +
            (breadthPct - 50) * 0.28 +
            (volumeRatio10d - 1) * 8 +
            Math.min(12, Math.sqrt(turnoverBillion) * 0.45),
          0,
          100
        ),
        1
      );

      return {
        raw: item,
        pct1d,
        pct3d,
        pct5d,
        pct20d,
        turnoverBillion,
        volumeRatio10d,
        mainFlow1dBillion,
        mainFlow3dBillion,
        mainFlowRatio1dPct,
        breadthPct,
        hotScore,
      };
    })
    .sort((a, b) => b.hotScore - a.hotScore)
    .slice(0, 6);

  const prevRankMap = new Map<string, number>();
  if (Array.isArray(prevHotConcepts)) {
    for (const p of prevHotConcepts) {
      prevRankMap.set(p.code, p.rank);
    }
  }
  const hasPrevSnapshot = prevRankMap.size > 0;

  const out: HotConceptItem[] = ranked.map((entry, idx) => {
    const rank = idx + 1;
    const snap = entry.raw.snapshot;
    const prevRank = hasPrevSnapshot ? prevRankMap.get(snap.code) ?? null : null;
    const isBrandNewToTop6 = hasPrevSnapshot ? prevRank === null : true;

    let isNewTop3 = false;
    let newEntryReason: string | null = null;

    if (rank <= 3) {
      if (hasPrevSnapshot) {
        if (prevRank === null) {
          isNewTop3 = true;
          newEntryReason = '新进Top6并冲入前三';
        } else if (prevRank > 3) {
          isNewTop3 = true;
          newEntryReason = `由前日第 ${prevRank} 名跃升至前三`;
        }
      } else {
        // Bootstrap day: highlight Top 3 active surge concepts so user immediately sees scale & sustainability analysis
        if (entry.volumeRatio10d >= 1.15 || entry.pct1d >= 1.5) {
          isNewTop3 = true;
          newEntryReason = '首日建档·放量异动新晋前三';
        } else if (entry.pct1d - csi300Pct1d >= 1.2 || rank === 1) {
          isNewTop3 = true;
          newEntryReason = '首日建档·逆势领涨新晋前三';
        }
      }
    }

    const scaleAndSustainability = isNewTop3
      ? buildConceptScaleAndSustainability({
          snap,
          kline: entry.raw.kline,
          flow: entry.raw.flow,
          pct3d: entry.pct3d,
          pct5d: entry.pct5d,
          pct20d: entry.pct20d,
          volumeRatio10d: entry.volumeRatio10d,
          mainFlow3dBillion: entry.mainFlow3dBillion,
          breadthPct: entry.breadthPct,
          marketTurnoverBillion,
        })
      : null;

    return {
      rank,
      code: snap.code,
      name: snap.name,
      pct1d: entry.pct1d,
      pct3d: entry.pct3d,
      pct5d: entry.pct5d,
      turnoverBillion: entry.turnoverBillion,
      turnoverRate: round(snap.turnoverRate || entry.raw.kline[entry.raw.kline.length - 1]?.turnoverRate || 0, 2),
      volumeRatio10d: entry.volumeRatio10d,
      mainFlow1dBillion: entry.mainFlow1dBillion,
      mainFlow3dBillion: entry.mainFlow3dBillion,
      mainFlowRatio1dPct: entry.mainFlowRatio1dPct,
      advancers: snap.advancers,
      decliners: snap.decliners,
      breadthPct: entry.breadthPct,
      leaderName: snap.leaderName,
      leaderCode: snap.leaderCode,
      leaderPct: round(snap.leaderPct, 2),
      hotScore: entry.hotScore,
      isNewTop3,
      isBrandNewToTop6,
      prevRank,
      newEntryReason,
      scaleAndSustainability,
    };
  });

  return out;
}

export function generateNextDayPlan(
  macro: MacroLiquidityContext,
  sentiment: MarketSentimentSnapshot,
  sectors: SectorMetrics[]
): NextDayPlan {
  let stance: NextDayStance;
  let stanceLabel: string;
  let suggestedPositionRange: string;
  let headline: string;
  let coreLogic: string;

  if (macro.waterLevel === 'expanding' && sentiment.cycle === 'main_euphoria') {
    stance = 'attack_mainline';
    stanceLabel = '顺势进攻核心主线';
    suggestedPositionRange = '6–8成';
    headline = '量能充沛且情绪正盛，次日聚焦主线核心分歧低吸';
    coreLogic = `两市成交 ${macro.turnoverBillion} 亿（较20日均量 ${macro.volumeExpansionRatio}x），情绪温度 ${sentiment.temperature} 分处于${sentiment.cycleLabel}。增量资金支持多主线共振，操作上围绕前排领涨板块分歧承接，避免无量跟风杂毛。`;
  } else if (
    macro.waterLevel === 'shrinking_defense' ||
    sentiment.cycle === 'freezing_trial'
  ) {
    stance = 'defensive_watch';
    stanceLabel = '控仓防御 · 等待修复';
    suggestedPositionRange = '2–3成';
    headline = '量能偏紧或情绪冰点，次日先看止跌与冰点试错信号';
    coreLogic = `当前处于${macro.waterLevelLabel}、${sentiment.cycleLabel}（上涨占比 ${sentiment.advanceRatioPct}%、跌停 ${sentiment.limitDownCount} 家）。次日忌早盘盲目抄底弱势板块，优先等待跌停大幅收敛及缩量回踩承接后再轻仓试错。`;
  } else if (sentiment.cycle === 'divergence_ebb') {
    stance = 'trim_weak_keep_strong';
    stanceLabel = '去弱留强 · 高低切换';
    suggestedPositionRange = '3–5成';
    headline = '高位分歧加大，次日兑现拥挤高标、切换低位启动板块';
    coreLogic = `当前封板率 ${sentiment.sealRatePct}%、炸板 ${sentiment.brokenLimitCount} 家，盘面呈${sentiment.cycleLabel}。次日应果断减持放量滞涨与拥挤过热方向，将仓位向近3日主力率先净流入的低位启动行业切换。`;
  } else {
    stance = 'buy_dip_rotation';
    stanceLabel = '结构轮动 · 低吸为主';
    suggestedPositionRange = '4–6成';
    headline = '存量结构轮动格局，次日切忌追高、以回踩均线低吸为主';
    coreLogic = `场内处于${macro.waterLevelLabel}（${macro.dominantStyleLabel}），情绪处于${sentiment.cycleLabel}（${sentiment.temperature}分）。结构性机会主导但轮动较快，买点严格放在分时回踩MA5或盘中分歧时，盈利脉冲注意兑现。`;
  }

  // Priority Focus: Leading or high-score non-overheated sectors
  const focusCandidates = sectors.filter((s) => !s.overheated && (s.quadrant === 'leading' || s.compositeScore >= 62));
  const fallbackFocus = sectors.slice(0, 3);
  const priorityFocus: NextDayActionItem[] = (focusCandidates.length >= 2 ? focusCandidates : fallbackFocus)
    .slice(0, 3)
    .map((s) => ({
      code: s.code,
      name: s.name,
      quadrantLabel: s.quadrantLabel,
      score: s.compositeScore,
      tacticTag: s.volumePricePattern === 'pullback_support' ? '回踩低吸' : '分歧承接',
      rationale: `${s.volumePriceLabel}，5日超额 ${s.rs5d >= 0 ? '+' : ''}${s.rs5d}%，5日主力 ${s.mainFlow5dBillion >= 0 ? '+' : ''}${s.mainFlow5dBillion} 亿。`,
      entryOrRiskCondition:
        s.biasMa5Pct > 3
          ? `距MA5乖离 ${s.biasMa5Pct}%，忌高开一致追涨，等盘中回踩 ${s.ma5} 附近承接。`
          : `若早盘不破5日线支撑且保持温和放量，可围绕板块中军/前排低吸。`,
    }));

  // Rotation Watchlist: Improving quadrant or positive 3D flow with low crowding
  const improvingCandidates = sectors
    .filter(
      (s) =>
        !priorityFocus.some((p) => p.code === s.code) &&
        (s.quadrant === 'improving' || (s.mainFlow3dBillion > 0 && s.turnoverSharePct60d < 70))
    )
    .sort((a, b) => b.subScores.rotationHealth - a.subScores.rotationHealth);

  const rotationWatchlist: NextDayActionItem[] = improvingCandidates.slice(0, 2).map((s) => ({
    code: s.code,
    name: s.name,
    quadrantLabel: s.quadrantLabel,
    score: s.compositeScore,
    tacticTag: '高切低潜伏',
    rationale: `近3日主力净流 ${s.mainFlow3dBillion >= 0 ? '+' : ''}${s.mainFlow3dBillion} 亿，拥挤度仅 ${s.turnoverSharePct60d}% 分位，具备补涨轮动空间。`,
    entryOrRiskCondition: `关注次日开盘是否放量站稳MA20（${s.ma20}）上方，适合左侧分批潜伏。`,
  }));

  // Avoid or Trim: Overheated weakening or heavy outflow lagging
  const avoidCandidates = sectors
    .filter((s) => s.overheated || s.quadrant === 'lagging' || s.volumePricePattern === 'stagnant_distribution')
    .sort((a, b) => {
      if (a.overheated !== b.overheated) return a.overheated ? -1 : 1;
      return a.compositeScore - b.compositeScore;
    });

  const avoidOrTrim: NextDayActionItem[] = avoidCandidates.slice(0, 3).map((s) => ({
    code: s.code,
    name: s.name,
    quadrantLabel: s.quadrantLabel,
    score: s.compositeScore,
    tacticTag: s.overheated ? '过热防兑现' : '弱势回避',
    rationale: s.overheated
      ? `成交占比达60日 ${s.turnoverSharePct60d}% 分位（${s.volumePriceLabel}），短期筹码交换过快。`
      : `5日主力净流出 ${Math.abs(s.mainFlow5dBillion)} 亿，均线空头且上涨广度仅 ${s.breadthPct}%。`,
    entryOrRiskCondition: s.overheated
      ? '次日若冲高无量或主力持续净流出，宜逢高减仓兑现。'
      : '尚未出现放量止跌与主力回流前，暂不抄底。',
  }));

  const topSector = priorityFocus[0];
  const openingTriggers = [
    {
      title: '两市量能门槛验证',
      condition: `早盘前30分钟成交额能否放量至前日同期 1.05x 以上（对应全天 ${Math.max(10000, Math.round(macro.turnoverMa20Billion))} 亿+）`,
      meaning: '决定次日是“增量主线共振”还是“存量冲高回落”。',
    },
    {
      title: '情绪亏钱效应收敛锚',
      condition: `跌停家数较今日（${sentiment.limitDownCount} 家）收敛至 15 家以内且封板率回升至 65%+`,
      meaning: '确认短线分歧/冰点结束，可提升仓位至目标区间上限。',
    },
    {
      title: '核心主线竞价反馈',
      condition: topSector
        ? `${topSector.name}（${topSector.quadrantLabel}）前排核心标的竞价高开幅度与开盘15分钟承接`
        : '强势板块前排核心标的竞价承接强度',
      meaning: '若主线强分歧转强则顺势介入；若大幅低开无承接则切向潜伏轮动板块。',
    },
    {
      title: '风格与红利跷跷板',
      condition: `观察中证1000（${macro.styleIndices.find((i) => i.code === '000852')?.pct1d ?? 0}%）与中证红利早盘强弱剪刀差`,
      meaning: '小盘/科创放量走强利好科技题材接力；红利走强则提示防御轮动。',
    },
  ];

  return {
    targetSessionLabel: '下一交易日战术执行计划',
    stance,
    stanceLabel,
    suggestedPositionRange,
    headline,
    coreLogic,
    priorityFocus,
    rotationWatchlist,
    avoidOrTrim,
    openingTriggers,
  };
}

export function buildCnSectorRotationData(params: {
  generatedAt: string;
  tradeDate: string;
  prevTradeDate: string;
  cnTurnoverSeries: SeriesPoint[];
  cnMarginSeries: SeriesPoint[] | null;
  cnLiquidityScore: number | null;
  csi300Series: SeriesPoint[];
  breadth: { advancers: number; decliners: number; flat: number };
  styleBars: Record<string, EmIndexKlineBar[]>;
  pools: EmSentimentPoolsRaw;
  sectorInputs: SectorRawInput[];
  hotConceptInputs: EmHotConceptRaw[];
  prevHotConcepts?: { code: string; rank: number }[] | null;
}): CnSectorRotationData {
  const macro = buildMacroLiquidityContext(
    params.cnTurnoverSeries,
    params.cnMarginSeries,
    params.cnLiquidityScore,
    params.styleBars
  );

  const sentiment = computeSentimentSnapshot(
    params.tradeDate,
    params.prevTradeDate,
    params.breadth,
    params.pools
  );

  const { sectors, rotationHistory5d } = analyzeSectors(
    params.sectorInputs,
    params.csi300Series,
    params.cnTurnoverSeries
  );

  const strongSectors = sectors.slice(0, 5);
  const csiStyle = macro.styleIndices.find((i) => i.code === '000300');
  const hotConcepts = analyzeHotConcepts(
    params.hotConceptInputs,
    macro.turnoverBillion,
    csiStyle?.pct1d ?? 0,
    params.prevHotConcepts
  );

  const nextDayPlan = generateNextDayPlan(macro, sentiment, sectors);

  return {
    generatedAt: formatUtc8IsoMinute(params.generatedAt),
    tradeDate: params.tradeDate,
    healthySectors: sectors.length,
    totalSectors: SHENWAN_31_SECTORS.length,
    macro,
    sentiment,
    strongSectors,
    sectors,
    rotationHistory5d,
    hotConcepts,
    nextDayPlan,
  };
}
