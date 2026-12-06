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
  { id: 'overview', label: '总览驾驶舱', desc: '三市场水位、异动预警与周报摘要', icon: Globe2 },
  { id: 'usd', label: '美元流动性', desc: 'Fed净流动性、TGA、SOFR与信用利差', icon: DollarSign },
  { id: 'us_equity', label: '美股流动性', desc: 'NFCI、VIX/VXN共振与广度指标', icon: TrendingUp },
  { id: 'cn_equity', label: 'A股流动性', desc: '两市成交额、融资余额与中美利差', icon: BarChart3 },
  { id: 'cn_rotation', label: 'A股板块轮动', desc: '行业资金轮动、量价情绪与次日策略', icon: Flame },
  { id: 'matrix', label: '周期复盘表', desc: '20项核心指标分位与多周期对比', icon: CalendarRange },
  { id: 'weekly', label: '每周研报', desc: '本周流动性总结与下周盯盘位', icon: FileText },
];

function StaffEmblem() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 512 512"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="h-7 w-7 shrink-0"
    >
      <defs>
        <linearGradient id="wg-nav-bg" x1="256" y1="8" x2="256" y2="504" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#182B3A" />
          <stop offset="100%" stopColor="#101E29" />
        </linearGradient>
        <linearGradient id="wg-nav-jet-tint" x1="256" y1="184" x2="256" y2="394" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9AD7F8" stopOpacity="0.42" />
          <stop offset="65%" stopColor="#52A6DB" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#52A6DB" stopOpacity="0.10" />
        </linearGradient>
        <linearGradient id="wg-nav-drop-tint" x1="256" y1="104" x2="256" y2="164" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#BCE6FC" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#52A6DB" stopOpacity="0.26" />
        </linearGradient>
        <radialGradient id="wg-nav-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#52A6DB" stopOpacity="0.28" />
          <stop offset="65%" stopColor="#52A6DB" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#52A6DB" stopOpacity="0" />
        </radialGradient>
        <clipPath id="wg-nav-tile">
          <rect x="8" y="8" width="496" height="496" rx="112" />
        </clipPath>
      </defs>
      <rect x="8" y="8" width="496" height="496" rx="112" fill="url(#wg-nav-bg)" />
      <g clipPath="url(#wg-nav-tile)">
        <ellipse cx="256" cy="392" rx="190" ry="56" fill="url(#wg-nav-glow)" />
        <ellipse
          cx="256"
          cy="394"
          rx="168"
          ry="38"
          stroke="#52A6DB"
          strokeWidth="4.5"
          strokeOpacity="0.45"
        />
        <path
          d="M 148 389 C 148 372, 196 362, 256 362 C 316 362, 364 372, 364 389"
          stroke="#7AC7F2"
          strokeWidth="6.5"
          strokeOpacity="0.68"
          strokeLinecap="round"
        />
        <path
          d="M 182 388 C 220 378, 236 358, 241.5 326 C 246 294, 248.5 262, 247.5 236 C 245.5 224, 234 216, 234 202 C 234 187, 243 178, 256 178 C 269 178, 278 187, 278 202 C 278 216, 266.5 224, 264.5 236 C 263.5 262, 266 294, 270.5 326 C 276 358, 292 378, 330 388 Q 256 398, 182 388 Z"
          fill="url(#wg-nav-bg)"
        />
        <path
          d="M 182 388 C 220 378, 236 358, 241.5 326 C 246 294, 248.5 262, 247.5 236 C 245.5 224, 234 216, 234 202 C 234 187, 243 178, 256 178 C 269 178, 278 187, 278 202 C 278 216, 266.5 224, 264.5 236 C 263.5 262, 266 294, 270.5 326 C 276 358, 292 378, 330 388 Q 256 398, 182 388 Z"
          fill="url(#wg-nav-jet-tint)"
        />
        <path
          d="M 182 388 C 220 378, 236 358, 241.5 326 C 246 294, 248.5 262, 247.5 236 C 245.5 224, 234 216, 234 202 C 234 187, 243 178, 256 178 C 269 178, 278 187, 278 202 C 278 216, 266.5 224, 264.5 236 C 263.5 262, 266 294, 270.5 326 C 276 358, 292 378, 330 388"
          stroke="#E6F6FF"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 244.5 195 C 243 202, 244 208, 247 213"
          stroke="#FFFFFF"
          strokeWidth="3.5"
          strokeOpacity="0.75"
          strokeLinecap="round"
        />
        <path
          d="M 148 389 C 148 406, 196 416, 256 416 C 316 416, 364 406, 364 389"
          stroke="#9AD7F8"
          strokeWidth="7.2"
          strokeOpacity="0.92"
          strokeLinecap="round"
        />
        <path
          d="M 256 102 C 259 102, 260 110, 263 121 C 266 132, 269 139, 269 146 C 269 156, 263 162, 256 162 C 249 162, 243 156, 243 146 C 243 139, 246 132, 249 121 C 252 110, 253 102, 256 102 Z"
          fill="url(#wg-nav-drop-tint)"
          stroke="#E6F6FF"
          strokeWidth="8"
          strokeLinejoin="round"
        />
        <ellipse
          cx="256"
          cy="70"
          rx="9"
          ry="10.5"
          fill="#9AD7F8"
          fillOpacity="0.38"
          stroke="#E6F6FF"
          strokeWidth="7.5"
        />
      </g>
      <rect x="8" y="8" width="496" height="496" rx="112" stroke="rgba(255,255,255,0.14)" strokeWidth="3" />
    </svg>
  );
}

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
    <header className="sticky top-0 z-30 border-b border-rule bg-white/95 backdrop-blur-sm">
      <div className="mx-auto max-w-7xl px-3.5 sm:px-6">
        <div className="flex h-13 items-center justify-between gap-2 sm:h-14 sm:gap-4">
          {/* Left: Brand + View Dropdown Switcher */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => handleSelect('overview')}
              className="flex shrink-0 items-center gap-2 rounded-[4px] py-0.5 text-left"
              aria-label="返回总览驾驶舱"
            >
              <StaffEmblem />
              <span className="font-gauge hidden text-xl font-bold tracking-tight text-ink sm:inline">
                WaterGauge
              </span>
            </button>

            <span className="h-4 w-px shrink-0 bg-rule" aria-hidden="true" />

            <div ref={menuRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="切换观测页面"
                className="flex items-center gap-1.5 rounded-[6px] border border-rule bg-paper/70 px-2.5 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-water/60 hover:bg-mist/60 sm:gap-2 sm:px-3 sm:text-sm"
              >
                <CurrentIcon className="h-3.5 w-3.5 shrink-0 text-water sm:h-4 sm:w-4" />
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
                  className="absolute top-full left-0 z-50 mt-2 w-64 rounded-[6px] border border-rule bg-white p-1.5 shadow-sm sm:w-72"
                >
                  <div className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-400">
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
                          className={`flex w-full items-center justify-between gap-2.5 rounded-[4px] px-2.5 py-2 text-left transition-colors ${
                            active
                              ? 'bg-water text-white'
                              : 'text-slate-700 hover:bg-mist/70'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                active ? 'text-white' : 'text-slate-500'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold sm:text-sm">{item.label}</div>
                              <div
                                className={`truncate text-[11px] ${
                                  active ? 'text-indigo-100' : 'text-slate-400'
                                }`}
                              >
                                {item.desc}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="h-4 w-4 shrink-0 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="mt-1.5 flex items-center justify-between border-t border-rule px-2.5 pt-2 pb-1 text-[11px] text-slate-500 sm:hidden">
                    <span>状态图例</span>
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                      <span>宽松</span>
                      <span className="text-slate-300">/</span>
                      <span className="inline-block h-2 w-2 rounded-full bg-mark" />
                      <span>收紧</span>
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right: Single Calm Telemetry Strip + Minimal Legend */}
          <div className="flex shrink-0 items-center gap-3 text-xs text-slate-600">
            <div className="hidden items-center gap-2.5 lg:flex">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${allHealthy ? 'bg-emerald-600' : 'bg-amber-500'}`}
                />
                <span>
                  数据 <span className="font-gauge text-sm font-semibold text-ink">{healthyCount}/{totalCount}</span>
                </span>
              </span>
              <span className="h-3 w-px bg-rule" aria-hidden="true" />
              <span>
                截止 <span className="font-gauge text-sm font-semibold text-ink">{cutoffDate}</span>
              </span>
              <span className="h-3 w-px bg-rule" aria-hidden="true" />
              <span>
                更新 <span className="font-gauge text-sm font-semibold text-ink">{formatSyncTime(generatedAt)}</span>
              </span>
            </div>

            <div className="hidden items-center gap-2 md:flex lg:hidden">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2 w-2 rounded-full ${allHealthy ? 'bg-emerald-600' : 'bg-amber-500'}`}
                />
                <span>
                  数据 <span className="font-gauge text-sm font-semibold text-ink">{healthyCount}/{totalCount}</span>
                </span>
              </span>
              <span className="h-3 w-px bg-rule" aria-hidden="true" />
              <span className="font-gauge text-sm font-semibold text-ink">{formatSyncTimeShort(generatedAt)}</span>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] md:hidden">
              <span
                className={`h-1.5 w-1.5 rounded-full ${allHealthy ? 'bg-emerald-600' : 'bg-amber-500'}`}
              />
              <span className="font-gauge text-xs font-semibold text-ink">{formatSyncTimeShort(generatedAt)}</span>
            </div>

            <span className="hidden h-3 w-px bg-rule sm:inline-block" aria-hidden="true" />

            <div className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
              <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" title="宽松" />
              <span>宽松</span>
              <span className="text-slate-300">/</span>
              <span className="inline-block h-2 w-2 rounded-full bg-mark" title="收紧" />
              <span>收紧</span>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
