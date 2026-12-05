export type MarketId = 'usd' | 'us_equity' | 'cn_equity';

export type BenchmarkId = 'bench_sp500' | 'bench_ndx' | 'bench_csi300';

export type EasingDirection = 'up' | 'down';

export type LiquidityStatus =
  | 'ample'      // 宽松 (>= 75)
  | 'loose'      // 偏松 (60 - 74.9)
  | 'neutral'    // 中性 (40 - 59.9)
  | 'tight'      // 偏紧 (20 - 39.9)
  | 'stress';    // 预警 (< 20)

export type SeriesPoint = [string, number]; // [YYYY-MM-DD, value]

export type FrequencyType = '日度' | '周度' | '月度';

export interface AlertRule {
  operator: 'gt' | 'lt';
  threshold: number;
  message: string;
}

export interface IndicatorMeta {
  id: string;
  marketId: MarketId;
  name: string;
  shortName: string;
  englishName: string;
  unit: string;
  decimals: number;
  easingDirection: EasingDirection;
  weight: number;
  defaultBenchmark: BenchmarkId;
  frequency: FrequencyType;
  sourceLabel: string;
  formulaLabel: string;
  referenceLines?: { value: number; label: string; color?: string }[];
  alertRule?: AlertRule;
  definition: string;
  howToRead: string;
}

export interface BenchmarkMeta {
  id: BenchmarkId;
  name: string;
  shortName: string;
  symbol: string;
  unit: string;
  decimals: number;
}

export interface IndicatorSnapshot {
  id: string;
  marketId: MarketId;
  latestValue: number;
  latestDate: string;
  delta1d: number | null;
  delta1w: number | null;
  delta1m: number | null;
  easingPercentile3y: number;
  status: LiquidityStatus;
  sourceOk: boolean;
  sparkline: SeriesPoint[]; // Last ~30 observations for KPI card mini-chart
}

export interface MarketScore {
  marketId: MarketId;
  marketName: string;
  score: number;
  prevWeekScore: number;
  delta1w: number;
  status: LiquidityStatus;
  topEasingDriver: { id: string; name: string; percentile: number; delta1w: number | null } | null;
  topTighteningDriver: { id: string; name: string; percentile: number; delta1w: number | null } | null;
}

export interface LiquidityAlert {
  id: string;
  indicatorId: string;
  marketId: MarketId;
  indicatorName: string;
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  latestValue: number;
  unit: string;
  latestDate: string;
}

export type VixVxnQuadrant =
  | 'co_rising'
  | 'co_falling'
  | 'tech_stress_divergence'
  | 'tech_haven_divergence'
  | 'neutral';

export interface DivergenceZone {
  startDate: string;
  endDate: string;
  type: 'tech_stress_divergence' | 'tech_haven_divergence';
}

export interface VixVxnAnalysis {
  latestDate: string;
  vix: number;
  vxn: number;
  spread: number; // vxn - vix
  ratio: number;  // vxn / vix
  vixDelta5d: number | null;
  vxnDelta5d: number | null;
  vixDelta20d: number | null;
  vxnDelta20d: number | null;
  corr20d: number | null;
  spreadPercentile3y: number;
  spreadThreshold90: number;
  quadrant: VixVxnQuadrant;
  label: string;
  summary: string;
  styleImplication: string;
  divergenceZones: DivergenceZone[];
  recentSeries: {
    date: string;
    vix: number;
    vxn: number;
    spread: number;
  }[];
}

export interface MarketWeeklyReview {
  marketId: MarketId;
  marketName: string;
  score: number;
  prevWeekScore: number;
  delta1w: number;
  status: LiquidityStatus;
  topImprover: {
    id: string;
    name: string;
    latestValue: number;
    unit: string;
    delta1w: number | null;
    percentile: number;
  } | null;
  topTightener: {
    id: string;
    name: string;
    latestValue: number;
    unit: string;
    delta1w: number | null;
    percentile: number;
  } | null;
  narrative: string;
}

export type OutlookBias = 'bullish_easing' | 'neutral_watch' | 'cautious_tightening' | 'extreme_rebound_watch';

export interface NextWeekMarketOutlook {
  marketId: MarketId;
  marketName: string;
  bias: OutlookBias;
  biasLabel: string;
  confidence: '高' | '中';
  rationale: string;
  keyDriver: string;
}

export interface WatchlistItem {
  marketId: MarketId;
  indicatorId: string;
  indicatorName: string;
  currentValueText: string;
  triggerCondition: string;
  implication: string;
}

export interface WeeklyReport {
  weekId: string;
  dateRange: string;
  generatedAt: string;
  headline: string;
  executiveSummary: string;
  marketSnapshots: MarketScore[];
  marketReviews: MarketWeeklyReview[];
  vixVxnSummary: {
    quadrant: VixVxnQuadrant;
    label: string;
    vix: number;
    vxn: number;
    spread: number;
    vixDelta5d: number | null;
    vxnDelta5d: number | null;
    corr20d: number | null;
    spreadPercentile3y: number;
    commentary: string;
  } | null;
  nextWeekOutlook: NextWeekMarketOutlook[];
  watchlist: WatchlistItem[];
}

export interface SeriesFile {
  id: string;
  name: string;
  unit: string;
  updatedAt: string;
  points: SeriesPoint[];
}

export interface ManifestData {
  generatedAt: string;
  dataCutoffDate: string;
  totalIndicators: number;
  healthyIndicators: number;
  marketScores: MarketScore[];
  indicators: Record<string, IndicatorSnapshot>;
  benchmarks: Record<BenchmarkId, { latestValue: number; latestDate: string; delta1d: number | null; delta1w: number | null }>;
  alerts: LiquidityAlert[];
  vixVxn: VixVxnAnalysis | null;
}
