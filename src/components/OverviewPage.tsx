import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { MARKET_META } from '../config/indicators';
import type { CnSectorRotationData } from '../types/cnRotation';
import type { ManifestData, SeriesPoint, WeeklyReport } from '../types/liquidity';
import { formatSyncTimeShort, quadrantMeta } from '../utils/format';
import { TIME_RANGE_OPTIONS, type TimeRangeKey } from '../utils/timeRange';
import type { NavTab } from './Navbar';
import { StaffGauge } from './StaffGauge';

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

  const criticalCount = manifest.alerts.filter((a) => a.severity === 'critical').length;
  const warningCount = manifest.alerts.length - criticalCount;

  return (
    <div className="space-y-5">
      {/* Row 1 — Hero: Staff Gauges (Left 5/12) + Unified Briefing & Alerts Panel (Right 7/12) */}
      <section className="grid gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <StaffGauge
            marketScores={manifest.marketScores}
            benchmarks={manifest.benchmarks}
            onNavigate={(tab) => onNavigate(tab)}
          />
        </div>

        <div className="flex min-w-0 flex-col justify-between rounded-[4px] border border-rule bg-white p-4 sm:p-6 lg:col-span-7">
          {/* Weekly Briefing */}
          {latestReport ? (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[4px] bg-water px-2 py-0.5 text-xs font-semibold text-white">
                  本周研判
                </span>
                <span className="font-gauge text-xs font-semibold text-ink">{latestReport.weekId}</span>
                <span className="h-3 w-px bg-rule" aria-hidden="true" />
                <span className="font-gauge text-xs text-slate-500">{latestReport.dateRange}</span>
              </div>

              <h1 className="mt-2.5 text-lg font-bold leading-snug text-ink sm:text-[20px]">
                {latestReport.headline}
              </h1>

              <p className="mt-2 max-w-[65ch] text-sm leading-relaxed text-slate-700">
                {latestReport.executiveSummary}
              </p>

              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => onNavigate('weekly')}
                  className="inline-flex items-center rounded-[6px] border border-rule bg-paper px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-water hover:text-water"
                >
                  查看完整周报
                </button>
              </div>
            </div>
          ) : (
            <div>
              <h1 className="text-lg font-bold text-ink">全球流动性观测总览</h1>
              <p className="mt-2 max-w-[65ch] text-sm text-slate-600">
                监测美元、美股与 A 股流动性水位及核心驱动指标变化。
              </p>
            </div>
          )}

          {/* Alerts Band */}
          {manifest.alerts.length > 0 && (
            <div className="mt-5 border-t border-rule pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-ink">流动性异动预警</h2>
                  <span className="font-gauge rounded-full border border-rule bg-paper px-2 py-0.5 text-xs font-semibold text-ink">
                    {manifest.alerts.length} 项触发
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-slate-600">
                  {criticalCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-mark">
                      <span className="h-1.5 w-1.5 rounded-full bg-mark" />
                      <span className="font-gauge">{criticalCount}</span> 项紧急
                    </span>
                  )}
                  {warningCount > 0 && (
                    <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                      <span className="font-gauge">{warningCount}</span> 项偏紧观察
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-2">
                {manifest.alerts.slice(0, 6).map((alert) => {
                  const isCritical = alert.severity === 'critical';
                  const marketLabel = MARKET_META[alert.marketId]?.shortName ?? '';
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => onNavigate(alert.marketId, alert.indicatorId)}
                      className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-left text-xs font-medium transition-colors ${
                        isCritical
                          ? 'border-mark/30 bg-red-50 text-mark hover:border-mark hover:bg-red-100/60'
                          : 'border-amber-200 bg-amber-50/70 text-amber-900 hover:border-amber-400 hover:bg-amber-50'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                          isCritical ? 'bg-mark' : 'bg-amber-500'
                        }`}
                      />
                      <span className="text-slate-500">{marketLabel}</span>
                      <span>{alert.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Row 2 — VIX/VXN & A-Share Rotation Two-Column Strip (single architectural frame, hairline divided) */}
      <section className="grid divide-y divide-rule rounded-[4px] border border-rule bg-white md:grid-cols-2 md:divide-x md:divide-y-0">
        {manifest.vixVxn && (
          <div className="flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="gauge-heading">VIX 与 VXN 波动率共振</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    quadrantMeta(manifest.vixVxn.quadrant).badgeClass
                  }`}
                >
                  {manifest.vixVxn.label}
                </span>
              </div>
              <p className="max-w-[60ch] text-xs leading-relaxed text-slate-600">
                {manifest.vixVxn.summary} {manifest.vixVxn.styleImplication}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onNavigate('us_equity')}
                className="inline-flex items-center rounded-[6px] border border-rule bg-paper px-3 py-1.5 text-xs font-semibold text-water transition-colors hover:border-water hover:bg-indigo-50"
              >
                查看联动图
              </button>
            </div>
          </div>
        )}

        <div className={`flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5 ${manifest.vixVxn ? '' : 'md:col-span-2'}`}>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="gauge-heading">A股板块轮动与次日策略</h2>
              {cnRotation ? (
                <>
                  <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-mark">
                    {cnRotation.sentiment.cycleLabel}，<span className="font-gauge">{cnRotation.sentiment.temperature}</span> 分
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
                    <span>
                      交易日 <span className="font-gauge text-ink">{cnRotation.tradeDate}</span>
                    </span>
                    <span className="h-3 w-px bg-rule" aria-hidden="true" />
                    <span>
                      更新 <span className="font-gauge text-ink">{formatSyncTimeShort(cnRotation.generatedAt)}</span>
                    </span>
                  </span>
                </>
              ) : (
                <span className="rounded-full border border-rule bg-paper px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                  申万31行业 / 情绪周期 / 热门概念
                </span>
              )}
            </div>

            {cnRotation ? (
              <p className="max-w-[60ch] text-xs leading-relaxed text-slate-600">
                短期强势前三：
                <strong className="text-ink">
                  {cnRotation.strongSectors.slice(0, 3).map((s) => s.name).join(' / ')}
                </strong>
                ；次日建议：
                <strong className="text-ink">{cnRotation.nextDayPlan.stanceLabel}</strong>（参考仓位{' '}
                <span className="font-gauge font-semibold text-ink">
                  {cnRotation.nextDayPlan.suggestedPositionRange}
                </span>
                ）
              </p>
            ) : (
              <p className="max-w-[60ch] text-xs leading-relaxed text-slate-600">
                覆盖申万 31 一级行业量价主力资金、短线情绪温度、热门概念规模与持续性评估及次日战术计划。
              </p>
            )}
          </div>
          <div>
            <button
              type="button"
              onClick={() => onNavigate('cn_rotation')}
              className="inline-flex items-center rounded-[6px] border border-rule bg-paper px-3 py-1.5 text-xs font-semibold text-mark transition-colors hover:border-mark hover:bg-red-50"
            >
              进入板块轮动
            </button>
          </div>
        </div>
      </section>

      {/* Row 3 — Cross-Market Dual Charts */}
      <section ref={chartsSectionRef} className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="gauge-heading">跨市场核心流动性与基准指数联动</h2>
            <p className="text-xs text-slate-500">左轴为流动性核心指标，右轴为基准指数</p>
          </div>
          <div className="inline-flex rounded-[6px] border border-rule bg-white p-0.5">
            {TIME_RANGE_OPTIONS.filter((r) => r !== '1M').map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`font-gauge rounded-[4px] px-3 py-1 text-xs font-semibold transition-colors sm:px-2.5 ${
                  range === r ? 'bg-water text-white' : 'text-slate-600 hover:bg-mist/70'
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 overflow-hidden rounded-[4px] border border-rule bg-white p-4 sm:p-5">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">美联储净流动性与标普 500</h3>
                <p className="text-xs text-slate-500">WALCL - TGA - ON RRP（十亿美元），全球风险资产总水龙头</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('usd', 'usd_net_liquidity')}
                className="shrink-0 text-xs font-semibold text-water hover:underline"
              >
                查看详情
              </button>
            </div>
            {chartsVisible ? (
              <Suspense fallback={<div className="h-[260px] w-full animate-pulse rounded bg-mist/60 sm:h-[310px]" />}>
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
              <div className="h-[260px] w-full animate-pulse rounded bg-mist/60 sm:h-[310px]" />
            )}
          </div>

          <div className="min-w-0 overflow-hidden rounded-[4px] border border-rule bg-white p-4 sm:p-5">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-ink">A股两市成交额与沪深 300</h3>
                <p className="text-xs text-slate-500">上证 + 深证日成交总额（亿元），场内量能水位</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('cn_equity', 'cn_turnover')}
                className="shrink-0 text-xs font-semibold text-water hover:underline"
              >
                查看详情
              </button>
            </div>
            {chartsVisible ? (
              <Suspense fallback={<div className="h-[260px] w-full animate-pulse rounded bg-mist/60 sm:h-[310px]" />}>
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
                    { value: 8000, label: '8000亿警戒', color: '#B42318' },
                    { value: 15000, label: '1.5万亿活跃', color: '#059669' },
                  ]}
                  range={range}
                  height={310}
                />
              </Suspense>
            ) : (
              <div className="h-[260px] w-full animate-pulse rounded bg-mist/60 sm:h-[310px]" />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
