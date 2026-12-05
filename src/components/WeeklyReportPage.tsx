import { useState } from 'react';
import { Calendar, Compass, Eye, FileText, GitCompareArrows, TrendingDown, TrendingUp } from 'lucide-react';
import type { MarketId, WeeklyReport } from '../types/liquidity';
import { formatSigned, formatSyncTime, outlookBiasMeta, quadrantMeta, statusMeta } from '../utils/format';
import type { NavTab } from './Navbar';

interface WeeklyReportPageProps {
  reports: WeeklyReport[];
  onNavigate: (tab: NavTab, indicatorId?: string) => void;
}

export function WeeklyReportPage({ reports, onNavigate }: WeeklyReportPageProps) {
  const [selectedWeekId, setSelectedWeekId] = useState<string>(reports[0]?.weekId ?? '');
  const report = reports.find((r) => r.weekId === selectedWeekId) ?? reports[0];

  if (!report) {
    return (
      <div className="research-card p-8 text-center text-sm text-slate-500">
        暂无周报数据，请先运行 <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run fetch-data</code> 生成。
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Report Header */}
      <section className="research-card p-4 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white">
                <FileText className="h-3.5 w-3.5 text-emerald-400" />
                WaterGauge 流动性周报
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                <Calendar className="h-3.5 w-3.5" />
                {report.weekId} ({report.dateRange})
              </span>
            </div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">{report.headline}</h1>
            <p className="max-w-4xl text-sm leading-relaxed text-slate-600">{report.executiveSummary}</p>
          </div>

          {reports.length > 0 && (
            <div className="shrink-0">
              <label className="block text-[11px] font-medium text-slate-500">历史周报归档</label>
              <select
                value={report.weekId}
                onChange={(e) => setSelectedWeekId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-base font-semibold text-slate-800 sm:w-auto sm:py-1.5 sm:text-xs"
              >
                {reports.map((r) => (
                  <option key={r.weekId} value={r.weekId}>
                    {r.weekId} ({r.dateRange})
                  </option>
                ))}
              </select>
              <div className="mt-1.5 text-[11px] text-slate-400">
                生成时间：{formatSyncTime(report.generatedAt)}
              </div>
            </div>
          )}
        </div>

        {/* Score strip */}
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {report.marketSnapshots.map((s) => {
            const sm = statusMeta(s.status);
            const isUp = s.delta1w >= 0;
            return (
              <div
                key={s.marketId}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3"
              >
                <div>
                  <div className="text-xs font-semibold text-slate-500">{s.marketName}</div>
                  <div className="mt-1 flex items-baseline gap-2 tabular-nums">
                    <span className="text-2xl font-bold text-slate-900">{s.score.toFixed(1)}</span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                        isUp ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {formatSigned(s.delta1w, 1)}
                    </span>
                  </div>
                </div>
                <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sm.bgClass} ${sm.textClass} ${sm.borderClass}`}>
                  {sm.label}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 1: This Week Dynamic Summary */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-slate-900">一、本周三大市场流动性动态总结</h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {report.marketReviews.map((rev) => {
            const sm = statusMeta(rev.status);
            return (
              <div key={rev.marketId} className="research-card flex flex-col justify-between p-4 sm:p-5">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h3 className="text-base font-bold text-slate-900">{rev.marketName}</h3>
                    <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${sm.bgClass} ${sm.textClass} ${sm.borderClass}`}>
                      {rev.score.toFixed(1)} 分 · {sm.label}
                    </span>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-slate-700">{rev.narrative}</p>
                </div>

                <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                  {rev.topImprover && (
                    <button
                      type="button"
                      onClick={() => onNavigate(rev.marketId as MarketId, rev.topImprover!.id)}
                      className="flex w-full items-center justify-between rounded-lg bg-emerald-50/70 px-3 py-2 text-left hover:bg-emerald-50"
                    >
                      <span className="font-medium text-emerald-900">边际最宽松：{rev.topImprover.name}</span>
                      <span className="font-semibold text-emerald-700 tabular-nums">
                        {rev.topImprover.percentile}% 分位
                      </span>
                    </button>
                  )}
                  {rev.topTightener && (
                    <button
                      type="button"
                      onClick={() => onNavigate(rev.marketId as MarketId, rev.topTightener!.id)}
                      className="flex w-full items-center justify-between rounded-lg bg-amber-50/70 px-3 py-2 text-left hover:bg-amber-50"
                    >
                      <span className="font-medium text-amber-900">主要拖累：{rev.topTightener.name}</span>
                      <span className="font-semibold text-amber-700 tabular-nums">
                        {rev.topTightener.percentile}% 分位
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 2: VIX vs VXN Weekly Resonance & Divergence */}
      {report.vixVxnSummary && (
        <section className="research-card p-4 sm:p-5">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-2">
              <GitCompareArrows className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">二、VIX vs VXN 本周同向与背离点评</h2>
            </div>
            <span
              className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${
                quadrantMeta(report.vixVxnSummary.quadrant).badgeClass
              }`}
            >
              {report.vixVxnSummary.label}
            </span>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-700">{report.vixVxnSummary.commentary}</p>
        </section>
      )}

      {/* Section 3: Next Week Trend Outlook */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass className="h-5 w-5 text-slate-800" />
          <h2 className="text-base font-bold text-slate-900">三、下周趋势研判与跨市场传导展望</h2>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          {report.nextWeekOutlook.map((out) => {
            const bm = outlookBiasMeta(out.bias);
            return (
              <div
                key={out.marketId}
                className={`research-card border-l-4 p-4 sm:p-5 ${bm.borderAccent}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-slate-900">{out.marketName}</h3>
                  <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                    置信度：{out.confidence}
                  </span>
                </div>
                <div className="mt-2">
                  <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${bm.badgeClass}`}>
                    {out.biasLabel}
                  </span>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-700">{out.rationale}</p>
                <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  核心观察锚：<strong className="text-slate-700">{out.keyDriver}</strong>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 4: Next Week Watchlist */}
      <section className="research-card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5 sm:py-4">
          <Eye className="h-4 w-4 text-slate-700" />
          <h2 className="text-base font-bold text-slate-900">四、下周重点盯盘观测位 (Watchlist)</h2>
        </div>

        {/* Mobile Watchlist Cards */}
        <div className="divide-y divide-slate-100 md:hidden">
          {report.watchlist.map((w) => (
            <button
              key={w.indicatorId}
              type="button"
              onClick={() => onNavigate(w.marketId, w.indicatorId)}
              className="w-full p-4 text-left transition-colors active:bg-slate-50"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-bold text-slate-900">{w.indicatorName}</span>
                <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                  {w.currentValueText}
                </span>
              </div>
              <div className="mt-2 rounded-lg bg-indigo-50/70 px-3 py-2 text-xs text-indigo-800">
                <span className="font-semibold">关键触发条件：</span>
                {w.triggerCondition}
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                <span className="font-semibold text-slate-700">流动性含义：</span>
                {w.implication}
              </p>
            </button>
          ))}
        </div>

        {/* Desktop Watchlist Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                <th className="px-5 py-3">观测指标</th>
                <th className="px-5 py-3">当前水平</th>
                <th className="px-5 py-3">下周关键触发条件</th>
                <th className="px-5 py-3">交易与流动性含义</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.watchlist.map((w) => (
                <tr
                  key={w.indicatorId}
                  onClick={() => onNavigate(w.marketId, w.indicatorId)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <td className="px-5 py-3 font-semibold text-slate-900">{w.indicatorName}</td>
                  <td className="px-5 py-3 text-xs font-semibold text-slate-700 tabular-nums">
                    {w.currentValueText}
                  </td>
                  <td className="px-5 py-3 text-xs font-medium text-indigo-700">{w.triggerCondition}</td>
                  <td className="px-5 py-3 text-xs text-slate-600">{w.implication}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
