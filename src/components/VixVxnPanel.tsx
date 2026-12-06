import { useEffect, useRef, useState } from 'react';
import { GitCompareArrows } from 'lucide-react';
import { echarts, type ECharts } from '../lib/echarts';
import type { VixVxnAnalysis } from '../types/liquidity';
import { formatSigned, quadrantMeta } from '../utils/format';

interface VixVxnPanelProps {
  analysis: VixVxnAnalysis;
}

export function VixVxnPanel({ analysis }: VixVxnPanelProps) {
  const chartRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<ECharts | null>(null);
  const [isCompact, setIsCompact] = useState(false);
  const qMeta = quadrantMeta(analysis.quadrant);

  useEffect(() => {
    const el = chartRef.current;
    if (!el) return;

    const syncWidth = (width: number) => {
      if (width > 0) {
        setIsCompact(width < 420);
      }
      instanceRef.current?.resize();
    };

    syncWidth(el.clientWidth);

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width ?? el.clientWidth;
        syncWidth(w);
      });
      observer.observe(el);
      return () => observer.disconnect();
    }

    const handleResize = () => syncWidth(el.clientWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    if (!instanceRef.current) {
      instanceRef.current = echarts.init(chartRef.current);
    }
    const chart = instanceRef.current;

    const dates = analysis.recentSeries.map((r) => r.date);
    const vixVals = analysis.recentSeries.map((r) => r.vix);
    const vxnVals = analysis.recentSeries.map((r) => r.vxn);
    const spreadVals = analysis.recentSeries.map((r) => r.spread);

    const markAreas = analysis.divergenceZones.map((z) => [
      {
        xAxis: z.startDate,
        itemStyle: {
          color:
            z.type === 'tech_stress_divergence'
              ? 'rgba(217, 119, 6, 0.10)'
              : 'rgba(29, 92, 134, 0.09)',
        },
      },
      { xAxis: z.endDate },
    ]);

    chart.setOption(
      {
        animationDuration: isCompact ? 120 : 280,
        axisPointer: { link: [{ xAxisIndex: 'all' }] },
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: 'rgba(255, 255, 255, 0.97)',
          borderColor: '#CFD8DC',
          borderWidth: 1,
          ...(isCompact
            ? {
                padding: [6, 8],
                textStyle: { color: '#13222D', fontSize: 11 },
                extraCssText: 'max-width: 240px; white-space: normal;',
              }
            : {
                textStyle: { color: '#13222D', fontSize: 12 },
              }),
        },
        legend: isCompact
          ? {
              top: 0,
              left: 'center',
              itemWidth: 10,
              itemHeight: 6,
              itemGap: 8,
              textStyle: { color: '#4A5A63', fontSize: 10 },
            }
          : {
              top: 0,
              left: 'center',
              textStyle: { color: '#4A5A63', fontSize: 12 },
            },
        grid: isCompact
          ? [
              { left: 36, right: 10, top: 62, height: '38%' },
              { left: 36, right: 10, top: '68%', height: '22%' },
            ]
          : [
              { left: 52, right: 20, top: 48, height: '44%' },
              { left: 52, right: 20, top: '69%', height: '21%' },
            ],
        xAxis: [
          {
            type: 'category',
            gridIndex: 0,
            data: dates,
            boundaryGap: false,
            axisLabel: { show: false },
            axisLine: { lineStyle: { color: '#CFD8DC' } },
          },
          {
            type: 'category',
            gridIndex: 1,
            data: dates,
            boundaryGap: true,
            axisLabel: {
              color: '#64757E',
              fontSize: isCompact ? 10 : 11,
              hideOverlap: true,
              ...(isCompact
                ? {
                    formatter: (val: string) =>
                      val.length >= 10 ? val.slice(2, 7).replace('-', '/') : val,
                  }
                : {}),
            },
            axisLine: { lineStyle: { color: '#CFD8DC' } },
          },
        ],
        yAxis: [
          {
            type: 'value',
            gridIndex: 0,
            scale: true,
            name: '波动率指数',
            nameTextStyle: { color: '#64757E', fontSize: isCompact ? 10 : 11, align: 'left' },
            splitLine: { lineStyle: { color: '#E4EAEC' } },
            axisLabel: {
              color: '#64757E',
              fontFamily: "'Barlow Condensed', -apple-system, sans-serif",
              fontSize: isCompact ? 11 : 12,
            },
          },
          {
            type: 'value',
            gridIndex: 1,
            scale: true,
            name: 'VXN-VIX 利差',
            ...(isCompact ? { splitNumber: 3 } : {}),
            nameTextStyle: { color: '#64757E', fontSize: isCompact ? 10 : 11, align: 'left' },
            splitLine: { lineStyle: { color: '#E4EAEC' } },
            axisLabel: {
              color: '#64757E',
              fontFamily: "'Barlow Condensed', -apple-system, sans-serif",
              fontSize: isCompact ? 11 : 12,
            },
          },
        ],
        series: [
          {
            name: 'VIX (标普500)',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: vixVals,
            showSymbol: false,
            sampling: 'lttb',
            lineStyle: { width: 2, color: '#13222D' },
            itemStyle: { color: '#13222D' },
            markArea: markAreas.length > 0 ? { silent: true, data: markAreas as any } : undefined,
          },
          {
            name: 'VXN (纳指100)',
            type: 'line',
            xAxisIndex: 0,
            yAxisIndex: 0,
            data: vxnVals,
            showSymbol: false,
            sampling: 'lttb',
            lineStyle: { width: 2.1, color: '#1D5C86' },
            itemStyle: { color: '#1D5C86' },
          },
          {
            name: 'VXN - VIX 利差',
            type: 'bar',
            xAxisIndex: 1,
            yAxisIndex: 1,
            data: spreadVals.map((v) => ({
              value: v,
              itemStyle: {
                color: v >= analysis.spreadThreshold90 ? '#D97706' : '#8A9AA2',
              },
            })),
            markLine: {
              symbol: 'none',
              data: [
                {
                  yAxis: analysis.spreadThreshold90,
                  lineStyle: { color: '#D97706', type: 'dashed', width: 1.2 },
                  label: {
                    formatter: `90%分位 (${analysis.spreadThreshold90})`,
                    color: '#B45309',
                    fontSize: isCompact ? 9 : 10,
                    position: 'insideEndTop',
                  },
                },
              ],
            },
          },
        ],
      },
      true
    );

    const rafId = requestAnimationFrame(() => chart.resize());
    return () => cancelAnimationFrame(rafId);
  }, [analysis, isCompact]);

  useEffect(() => {
    return () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, []);

  return (
    <section className="research-card p-3.5 sm:p-6">
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows className="h-5 w-5 text-water" />
            <h2 className="text-lg font-bold text-slate-900">VIX vs VXN 波动率共振与背离专题</h2>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            同步监测标普 500 恐慌指数 (VIX) 与纳指 100 科技波动率 (VXN)，识别系统性避险与科技成长结构分化（底色阴影标注背离期）
          </p>
        </div>
        <span className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold ${qMeta.badgeClass}`}>
          {analysis.label}
        </span>
      </div>

      {/* Metrics Strip */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] font-medium text-slate-500">VIX 最新 / 5日变动</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-gauge">
            <span className="text-xl font-bold text-slate-900">{analysis.vix.toFixed(2)}</span>
            <span className="text-xs font-medium text-slate-600">{formatSigned(analysis.vixDelta5d, 2)}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] font-medium text-slate-500">VXN 最新 / 5日变动</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-gauge">
            <span className="text-xl font-bold text-water">{analysis.vxn.toFixed(2)}</span>
            <span className="text-xs font-medium text-slate-600">{formatSigned(analysis.vxnDelta5d, 2)}</span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] font-medium text-slate-500">VXN - VIX 利差</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-gauge text-xl font-bold text-slate-900">{analysis.spread.toFixed(2)}</span>
            <span className="text-xs text-slate-500">3年分位 <span className="font-gauge">{analysis.spreadPercentile3y}%</span></span>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
          <div className="text-[11px] font-medium text-slate-500">VXN / VIX 比值</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-gauge text-xl font-bold text-slate-900">{analysis.ratio.toFixed(3)}</span>
            <span className="text-xs text-slate-500">科技波动倍率</span>
          </div>
        </div>
        <div className="col-span-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">20日日变动相关性</div>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="font-gauge text-xl font-bold text-slate-900">
              {analysis.corr20d !== null ? analysis.corr20d.toFixed(3) : '--'}
            </span>
            <span className="text-xs text-slate-500">
              {(analysis.corr20d ?? 1) < 0.6 ? '相关性走弱/易背离' : '高度共振'}
            </span>
          </div>
        </div>
      </div>

      {/* Dual Chart */}
      <div className="mt-4">
        <div ref={chartRef} style={{ height: isCompact ? 320 : 360 }} className="w-full" />
      </div>

      {/* Research Interpretation */}
      <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:grid-cols-2">
        <div>
          <div className="text-xs font-semibold text-slate-500">量化状态研判</div>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">{analysis.summary}</p>
        </div>
        <div>
          <div className="text-xs font-semibold text-slate-500">风格与流动性含义</div>
          <p className="mt-1 text-sm leading-relaxed text-slate-700">{analysis.styleImplication}</p>
        </div>
      </div>
    </section>
  );
}

export default VixVxnPanel;
