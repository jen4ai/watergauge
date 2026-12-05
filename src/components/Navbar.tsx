import { useEffect, useRef } from 'react';
import { Activity, BarChart3, CalendarRange, DollarSign, FileText, Globe2, TrendingUp } from 'lucide-react';
import type { MarketId } from '../types/liquidity';

export type NavTab = 'overview' | MarketId | 'matrix' | 'weekly';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  generatedAt: string;
  cutoffDate: string;
  healthyCount: number;
  totalCount: number;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: '总览驾驶舱', icon: Globe2 },
  { id: 'usd', label: '美元流动性', icon: DollarSign },
  { id: 'us_equity', label: '美股流动性', icon: TrendingUp },
  { id: 'cn_equity', label: 'A股流动性', icon: BarChart3 },
  { id: 'matrix', label: '周期复盘表', icon: CalendarRange },
  { id: 'weekly', label: '每周研报', icon: FileText },
];

export function Navbar({
  activeTab,
  onSelectTab,
  cutoffDate,
  healthyCount,
  totalCount,
}: NavbarProps) {
  const allHealthy = healthyCount === totalCount;
  const shortCutoff = cutoffDate.length >= 10 ? cutoffDate.slice(5) : cutoffDate;
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    tabRefs.current[activeTab]?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
  }, [activeTab]);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-12 items-center justify-between gap-2 sm:h-16 sm:gap-4">
          {/* Brand */}
          <button
            type="button"
            onClick={() => onSelectTab('overview')}
            className="flex items-center gap-2.5 text-left focus:outline-none"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm sm:h-9 sm:w-9 sm:rounded-xl">
              <Activity className="h-4 w-4 text-emerald-400 sm:h-5 sm:w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-slate-900">WaterGauge</span>
                <span className="hidden rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-600 sm:inline-block">
                  Liquidity Monitor
                </span>
              </div>
              <p className="hidden text-xs text-slate-500 sm:block">美元 · 美股 · A股流动性研报观测站</p>
            </div>
          </button>

          {/* Status Pill */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 md:flex">
              <span
                className={`h-2 w-2 rounded-full ${allHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              <span>数据健康 {healthyCount}/{totalCount}</span>
              <span className="text-slate-300">|</span>
              <span className="tabular-nums">截止 {cutoffDate}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-600 md:hidden">
              <span
                className={`h-1.5 w-1.5 rounded-full ${allHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              <span className="tabular-nums">截止 {shortCutoff}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-slate-500 sm:px-2.5 sm:py-1 sm:text-[11px]">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" title="宽松" />
              <span>宽松</span>
              <span className="mx-0.5 text-slate-300">/</span>
              <span className="inline-block h-2 w-2 rounded-full bg-red-500" title="收紧" />
              <span>收紧</span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="relative">
          <nav className="-mb-px flex gap-1 overflow-x-auto pb-0.5 pr-6 scrollbar-none sm:pr-0" aria-label="主导航">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabRefs.current[item.id] = el;
                  }}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`group flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition-colors sm:px-3.5 sm:py-2.5 sm:text-sm ${
                    active
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      active ? 'text-slate-900' : 'text-slate-400 group-hover:text-slate-600'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white via-white/80 to-transparent md:hidden"
          />
        </div>
      </div>
    </header>
  );
}
