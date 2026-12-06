import { lazy, Suspense, useState } from 'react';
import { Navbar, type NavTab } from './components/Navbar';
import { OverviewPage } from './components/OverviewPage';
import { useLiquidityData } from './hooks/useLiquidityData';
import { formatSyncTime } from './utils/format';

const MarketDetailPage = lazy(() =>
  import('./components/MarketDetailPage').then((m) => ({ default: m.MarketDetailPage }))
);
const ReviewMatrixPage = lazy(() =>
  import('./components/ReviewMatrixPage').then((m) => ({ default: m.ReviewMatrixPage }))
);
const WeeklyReportPage = lazy(() =>
  import('./components/WeeklyReportPage').then((m) => ({ default: m.WeeklyReportPage }))
);
const CnSectorRotationPage = lazy(() =>
  import('./components/CnSectorRotationPage').then((m) => ({ default: m.CnSectorRotationPage }))
);

function PageLoadingFallback() {
  return (
    <div className="research-card space-y-3 p-6">
      <div className="h-5 w-44 animate-pulse rounded bg-mist" />
      <div className="h-4 w-72 max-w-full animate-pulse rounded bg-slate-100" />
      <div className="mt-4 h-64 w-full animate-pulse rounded bg-slate-100/80" />
    </div>
  );
}

export function App() {
  const { manifest, weeklyReports, loading, error, loadSeries, loadCnRotation, loadCnAiBrief } = useLiquidityData();
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [focusedIndicatorId, setFocusedIndicatorId] = useState<string | undefined>(undefined);

  const handleNavigate = (tab: NavTab, indicatorId?: string) => {
    setActiveTab(tab);
    setFocusedIndicatorId(indicatorId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper text-ink">
        <div className="text-center">
          <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-rule border-t-water" />
          <p className="mt-3 text-sm font-medium text-slate-600">正在加载流动性观测数据</p>
        </div>
      </div>
    );
  }

  if (error || !manifest) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-paper p-6 text-ink">
        <div className="research-card max-w-md p-6 text-left">
          <h1 className="text-base font-bold text-ink">无法加载观测数据</h1>
          <p className="mt-2 text-sm text-mark">{error ?? '未找到 public/data/manifest.json'}</p>
          <p className="mt-3 text-xs text-slate-600">
            在项目根目录运行 <code className="rounded bg-mist px-1.5 py-0.5 text-ink">npm run fetch-data</code> 生成数据后刷新页面。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => handleNavigate(tab)}
        generatedAt={manifest.generatedAt}
        cutoffDate={manifest.dataCutoffDate}
        healthyCount={manifest.healthyIndicators}
        totalCount={manifest.totalIndicators}
      />

      <main className="mx-auto max-w-7xl px-3.5 py-4 sm:px-6 sm:py-6">
        {activeTab === 'overview' && (
          <OverviewPage
            manifest={manifest}
            latestReport={weeklyReports[0] ?? null}
            loadSeries={loadSeries}
            loadCnRotation={loadCnRotation}
            onNavigate={handleNavigate}
          />
        )}

        {(activeTab === 'usd' || activeTab === 'us_equity' || activeTab === 'cn_equity') && (
          <Suspense fallback={<PageLoadingFallback />}>
            <MarketDetailPage
              marketId={activeTab}
              manifest={manifest}
              selectedIndicatorId={focusedIndicatorId}
              loadSeries={loadSeries}
              onNavigate={handleNavigate}
            />
          </Suspense>
        )}

        {activeTab === 'cn_rotation' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <CnSectorRotationPage
              loadCnRotation={loadCnRotation}
              loadCnAiBrief={loadCnAiBrief}
              onNavigate={handleNavigate}
            />
          </Suspense>
        )}

        {activeTab === 'matrix' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <ReviewMatrixPage manifest={manifest} onNavigate={handleNavigate} />
          </Suspense>
        )}

        {activeTab === 'weekly' && (
          <Suspense fallback={<PageLoadingFallback />}>
            <WeeklyReportPage reports={weeklyReports} onNavigate={handleNavigate} />
          </Suspense>
        )}
      </main>

      <footer className="border-t border-rule bg-white/60 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
            <span className="font-semibold text-ink">WaterGauge</span>
            <span className="h-3 w-px bg-rule" aria-hidden="true" />
            <span>纯静态全球流动性跟踪站（FRED / Yahoo Finance / 东方财富公开数据）</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-end">
            <span className="whitespace-nowrap">
              上次同步 <span className="font-gauge text-sm font-semibold text-ink">{formatSyncTime(manifest.generatedAt)}</span>
            </span>
            <span className="hidden h-3 w-px bg-rule sm:inline-block" aria-hidden="true" />
            <span>仅供投研监测参考，不构成投资建议</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
