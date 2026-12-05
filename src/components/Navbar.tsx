import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  CalendarRange,
  Check,
  ChevronDown,
  DollarSign,
  FileText,
  Flame,
  Globe2,
  TrendingUp,
} from 'lucide-react';
import type { MarketId } from '../types/liquidity';
import { formatSyncTime, formatSyncTimeShort } from '../utils/format';

export type NavTab = 'overview' | MarketId | 'cn_rotation' | 'matrix' | 'weekly';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  generatedAt: string;
  cutoffDate: string;
  healthyCount: number;
  totalCount: number;
}

const NAV_ITEMS: { id: NavTab; label: string; desc: string; icon: typeof Activity }[] = [
  { id: 'overview', label: '总览驾驶舱', desc: '三市场评分、异动预警与周报摘要', icon: Globe2 },
  { id: 'usd', label: '美元流动性', desc: 'Fed净流动性、TGA、SOFR与信用利差', icon: DollarSign },
  { id: 'us_equity', label: '美股流动性', desc: 'NFCI、VIX/VXN共振与广度指标', icon: TrendingUp },
  { id: 'cn_equity', label: 'A股流动性', desc: '两市成交额、融资余额与中美利差', icon: BarChart3 },
  { id: 'cn_rotation', label: 'A股板块轮动', desc: '行业资金轮动、量价情绪与次日策略', icon: Flame },
  { id: 'matrix', label: '周期复盘表', desc: '20项核心指标分位与多周期对比', icon: CalendarRange },
  { id: 'weekly', label: '每周研报', desc: '本周流动性总结与下周盯盘位', icon: FileText },
];

export function Navbar({
  activeTab,
  onSelectTab,
  generatedAt,
  cutoffDate,
  healthyCount,
  totalCount,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const allHealthy = healthyCount === totalCount;
  const currentItem = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  const CurrentIcon = currentItem.icon;

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const handleSelect = (tab: NavTab) => {
    setMenuOpen(false);
    onSelectTab(tab);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand + Left Dropdown Page Switcher */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => handleSelect('overview')}
              className="flex shrink-0 items-center gap-2 text-left focus:outline-none"
              aria-label="返回总览驾驶舱"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white shadow-sm">
                <Activity className="h-4 w-4 text-emerald-400" />
              </div>
              <span className="hidden text-base font-bold tracking-tight text-slate-900 sm:inline">
                WaterGauge
              </span>
            </button>

            <span className="h-5 w-px shrink-0 bg-slate-200" aria-hidden="true" />

            {/* Left-side Dropdown Switcher */}
            <div ref={menuRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="切换观测页面"
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-100 sm:gap-2 sm:px-3 sm:text-sm"
              >
                <CurrentIcon className="h-4 w-4 shrink-0 text-slate-700" />
                <span className="truncate">{currentItem.label}</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 shrink-0 text-slate-500 transition-transform duration-150 ${
                    menuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="页面导航"
                  className="absolute top-full left-0 z-50 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10 sm:w-72"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    切换观测视图
                  </div>
                  <div className="space-y-0.5">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelect(item.id)}
                          className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold sm:text-sm">{item.label}</div>
                              <div
                                className={`truncate text-[11px] ${
                                  active ? 'text-slate-300' : 'text-slate-400'
                                }`}
                              >
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="h-4 w-4 shrink-0 text-emerald-400" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between border-t border-slate-100 px-2.5 pt-2 pb-1 text-[11px] text-slate-500 sm:hidden">
                    <span>状态图例</span>
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
                      <span>宽松</span>
                      <span className="text-slate-300">/</span>
                      <span className="inline-block h-2 w-2 rounded-full bg-red-500" />
                      <span>收紧</span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Status Pills */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 lg:flex">
              <span
                className={`h-2 w-2 rounded-full ${allHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              <span>数据健康 {healthyCount}/{totalCount}</span>
              <span className="text-slate-300">|</span>
              <span className="tabular-nums">截止 {cutoffDate}</span>
              <span className="text-slate-300">|</span>
              <span className="tabular-nums">更新 {formatSyncTime(generatedAt)}</span>
            </div>
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-600 md:flex lg:hidden">
              <span
                className={`h-2 w-2 rounded-full ${allHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              <span>数据健康 {healthyCount}/{totalCount}</span>
              <span className="text-slate-300">|</span>
              <span className="tabular-nums">更新 {formatSyncTimeShort(generatedAt)}</span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] text-slate-600 md:hidden">
              <span
                className={`h-1.5 w-1.5 rounded-full ${allHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
              />
              <span className="tabular-nums">更新 {formatSyncTimeShort(generatedAt)}</span>
            </div>
            <div className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500 sm:flex">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" title="宽松" />
              <span>宽松</span>
              <span className="mx-0.5 text-slate-300">/</span>
              <span className="inline-block h-2 w-2 rounded-full bg-red-500" title="收紧" />
              <span>收紧</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
