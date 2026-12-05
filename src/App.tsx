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
      <div className="h-5 w-44 animate-pulse rounded bg-slate-200" />
      <div className="h-4 w-72 max-w-full animate-pulse rounded bg-slate-100" />
      <div className="mt-4 h-64 w-full animate-pulse rounded-xl bg-slate-100/80" />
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
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-slate-600">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-900" />
          <p className="mt-3 text-sm font-medium">正在加载全球流动性观测数据...</p>
        </div>
      </div>
    );
  }

  if (error || !manifest) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="research-card max-w-md p-6 text-center">
          <h1 className="text-base font-bold text-slate-900">数据加载失败</h1>
          <p className="mt-2 text-sm text-red-600">{error ?? 'manifest.json 不存在'}</p>
          <p className="mt-3 text-xs text-slate-500">
            请先在项目根目录执行 <code className="rounded bg-slate-100 px-1.5 py-0.5">npm run fetch-data</code> 生成数据。
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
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

      <footer className="border-t border-slate-200 bg-white/70 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-center text-xs text-slate-500 sm:flex-row sm:px-6 sm:text-left">
          <div>
            WaterGauge · 纯静态免 Key 全球流动性跟踪站（FRED / Yahoo Finance / 东方财富公开数据）
          </div>
          <div className="tabular-nums">
            上次同步：{formatSyncTime(manifest.generatedAt)} · 仅供投研监测参考，不构成投资建议
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;
