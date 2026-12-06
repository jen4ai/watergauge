import { BENCHMARKS, MARKET_META } from '../config/indicators';
import type { ManifestData, MarketId, MarketScore } from '../types/liquidity';
import { formatSigned, statusMeta } from '../utils/format';
import type { NavTab } from './Navbar';

interface StaffGaugeProps {
  marketScores: MarketScore[];
  benchmarks: ManifestData['benchmarks'];
  onNavigate: (tab: NavTab) => void;
}

const DECILES = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90] as const;
const MAJOR_TICKS = [80, 60, 40, 20] as const;

function StaffRulerSvg() {
  return (
    <svg
      viewBox="0 0 36 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="h-full w-full"
    >
      {DECILES.map((decile) => {
        // y=0 is score 100 (top), y=100 is score 0 (bottom)
        const yBottom = 100 - decile;
        const yTop = yBottom - 10;
        const isRed = (decile / 10) % 2 === 1;
        const fill = isRed ? '#B42318' : '#13222D';

        return (
          <g key={decile} fill={fill}>
            {/* Left vertical spine */}
            <rect x="0" y={yTop} width="5" height="10" />
            {/* Three E-pattern teeth within the 10-unit block (2-unit bars separated by 2-unit gaps) */}
            <rect x="5" y={yTop} width="22" height="2" />
            <rect x="5" y={yTop + 4} width="15" height="2" />
            <rect x="5" y={yTop + 8} width="22" height="2" />
            {/* Fine minor tick on the right edge */}
            <rect x="30" y={yTop} width="6" height="0.9" fillOpacity="0.65" />
          </g>
        );
      })}
    </svg>
  );
}

export function StaffGauge({ marketScores, benchmarks, onNavigate }: StaffGaugeProps) {
  return (
    <section
      aria-label="三市场流动性水位尺"
      className="flex h-full flex-col overflow-hidden rounded-[4px] border border-rule bg-white"
    >
      {/* Header strip */}
      <div className="flex items-center justify-between border-b border-rule px-4 py-2.5">
        <h2 className="text-sm font-bold text-ink">三市场流动性水位</h2>
        <span className="font-gauge text-xs font-medium text-slate-500">
          0 极紧 — 100 极松
        </span>
      </div>

      {/* Three vertical staff gauges */}
      <div className="grid flex-1 grid-cols-3 divide-x divide-rule">
        {marketScores.map((scoreObj, idx) => {
          const sMeta = statusMeta(scoreObj.status);
          const mMeta = MARKET_META[scoreObj.marketId];
          const bench = benchmarks[mMeta.defaultBenchmark];
          const benchMeta = BENCHMARKS[mMeta.defaultBenchmark];
          const isUp = scoreObj.delta1w >= 0;
          const clampedScore = Math.min(100, Math.max(3, scoreObj.score));

          return (
            <button
              key={scoreObj.marketId}
              type="button"
              onClick={() => onNavigate(scoreObj.marketId as MarketId)}
              className="group flex flex-col justify-between p-2.5 text-left transition-colors hover:bg-paper/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-water sm:p-3.5"
            >
              {/* Top Readout Placard (always clear of the water/scale) */}
              <div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-ink sm:text-sm">{mMeta.shortName}</span>
                  <span
                    className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:px-2 sm:text-[11px] ${sMeta.bgClass} ${sMeta.textClass} ${sMeta.borderClass}`}
                  >
                    {sMeta.label}
                  </span>
                </div>

                <div className="mt-2 flex items-baseline gap-1">
                  <span className="font-gauge text-[34px] font-bold leading-none tracking-tight text-ink sm:text-[46px]">
                    {scoreObj.score.toFixed(1)}
                  </span>
                  <span className="font-gauge text-[11px] text-slate-400 sm:text-xs">/100</span>
                </div>

                <div
                  className={`mt-1 font-gauge text-xs font-semibold sm:text-sm ${
                    isUp ? 'text-emerald-700' : 'text-mark'
                  }`}
                >
                  周 {formatSigned(scoreObj.delta1w, 1)}
                </div>
              </div>

              {/* Hydrological Staff Gauge Chamber */}
              <div className="relative mt-2.5 h-[156px] w-full overflow-hidden rounded-[2px] border border-rule bg-paper/45 sm:mt-3 sm:h-[205px]">
                {/* Horizontal grid references */}
                {MAJOR_TICKS.map((tick) => (
                  <div
                    key={tick}
                    aria-hidden="true"
                    className="pointer-events-none absolute right-0 left-7 border-t border-rule/50 sm:left-9"
                    style={{ bottom: `${tick}%` }}
                  />
                ))}
                {/* 50% neutral datum line */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 left-7 border-t border-dashed border-slate-400/75 sm:left-9"
                  style={{ bottom: '50%' }}
                />

                {/* Left E-pattern hydrological staff plate */}
                <div className="absolute inset-y-0 left-0 w-7 border-r border-rule bg-white sm:w-9">
                  <StaffRulerSvg />
                </div>

                {/* Scale tick numerals */}
                <span className="font-gauge pointer-events-none absolute top-1 left-8 text-[10px] font-semibold leading-none text-slate-500 sm:left-10 sm:text-[11px]">
                  100
                </span>
                {MAJOR_TICKS.map((tick) => (
                  <span
                    key={tick}
                    className="font-gauge pointer-events-none absolute left-8 translate-y-1/2 text-[10px] font-semibold leading-none text-slate-500 sm:left-10 sm:text-[11px]"
                    style={{ bottom: `${tick}%` }}
                  >
                    {tick}
                  </span>
                ))}
                <span className="font-gauge pointer-events-none absolute bottom-1 left-8 text-[10px] font-semibold leading-none text-slate-500 sm:left-10 sm:text-[11px]">
                  0
                </span>

                {/* Animated translucent water column */}
                <div
                  className="gauge-water-fill pointer-events-none absolute inset-x-0 bottom-0 border-t-2 border-water"
                  style={{
                    height: `${clampedScore}%`,
                    animationDelay: `${idx * 90}ms`,
                    background:
                      'linear-gradient(to bottom, rgba(29, 92, 134, 0.20) 0%, rgba(29, 92, 134, 0.36) 100%)',
                  }}
                >
                  {/* Meniscus pointer touching the graduated ruler */}
                  <span
                    aria-hidden="true"
                    className="absolute -top-[5px] left-7 h-0 w-0 border-y-[4px] border-r-[6px] border-y-transparent border-r-water sm:left-9"
                  />
                </div>
              </div>

              {/* Compact Footer Strip */}
              <div className="mt-2.5 space-y-1 border-t border-rule pt-2 text-[11px] sm:mt-3 sm:pt-2.5">
                {bench && (
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="truncate text-slate-500">{benchMeta.shortName}</span>
                    <span className="font-gauge text-xs font-semibold text-ink sm:text-sm">
                      {bench.latestValue.toLocaleString('en-US')}
                    </span>
                  </div>
                )}

                {scoreObj.topEasingDriver && (
                  <div className="hidden items-center justify-between gap-1 text-slate-600 sm:flex">
                    <span className="truncate">最松：{scoreObj.topEasingDriver.name}</span>
                    <span className="font-gauge shrink-0 font-semibold text-emerald-700">
                      {scoreObj.topEasingDriver.percentile}%
                    </span>
                  </div>
                )}
                {scoreObj.topTighteningDriver && (
                  <div className="hidden items-center justify-between gap-1 text-slate-600 sm:flex">
                    <span className="truncate">最紧：{scoreObj.topTighteningDriver.name}</span>
                    <span className="font-gauge shrink-0 font-semibold text-amber-700">
                      {scoreObj.topTighteningDriver.percentile}%
                    </span>
                  </div>
                )}

                <div className="pt-0.5 text-[11px] font-medium text-water group-hover:underline">
                  查看专题
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
