import { useMemo, useState } from 'react';
import { ArrowUpDown } from 'lucide-react';
import { INDICATORS, MARKET_META } from '../config/indicators';
import type { ManifestData, MarketId } from '../types/liquidity';
import { formatSigned, formatValue, statusMeta } from '../utils/format';
import type { NavTab } from './Navbar';

interface ReviewMatrixPageProps {
  manifest: ManifestData;
  onNavigate: (tab: NavTab, indicatorId?: string) => void;
}

type FilterOption = 'all' | MarketId;
type SortKey = 'market' | 'percentile_asc' | 'percentile_desc';

export function ReviewMatrixPage({ manifest, onNavigate }: ReviewMatrixPageProps) {
  const [filter, setFilter] = useState<FilterOption>('all');
  const [sortKey, setSortKey] = useState<SortKey>('market');

  const rows = useMemo(() => {
    const list = INDICATORS.filter((m) => (filter === 'all' ? true : m.marketId === filter)).map((meta) => ({
      meta,
      snap: manifest.indicators[meta.id],
    }));

    if (sortKey === 'percentile_asc') {
      list.sort((a, b) => (a.snap?.easingPercentile3y ?? 50) - (b.snap?.easingPercentile3y ?? 50));
    } else if (sortKey === 'percentile_desc') {
      list.sort((a, b) => (b.snap?.easingPercentile3y ?? 50) - (a.snap?.easingPercentile3y ?? 50));
    }
    return list;
  }, [filter, sortKey, manifest]);

  return (
    <div className="space-y-5">
      <section className="research-card flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">全市场周期复盘热力矩阵</h1>
          <p className="mt-1 text-sm text-slate-600">
            一屏对比 20 项核心指标的最新水位、1D / 1W / 1M 边际变化及近 3 年宽松分位（点击任意指标直达交互式图表）
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-1 scrollbar-none">
            {(
              [
                ['all', '全部 (20)'],
                ['usd', '美元 (6)'],
                ['us_equity', '美股 (8)'],
                ['cn_equity', 'A股 (6)'],
              ] as [FilterOption, string][]
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilter(val)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium sm:px-3 sm:py-1 ${
                  filter === val ? 'bg-water text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setSortKey((prev) =>
                prev === 'market' ? 'percentile_asc' : prev === 'percentile_asc' ? 'percentile_desc' : 'market'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:py-1.5"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            <span>
              {sortKey === 'market'
                ? '按市场分组'
                : sortKey === 'percentile_asc'
                ? '最紧优先 ↑'
                : '最松优先 ↓'}
            </span>
          </button>
        </div>
      </section>

      {/* Mobile Card List */}
      <section className="space-y-3 md:hidden">
        {rows.map(({ meta, snap }) => {
          if (!snap) return null;
          const sMeta = statusMeta(snap.status);
          const mName = MARKET_META[meta.marketId].shortName;

          return (
            <button
              key={meta.id}
              type="button"
              onClick={() => onNavigate(meta.marketId, meta.id)}
              className="research-card w-full p-4 text-left transition-colors active:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {mName}
                    </span>
                    <span className="truncate text-sm font-bold text-slate-900">{meta.shortName}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                    <span>{meta.frequency}</span>
                    <span className="h-3 w-px bg-slate-300" />
                    <span>{meta.easingDirection === 'up' ? '↑宽松' : '↓宽松'}</span>
                    <span className="h-3 w-px bg-slate-300" />
                    <span className="tabular-nums">{snap.latestDate}</span>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sMeta.bgClass} ${sMeta.textClass} ${sMeta.borderClass}`}
                >
                  {sMeta.label}
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-1.5 tabular-nums">
                <span className="font-gauge text-[28px] font-bold leading-none text-slate-900">
                  {formatValue(snap.latestValue, meta.decimals)}
                </span>
                <span className="text-xs text-slate-500">{meta.unit}</span>
              </div>

              <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-center text-xs font-gauge">
                <div>
                  <div className="text-[10px] text-slate-400">1日</div>
                  <div className="font-medium text-slate-700">{formatSigned(snap.delta1d, meta.decimals)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">1周</div>
                  <div className="font-semibold text-slate-900">{formatSigned(snap.delta1w, meta.decimals)}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-400">1月</div>
                  <div className="font-medium text-slate-700">{formatSigned(snap.delta1m, meta.decimals)}</div>
                </div>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-500">3年宽松分位</span>
                  <span className="font-gauge text-sm font-semibold text-slate-800">{snap.easingPercentile3y}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${snap.easingPercentile3y}%`,
                      backgroundColor: sMeta.barColor,
                    }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Desktop Table */}
      <section className="research-card hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-semibold text-slate-500">
                <th className="px-4 py-3">市场</th>
                <th className="px-4 py-3">观测指标</th>
                <th className="px-4 py-3 text-right">最新值</th>
                <th className="px-4 py-3 text-right">1日变化</th>
                <th className="px-4 py-3 text-right">1周变化</th>
                <th className="px-4 py-3 text-right">1月变化</th>
                <th className="px-4 py-3">3年宽松分位</th>
                <th className="px-4 py-3">状态</th>
                <th className="px-4 py-3 text-right">数据截止</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map(({ meta, snap }) => {
                if (!snap) return null;
                const sMeta = statusMeta(snap.status);
                const mName = MARKET_META[meta.marketId].shortName;

                return (
                  <tr
                    key={meta.id}
                    onClick={() => onNavigate(meta.marketId, meta.id)}
                    className="cursor-pointer transition-colors hover:bg-slate-50/90"
                  >
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {mName}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{meta.shortName}</div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                        <span>{meta.frequency}</span>
                        <span className="h-3 w-px bg-slate-300" />
                        <span>{meta.easingDirection === 'up' ? '↑宽松' : '↓宽松'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-gauge text-base font-bold text-slate-900">
                      {formatValue(snap.latestValue, meta.decimals)}
                      <span className="ml-1 font-sans text-xs font-normal text-slate-400">{meta.unit}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-gauge text-sm text-slate-600">
                      {formatSigned(snap.delta1d, meta.decimals)}
                    </td>
                    <td className="px-4 py-3 text-right font-gauge text-sm font-medium text-slate-800">
                      {formatSigned(snap.delta1w, meta.decimals)}
                    </td>
                    <td className="px-4 py-3 text-right font-gauge text-sm text-slate-600">
                      {formatSigned(snap.delta1m, meta.decimals)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${snap.easingPercentile3y}%`,
                              backgroundColor: sMeta.barColor,
                            }}
                          />
                        </div>
                        <span className="w-10 text-right font-gauge text-sm font-semibold text-slate-700">
                          {snap.easingPercentile3y}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sMeta.bgClass} ${sMeta.textClass} ${sMeta.borderClass}`}
                      >
                        {sMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-slate-500 tabular-nums">
                      {snap.latestDate}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
