import type { LiquidityStatus, OutlookBias, VixVxnQuadrant } from '../types/liquidity';

export function statusMeta(status: LiquidityStatus): {
  label: string;
  color: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
  barColor: string;
} {
  switch (status) {
    case 'ample':
      return {
        label: '宽松',
        color: '#059669',
        bgClass: 'bg-emerald-50',
        textClass: 'text-emerald-700',
        borderClass: 'border-emerald-200',
        barColor: '#059669',
      };
    case 'loose':
      return {
        label: '偏松',
        color: '#0D9488',
        bgClass: 'bg-teal-50',
        textClass: 'text-teal-700',
        borderClass: 'border-teal-200',
        barColor: '#0D9488',
      };
    case 'neutral':
      return {
        label: '中性',
        color: '#64748B',
        bgClass: 'bg-slate-100',
        textClass: 'text-slate-700',
        borderClass: 'border-slate-200',
        barColor: '#64748B',
      };
    case 'tight':
      return {
        label: '偏紧',
        color: '#D97706',
        bgClass: 'bg-amber-50',
        textClass: 'text-amber-700',
        borderClass: 'border-amber-200',
        barColor: '#D97706',
      };
    case 'stress':
      return {
        label: '预警',
        color: '#DC2626',
        bgClass: 'bg-red-50',
        textClass: 'text-red-700',
        borderClass: 'border-red-200',
        barColor: '#DC2626',
      };
  }
}

export function quadrantMeta(quadrant: VixVxnQuadrant): {
  shortLabel: string;
  badgeClass: string;
  accentColor: string;
} {
  switch (quadrant) {
    case 'co_rising':
      return {
        shortLabel: '同向上行 · 避险',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
        accentColor: '#DC2626',
      };
    case 'co_falling':
      return {
        shortLabel: '同向下行 · 回暖',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        accentColor: '#059669',
      };
    case 'tech_stress_divergence':
      return {
        shortLabel: '背离A · 科技承压',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        accentColor: '#D97706',
      };
    case 'tech_haven_divergence':
      return {
        shortLabel: '背离B · 科技避险',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        accentColor: '#4F46E5',
      };
    case 'neutral':
      return {
        shortLabel: '平稳震荡 · 均衡',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        accentColor: '#64748B',
      };
  }
}

export function outlookBiasMeta(bias: OutlookBias): {
  badgeClass: string;
  borderAccent: string;
} {
  switch (bias) {
    case 'bullish_easing':
      return {
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        borderAccent: 'border-l-emerald-500',
      };
    case 'cautious_tightening':
      return {
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        borderAccent: 'border-l-amber-500',
      };
    case 'extreme_rebound_watch':
      return {
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        borderAccent: 'border-l-indigo-500',
      };
    case 'neutral_watch':
    default:
      return {
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
        borderAccent: 'border-l-slate-400',
      };
  }
}

export function formatValue(value: number | null | undefined, decimals: number): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatSigned(value: number | null | undefined, decimals: number): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatSyncTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}
