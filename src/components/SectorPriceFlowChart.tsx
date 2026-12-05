import { useEffect, useRef } from 'react';
import { echarts, type ECharts } from '../lib/echarts';
import type { SectorMetrics } from '../types/cnRotation';

interface SectorPriceFlowChartProps {
  sector: SectorMetrics;
}

export default function SectorPriceFlowChart({ sector }: SectorPriceFlowChartProps) {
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
    if (!chart || sector.recentSeries.length === 0) return;

    const dates = sector.recentSeries.map((d) => d.date.slice(5));
    const closes = sector.recentSeries.map((d) => d.close);
    const ma5 = sector.recentSeries.map((d) => d.ma5);
    const ma20 = sector.recentSeries.map((d) => d.ma20);
    const turnovers = sector.recentSeries.map((d) => d.turnoverBillion);
    const flows = sector.recentSeries.map((d) => ({
      value: d.mainFlowBillion,
      itemStyle: {
        // 国内习惯：红净流入、绿净流出
        color: d.mainFlowBillion >= 0 ? '#DC2626' : '#059669',
        borderRadius: d.mainFlowBillion >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
      },
    }));

    chart.setOption(
      {
        animationDuration: 260,
        tooltip: {
          trigger: 'axis',
          axisPointer: { type: 'cross', link: [{ xAxisIndex: 'all' }] },
          backgroundColor: 'rgba(15, 23, 42, 0.94)',
          borderColor: '#334155',
          textStyle: { color: '#F8FAFC', fontSize: 12 },
          formatter: (params: any) => {
            if (!Array.isArray(params) || params.length === 0) return '';
            const idx = params[0].dataIndex;
            const bar = sector.recentSeries[idx];
            if (!bar) return '';
            const flowSign = bar.mainFlowBillion >= 0 ? '+' : '';
            const flowColor = bar.mainFlowBillion >= 0 ? '#F87171' : '#34D399';
            return [
              `<div style="font-weight:700;margin-bottom:4px">${sector.name} · ${bar.date}</div>`,
              `<div>指数收盘：<b>${bar.close}</b>${bar.ma5 ? ` · MA5 ${bar.ma5}` : ''}${bar.ma20 ? ` · MA20 ${bar.ma20}` : ''}</div>`,
              `<div>板块成交额：<b>${bar.turnoverBillion}</b> 亿元</div>`,
              `<div>主力净流入：<b style="color:${flowColor}">${flowSign}${bar.mainFlowBillion} 亿元</b></div>`,
            ].join('');
          },
        },
        legend: {
          top: 0,
          left: 0,
          textStyle: { color: '#475569', fontSize: 11 },
          data: ['板块指数', 'MA5', 'MA20', '主力净流入(红入绿出)', '成交额'],
        },
        axisPointer: { link: [{ xAxisIndex: 'all' }] },
        grid: [
          { left: 50, right: 52, top: 34, height: '42%' },
          { left: 50, right: 52, top: '63%', height: '27%' },
        ],
        xAxis: [
          {
            type: 'category',
            data: dates,
            axisLabel: { show: false },
            axisLine: { lineStyle: { color: '#E2E8F0' } },
          },
          {
            type: 'category',
            gridIndex: 1,
            data: dates,
            axisLabel: { color: '#64748B', fontSize: 11 },
            axisLine: { lineStyle: { color: '#CBD5E1' } },
          },
        ],
        yAxis: [
          {
            type: 'value',
            scale: true,
            axisLabel: { color: '#64748B', fontSize: 11 },
            splitLine: { lineStyle: { color: '#F1F5F9' } },
          },
          {
            type: 'value',
            gridIndex: 1,
            name: '净流(亿)',
            nameTextStyle: { color: '#64748B', fontSize: 10 },
            axisLabel: { color: '#64748B', fontSize: 10 },
            splitLine: { lineStyle: { color: '#F1F5F9' } },
          },
          {
            type: 'value',
            gridIndex: 1,
            name: '成交(亿)',
            nameTextStyle: { color: '#64748B', fontSize: 10 },
            axisLabel: { color: '#64748B', fontSize: 10 },
            splitLine: { show: false },
          },
        ],
        series: [
          {
            name: '板块指数',
            type: 'line',
            data: closes,
            smooth: false,
            showSymbol: false,
            lineStyle: { color: '#0F172A', width: 2 },
            areaStyle: { color: 'rgba(15, 23, 42, 0.05)' },
          },
          {
            name: 'MA5',
            type: 'line',
            data: ma5,
            smooth: true,
            showSymbol: false,
            lineStyle: { color: '#DC2626', width: 1.4 },
          },
          {
            name: 'MA20',
            type: 'line',
            data: ma20,
            smooth: true,
            showSymbol: false,
            lineStyle: { color: '#4F46E5', width: 1.4, type: 'dashed' },
          },
          {
            name: '主力净流入(红入绿出)',
            type: 'bar',
            xAxisIndex: 1,
            yAxisIndex: 1,
            data: flows,
            barMaxWidth: 14,
          },
          {
            name: '成交额',
            type: 'line',
            xAxisIndex: 1,
            yAxisIndex: 2,
            data: turnovers,
            showSymbol: false,
            lineStyle: { color: '#64748B', width: 1.5 },
          },
        ],
      },
      true
    );
  }, [sector]);

  return <div ref={containerRef} className="h-[340px] w-full sm:h-[380px]" />;
}
