import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Flame, Layers } from 'lucide-react';
import { BENCHMARKS, INDICATOR_MAP, INDICATORS, MARKET_META } from '../config/indicators';
import type { BenchmarkId, ManifestData, MarketId, SeriesPoint } from '../types/liquidity';
import { formatSigned, formatValue, statusMeta } from '../utils/format';
import { TIME_RANGE_OPTIONS, type TimeRangeKey } from '../utils/timeRange';
import type { NavTab } from './Navbar';
import { Sparkline } from './Sparkline';

const LiquidityChart = lazy(() => import('./LiquidityChart'));
const VixVxnPanel = lazy(() => import('./VixVxnPanel'));

interface MarketDetailPageProps {
  marketId: MarketId;
  manifest: ManifestData;
  selectedIndicatorId?: string;
  loadSeries: (id: string) => Promise<SeriesPoint[]>;
  onNavigate?: (tab: NavTab, indicatorId?: string) => void;
}

export function MarketDetailPage({
  marketId,
  manifest,
  selectedIndicatorId,
  loadSeries,
  onNavigate,
}: MarketDetailPageProps) {
  const marketIndicators = INDICATORS.filter((m) => m.marketId === marketId);
  const marketMeta = MARKET_META[marketId];
  const marketScore = manifest.marketScores.find((s) => s.marketId === marketId);

  const [activeId, setActiveId] = useState<string>(
    selectedIndicatorId && INDICATOR_MAP[selectedIndicatorId]?.marketId === marketId
      ? selectedIndicatorId
      : marketIndicators[0].id
  );
  const [range, setRange] = useState<TimeRangeKey>('1Y');
  const [showBenchmark, setShowBenchmark] = useState(true);
  const [benchmarkId, setBenchmarkId] = useState<BenchmarkId>(marketMeta.defaultBenchmark);
  const [seriesPoints, setSeriesPoints] = useState<SeriesPoint[]>([]);
  const [benchPoints, setBenchPoints] = useState<SeriesPoint[]>([]);
  const kpiCardRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const chartSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (selectedIndicatorId && INDICATOR_MAP[selectedIndicatorId]?.marketId === marketId) {
      setActiveId(selectedIndicatorId);
    } else if (!marketIndicators.some((m) => m.id === activeId)) {
      setActiveId(marketIndicators[0].id);
    }
  }, [marketId, selectedIndicatorId]);

  useEffect(() => {
    const meta = INDICATOR_MAP[activeId];
    if (meta) {
      setBenchmarkId(meta.defaultBenchmark);
    }
  }, [activeId]);

  useEffect(() => {
    let active = true;
    loadSeries(activeId)
      .then((pts) => {
        if (active) setSeriesPoints(pts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeId, loadSeries]);

  useEffect(() => {
    if (!showBenchmark) return;
    let active = true;
    loadSeries(benchmarkId)
      .then((pts) => {
        if (active) setBenchPoints(pts);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [benchmarkId, showBenchmark, loadSeries]);

  const activeMeta = INDICATOR_MAP[activeId] ?? marketIndicators[0];
  const activeSnap = manifest.indicators[activeMeta.id];
  const activeStatus = activeSnap ? statusMeta(activeSnap.status) : statusMeta('neutral');
  const activeIndex = Math.max(0, marketIndicators.findIndex((m) => m.id === activeMeta.id));

  useEffect(() => {
    if (typeof window === 'undefined' || window.innerWidth >= 640) return;
    kpiCardRefs.current[activeId]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeId]);

  const handleSelectIndicator = (id: string) => {
    setActiveId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 640 && chartSectionRef.current) {
      const rect = chartSectionRef.current.getBoundingClientRect();
      if (rect.top > window.innerHeight * 0.62) {
        chartSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Market Header */}
      <section className="research-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">{marketMeta.name}专题监测</h1>
          <p className="mt-1 text-sm text-slate-600">{marketMeta.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {marketId === 'cn_equity' && onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('cn_rotation')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100/70"
            >
              <Flame className="h-3.5 w-3.5" />
              <span>查看A股板块轮动与次日策略</span>
            </button>
          )}
          {marketScore && (
            <div className="flex shrink-0 items-center gap-3 rounded-xl bg-slate-50 px-4 py-2.5">
              <div>
                <div className="text-[11px] font-medium text-slate-500">市场综合流动性得分</div>
                <div className="flex items-baseline gap-2 tabular-nums">
                  <span className="font-gauge text-3xl font-bold leading-none text-slate-900">{marketScore.score.toFixed(1)}</span>
                  <span className="text-xs text-slate-500">
                    (周 <span className="font-gauge">{formatSigned(marketScore.delta1w, 1)}</span>)
                  </span>
                </div>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  statusMeta(marketScore.status).bgClass
                } ${statusMeta(marketScore.status).textClass} ${
                  statusMeta(marketScore.status).borderClass
                }`}
              >
                {statusMeta(marketScore.status).label}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* KPI Grid */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-slate-500 sm:hidden">
          <span>点击卡片切换下方图表，左右滑动查看全部</span>
          <span className="font-medium tabular-nums">
            {activeIndex + 1} / {marketIndicators.length}
          </span>
        </div>

        <section className="-mx-3.5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3.5 pb-1 scrollbar-none sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-3.5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 xl:grid-cols-4">
          {marketIndicators.map((meta) => {
            const snap = manifest.indicators[meta.id];
            if (!snap) return null;
            const sMeta = statusMeta(snap.status);
            const isSelected = meta.id === activeMeta.id;

            return (
              <button
                key={meta.id}
                ref={(el) => {
                  kpiCardRefs.current[meta.id] = el;
                }}
                type="button"
                onClick={() => handleSelectIndicator(meta.id)}
                className={`research-card research-card-hover flex w-[74vw] max-w-[260px] shrink-0 snap-start flex-col justify-between p-3.5 text-left sm:w-auto sm:max-w-none sm:shrink sm:p-4 ${
                  isSelected ? 'border-water ring-1 ring-water' : ''
                }`}
              >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{meta.shortName}</div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <span>{meta.frequency}</span>
                      <span className="h-3 w-px bg-slate-300" />
                      <span className="tabular-nums">{snap.latestDate}</span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${sMeta.bgClass} ${sMeta.textClass} ${sMeta.borderClass}`}
                  >
                    {sMeta.label}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <div className="tabular-nums">
                    <span className="font-gauge text-[28px] font-bold leading-none text-slate-900">
                      {formatValue(snap.latestValue, meta.decimals)}
                    </span>
                    <span className="ml-1 text-xs text-slate-500">{meta.unit}</span>
                  </div>
                </div>

                <div className="mt-2">
                  <Sparkline points={snap.sparkline} color={sMeta.color} />
                </div>
              </div>

              <div className="mt-2.5 space-y-1.5 border-t border-slate-100 pt-2.5 text-[11px]">
                <div className="flex items-center justify-between text-slate-500 tabular-nums">
                  <span>1日: {formatSigned(snap.delta1d, meta.decimals)}</span>
                  <span>1周: {formatSigned(snap.delta1w, meta.decimals)}</span>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-slate-500 tabular-nums">
                    <span>3年宽松分位</span>
                    <span className="font-gauge text-xs font-semibold text-slate-800">{snap.easingPercentile3y}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${snap.easingPercentile3y}%`, backgroundColor: sMeta.barColor }}
                    />
                  </div>
                </div>
              </div>
              </button>
            );
          })}
        </section>
      </div>

      {/* Main Interactive Dual-Axis Chart + Editorial Guide */}
      <section ref={chartSectionRef} className="grid scroll-mt-20 gap-4 lg:grid-cols-3">
        <div className="research-card min-w-0 overflow-hidden p-3.5 sm:p-5 lg:col-span-2">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="gauge-heading">{activeMeta.name}</h2>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                  {activeMeta.easingDirection === 'up' ? '数值↑ = 宽松' : '数值↓ = 宽松'}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {activeMeta.formulaLabel}；数据源：{activeMeta.sourceLabel}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBenchmark((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium sm:px-2.5 sm:py-1 ${
                  showBenchmark
                    ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>叠加指数</span>
              </button>
              {showBenchmark && (
                <select
                  value={benchmarkId}
                  onChange={(e) => setBenchmarkId(e.target.value as BenchmarkId)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-base font-medium text-slate-700 sm:px-2 sm:py-1 sm:text-xs"
                >
                  {(Object.keys(BENCHMARKS) as BenchmarkId[]).map((id) => (
                    <option key={id} value={id}>
                      {BENCHMARKS[id].shortName}
                    </option>
                  ))}
                </select>
              )}
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {TIME_RANGE_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRange(r)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium sm:px-2 sm:py-0.5 ${
                      range === r ? 'bg-water text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4">
            <Suspense fallback={<div className="h-[260px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[370px]" />}>
              <LiquidityChart
                title={activeMeta.name}
                seriesName={activeMeta.shortName}
                unit={activeMeta.unit}
                decimals={activeMeta.decimals}
                points={seriesPoints}
                lineColor={activeStatus.color}
                benchmarkName={showBenchmark ? BENCHMARKS[benchmarkId].shortName : undefined}
                benchmarkPoints={showBenchmark ? benchPoints : null}
                referenceLines={activeMeta.referenceLines}
                range={range}
                height={370}
              />
            </Suspense>
          </div>
        </div>

        {/* Indicator Research Manual */}
        <aside className="research-card flex flex-col justify-between p-4 sm:p-5">
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h3 className="gauge-heading">指标研报说明书</h3>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500">定义与计算</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{activeMeta.definition}</p>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-500">如何观测与拐点含义</div>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">{activeMeta.howToRead}</p>
            </div>
          </div>

          {activeSnap && (
            <div className="mt-5 space-y-2 border-t border-rule pt-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">最新观测值</span>
                <span className="font-gauge text-sm font-bold text-slate-900">
                  {formatValue(activeSnap.latestValue, activeMeta.decimals)} {activeMeta.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">近 1 月变动</span>
                <span className="font-gauge text-sm font-semibold text-slate-800">
                  {formatSigned(activeSnap.delta1m, activeMeta.decimals)} {activeMeta.unit}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">更新频率 / 截止</span>
                <span className="font-medium text-slate-700 tabular-nums">
                  {activeMeta.frequency}，{activeSnap.latestDate}
                </span>
              </div>
            </div>
          )}
        </aside>
      </section>

      {/* Dedicated VIX vs VXN Panel on US Equity page */}
      {marketId === 'us_equity' && manifest.vixVxn && (
        <Suspense fallback={<div className="research-card h-[420px] w-full animate-pulse bg-slate-100/80" />}>
          <VixVxnPanel analysis={manifest.vixVxn} />
        </Suspense>
      )}
    </div>
  );
}
