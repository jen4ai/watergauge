import { useEffect, useMemo, useRef, useState } from 'react';
import * as echarts from 'echarts';
import type { SeriesPoint } from '../types/liquidity';

export type TimeRangeKey = '1M' | '3M' | '1Y' | '3Y' | '5Y' | 'MAX';

export const TIME_RANGE_OPTIONS: TimeRangeKey[] = ['1M', '3M', '1Y', '3Y', '5Y', 'MAX'];

export function filterPointsByRange(points: SeriesPoint[], range: TimeRangeKey): SeriesPoint[] {
  if (points.length === 0 || range === 'MAX') return points;
  const latest = points[points.length - 1][0];
  const d = new Date(`${latest}T00:00:00Z`);
  const daysMap: Record<Exclude<TimeRangeKey, 'MAX'>, number> = {
    '1M': 31,
    '3M': 92,
    '1Y': 366,
    '3Y': 365 * 3 + 1,
    '5Y': 365 * 5 + 2,
  };
  d.setUTCDate(d.getUTCDate() - daysMap[range]);
  const cutoff = d.toISOString().slice(0, 10);
  const filtered = points.filter((p) => p[0] >= cutoff);
  return filtered.length >= 2 ? filtered : points;
}

function alignBenchmarkToTarget(targetDates: string[], benchmark: SeriesPoint[]): (number | null)[] {
  if (benchmark.length === 0) return targetDates.map(() => null);
  let ptr = 0;
  return targetDates.map((dt) => {
    while (ptr + 1 < benchmark.length && benchmark[ptr + 1][0] <= dt) {
      ptr++;
    }
    if (benchmark[ptr][0] > dt) return null;
    return benchmark[ptr][1];
  });
}

function formatCompactAxis(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 10000) return `${(val / 1000).toFixed(0)}k`;
  if (abs >= 1000) return `${Number((val / 1000).toFixed(1))}k`;
  return `${Number(val.toFixed(2))}`;
}

interface LiquidityChartProps {
  title: string;
  seriesName: string;
  unit: string;
  decimals: number;
  points: SeriesPoint[];
  lineColor?: string;
  benchmarkName?: string;
  benchmarkPoints?: SeriesPoint[] | null;
  referenceLines?: { value: number; label: string; color?: string }[];
  range: TimeRangeKey;
  height?: number;
}

export function LiquidityChart({
  seriesName,
  unit,
  decimals,
  points,
  lineColor = '#0D9488',
  benchmarkName,
  benchmarkPoints,
  referenceLines,
  range,
  height = 340,
}: LiquidityChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const [isCompact, setIsCompact] = useState(false);

  const effectiveHeight = isCompact ? Math.min(height, 260) : height;

  const sliced = useMemo(() => filterPointsByRange(points, range), [points, range]);

  const alignedBenchmark = useMemo(() => {
    if (!benchmarkPoints || benchmarkPoints.length === 0 || sliced.length === 0) return null;
    return alignBenchmarkToTarget(
      sliced.map((p) => p[0]),
      benchmarkPoints
    );
  }, [sliced, benchmarkPoints]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncWidth = (width: number) => {
      if (width > 0) {
        setIsCompact(width < 420);
      }
      chartRef.current?.resize();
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
    if (!containerRef.current) return;
    if (!chartRef.current) {
      chartRef.current = echarts.init(containerRef.current);
    }
    const chart = chartRef.current;

    const dates = sliced.map((p) => p[0]);
    const values = sliced.map((p) => p[1]);
    const hasBenchmark = Boolean(alignedBenchmark && benchmarkName);

    const markLineData = (referenceLines ?? []).map((r) => ({
      yAxis: r.value,
      name: r.label,
      lineStyle: { color: r.color ?? '#94A3B8', type: 'dashed' as const, width: 1.2 },
      label: {
        formatter: r.label,
        color: r.color ?? '#64748B',
        fontSize: isCompact ? 10 : 11,
        position: 'insideEndTop' as const,
      },
    }));

    const series: echarts.SeriesOption[] = [
      {
        name: seriesName,
        type: 'line',
        yAxisIndex: 0,
        data: values,
        showSymbol: false,
        smooth: false,
        lineStyle: { width: 2.2, color: lineColor },
        itemStyle: { color: lineColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: `${lineColor}24` },
            { offset: 1, color: `${lineColor}02` },
          ]),
        },
        markLine: markLineData.length > 0 ? { symbol: 'none', data: markLineData } : undefined,
      },
    ];

    if (hasBenchmark && alignedBenchmark) {
      series.push({
        name: benchmarkName,
        type: 'line',
        yAxisIndex: 1,
        data: alignedBenchmark,
        showSymbol: false,
        smooth: false,
        lineStyle: { width: 1.6, color: '#4F46E5', type: 'solid', opacity: 0.78 },
        itemStyle: { color: '#4F46E5' },
      });
    }

    chart.setOption(
      {
        animationDuration: 280,
        grid: isCompact
          ? { left: 42, right: hasBenchmark ? 44 : 12, top: 48, bottom: 26 }
          : { left: 56, right: hasBenchmark ? 58 : 20, top: 52, bottom: 32 },
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: 'rgba(255, 255, 255, 0.97)',
          borderColor: '#E2E8F0',
          borderWidth: 1,
          ...(isCompact
            ? {
                padding: [6, 8],
                textStyle: { color: '#0F172A', fontSize: 11 },
                extraCssText: 'max-width: 240px; white-space: normal;',
              }
            : {
                textStyle: { color: '#0F172A', fontSize: 12 },
              }),
          valueFormatter: (val: unknown) => {
            if (typeof val !== 'number') return '--';
            return val.toLocaleString('en-US', {
              minimumFractionDigits: decimals,
              maximumFractionDigits: decimals,
            });
          },
        },
        legend: isCompact
          ? {
              top: 0,
              left: 'center',
              itemWidth: 10,
              itemHeight: 6,
              itemGap: 10,
              textStyle: { color: '#475569', fontSize: 11 },
            }
          : {
              top: 0,
              left: 'center',
              itemWidth: 14,
              itemHeight: 8,
              textStyle: { color: '#475569', fontSize: 12 },
            },
        xAxis: {
          type: 'category',
          data: dates,
          boundaryGap: false,
          axisLine: { lineStyle: { color: '#E2E8F0' } },
          axisLabel: {
            color: '#64748B',
            fontSize: isCompact ? 10 : 11,
            hideOverlap: true,
            ...(isCompact
              ? {
                  formatter: (val: string) =>
                    val.length >= 10
                      ? range === '1M' || range === '3M'
                        ? val.slice(5).replace('-', '/')
                        : val.slice(2, 7).replace('-', '/')
                      : val,
                }
              : {}),
          },
        },
        yAxis: [
          {
            type: 'value',
            scale: true,
            name: unit,
            ...(isCompact ? { splitNumber: 4, nameGap: 10 } : {}),
            nameTextStyle: { color: '#64748B', fontSize: isCompact ? 10 : 11, align: 'left' },
            splitLine: { lineStyle: { color: '#F1F5F9' } },
            axisLabel: {
              color: '#64748B',
              fontSize: isCompact ? 10 : 11,
              ...(isCompact ? { formatter: (val: number) => formatCompactAxis(val) } : {}),
            },
          },
          ...(hasBenchmark
            ? [
                {
                  type: 'value' as const,
                  scale: true,
                  name: benchmarkName,
                  ...(isCompact ? { splitNumber: 4, nameGap: 10 } : {}),
                  nameTextStyle: {
                    color: '#4F46E5',
                    fontSize: isCompact ? 10 : 11,
                    align: 'right' as const,
                  },
                  splitLine: { show: false },
                  axisLabel: {
                    color: '#4F46E5',
                    fontSize: isCompact ? 10 : 11,
                    ...(isCompact ? { formatter: (val: number) => formatCompactAxis(val) } : {}),
                  },
                },
              ]
            : []),
        ],
        series,
      },
      true
    );

    const rafId = requestAnimationFrame(() => chart.resize());
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [
    sliced,
    alignedBenchmark,
    seriesName,
    unit,
    decimals,
    lineColor,
    benchmarkName,
    referenceLines,
    isCompact,
    range,
    effectiveHeight,
  ]);

  useEffect(() => {
    return () => {
      chartRef.current?.dispose();
      chartRef.current = null;
    };
  }, []);

  return <div ref={containerRef} style={{ height: effectiveHeight }} className="w-full" />;
}
