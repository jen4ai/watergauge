import { useEffect, useRef } from 'react';
import { echarts, type ECharts } from '../lib/echarts';
import type { RotationQuadrant, SectorMetrics } from '../types/cnRotation';

interface SectorRotationScatterProps {
  sectors: SectorMetrics[];
  selectedCode: string;
  onSelectSector: (code: string) => void;
}

const QUADRANT_COLOR: Record<RotationQuadrant, string> = {
  leading: '#DC2626',   // 红涨强势
  improving: '#D97706', // 琥珀启动
  weakening: '#6366F1', // 靛蓝高位分歧
  lagging: '#059669',   // 绿跌弱势
};

export default function SectorRotationScatter({
  sectors,
  selectedCode,
  onSelectSector,
}: SectorRotationScatterProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<ECharts | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const chart = echarts.init(containerRef.current);
    chartRef.current = chart;

    const ro = new ResizeObserver(() => {
      chart.resize();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      chart.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || sectors.length === 0) return;

    const xs = sectors.map((s) => s.rrgX);
    const ys = sectors.map((s) => s.rrgY);
    const maxDevX = Math.max(6, ...xs.map((x) => Math.abs(x - 100)));
    const maxDevY = Math.max(6, ...ys.map((y) => Math.abs(y - 100)));
    const spanX = Math.ceil(maxDevX + 2);
    const spanY = Math.ceil(maxDevY + 2);
    const minX = 100 - spanX;
    const maxX = 100 + spanX;
    const minY = 100 - spanY;
    const maxY = 100 + spanY;

    const data = sectors.map((s) => ({
      name: s.name,
      value: [s.rrgX, s.rrgY, s.turnoverSharePct, s.compositeScore],
      sector: s,
      symbolSize: Math.max(12, Math.min(34, 9 + s.turnoverSharePct * 2.1)),
      itemStyle: {
        color: QUADRANT_COLOR[s.quadrant],
        opacity: s.code === selectedCode ? 1 : 0.78,
        borderColor: s.code === selectedCode ? '#0F172A' : '#FFFFFF',
        borderWidth: s.code === selectedCode ? 2.5 : 1.2,
      },
      label: {
        show: s.code === selectedCode || s.compositeScore >= 60 || s.turnoverSharePct >= 4.5,
        formatter: s.name,
        position: 'top' as const,
        fontSize: 11,
        fontWeight: s.code === selectedCode ? 700 : 500,
        color: s.code === selectedCode ? '#0F172A' : '#334155',
      },
    }));

    chart.setOption(
      {
        animationDuration: 300,
        grid: { left: 46, right: 20, top: 28, bottom: 42 },
        tooltip: {
          trigger: 'item',
          backgroundColor: 'rgba(15, 23, 42, 0.94)',
          borderColor: '#334155',
          textStyle: { color: '#F8FAFC', fontSize: 12 },
          formatter: (params: any) => {
            const s: SectorMetrics | undefined = params?.data?.sector;
            if (!s) return '';
            const sign1 = s.pct1d >= 0 ? '+' : '';
            const sign5 = s.pct5d >= 0 ? '+' : '';
            const flowSign = s.mainFlow5dBillion >= 0 ? '+' : '';
            return [
              `<div style="font-weight:700;margin-bottom:4px">${s.name} · ${s.quadrantLabel} (${s.compositeScore}分)</div>`,
              `<div>当日 / 5日：<span style="color:${s.pct1d >= 0 ? '#F87171' : '#34D399'}">${sign1}${s.pct1d}%</span> / <span style="color:${s.pct5d >= 0 ? '#F87171' : '#34D399'}">${sign5}${s.pct5d}%</span></div>`,
              `<div>5日主力净流：${flowSign}${s.mainFlow5dBillion} 亿 · 量比 ${s.volumeRatio20d}x</div>`,
              `<div>成交占比：${s.turnoverSharePct}%（60日分位 ${s.turnoverSharePct60d}%）</div>`,
              `<div style="color:#94A3B8;margin-top:3px;font-size:11px">点击气泡查看该板块量价资金下钻图</div>`,
            ].join('');
          },
        },
        xAxis: {
          type: 'value',
          name: '相对趋势强度 (RS)',
          nameLocation: 'middle',
          nameGap: 24,
          nameTextStyle: { color: '#64748B', fontSize: 11 },
          min: minX,
          max: maxX,
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#64748B', fontSize: 11 },
          splitLine: { lineStyle: { color: '#F1F5F9' } },
        },
        yAxis: {
          type: 'value',
          name: '动量与资金加速度',
          nameTextStyle: { color: '#64748B', fontSize: 11, padding: [0, 0, 0, 28] },
          min: minY,
          max: maxY,
          axisLine: { lineStyle: { color: '#CBD5E1' } },
          axisLabel: { color: '#64748B', fontSize: 11 },
          splitLine: { lineStyle: { color: '#F1F5F9' } },
        },
        series: [
          {
            type: 'scatter',
            data,
            emphasis: {
              scale: 1.18,
            },
            markLine: {
              silent: true,
              symbol: 'none',
              lineStyle: { color: '#94A3B8', type: 'dashed', width: 1.2 },
              data: [{ xAxis: 100 }, { yAxis: 100 }],
              label: { show: false },
            },
            markArea: {
              silent: true,
              data: [
                [
                  {
                    xAxis: 100,
                    yAxis: 100,
                    itemStyle: { color: 'rgba(220, 38, 38, 0.045)' },
                    label: {
                      show: true,
                      position: 'insideTopRight',
                      formatter: '领涨主升',
                      color: '#B91C1C',
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  { xAxis: maxX, yAxis: maxY },
                ],
                [
                  {
                    xAxis: minX,
                    yAxis: 100,
                    itemStyle: { color: 'rgba(217, 119, 6, 0.045)' },
                    label: {
                      show: true,
                      position: 'insideTopLeft',
                      formatter: '启动轮动',
                      color: '#B45309',
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  { xAxis: 100, yAxis: maxY },
                ],
                [
                  {
                    xAxis: 100,
                    yAxis: minY,
                    itemStyle: { color: 'rgba(99, 102, 241, 0.04)' },
                    label: {
                      show: true,
                      position: 'insideBottomRight',
                      formatter: '高位分歧',
                      color: '#4338CA',
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  { xAxis: maxX, yAxis: 100 },
                ],
                [
                  {
                    xAxis: minX,
                    yAxis: minY,
                    itemStyle: { color: 'rgba(5, 150, 105, 0.04)' },
                    label: {
                      show: true,
                      position: 'insideBottomLeft',
                      formatter: '弱势承压',
                      color: '#047857',
                      fontSize: 11,
                      fontWeight: 600,
                    },
                  },
                  { xAxis: 100, yAxis: 100 },
                ],
              ],
            },
          },
        ],
      },
      true
    );

    chart.off('click');
    chart.on('click', (params: any) => {
      const code: string | undefined = params?.data?.sector?.code;
      if (code) {
        onSelectSector(code);
      }
    });
  }, [sectors, selectedCode, onSelectSector]);

  return <div ref={containerRef} className="h-[320px] w-full sm:h-[360px]" />;
}
