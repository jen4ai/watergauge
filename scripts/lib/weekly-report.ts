import { INDICATOR_MAP, INDICATORS, MARKET_META } from '../../src/config/indicators.js';
import type {
  IndicatorSnapshot,
  ManifestData,
  MarketId,
  MarketScore,
  MarketWeeklyReview,
  NextWeekMarketOutlook,
  OutlookBias,
  SeriesPoint,
  VixVxnAnalysis,
  WatchlistItem,
  WeeklyReport,
} from '../../src/types/liquidity.js';
import { computeEasingPercentile } from './analytics.js';
import { formatUtc8IsoMinute } from '../../src/utils/time.js';

function getIsoWeekInfo(dateStr: string): { weekId: string; rangeLabel: string } {
  const d = new Date(`${dateStr}T00:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  const thursday = new Date(d);
  thursday.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekId = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - dayNum + 1);
  const friday = new Date(monday);
  friday.setUTCDate(monday.getUTCDate() + 4);

  const fmt = (dt: Date) => dt.toISOString().slice(0, 10);
  return { weekId, rangeLabel: `${fmt(monday)} ~ ${fmt(friday)}` };
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function statusText(score: number): string {
  if (score >= 75) return '整体宽松';
  if (score >= 60) return '整体偏松';
  if (score >= 40) return '中性均衡';
  if (score >= 20) return '整体偏紧';
  return '明显收紧';
}

function formatDelta(val: number | null, decimals = 2, unit = ''): string {
  if (val === null) return '暂无';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}${unit ? ` ${unit}` : ''}`;
}

function buildMarketReview(
  scoreObj: MarketScore,
  snapshots: Record<string, IndicatorSnapshot>,
  seriesMap: Record<string, SeriesPoint[]>
): MarketWeeklyReview {
  const marketMetas = INDICATORS.filter((m) => m.marketId === scoreObj.marketId && snapshots[m.id]);

  const ranked = marketMetas.map((meta) => {
    const snap = snapshots[meta.id];
    const pts = seriesMap[meta.id] ?? [];
    const prevCutoff = addDays(snap.latestDate, -7);
    const prevPct = pts.some((p) => p[0] <= prevCutoff)
      ? computeEasingPercentile(pts, meta.easingDirection, 3, prevCutoff)
      : snap.easingPercentile3y;
    return {
      meta,
      snap,
      easingDelta: snap.easingPercentile3y - prevPct,
    };
  });

  const sortedByImprove = [...ranked].sort((a, b) => b.easingDelta - a.easingDelta);
  const best = sortedByImprove[0];
  const worst = sortedByImprove[sortedByImprove.length - 1];

  const topImprover = best
    ? {
        id: best.meta.id,
        name: best.meta.shortName,
        latestValue: best.snap.latestValue,
        unit: best.meta.unit,
        delta1w: best.snap.delta1w,
        percentile: best.snap.easingPercentile3y,
      }
    : null;

  const topTightener = worst
    ? {
        id: worst.meta.id,
        name: worst.meta.shortName,
        latestValue: worst.snap.latestValue,
        unit: worst.meta.unit,
        delta1w: worst.snap.delta1w,
        percentile: worst.snap.easingPercentile3y,
      }
    : null;

  const deltaText =
    scoreObj.delta1w >= 1.5
      ? `较上周改善 ${scoreObj.delta1w.toFixed(1)} 分`
      : scoreObj.delta1w <= -1.5
      ? `较上周回落 ${Math.abs(scoreObj.delta1w).toFixed(1)} 分`
      : '较上周基本持平';

  const improverText = topImprover
    ? `边际最宽松贡献来自【${topImprover.name}】（最新 ${topImprover.latestValue} ${topImprover.unit}，周变动 ${formatDelta(topImprover.delta1w, INDICATOR_MAP[topImprover.id].decimals)}，3年分位 ${topImprover.percentile}%）`
    : '';
  const tightenerText =
    topTightener && topTightener.id !== topImprover?.id
      ? `；主要拖累项为【${topTightener.name}】（最新 ${topTightener.latestValue} ${topTightener.unit}，周变动 ${formatDelta(topTightener.delta1w, INDICATOR_MAP[topTightener.id].decimals)}，3年分位 ${topTightener.percentile}%）`
      : '';

  const narrative = `本周${scoreObj.marketName}综合评分 ${scoreObj.score} 分（${statusText(scoreObj.score)}，${deltaText}）。${improverText}${tightenerText}。`;

  return {
    marketId: scoreObj.marketId,
    marketName: scoreObj.marketName,
    score: scoreObj.score,
    prevWeekScore: scoreObj.prevWeekScore,
    delta1w: scoreObj.delta1w,
    status: scoreObj.status,
    topImprover,
    topTightener,
    narrative,
  };
}

function buildMarketOutlook(
  marketId: MarketId,
  scores: Record<MarketId, MarketScore>,
  snapshots: Record<string, IndicatorSnapshot>,
  vixVxn: VixVxnAnalysis | null
): NextWeekMarketOutlook {
  const s = scores[marketId];
  let bias: OutlookBias = 'neutral_watch';
  let biasLabel = '中性震荡 · 观察边际变化';
  let confidence: '高' | '中' = '中';
  let rationale = '';
  let keyDriver = s.topEasingDriver?.name ?? '综合流动性因子';

  if (marketId === 'usd') {
    const netLiq = snapshots['usd_net_liquidity'];
    const sofr = snapshots['usd_sofr_iorb'];
    const tips = snapshots['usd_10y_real'];
    const netDelta1w = netLiq?.delta1w ?? 0;

    if (s.score < 22) {
      bias = 'extreme_rebound_watch';
      biasLabel = '极度偏紧 · 关注均值回归信号';
      rationale = `美元流动性得分已落入 ${s.score} 分极端收紧区，若 TGA 回落或 ON RRP 继续释放，下周存在技术性松动窗口；关注 SOFR-IORB（当前 ${sofr?.latestValue ?? '-'} bps）是否回落。`;
    } else if (s.delta1w >= 2 || (netDelta1w > 20 && (sofr?.latestValue ?? 0) <= 3)) {
      bias = 'bullish_easing';
      biasLabel = '延续宽松 · 准备金环境友好';
      confidence = s.delta1w >= 4 ? '高' : '中';
      keyDriver = '美联储净流动性 / 实际利率';
      rationale = `本周美元评分上升 ${s.delta1w} 分，美联储净流动性近周变动 ${formatDelta(netDelta1w, 1, '十亿美元')}，10Y 实际利率 ${tips?.latestValue ?? '-'}%，短端回购保持平稳，下周美元水龙头有望维持温和支撑。`;
    } else if (s.delta1w <= -2 || (sofr?.latestValue ?? 0) > 5) {
      bias = 'cautious_tightening';
      biasLabel = '警惕收紧 · 关注抽水压力';
      confidence = '高';
      keyDriver = 'TGA 抽水 / SOFR-IORB 利差';
      rationale = `本周美元评分回落 ${Math.abs(s.delta1w)} 分，SOFR-IORB 为 ${sofr?.latestValue ?? '-'} bps，净流动性近周变动 ${formatDelta(netDelta1w, 1, '十亿美元')}，下周需防范发债缴款或实际利率上行带来的边际抽水。`;
    } else {
      rationale = `美元流动性当前 ${s.score} 分（${statusText(s.score)}），周度波动温和，下周重点跟踪美联储周四资产负债表与 TGA 余额变化。`;
    }
  } else if (marketId === 'us_equity') {
    const usdScore = scores.usd;
    const vixTerm = snapshots['us_vix_term'];
    const move = snapshots['us_move'];

    if (s.score < 22 || (vixTerm && vixTerm.latestValue > 1.02)) {
      bias = 'extreme_rebound_watch';
      biasLabel = '波动冲击区 · 紧盯期限结构修复';
      confidence = '高';
      keyDriver = 'VIX/VIX3M 期限结构 & VIX/VXN';
      rationale = `美股流动性跌至 ${s.score} 分且短端波动承压（VIX/VIX3M=${vixTerm?.latestValue ?? '-'}），下周若 VIX/VIX3M 回落至 1.0 下方且美元水龙头（${usdScore.score}分）企稳，将触发空头回补与做市深度修复。`;
    } else if (vixVxn?.quadrant === 'tech_stress_divergence') {
      bias = 'cautious_tightening';
      biasLabel = '结构分化 · 警惕科技高切低';
      keyDriver = 'VXN - VIX 科技波动溢价';
      rationale = `当前 VIX/VXN 呈现“科技成长局部承压”背离（VXN-VIX=${vixVxn.spread} 点），即便大盘平稳，纳指与高估值科技股下周仍可能延续震荡消化。`;
    } else if (s.delta1w >= 2 && usdScore.delta1w >= 0) {
      bias = 'bullish_easing';
      biasLabel = '共振回暖 · 风险偏好占优';
      confidence = '高';
      keyDriver = 'NFCI 金融条件 + VIX/VXN 同向压制';
      rationale = `美股流动性周度改善 ${s.delta1w} 分且获美元端（周变动 ${formatDelta(usdScore.delta1w, 1)}）正向传导，MOVE 指数 ${move?.latestValue ?? '-'}，下周做市深度与机构风险预算有望延续友好。`;
    } else if (s.delta1w <= -2.5) {
      bias = 'cautious_tightening';
      biasLabel = '边际趋紧 · 控制杠杆敞口';
      keyDriver = s.topTighteningDriver?.name ?? '波动率抬升';
      rationale = `本周美股流动性回落 ${Math.abs(s.delta1w)} 分，叠加${s.topTighteningDriver?.name ?? '波动率'}走紧，下周宜观察隐含波动率能否迅速降温。`;
    } else {
      rationale = `美股流动性处于 ${s.score} 分（${statusText(s.score)}），${vixVxn ? `VIX/VXN 处于“${vixVxn.label}”，` : ''}下周预计以结构性轮动为主，留意广度 RSP/SPY 能否走强。`;
    }
  } else {
    // cn_equity
    const turnover = snapshots['cn_turnover'];
    const cnh = snapshots['cn_usdcnh'];
    const margin = snapshots['cn_margin_balance'];

    if (s.score < 22) {
      bias = 'extreme_rebound_watch';
      biasLabel = '缩量磨底区 · 关注放量拐点';
      keyDriver = '两市成交额 & 汇率企稳';
      rationale = `A股流动性处于 ${s.score} 分低分位（两市成交额 ${turnover?.latestValue ?? '-'} 亿元），筹码出清较为充分；下周核心观察成交额能否重返万亿以上以及政策增量信号。`;
    } else if (s.delta1w >= 2 && (turnover?.delta1w ?? 0) > 0) {
      bias = 'bullish_easing';
      biasLabel = '量能回暖 · 活跃度延续';
      confidence = s.delta1w >= 4 ? '高' : '中';
      keyDriver = '两市成交额 + 两融资金';
      rationale = `本周A股流动性提升 ${s.delta1w} 分，两市成交额（${turnover?.latestValue ?? '-'} 亿元）与两融余额（${margin?.latestValue ?? '-'} 亿元）形成正向配合，下周若离岸人民币（${cnh?.latestValue ?? '-'}）保持稳定，场内赚钱效应有望延续。`;
    } else if (s.delta1w <= -2 || (cnh && cnh.latestValue > 7.32)) {
      bias = 'cautious_tightening';
      biasLabel = '外部汇率/缩量压制 · 防御轮动';
      keyDriver = 'USD/CNH 汇率 & 成交额';
      rationale = `本周A股流动性走弱 ${Math.abs(s.delta1w)} 分（USD/CNH=${cnh?.latestValue ?? '-'}，成交额=${turnover?.latestValue ?? '-'} 亿元），外部强美元与场内缩量共振时，下周资金易向高股息防御板块收缩。`;
    } else {
      rationale = `A股流动性稳定在 ${s.score} 分（${statusText(s.score)}），场内成交额 ${turnover?.latestValue ?? '-'} 亿元，下周关注两融增量持续性与短端利率变化。`;
    }
  }

  return {
    marketId,
    marketName: MARKET_META[marketId].name,
    bias,
    biasLabel,
    confidence,
    rationale,
    keyDriver,
  };
}

function buildWatchlist(
  snapshots: Record<string, IndicatorSnapshot>,
  vixVxn: VixVxnAnalysis | null
): WatchlistItem[] {
  const items: WatchlistItem[] = [];

  const sofr = snapshots['usd_sofr_iorb'];
  if (sofr) {
    items.push({
      marketId: 'usd',
      indicatorId: sofr.id,
      indicatorName: 'SOFR - IORB 利差',
      currentValueText: `${sofr.latestValue} bps`,
      triggerCondition: sofr.latestValue > 5 ? '能否回落至 +3 bps 以下' : '是否突破 +5 bps 警戒线',
      implication: '检验美国银行间准备金是否出现实质性摩擦',
    });
  }

  const netLiq = snapshots['usd_net_liquidity'];
  if (netLiq) {
    items.push({
      marketId: 'usd',
      indicatorId: netLiq.id,
      indicatorName: '美联储净流动性',
      currentValueText: `${netLiq.latestValue} 十亿美元`,
      triggerCondition: `周变动能否维持正增长（上周 ${formatDelta(netLiq.delta1w, 1, 'B')}）`,
      implication: '决定全球美元风险资产中长期估值底座',
    });
  }

  if (vixVxn) {
    items.push({
      marketId: 'us_equity',
      indicatorId: 'us_vxn_vix_spread',
      indicatorName: 'VIX / VXN 联动与利差',
      currentValueText: `VIX ${vixVxn.vix} / VXN ${vixVxn.vxn} (差 ${vixVxn.spread})`,
      triggerCondition: `关注利差是否突破 ${vixVxn.spreadThreshold90} 点 (90%分位) 或出现双升共振`,
      implication: '识别科技成长杀估值（背离A）与全面去杠杆（同向上行）',
    });
  }

  const vixTerm = snapshots['us_vix_term'];
  if (vixTerm) {
    items.push({
      marketId: 'us_equity',
      indicatorId: vixTerm.id,
      indicatorName: 'VIX / VIX3M 期限结构',
      currentValueText: `${vixTerm.latestValue}`,
      triggerCondition: vixTerm.latestValue >= 1 ? '何时回落跌破 1.00 解除倒挂' : '是否向 1.00 逼近倒挂',
      implication: '短期踩踏风险与情绪见底的核心择时参考',
    });
  }

  const turnover = snapshots['cn_turnover'];
  if (turnover) {
    items.push({
      marketId: 'cn_equity',
      indicatorId: turnover.id,
      indicatorName: 'A股两市日成交额',
      currentValueText: `${turnover.latestValue} 亿元`,
      triggerCondition: turnover.latestValue < 10000 ? '能否放量重返 10,000 亿元上方' : '能否维持在 12,000 - 15,000 亿元活跃区',
      implication: '区分A股趋势普涨与存量缩量博弈的关键水位',
    });
  }

  const cnh = snapshots['cn_usdcnh'];
  if (cnh) {
    const cnhTrigger =
      cnh.latestValue < 6.85
        ? '观察 6.60 - 6.80 升值区间能否延续（若反弹破 6.85 需留意汇率脉冲）'
        : cnh.latestValue > 7.25
        ? '紧盯 7.32 上方承压位与稳汇率政策干预信号'
        : '观察 7.00 - 7.25 区间突破方向';
    items.push({
      marketId: 'cn_equity',
      indicatorId: cnh.id,
      indicatorName: '离岸人民币 USD/CNH',
      currentValueText: `${cnh.latestValue}`,
      triggerCondition: cnhTrigger,
      implication: '影响外资配置偏好与国内货币宽松节奏',
    });
  }

  return items.slice(0, 6);
}

export function generateWeeklyReport(
  manifest: ManifestData,
  seriesMap: Record<string, SeriesPoint[]>
): WeeklyReport {
  const { weekId, rangeLabel } = getIsoWeekInfo(manifest.dataCutoffDate);
  const scoresByMarket = Object.fromEntries(
    manifest.marketScores.map((m) => [m.marketId, m])
  ) as Record<MarketId, MarketScore>;

  const marketReviews = manifest.marketScores.map((s) =>
    buildMarketReview(s, manifest.indicators, seriesMap)
  );

  const nextWeekOutlook: NextWeekMarketOutlook[] = (['usd', 'us_equity', 'cn_equity'] as MarketId[]).map(
    (id) => buildMarketOutlook(id, scoresByMarket, manifest.indicators, manifest.vixVxn)
  );

  const avgScore =
    manifest.marketScores.reduce((acc, s) => acc + s.score, 0) / Math.max(1, manifest.marketScores.length);
  const avgDelta =
    manifest.marketScores.reduce((acc, s) => acc + s.delta1w, 0) / Math.max(1, manifest.marketScores.length);

  const usdS = scoresByMarket.usd;
  const usS = scoresByMarket.us_equity;
  const cnS = scoresByMarket.cn_equity;

  const tone =
    avgDelta >= 1.5
      ? '全球流动性边际改善'
      : avgDelta <= -1.5
      ? '全球流动性边际趋紧'
      : '三地流动性分化震荡';

  const headline = `${weekId} 周度观察：${tone}（美元 ${usdS.score} · 美股 ${usS.score} · A股 ${cnS.score}）`;

  const vixVxnText = manifest.vixVxn
    ? `美股波动率方面，VIX 与 VXN 当前呈现「${manifest.vixVxn.label}」（${manifest.vixVxn.summary.replace(/。$/, '')}）。`
    : '';

  const alertText =
    manifest.alerts.length > 0
      ? `本期共触发 ${manifest.alerts.length} 项预警信号，首推关注【${manifest.alerts[0].indicatorName}】。`
      : '本期暂未触发极端结构警戒线，整体处于可控运行区间。';

  const executiveSummary =
    `截至 ${manifest.dataCutoffDate}，全球三地综合流动性均值为 ${avgScore.toFixed(1)} 分（周变动 ${formatDelta(avgDelta, 1)} 分）。` +
    `其中美元流动性 ${usdS.score} 分（${formatDelta(usdS.delta1w, 1)}）、美股流动性 ${usS.score} 分（${formatDelta(usS.delta1w, 1)}）、A股流动性 ${cnS.score} 分（${formatDelta(cnS.delta1w, 1)}）。` +
    vixVxnText +
    alertText;

  const vixVxnSummary = manifest.vixVxn
    ? {
        quadrant: manifest.vixVxn.quadrant,
        label: manifest.vixVxn.label,
        vix: manifest.vixVxn.vix,
        vxn: manifest.vixVxn.vxn,
        spread: manifest.vixVxn.spread,
        vixDelta5d: manifest.vixVxn.vixDelta5d,
        vxnDelta5d: manifest.vixVxn.vxnDelta5d,
        corr20d: manifest.vixVxn.corr20d,
        spreadPercentile3y: manifest.vixVxn.spreadPercentile3y,
        commentary: `${manifest.vixVxn.summary} ${manifest.vixVxn.styleImplication}`,
      }
    : null;

  return {
    weekId,
    dateRange: rangeLabel,
    generatedAt: formatUtc8IsoMinute(manifest.generatedAt),
    headline,
    executiveSummary,
    marketSnapshots: manifest.marketScores,
    marketReviews,
    vixVxnSummary,
    nextWeekOutlook,
    watchlist: buildWatchlist(manifest.indicators, manifest.vixVxn),
  };
}

export function upsertWeeklyReports(existing: WeeklyReport[], current: WeeklyReport): WeeklyReport[] {
  const map = new Map<string, WeeklyReport>();
  for (const r of existing) {
    map.set(r.weekId, r);
  }
  map.set(current.weekId, current);
  return Array.from(map.values())
    .sort((a, b) => b.weekId.localeCompare(a.weekId))
    .slice(0, 52);
}
