import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, FileText, Flame, GitCompareArrows, TrendingDown, TrendingUp } from 'lucide-react';
import { BENCHMARKS, MARKET_META } from '../config/indicators';
import type { CnSectorRotationData } from '../types/cnRotation';
import type { ManifestData, MarketId, SeriesPoint, WeeklyReport } from '../types/liquidity';
import { formatSigned, formatSyncTimeShort, quadrantMeta, statusMeta } from '../utils/format';
import { TIME_RANGE_OPTIONS, type TimeRangeKey } from '../utils/timeRange';
import type { NavTab } from './Navbar';

const LiquidityChart = lazy(() => import('./LiquidityChart'));

interface OverviewPageProps {
  manifest: ManifestData;
  latestReport: WeeklyReport | null;
  loadSeries: (id: string) => Promise<SeriesPoint[]>;
  loadCnRotation?: () => Promise<CnSectorRotationData>;
  onNavigate: (tab: NavTab, indicatorId?: string) => void;
}

export function OverviewPage({ manifest, latestReport, loadSeries, loadCnRotation, onNavigate }: OverviewPageProps) {
  const [range, setRange] = useState<TimeRangeKey>('3Y');
  const [cnRotation, setCnRotation] = useState<CnSectorRotationData | null>(null);
  const [usdLiqSeries, setUsdLiqSeries] = useState<SeriesPoint[]>([]);
  const [sp500Series, setSp500Series] = useState<SeriesPoint[]>([]);
  const [cnTurnoverSeries, setCnTurnoverSeries] = useState<SeriesPoint[]>([]);
  const [csi300Series, setCsi300Series] = useState<SeriesPoint[]>([]);
  const [chartsVisible, setChartsVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const chartsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!loadCnRotation) return;
    let active = true;
    loadCnRotation()
      .then((res) => {
        if (active) setCnRotation(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadCnRotation]);

  useEffect(() => {
    if (chartsVisible) return;
    const el = chartsSectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setChartsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setChartsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [chartsVisible]);

  useEffect(() => {
    if (!chartsVisible) return;
    let active = true;
    Promise.all([
      loadSeries('usd_net_liquidity'),
      loadSeries('bench_sp500'),
      loadSeries('cn_turnover'),
      loadSeries('bench_csi300'),
    ])
      .then(([usd, sp, cn, csi]) => {
        if (!active) return;
        setUsdLiqSeries(usd);
        setSp500Series(sp);
        setCnTurnoverSeries(cn);
        setCsi300Series(csi);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [chartsVisible, loadSeries]);

  return (
    <div className="space-y-6">
      {/* Alert Banner */}
      {manifest.alerts.length > 0 && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h2 className="text-sm font-bold text-amber-950">
                  流动性异动预警 ({manifest.alerts.length} 项触发)
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {manifest.alerts.slice(0, 5).map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => onNavigate(alert.marketId, alert.indicatorId)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors hover:bg-white ${
                        alert.severity === 'critical'
                          ? 'border-red-200 bg-red-50/90 text-red-800'
                          : 'border-amber-200 bg-white/80 text-amber-900'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          alert.severity === 'critical' ? 'bg-red-600' : 'bg-amber-500'
                        }`}
                      />
                      <span>{alert.title}</span>
                      <ArrowRight className="h-3 w-3 opacity-60" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Weekly Brief Summary Strip */}
      {latestReport && (
        <section className="research-card p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-white">
                  <FileText className="h-3 w-3 text-emerald-400" />
                  {latestReport.weekId} 周度研报摘要
                </span>
                <span className="text-xs text-slate-500 tabular-nums">{latestReport.dateRange}</span>
              </div>
              <h2 className="text-base font-bold text-slate-900">{latestReport.headline}</h2>
              <p className="text-sm leading-relaxed text-slate-600">{latestReport.executiveSummary}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('weekly')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-100"
            >
              <span>查看完整周报与下周展望</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Three Market Score Cards */}
      <section className="grid gap-4 md:grid-cols-3">
        {manifest.marketScores.map((scoreObj) => {
          const sMeta = statusMeta(scoreObj.status);
          const mMeta = MARKET_META[scoreObj.marketId];
          const bench = manifest.benchmarks[mMeta.defaultBenchmark];
          const benchMeta = BENCHMARKS[mMeta.defaultBenchmark];
          const isUp = scoreObj.delta1w >= 0;

          return (
            <button
              key={scoreObj.marketId}
              type="button"
              onClick={() => onNavigate(scoreObj.marketId as MarketId)}
              className="research-card research-card-hover flex flex-col justify-between p-4 text-left sm:p-5"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {mMeta.shortName} MARKET LIQUIDITY
                  </span>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sMeta.bgClass} ${sMeta.textClass} ${sMeta.borderClass}`}
                  >
                    {sMeta.label}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {scoreObj.score.toFixed(1)}
                    </span>
                    <span className="text-xs text-slate-400">/ 100 分位评分</span>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                      isUp ? 'text-emerald-700' : 'text-red-600'
                    }`}
                  >
                    {isUp ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                    <span>周 {formatSigned(scoreObj.delta1w, 1)}</span>
                  </div>
                </div>

                {/* Progress Gauge Bar */}
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.max(2, scoreObj.score))}%`, backgroundColor: sMeta.barColor }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                  <span>0 极紧</span>
                  <span>50 中性</span>
                  <span>100 极松</span>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
                {scoreObj.topEasingDriver && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>最宽松因子：{scoreObj.topEasingDriver.name}</span>
                    <span className="font-semibold text-emerald-700 tabular-nums">
                      {scoreObj.topEasingDriver.percentile}%
                    </span>
                  </div>
                )}
                {scoreObj.topTighteningDriver && (
                  <div className="flex items-center justify-between text-slate-600">
                    <span>最偏紧因子：{scoreObj.topTighteningDriver.name}</span>
                    <span className="font-semibold text-amber-700 tabular-nums">
                      {scoreObj.topTighteningDriver.percentile}%
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                  <span>
                    基准 {benchMeta.shortName}:{' '}
                    <strong className="font-semibold text-slate-700 tabular-nums">
                      {bench.latestValue.toLocaleString('en-US')}
                    </strong>
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                    进入专题 <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* VIX vs VXN Quick Monitor Card */}
      {manifest.vixVxn && (
        <section className="research-card p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <GitCompareArrows className="h-4 w-4 text-indigo-600" />
                <h3 className="text-sm font-bold text-slate-900">VIX vs VXN 美股波动率共振 / 背离监控</h3>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    quadrantMeta(manifest.vixVxn.quadrant).badgeClass
                  }`}
                >
                  {manifest.vixVxn.label}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                {manifest.vixVxn.summary} {manifest.vixVxn.styleImplication}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('us_equity')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100/70"
            >
              <span>查看 VIX/VXN 联动图</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      {/* A-Share Sector Rotation & Next-Day Strategy Quick Entry */}
      <section className="research-card p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Flame className="h-4 w-4 text-red-600" />
              <h3 className="text-sm font-bold text-slate-900">A股板块流动性轮动与次日策略</h3>
              {cnRotation ? (
                <>
                  <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                    {cnRotation.sentiment.cycleLabel} · {cnRotation.sentiment.temperature} 分
                  </span>
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                    交易日 {cnRotation.tradeDate} · 更新 {formatSyncTimeShort(cnRotation.generatedAt)}
                  </span>
                </>
              ) : (
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                  申万31行业 · 情绪周期 · 热门概念
                </span>
              )}
            </div>
            {cnRotation ? (
              <p className="text-xs leading-relaxed text-slate-600">
                短期强势 Top3：<strong className="text-slate-800">{cnRotation.strongSectors.slice(0, 3).map((s) => s.name).join(' / ')}</strong>
                {' · '}
                次日建议：<strong className="text-slate-800">{cnRotation.nextDayPlan.stanceLabel}</strong>（参考仓位 {cnRotation.nextDayPlan.suggestedPositionRange}）
              </p>
            ) : (
              <p className="text-xs leading-relaxed text-slate-600">
                覆盖申万 31 一级行业量价主力资金、短线情绪温度、热门概念 Top 6 规模与持续性评估及次日战术计划。
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('cn_rotation')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100/70"
          >
            <span>进入板块轮动专题</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      {/* Cross-Market Dual Charts */}
      <section ref={chartsSectionRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">跨市场核心流动性 vs 基准指数联动</h2>
            <p className="text-xs text-slate-500">左轴为流动性核心指标（实线面积），右轴为对应股票市场基准指数（靛蓝线）</p>
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
            {TIME_RANGE_OPTIONS.filter((r) => r !== '1M').map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors sm:px-2.5 sm:py-1 ${
                  range === r ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="research-card p-3.5 sm:p-5">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">美联储净流动性 vs 标普 500</h3>
                <p className="text-xs text-slate-500">WALCL - TGA - ON RRP (十亿美元) · 全球风险资产总水龙头</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('usd', 'usd_net_liquidity')}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                详情
              </button>
            </div>
            {chartsVisible ? (
              <Suspense fallback={<div className="h-[260px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[310px]" />}>
                <LiquidityChart
                  title="美联储净流动性"
                  seriesName="Fed 净流动性"
                  unit="十亿美元"
                  decimals={1}
                  points={usdLiqSeries}
                  lineColor="#0D9488"
                  benchmarkName="S&P 500"
                  benchmarkPoints={sp500Series}
                  range={range}
                  height={310}
                />
              </Suspense>
            ) : (
              <div className="h-[260px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[310px]" />
            )}
          </div>

          <div className="research-card p-3.5 sm:p-5">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">A股两市成交额 vs 沪深 300</h3>
                <p className="text-xs text-slate-500">上证 + 深证日成交总额 (亿元) · 场内量能水位</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cn_equity', 'cn_turnover')}
                className="text-xs font-medium text-indigo-600 hover:underline"
              >
                详情
              </button>
            </div>
            {chartsVisible ? (
              <Suspense fallback={<div className="h-[260px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[310px]" />}>
                <LiquidityChart
                  title="A股两市成交额"
                  seriesName="两市成交额"
                  unit="亿元"
                  decimals={0}
                  points={cnTurnoverSeries}
                  lineColor="#059669"
                  benchmarkName="沪深300"
                  benchmarkPoints={csi300Series}
                  referenceLines={[
                    { value: 8000, label: '8000亿警戒', color: '#DC2626' },
                    { value: 15000, label: '1.5万亿活跃', color: '#059669' },
                  ]}
                  range={range}
                  height={310}
                />
              </Suspense>
            ) : (
              <div className="h-[260px] w-full animate-pulse rounded-xl bg-slate-100/80 sm:h-[310px]" />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
