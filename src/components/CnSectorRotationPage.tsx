import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowRight,
  BarChart2,
  Bot,
  Compass,
  ExternalLink,
  Flame,
  Gauge,
  Globe,
  Layers,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { STYLE_GROUP_META } from '../config/cnSectors';
import type {
  CnAiDailyBrief,
  CnSectorRotationData,
  HotConceptItem,
  MacroWaterLevel,
  NextDayStance,
  RotationQuadrant,
  SectorMetrics,
  SectorStyleGroup,
  SentimentCycle,
  VolumePricePattern,
} from '../types/cnRotation';
import { formatSigned, formatSyncTime, formatSyncTimeShort } from '../utils/format';
import type { NavTab } from './Navbar';

const SectorRotationScatter = lazy(() => import('./SectorRotationScatter'));
const SectorPriceFlowChart = lazy(() => import('./SectorPriceFlowChart'));

interface CnSectorRotationPageProps {
  loadCnRotation: () => Promise<CnSectorRotationData>;
  loadCnAiBrief?: () => Promise<CnAiDailyBrief | null>;
  onNavigate: (tab: NavTab, indicatorId?: string) => void;
}

type SortKey =
  | 'compositeScore'
  | 'pct1d'
  | 'pct5d'
  | 'volumeRatio20d'
  | 'turnoverSharePct'
  | 'mainFlow5dBillion'
  | 'breadthPct';

// 国内A股色彩规范：红涨绿跌、主力净流入红、净流出绿
function cnChangeTextClass(val: number): string {
  if (val > 0) return 'text-red-600';
  if (val < 0) return 'text-emerald-600';
  return 'text-slate-600';
}

function cnChangeBgBadgeClass(val: number): string {
  if (val > 0) return 'border-red-200 bg-red-50 text-red-700';
  if (val < 0) return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

function quadrantBadgeClass(q: RotationQuadrant): string {
  switch (q) {
    case 'leading':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'improving':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'weakening':
      return 'border-indigo-200 bg-indigo-50 text-indigo-700';
    case 'lagging':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
}

function volumePriceBadgeClass(pattern: VolumePricePattern): string {
  switch (pattern) {
    case 'breakout_volume':
      return 'border-red-200 bg-red-50/80 text-red-700';
    case 'healthy_uptrend':
      return 'border-rose-200 bg-rose-50/70 text-rose-700';
    case 'pullback_support':
      return 'border-amber-200 bg-amber-50/80 text-amber-800';
    case 'stagnant_distribution':
      return 'border-purple-200 bg-purple-50 text-purple-700';
    case 'weak_decline':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'consolidation':
    default:
      return 'border-slate-200 bg-slate-100 text-slate-700';
  }
}

function sentimentCycleBadge(cycle: SentimentCycle): { cls: string; barColor: string } {
  switch (cycle) {
    case 'main_euphoria':
      return { cls: 'border-red-200 bg-red-50 text-red-700', barColor: '#DC2626' };
    case 'repair_rebound':
      return { cls: 'border-amber-200 bg-amber-50 text-amber-800', barColor: '#D97706' };
    case 'divergence_ebb':
      return { cls: 'border-indigo-200 bg-indigo-50 text-indigo-700', barColor: '#4F46E5' };
    case 'freezing_trial':
      return { cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', barColor: '#059669' };
  }
}

function waterLevelBadge(level: MacroWaterLevel): string {
  switch (level) {
    case 'expanding':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'stock_game':
      return 'border-amber-200 bg-amber-50 text-amber-800';
    case 'shrinking_defense':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
}

function stanceBadge(stance: NextDayStance): { cls: string; borderLeft: string } {
  switch (stance) {
    case 'attack_mainline':
      return { cls: 'border-red-200 bg-red-50 text-red-700', borderLeft: 'border-l-red-500' };
    case 'buy_dip_rotation':
      return { cls: 'border-amber-200 bg-amber-50 text-amber-800', borderLeft: 'border-l-amber-500' };
    case 'trim_weak_keep_strong':
      return { cls: 'border-indigo-200 bg-indigo-50 text-indigo-700', borderLeft: 'border-l-indigo-500' };
    case 'defensive_watch':
      return { cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', borderLeft: 'border-l-emerald-500' };
  }
}

export function CnSectorRotationPage({ loadCnRotation, loadCnAiBrief, onNavigate }: CnSectorRotationPageProps) {
  const [data, setData] = useState<CnSectorRotationData | null>(null);
  const [aiBrief, setAiBrief] = useState<CnAiDailyBrief | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedSectorCode, setSelectedSectorCode] = useState<string>('');
  const [styleFilter, setStyleFilter] = useState<'all' | SectorStyleGroup>('all');
  const [quadrantFilter, setQuadrantFilter] = useState<'all' | RotationQuadrant>('all');
  const [sortKey, setSortKey] = useState<SortKey>('compositeScore');
  const [sortAsc, setSortAsc] = useState(false);

  const drilldownRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    loadCnRotation()
      .then((res) => {
        if (!active) return;
        setData(res);
        setSelectedSectorCode(res.strongSectors[0]?.code ?? res.sectors[0]?.code ?? '');
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : String(err));
        setLoading(false);
      });

    if (loadCnAiBrief) {
      loadCnAiBrief()
        .then((brief) => {
          if (active && brief) setAiBrief(brief);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [loadCnRotation, loadCnAiBrief]);

  const selectedSector = useMemo(() => {
    if (!data) return null;
    return (
      data.sectors.find((s) => s.code === selectedSectorCode) ??
      data.strongSectors[0] ??
      data.sectors[0] ??
      null
    );
  }, [data, selectedSectorCode]);

  const filteredAndSortedSectors = useMemo(() => {
    if (!data) return [];
    const filtered = data.sectors.filter((s) => {
      if (styleFilter !== 'all' && s.styleGroup !== styleFilter) return false;
      if (quadrantFilter !== 'all' && s.quadrant !== quadrantFilter) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      return sortAsc ? av - bv : bv - av;
    });
  }, [data, styleFilter, quadrantFilter, sortKey, sortAsc]);

  const handleSelectSector = (code: string, scrollToChart = false) => {
    setSelectedSectorCode(code);
    if (scrollToChart && drilldownRef.current) {
      drilldownRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="research-card h-32 animate-pulse bg-slate-100/80" />
        <div className="research-card h-56 animate-pulse bg-slate-100/80" />
        <div className="research-card h-72 animate-pulse bg-slate-100/80" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="research-card p-6 text-center">
        <h2 className="text-base font-bold text-slate-900">A股板块轮动数据暂不可用</h2>
        <p className="mt-2 text-sm text-red-600">{error ?? 'cn-sector-rotation.json 不存在'}</p>
        <p className="mt-2 text-xs text-slate-500">
          请执行 <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run fetch-data</code> 生成板块轮动与情绪数据。
        </p>
      </div>
    );
  }

  const { macro, sentiment, strongSectors, hotConcepts, nextDayPlan, rotationHistory5d } = data;
  const sentStyle = sentimentCycleBadge(sentiment.cycle);
  const stanceStyle = stanceBadge(nextDayPlan.stance);
  const newTop3Concepts = hotConcepts.filter((c) => c.isNewTop3 && c.scaleAndSustainability);

  return (
    <div className="space-y-6">
      {/* Header & Domestic Color Legend */}
      <section className="research-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
              <Flame className="h-3.5 w-3.5 text-red-400" />
              A股板块流动性与轮动动向
            </span>
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
              交易日 {data.tradeDate} · 申万一级 {data.healthySectors}/{data.totalSectors} · 更新 {formatSyncTimeShort(data.generatedAt)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50/70 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
              <span className="h-2 w-2 rounded-full bg-red-600" />
              <span className="text-red-700">红涨 / 净流入</span>
              <span className="text-slate-300">|</span>
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              <span className="text-emerald-700">绿跌 / 净流出</span>
            </span>
          </div>
          <p className="text-xs text-slate-500 sm:text-sm">
            融合场内量能水位、主力资金流向、量价趋势形态与短线情绪温度，定位强势主线并生成次日交易计划
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('cn_equity')}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100"
        >
          <span>查看A股宏观流动性</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Section 1: Macro Water Level + Short-term Sentiment Cockpit */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Left 5 cols: Macro Water Level & Style */}
        <div className="research-card flex flex-col justify-between p-4 sm:p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-bold text-slate-900">一、场内资金水位与主导风格</h2>
              </div>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${waterLevelBadge(macro.waterLevel)}`}>
                {macro.waterLevelLabel}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500">两市成交额 / 20日均额</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-slate-900">
                    {macro.turnoverBillion.toLocaleString('en-US')}
                  </span>
                  <span className="text-xs text-slate-500">亿</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  MA20 {macro.turnoverMa20Billion.toLocaleString('en-US')} 亿 · 量比{' '}
                  <strong className={cnChangeTextClass(macro.volumeExpansionRatio - 1)}>
                    {macro.volumeExpansionRatio}x
                  </strong>
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <div className="text-[11px] text-slate-500">两融余额 / 5日变化</div>
                <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-xl font-bold text-slate-900">
                    {macro.marginBalanceBillion !== null ? macro.marginBalanceBillion.toLocaleString('en-US') : '--'}
                  </span>
                  <span className="text-xs text-slate-500">亿</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  5日变化{' '}
                  <strong className={cnChangeTextClass(macro.marginDelta5dBillion ?? 0)}>
                    {macro.marginDelta5dBillion !== null ? `${formatSigned(macro.marginDelta5dBillion, 1)} 亿` : '--'}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Style Index Strip */}
          <div className="mt-4 border-t border-slate-100 pt-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-1 text-xs">
              <span className="font-semibold text-slate-700">风格指数强弱对比 (当日 / 5日)</span>
              <span className="text-[11px] font-medium text-indigo-700">{macro.dominantStyleLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {macro.styleIndices.map((idx) => (
                <div key={idx.code} className="rounded-lg border border-slate-100 bg-slate-50/60 px-2 py-1.5 text-center">
                  <div className="truncate text-[11px] font-semibold text-slate-700">{idx.name}</div>
                  <div className={`mt-0.5 text-xs font-bold tabular-nums ${cnChangeTextClass(idx.pct1d)}`}>
                    {formatSigned(idx.pct1d, 2)}%
                  </div>
                  <div className={`text-[10px] tabular-nums ${cnChangeTextClass(idx.pct5d)}`}>
                    5日 {formatSigned(idx.pct5d, 1)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 7 cols: Short-term Sentiment Temperature & Cycle */}
        <div className="research-card flex flex-col justify-between p-4 sm:p-5 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-slate-700" />
                <h2 className="text-sm font-bold text-slate-900">二、短线市场情绪温度与周期阶段</h2>
              </div>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sentStyle.cls}`}>
                {sentiment.cycleLabel} · {sentiment.temperature} 分
              </span>
            </div>

            {/* Temperature Bar */}
            <div className="mt-3">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.max(4, sentiment.temperature))}%`,
                    backgroundColor: sentStyle.barColor,
                  }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                <span>0 冰点试错</span>
                <span>35 修复/分歧</span>
                <span>65 主升亢奋</span>
                <span>100 过热一致</span>
              </div>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-slate-600 sm:text-sm">{sentiment.cycleSummary}</p>
          </div>

          {/* 6 Sentiment Metrics */}
          <div className="mt-4 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-3 sm:grid-cols-6">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">涨跌家数</div>
              <div className="mt-1 text-xs font-bold tabular-nums">
                <span className="text-red-600">{sentiment.advancers}</span>
                <span className="mx-0.5 text-slate-300">/</span>
                <span className="text-emerald-600">{sentiment.decliners}</span>
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">上涨 {sentiment.advanceRatioPct}%</div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">涨停 / 跌停</div>
              <div className="mt-1 text-xs font-bold tabular-nums">
                <span className="text-red-600">{sentiment.limitUpCount}</span>
                <span className="mx-0.5 text-slate-300">/</span>
                <span className="text-emerald-600">{sentiment.limitDownCount}</span>
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">比值 {sentiment.ztDtRatio}</div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">封板率</div>
              <div className={`mt-1 text-sm font-bold tabular-nums ${sentiment.sealRatePct >= 65 ? 'text-red-600' : 'text-slate-800'}`}>
                {sentiment.sealRatePct}%
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">炸板 {sentiment.brokenLimitCount} 家</div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">最高连板</div>
              <div className="mt-1 text-sm font-bold text-red-600 tabular-nums">
                {sentiment.maxConsecutiveBoard} 板
              </div>
              <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">连板 {sentiment.consecutiveBoardCount} 家</div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">昨日涨停晋级</div>
              <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">{sentiment.promotionRatePct}%</div>
              <div className="mt-0.5 text-[10px] text-slate-500 tabular-nums">昨涨停 {sentiment.prevZtCount}</div>
            </div>

            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-center">
              <div className="text-[11px] text-slate-500">短线强势股</div>
              <div className="mt-1 text-sm font-bold text-slate-900 tabular-nums">{sentiment.strongStockCount}</div>
              <div className="mt-0.5 text-[10px] text-slate-500">情绪活跃池</div>
            </div>
          </div>
        </div>
      </section>

      {/* Optional AI Daily Research Brief (Cloud Gemini + Search Grounding) */}
      {aiBrief && (
        <section className="research-card border-l-4 border-l-indigo-600 p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-3.5 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white">
                <Bot className="h-3.5 w-3.5" />
                Gemini AI 盘后深度研判
              </span>
              <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                {aiBrief.model}
              </span>
              {aiBrief.searchGrounded ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                  <Globe className="h-3 w-3" />
                  已联网检索新闻催化
                </span>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  纯盘面 AI 推演
                </span>
              )}
              <span
                className={`rounded-full border px-2 py-0.5 text-[11px] font-medium tabular-nums ${
                  aiBrief.tradeDate === data.tradeDate
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-amber-200 bg-amber-50 text-amber-800'
                }`}
              >
                {aiBrief.tradeDate === data.tradeDate
                  ? `最新交易日同步 (${aiBrief.tradeDate})`
                  : `参考旧档 (${aiBrief.tradeDate})`}
              </span>
            </div>
            <span className="text-[11px] text-slate-400 tabular-nums">
              生成：{formatSyncTime(aiBrief.generatedAt)}
            </span>
          </div>

          <h3 className="mt-3 text-base font-bold text-slate-900">{aiBrief.headline}</h3>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <div className="text-xs font-bold text-slate-800">大盘量能与情绪诊断</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 sm:text-sm">{aiBrief.marketDiagnosis}</p>
            </div>
            <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
              <div className="text-xs font-bold text-slate-800">强势板块主线 vs 轮动辨析</div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-700 sm:text-sm">
                {aiBrief.strongSectorAnalysis}
              </p>
            </div>
          </div>

          {aiBrief.catalystsAndNews.length > 0 && (
            <div className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3">
              <div className="text-xs font-bold text-indigo-900">今日核心消息面 / 政策催化线索</div>
              <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
                {aiBrief.catalystsAndNews.map((item, i) => (
                  <li key={i} className="flex items-start gap-1.5">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {aiBrief.newTop3ConceptInsights.length > 0 && (
            <div className="mt-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">AI 新进前三热门概念催化与持续性点评</div>
              <div className="grid gap-3 md:grid-cols-3">
                {aiBrief.newTop3ConceptInsights.map((c) => (
                  <div key={c.name} className="rounded-xl border border-red-100 bg-red-50/30 p-3 text-xs">
                    <div className="font-bold text-slate-900">{c.name}</div>
                    <div className="mt-1.5 text-slate-700">
                      <span className="font-semibold text-red-700">催化：</span>
                      {c.catalyst}
                    </div>
                    <div className="mt-1 text-slate-700">
                      <span className="font-semibold text-indigo-700">规模：</span>
                      {c.scaleJudgment}
                    </div>
                    <div className="mt-1 text-slate-700">
                      <span className="font-semibold text-slate-900">持续性：</span>
                      {c.sustainabilityJudgment}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">AI 次日战术推演</span>
              <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                {aiBrief.nextDayStrategy.positionAdvice}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
              {aiBrief.nextDayStrategy.coreTactics}
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <div className="text-[11px] font-bold text-red-700">重点关注方向</div>
                <ul className="mt-1 space-y-1 text-xs text-slate-700">
                  {aiBrief.nextDayStrategy.focusDirections.map((d, i) => (
                    <li key={i}>• {d}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-[11px] font-bold text-emerald-700">主要风险警示</div>
                <ul className="mt-1 space-y-1 text-xs text-slate-700">
                  {aiBrief.nextDayStrategy.riskWarnings.map((w, i) => (
                    <li key={i}>• {w}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {aiBrief.sources.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
              <span className="font-medium">联网信源：</span>
              {aiBrief.sources.map((src) => (
                <a
                  key={src.url}
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex max-w-[240px] items-center gap-1 truncate rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-600 hover:border-indigo-300 hover:text-indigo-700"
                  title={src.title}
                >
                  <span className="truncate">{src.title}</span>
                  <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 2: Next-Day Tactical Action Plan */}
      <section className={`research-card border-l-4 p-4 sm:p-5 ${stanceStyle.borderLeft}`}>
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Target className="h-4 w-4 text-slate-800" />
              <h2 className="text-base font-bold text-slate-900">三、{nextDayPlan.targetSessionLabel}</h2>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stanceStyle.cls}`}>
                {nextDayPlan.stanceLabel}
              </span>
              {!aiBrief && (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500">
                  量化规则模式 · 云端配置 GEMINI_API_KEY 后自动叠加每日 AI 联网研判
                </span>
              )}
            </div>
            <div className="text-sm font-semibold text-slate-800">{nextDayPlan.headline}</div>
            <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">{nextDayPlan.coreLogic}</p>
          </div>

          <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-center">
            <div className="text-[11px] font-medium text-slate-500">次日建议参考仓位</div>
            <div className="mt-0.5 text-2xl font-bold text-slate-900 tabular-nums">
              {nextDayPlan.suggestedPositionRange}
            </div>
          </div>
        </div>

        {/* 3 Action Columns */}
        <div className="mt-4 grid gap-4 lg:grid-cols-3">
          {/* Column 1: Priority Focus */}
          <div className="rounded-xl border border-red-100 bg-red-50/30 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-red-800">优先关注 · 核心主线低吸 / 承接</span>
              <span className="text-[11px] text-red-600">{nextDayPlan.priorityFocus.length} 项</span>
            </div>
            <div className="space-y-2.5">
              {nextDayPlan.priorityFocus.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleSelectSector(item.code, true)}
                  className="w-full rounded-lg border border-red-100 bg-white p-2.5 text-left transition hover:border-red-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{item.name}</span>
                      <span className="rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                        {item.tacticTag}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-red-600 tabular-nums">{item.score} 分</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{item.rationale}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-800">执行：{item.entryOrRiskCondition}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Column 2: Rotation Watchlist */}
          <div className="rounded-xl border border-amber-100 bg-amber-50/30 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900">潜伏轮动 · 高切低备选</span>
              <span className="text-[11px] text-amber-700">{nextDayPlan.rotationWatchlist.length} 项</span>
            </div>
            <div className="space-y-2.5">
              {nextDayPlan.rotationWatchlist.length > 0 ? (
                nextDayPlan.rotationWatchlist.map((item) => (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => handleSelectSector(item.code, true)}
                    className="w-full rounded-lg border border-amber-100 bg-white p-2.5 text-left transition hover:border-amber-300"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-slate-900">{item.name}</span>
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {item.tacticTag}
                        </span>
                      </div>
                      <span className="text-xs font-bold text-amber-700 tabular-nums">{item.score} 分</span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{item.rationale}</p>
                    <p className="mt-1 text-[11px] font-medium text-slate-800">执行：{item.entryOrRiskCondition}</p>
                  </button>
                ))
              ) : (
                <div className="rounded-lg border border-amber-100 bg-white p-3 text-xs text-slate-500">
                  当前缺乏低拥挤度且主力明显回流的潜伏方向，建议优先聚焦主线或观望。
                </div>
              )}
            </div>
          </div>

          {/* Column 3: Avoid or Trim */}
          <div className="rounded-xl border border-emerald-100 bg-emerald-50/30 p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-900">回避与兑现 · 过热或弱势警示</span>
              <span className="text-[11px] text-emerald-700">{nextDayPlan.avoidOrTrim.length} 项</span>
            </div>
            <div className="space-y-2.5">
              {nextDayPlan.avoidOrTrim.map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleSelectSector(item.code, true)}
                  className="w-full rounded-lg border border-emerald-100 bg-white p-2.5 text-left transition hover:border-emerald-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900">{item.name}</span>
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                        {item.tacticTag}
                      </span>
                    </div>
                    <span className="text-xs font-bold text-slate-600 tabular-nums">{item.score} 分</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{item.rationale}</p>
                  <p className="mt-1 text-[11px] font-medium text-slate-800">风控：{item.entryOrRiskCondition}</p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Opening Triggers */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-800">
            <ShieldAlert className="h-3.5 w-3.5 text-indigo-600" />
            <span>次日早盘开盘盯盘触发条件 (Opening Triggers)</span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {nextDayPlan.openingTriggers.map((t) => (
              <div key={t.title} className="rounded-lg border border-slate-200/80 bg-white p-2.5">
                <div className="text-xs font-bold text-slate-900">{t.title}</div>
                <div className="mt-1 text-[11px] font-medium text-indigo-700">{t.condition}</div>
                <div className="mt-1 text-[11px] text-slate-500">{t.meaning}</div>
              </div>
            ))}
          </div>
          <div className="mt-2.5 text-[11px] text-slate-400">
            注：以上建议由量价、资金流与情绪周期量化规则自动生成，仅供盘后复盘与盯盘辅助参考，不构成任何投资建议。
          </div>
        </div>
      </section>

      {/* Section 3: Short-Term Strong Sectors (Top 5) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-red-600" />
            <h2 className="text-base font-bold text-slate-900">四、短期强势板块深度拆解 (Top 5)</h2>
          </div>
          <span className="text-xs text-slate-500">点击任意板块卡片可在下方查看 30 日量价与主力资金下钻图</span>
        </div>

        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-5">
          {strongSectors.map((sec, idx) => {
            const isSelected = selectedSector?.code === sec.code;
            return (
              <button
                key={sec.code}
                type="button"
                onClick={() => handleSelectSector(sec.code, true)}
                className={`research-card research-card-hover flex flex-col justify-between p-4 text-left ${
                  isSelected ? 'border-slate-900 ring-2 ring-slate-900' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-slate-900 text-[11px] font-bold text-white">
                          {idx + 1}
                        </span>
                        <span className="text-base font-bold text-slate-900">{sec.name}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${quadrantBadgeClass(sec.quadrant)}`}>
                          {sec.quadrantLabel}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${volumePriceBadgeClass(sec.volumePricePattern)}`}>
                          {sec.volumePriceLabel}
                        </span>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-lg font-bold text-slate-900">{sec.compositeScore}</div>
                      <div className="text-[10px] text-slate-400">综合分</div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2 text-xs tabular-nums">
                    <div>
                      <div className="text-[10px] text-slate-400">今日 / 5日</div>
                      <div className="font-bold">
                        <span className={cnChangeTextClass(sec.pct1d)}>{formatSigned(sec.pct1d, 2)}%</span>
                        <span className="mx-1 text-slate-300">/</span>
                        <span className={cnChangeTextClass(sec.pct5d)}>{formatSigned(sec.pct5d, 1)}%</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">5日主力净流</div>
                      <div className={`font-bold ${cnChangeTextClass(sec.mainFlow5dBillion)}`}>
                        {formatSigned(sec.mainFlow5dBillion, 1)} 亿
                      </div>
                    </div>
                  </div>

                  {/* 4D Sub-score mini bars */}
                  <div className="mt-3 space-y-1.5 text-[10px] text-slate-500">
                    {[
                      { label: '资金', val: sec.subScores.flow },
                      { label: '动量', val: sec.subScores.momentum },
                      { label: '广度', val: sec.subScores.breadthSentiment },
                      { label: '健康', val: sec.subScores.rotationHealth },
                    ].map((sub) => (
                      <div key={sub.label} className="flex items-center gap-2">
                        <span className="w-6 shrink-0">{sub.label}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-red-500/80"
                            style={{ width: `${Math.min(100, Math.max(4, sub.val))}%` }}
                          />
                        </div>
                        <span className="w-7 text-right font-semibold text-slate-700 tabular-nums">{sub.val}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-3 space-y-1 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                  <div className="flex justify-between tabular-nums">
                    <span>成交占比 / 拥挤分位</span>
                    <span className="font-semibold text-slate-800">
                      {sec.turnoverSharePct}% / {sec.turnoverSharePct60d}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>领涨：{sec.leaderName || '--'}</span>
                    <span className={`font-semibold tabular-nums ${cnChangeTextClass(sec.leaderPct)}`}>
                      {formatSigned(sec.leaderPct, 2)}%
                    </span>
                  </div>
                  {sec.overheated && (
                    <div className="flex items-center gap-1 rounded bg-purple-50 px-1.5 py-0.5 text-[10px] font-semibold text-purple-700">
                      <AlertTriangle className="h-3 w-3" />
                      <span>拥挤度偏高，谨防短期分歧</span>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 4: Hot Concepts Top 6 + New-Entry Top 3 Potential Scale & Sustainability */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-red-600" />
            <h2 className="text-base font-bold text-slate-900">五、当日热门概念 Top 6 与新进前三深度研判</h2>
          </div>
          <span className="text-xs text-slate-500">已过滤指数权重/融资融券/风格标签，保留真实题材概念</span>
        </div>

        {/* Top 6 Strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {hotConcepts.map((c: HotConceptItem) => (
            <div
              key={c.code}
              className={`research-card p-3.5 sm:p-4 ${
                c.isNewTop3 ? 'border-red-200 bg-gradient-to-br from-red-50/40 to-white' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold text-white ${
                        c.rank <= 3 ? 'bg-red-600' : 'bg-slate-700'
                      }`}
                    >
                      {c.rank}
                    </span>
                    <span className="text-sm font-bold text-slate-900">{c.name}</span>
                    {c.isNewTop3 && (
                      <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        新进前三
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    领涨股：<strong className="text-slate-700">{c.leaderName || '--'}</strong>{' '}
                    <span className={`font-semibold tabular-nums ${cnChangeTextClass(c.leaderPct)}`}>
                      ({formatSigned(c.leaderPct, 2)}%)
                    </span>
                  </div>
                </div>
                <div className="text-right tabular-nums">
                  <div className={`text-base font-bold ${cnChangeTextClass(c.pct1d)}`}>
                    {formatSigned(c.pct1d, 2)}%
                  </div>
                  <div className="text-[10px] text-slate-400">3日 {formatSigned(c.pct3d, 1)}%</div>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-[11px] tabular-nums">
                <div>
                  <div className="text-slate-400">成交 / 量比</div>
                  <div className="font-semibold text-slate-800">
                    {c.turnoverBillion}亿 · {c.volumeRatio10d}x
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">主力净流</div>
                  <div className={`font-semibold ${cnChangeTextClass(c.mainFlow1dBillion)}`}>
                    {formatSigned(c.mainFlow1dBillion, 1)}亿
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">内部广度</div>
                  <div className="font-semibold text-slate-800">{c.breadthPct}%</div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Dedicated Potential Scale & Sustainability Cards for New Top 3 Concepts */}
        {newTop3Concepts.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <BarChart2 className="h-4 w-4 text-indigo-600" />
              <span>新进热门前三概念 · 潜在规模与可持续性分析 ({newTop3Concepts.length} 项)</span>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              {newTop3Concepts.map((c) => {
                const ss = c.scaleAndSustainability!;
                const { potentialScale, sustainability } = ss;
                const tierColor =
                  sustainability.tier === 'high'
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : sustainability.tier === 'medium'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700';

                return (
                  <div key={c.code} className="research-card border-t-4 border-t-red-500 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
                          Top {c.rank}
                        </span>
                        <h3 className="text-base font-bold text-slate-900">{c.name}</h3>
                        {c.newEntryReason && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {c.newEntryReason}
                          </span>
                        )}
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tierColor}`}>
                        {sustainability.tierLabel} · {sustainability.score} 分
                      </span>
                    </div>

                    {/* Potential Scale */}
                    <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-800">潜在容量与规模评估</span>
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {potentialScale.capacityLabel}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-4 gap-2 text-center text-xs tabular-nums">
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-slate-400">成分股数</div>
                          <div className="font-bold text-slate-900">{potentialScale.stockCount} 只</div>
                        </div>
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-slate-400">流通市值</div>
                          <div className="font-bold text-slate-900">{potentialScale.floatMarketCapTrillion} 万亿</div>
                        </div>
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-slate-400">今日成交</div>
                          <div className="font-bold text-slate-900">{potentialScale.turnoverBillion} 亿</div>
                        </div>
                        <div className="rounded-lg bg-white p-1.5">
                          <div className="text-[10px] text-slate-400">占两市比</div>
                          <div className="font-bold text-slate-900">{potentialScale.marketTurnoverSharePct}%</div>
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">{potentialScale.summary}</p>
                    </div>

                    {/* Sustainability 4 Factors */}
                    <div className="mt-3 space-y-2">
                      <div className="text-xs font-bold text-slate-800">可持续性四维拆解</div>
                      <div className="space-y-2">
                        {sustainability.factors.map((f) => (
                          <div key={f.label} className="rounded-lg border border-slate-100 px-3 py-2">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-800">{f.label}</span>
                              <span className="font-bold text-slate-900 tabular-nums">{f.score} 分</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600">{f.detail}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                      <p className="font-medium text-slate-800">综合研判：{sustainability.verdict}</p>
                      <p className="text-indigo-700">{sustainability.nextDayWatch}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Section 5: Dual View — RRG Rotation Scatter + 5D Rotation Rhythm */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="research-card p-4 sm:p-5 lg:col-span-7">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">六、申万 31 行业 RRG 轮动四象限</h2>
              <p className="text-xs text-slate-500">
                横轴：相对趋势强度（RS） · 纵轴：3日动量与资金加速度 · 气泡大小：成交占比 · 点击气泡下钻
              </p>
            </div>
          </div>
          <Suspense fallback={<div className="h-[320px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[360px]" />}>
            <SectorRotationScatter
              sectors={data.sectors}
              selectedCode={selectedSector?.code ?? ''}
              onSelectSector={(code) => handleSelectSector(code, true)}
            />
          </Suspense>
        </div>

        <div className="research-card flex flex-col justify-between p-4 sm:p-5 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Compass className="h-4 w-4 text-slate-700" />
              <h2 className="text-base font-bold text-slate-900">近 5 日行业轮动节奏榜</h2>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              每日涨幅前 5 行业轨迹：重复出现即为持续主线，每天换脸则提示“电风扇”快轮动
            </p>

            <div className="mt-3 space-y-2.5">
              {rotationHistory5d
                .slice()
                .reverse()
                .map((row) => (
                  <div key={row.date} className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                    <div className="mb-1.5 text-[11px] font-bold text-slate-600 tabular-nums">{row.date}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {row.topSectors.map((item, idx) => (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => handleSelectSector(item.code, true)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition hover:bg-white ${cnChangeBgBadgeClass(
                            item.pct1d
                          )}`}
                        >
                          <span className="opacity-65">{idx + 1}.</span>
                          <span className="font-semibold">{item.name}</span>
                          <span className="tabular-nums">{formatSigned(item.pct1d, 1)}%</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 6: Single Sector Volume-Price & Main Fund Flow Drill-Down */}
      {selectedSector && (
        <section ref={drilldownRef} className="research-card scroll-mt-20 p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  七、单板块量价与主力资金下钻：{selectedSector.name}
                </h2>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${quadrantBadgeClass(selectedSector.quadrant)}`}>
                  {selectedSector.quadrantLabel}
                </span>
                <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${volumePriceBadgeClass(selectedSector.volumePricePattern)}`}>
                  {selectedSector.volumePriceLabel}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">{selectedSector.analysisNote}</p>
            </div>

            <div className="shrink-0">
              <select
                value={selectedSector.code}
                onChange={(e) => setSelectedSectorCode(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800 sm:w-48 sm:py-1.5 sm:text-xs"
              >
                {data.sectors.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name} ({s.compositeScore}分)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <Suspense fallback={<div className="h-[340px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[380px]" />}>
              <SectorPriceFlowChart sector={selectedSector} />
            </Suspense>
          </div>
        </section>
      )}

      {/* Section 7: Full 31 Shenwan Industries Matrix Table */}
      <section className="research-card overflow-hidden">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">八、申万 31 一级行业全维度监控表</h2>
            <p className="text-xs text-slate-500">支持按风格与轮动象限过滤，点击表头排序或点击行切换下钻图表</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={styleFilter}
              onChange={(e) => setStyleFilter(e.target.value as 'all' | SectorStyleGroup)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">全部风格 (31)</option>
              {(Object.keys(STYLE_GROUP_META) as SectorStyleGroup[]).map((k) => (
                <option key={k} value={k}>
                  {STYLE_GROUP_META[k].label}
                </option>
              ))}
            </select>

            <select
              value={quadrantFilter}
              onChange={(e) => setQuadrantFilter(e.target.value as 'all' | RotationQuadrant)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
            >
              <option value="all">全部象限</option>
              <option value="leading">领涨主升</option>
              <option value="improving">启动轮动</option>
              <option value="weakening">高位分歧</option>
              <option value="lagging">弱势承压</option>
            </select>
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {filteredAndSortedSectors.map((s: SectorMetrics) => (
            <button
              key={s.code}
              type="button"
              onClick={() => handleSelectSector(s.code, true)}
              className="w-full p-4 text-left active:bg-slate-50"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{s.name}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${quadrantBadgeClass(s.quadrant)}`}>
                    {s.quadrantLabel}
                  </span>
                </div>
                <span className="text-sm font-bold text-slate-900 tabular-nums">{s.compositeScore} 分</span>
              </div>
              <div className="mt-2 grid grid-cols-4 gap-2 text-xs tabular-nums">
                <div>
                  <div className="text-[10px] text-slate-400">当日</div>
                  <div className={`font-semibold ${cnChangeTextClass(s.pct1d)}`}>{formatSigned(s.pct1d, 2)}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">5日</div>
                  <div className={`font-semibold ${cnChangeTextClass(s.pct5d)}`}>{formatSigned(s.pct5d, 1)}%</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">5日主力</div>
                  <div className={`font-semibold ${cnChangeTextClass(s.mainFlow5dBillion)}`}>
                    {formatSigned(s.mainFlow5dBillion, 1)}亿
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">量比</div>
                  <div className="font-semibold text-slate-800">{s.volumeRatio20d}x</div>
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[920px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-500">
                <th className="px-4 py-3">行业名称</th>
                <th className="px-3 py-3">轮动象限 / 量价形态</th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('compositeScore')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    综合分 <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('pct1d')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    当日涨跌 <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('pct5d')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    5日涨跌 <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('volumeRatio20d')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    量比(20D) <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('turnoverSharePct')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    成交占比(拥挤) <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('mainFlow5dBillion')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    5日主力净流 <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-3 py-3">
                  <button type="button" onClick={() => handleSort('breadthPct')} className="inline-flex items-center gap-1 hover:text-slate-900">
                    广度 / 涨停 <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAndSortedSectors.map((s) => (
                <tr
                  key={s.code}
                  onClick={() => handleSelectSector(s.code, true)}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                    selectedSector?.code === s.code ? 'bg-slate-50/90' : ''
                  }`}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="text-[10px] text-slate-400">{s.styleLabel}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${quadrantBadgeClass(s.quadrant)}`}>
                        {s.quadrantLabel}
                      </span>
                      <span className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${volumePriceBadgeClass(s.volumePricePattern)}`}>
                        {s.volumePriceLabel}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-bold text-slate-900 tabular-nums">{s.compositeScore}</td>
                  <td className={`px-3 py-2.5 font-semibold tabular-nums ${cnChangeTextClass(s.pct1d)}`}>
                    {formatSigned(s.pct1d, 2)}%
                  </td>
                  <td className={`px-3 py-2.5 font-semibold tabular-nums ${cnChangeTextClass(s.pct5d)}`}>
                    {formatSigned(s.pct5d, 2)}%
                  </td>
                  <td className="px-3 py-2.5 font-medium text-slate-700 tabular-nums">{s.volumeRatio20d}x</td>
                  <td className="px-3 py-2.5 tabular-nums">
                    <span className="font-semibold text-slate-800">{s.turnoverSharePct}%</span>
                    <span className={`ml-1 text-[10px] ${s.overheated ? 'font-bold text-purple-700' : 'text-slate-400'}`}>
                      ({s.turnoverSharePct60d}%)
                    </span>
                  </td>
                  <td className={`px-3 py-2.5 font-semibold tabular-nums ${cnChangeTextClass(s.mainFlow5dBillion)}`}>
                    {formatSigned(s.mainFlow5dBillion, 2)} 亿
                  </td>
                  <td className="px-3 py-2.5 tabular-nums">
                    <span className="font-medium text-slate-700">{s.breadthPct}%</span>
                    {s.limitUpCount > 0 && (
                      <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                        {s.limitUpCount}板
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 bg-slate-50/60 px-4 py-2.5 text-right text-[11px] text-slate-400 tabular-nums sm:px-5">
          板块轮动数据同步于 {formatSyncTime(data.generatedAt)}
        </div>
      </section>
    </div>
  );
}
