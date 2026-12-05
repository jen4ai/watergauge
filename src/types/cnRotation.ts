export type SectorStyleGroup =
  | 'tech_growth'
  | 'cyclical_resource'
  | 'manufacturing_new_energy'
  | 'consumer_health'
  | 'finance_property'
  | 'dividend_utility';

export type RotationQuadrant = 'leading' | 'improving' | 'weakening' | 'lagging';

export type VolumePricePattern =
  | 'breakout_volume'
  | 'healthy_uptrend'
  | 'pullback_support'
  | 'stagnant_distribution'
  | 'weak_decline'
  | 'consolidation';

export type SentimentCycle =
  | 'freezing_trial'
  | 'repair_rebound'
  | 'main_euphoria'
  | 'divergence_ebb';

export type MacroWaterLevel = 'expanding' | 'stock_game' | 'shrinking_defense';

export interface SectorDailyBar {
  date: string;
  close: number;
  ma5: number | null;
  ma20: number | null;
  turnoverBillion: number;
  mainFlowBillion: number;
}

export interface SectorMetrics {
  code: string;
  name: string;
  styleGroup: SectorStyleGroup;
  styleLabel: string;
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
  volumePricePattern: VolumePricePattern;
  volumePriceLabel: string;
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
  limitUpCount: number;
  leaderName: string;
  leaderCode: string;
  leaderPct: number;
  compositeScore: number;
  subScores: {
    flow: number;
    momentum: number;
    breadthSentiment: number;
    rotationHealth: number;
  };
  crowdingPenalty: number;
  overheated: boolean;
  quadrant: RotationQuadrant;
  quadrantLabel: string;
  rrgX: number;
  rrgY: number;
  analysisNote: string;
  recentSeries: SectorDailyBar[];
}

export interface MarketSentimentSnapshot {
  tradeDate: string;
  prevTradeDate: string;
  advancers: number;
  decliners: number;
  flat: number;
  advanceRatioPct: number;
  limitUpCount: number;
  limitDownCount: number;
  brokenLimitCount: number;
  strongStockCount: number;
  sealRatePct: number;
  ztDtRatio: number;
  maxConsecutiveBoard: number;
  consecutiveBoardCount: number;
  prevZtCount: number;
  promotionRatePct: number;
  temperature: number;
  cycle: SentimentCycle;
  cycleLabel: string;
  cycleSummary: string;
}

export interface StyleIndexSnapshot {
  code: string;
  name: string;
  close: number;
  pct1d: number;
  pct5d: number;
  pct20d: number;
  turnoverBillion: number;
}

export interface MacroLiquidityContext {
  turnoverBillion: number;
  turnoverMa5Billion: number;
  turnoverMa20Billion: number;
  volumeExpansionRatio: number;
  waterLevel: MacroWaterLevel;
  waterLevelLabel: string;
  marginBalanceBillion: number | null;
  marginDelta5dBillion: number | null;
  cnLiquidityScore: number | null;
  dominantStyleLabel: string;
  styleIndices: StyleIndexSnapshot[];
}

export interface DailyRotationRow {
  date: string;
  topSectors: {
    code: string;
    name: string;
    pct1d: number;
    turnoverSharePct: number;
  }[];
}

export interface ConceptScaleAndSustainability {
  potentialScale: {
    stockCount: number;
    turnoverBillion: number;
    marketTurnoverSharePct: number;
    totalMarketCapTrillion: number;
    floatMarketCapTrillion: number;
    capacityTier: 'mega_mainline' | 'medium_rotation' | 'small_thematic';
    capacityLabel: string;
    summary: string;
  };
  sustainability: {
    score: number;
    tier: 'high' | 'medium' | 'low';
    tierLabel: string;
    factors: {
      label: string;
      score: number;
      detail: string;
    }[];
    verdict: string;
    nextDayWatch: string;
  };
}

export interface HotConceptItem {
  rank: number;
  code: string;
  name: string;
  pct1d: number;
  pct3d: number;
  pct5d: number;
  turnoverBillion: number;
  turnoverRate: number;
  volumeRatio10d: number;
  mainFlow1dBillion: number;
  mainFlow3dBillion: number;
  mainFlowRatio1dPct: number;
  advancers: number;
  decliners: number;
  breadthPct: number;
  leaderName: string;
  leaderCode: string;
  leaderPct: number;
  hotScore: number;
  isNewTop3: boolean;
  isBrandNewToTop6: boolean;
  prevRank: number | null;
  newEntryReason: string | null;
  scaleAndSustainability: ConceptScaleAndSustainability | null;
}

export interface NextDayActionItem {
  code: string;
  name: string;
  quadrantLabel: string;
  score: number;
  tacticTag: string;
  rationale: string;
  entryOrRiskCondition: string;
}

export type NextDayStance =
  | 'attack_mainline'
  | 'buy_dip_rotation'
  | 'trim_weak_keep_strong'
  | 'defensive_watch';

export interface NextDayPlan {
  targetSessionLabel: string;
  stance: NextDayStance;
  stanceLabel: string;
  suggestedPositionRange: string;
  headline: string;
  coreLogic: string;
  priorityFocus: NextDayActionItem[];
  rotationWatchlist: NextDayActionItem[];
  avoidOrTrim: NextDayActionItem[];
  openingTriggers: {
    title: string;
    condition: string;
    meaning: string;
  }[];
}

export interface CnSectorRotationData {
  generatedAt: string;
  tradeDate: string;
  healthySectors: number;
  totalSectors: number;
  macro: MacroLiquidityContext;
  sentiment: MarketSentimentSnapshot;
  strongSectors: SectorMetrics[];
  sectors: SectorMetrics[];
  rotationHistory5d: DailyRotationRow[];
  hotConcepts: HotConceptItem[];
  nextDayPlan: NextDayPlan;
}

export interface CnAiBriefSource {
  title: string;
  url: string;
}

export interface CnAiConceptInsight {
  name: string;
  catalyst: string;
  scaleJudgment: string;
  sustainabilityJudgment: string;
}

export interface CnAiDailyBrief {
  generatedAt: string;
  tradeDate: string;
  model: string;
  searchGrounded: boolean;
  headline: string;
  marketDiagnosis: string;
  strongSectorAnalysis: string;
  newTop3ConceptInsights: CnAiConceptInsight[];
  nextDayStrategy: {
    positionAdvice: string;
    coreTactics: string;
    focusDirections: string[];
    riskWarnings: string[];
  };
  catalystsAndNews: string[];
  searchQueries: string[];
  sources: CnAiBriefSource[];
}
