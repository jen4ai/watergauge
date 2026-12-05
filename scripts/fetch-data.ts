import fs from 'node:fs/promises';
import path from 'node:path';
import { BENCHMARKS, INDICATOR_MAP, INDICATORS } from '../src/config/indicators.js';
import { SHENWAN_31_SECTORS } from '../src/config/cnSectors.js';
import type { CnSectorRotationData } from '../src/types/cnRotation.js';
import type {
  BenchmarkId,
  IndicatorSnapshot,
  ManifestData,
  SeriesFile,
  SeriesPoint,
  WeeklyReport,
} from '../src/types/liquidity.js';
import {
  analyzeVixVxn,
  buildIndicatorSnapshot,
  combineAligned,
  computeDeltas,
  computeMarketScores,
  computeSMA,
  detectAlerts,
  toPoints,
} from './lib/analytics.js';
import { buildCnSectorRotationData, type SectorRawInput } from './lib/cn-rotation.js';
import { generateWeeklyReport, upsertWeeklyReports } from './lib/weekly-report.js';
import { formatUtc8IsoMinute } from '../src/utils/time.js';
import {
  fetchEmChina10YBondYield,
  fetchEmKline,
  fetchEmM1M2Spread,
  fetchEmMarginBalance,
  fetchEmShibor1W,
  fetchEmUsdCnh,
} from './sources/eastmoney.js';
import {
  fetchEmBoardFundFlow,
  fetchEmBoardKline,
  fetchEmBoardSnapshots,
  fetchEmHotConceptCandidates,
  fetchEmMarketBreadthAndStyle,
  fetchEmSentimentPools,
  runWithConcurrency,
} from './sources/eastmoney-sectors.js';
import { fetchFredSeries, type RawSeriesPoint } from './sources/fred.js';
import { fetchYahooBars, fetchYahooSeries } from './sources/yahoo.js';

const DATA_DIR = path.resolve(process.cwd(), 'public', 'data');
const SERIES_DIR = path.join(DATA_DIR, 'series');
const MANIFEST_PATH = path.join(DATA_DIR, 'manifest.json');
const WEEKLY_REPORTS_PATH = path.join(DATA_DIR, 'weekly-reports.json');
const CN_ROTATION_PATH = path.join(DATA_DIR, 'cn-sector-rotation.json');

async function readExistingSeries(id: string): Promise<SeriesPoint[] | null> {
  try {
    const raw = await fs.readFile(path.join(SERIES_DIR, `${id}.json`), 'utf8');
    const parsed = JSON.parse(raw) as SeriesFile;
    if (Array.isArray(parsed.points) && parsed.points.length > 0) {
      return parsed.points;
    }
    return null;
  } catch {
    return null;
  }
}

async function writeSeriesFile(id: string, name: string, unit: string, points: SeriesPoint[], updatedAt: string) {
  const payload: SeriesFile = { id, name, unit, updatedAt, points };
  await fs.writeFile(path.join(SERIES_DIR, `${id}.json`), JSON.stringify(payload), 'utf8');
}

async function safeFetch<T>(label: string, fn: () => Promise<T>): Promise<T | null> {
  try {
    const res = await fn();
    console.log(`  [OK] ${label}`);
    return res;
  } catch (err) {
    console.warn(`  [WARN] ${label} failed:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

async function main() {
  const startedAt = formatUtc8IsoMinute(new Date());
  console.log(`WaterGauge data pipeline started at ${startedAt}`);
  await fs.mkdir(SERIES_DIR, { recursive: true });

  // 1. Fetch shared base feeds concurrently
  console.log('Fetching FRED feeds...');
  const [walcl, wtregen, rrpontsyd, sofr, iorb, dfii10, hyOas, nfci, dgs10, vixFred, dexchus] =
    await Promise.all([
      safeFetch('FRED WALCL', () => fetchFredSeries('WALCL')),
      safeFetch('FRED WTREGEN', () => fetchFredSeries('WTREGEN')),
      safeFetch('FRED RRPONTSYD', () => fetchFredSeries('RRPONTSYD')),
      safeFetch('FRED SOFR', () => fetchFredSeries('SOFR')),
      safeFetch('FRED IORB', () => fetchFredSeries('IORB')),
      safeFetch('FRED DFII10', () => fetchFredSeries('DFII10')),
      safeFetch('FRED BAMLH0A0HYM2', () => fetchFredSeries('BAMLH0A0HYM2')),
      safeFetch('FRED NFCI', () => fetchFredSeries('NFCI')),
      safeFetch('FRED DGS10', () => fetchFredSeries('DGS10')),
      safeFetch('FRED VIXCLS', () => fetchFredSeries('VIXCLS')),
      safeFetch('FRED DEXCHUS', () => fetchFredSeries('DEXCHUS')),
    ]);

  console.log('Fetching Yahoo Finance feeds...');
  const [dxy, vixYahoo, vxnYahoo, vix3mYahoo, moveYahoo, rspBars, spyBars, cnhYahoo, sp500Yahoo, ndxYahoo] =
    await Promise.all([
      safeFetch('Yahoo DX-Y.NYB', () => fetchYahooSeries('DX-Y.NYB')),
      safeFetch('Yahoo ^VIX', () => fetchYahooSeries('^VIX')),
      safeFetch('Yahoo ^VXN', () => fetchYahooSeries('^VXN')),
      safeFetch('Yahoo ^VIX3M', () => fetchYahooSeries('^VIX3M')),
      safeFetch('Yahoo ^MOVE', () => fetchYahooSeries('^MOVE')),
      safeFetch('Yahoo RSP', () => fetchYahooBars('RSP')),
      safeFetch('Yahoo SPY', () => fetchYahooBars('SPY')),
      safeFetch('Yahoo CNY=X', () => fetchYahooSeries('CNY=X')),
      safeFetch('Yahoo ^GSPC', () => fetchYahooSeries('^GSPC')),
      safeFetch('Yahoo ^NDX', () => fetchYahooSeries('^NDX')),
    ]);

  console.log('Fetching Eastmoney feeds...');
  const [shKline, szKline, csi300Kline, rzrq, shibor1w, m1m2, cn10y, emCnh] = await Promise.all([
    safeFetch('EM SH 1.000001', () => fetchEmKline('1.000001', 1500)),
    safeFetch('EM SZ 0.399001', () => fetchEmKline('0.399001', 1500)),
    safeFetch('EM CSI300 1.000300', () => fetchEmKline('1.000300', 1500)),
    safeFetch('EM RPTA_RZRQ_LSHJ', () => fetchEmMarginBalance()),
    safeFetch('EM Shibor 1W', () => fetchEmShibor1W()),
    safeFetch('EM M1/M2', () => fetchEmM1M2Spread()),
    safeFetch('EM CN10Y', () => fetchEmChina10YBondYield(1500)),
    safeFetch('EM 133.USDCNH', () => fetchEmUsdCnh(1500)),
  ]);

  // 2. Build indicator series map
  const computed: Record<string, SeriesPoint[] | null> = {};

  // USD
  computed['usd_net_liquidity'] =
    walcl && wtregen && rrpontsyd
      ? combineAligned(
          [toPoints(walcl), toPoints(wtregen), toPoints(rrpontsyd)],
          ([w, t, r]) => w / 1000 - t / 1000 - r,
          { maxStaleDays: 10, baseSeriesIndex: 0 }
        )
      : null;

  computed['usd_tga'] = wtregen
    ? toPoints(wtregen).map(([d, v]) => [d, v / 1000])
    : null;

  computed['usd_sofr_iorb'] =
    sofr && iorb
      ? combineAligned(
          [toPoints(sofr), toPoints(iorb)],
          ([s, i]) => (s - i) * 100,
          { maxStaleDays: 7, baseSeriesIndex: 0 }
        )
      : null;

  computed['usd_10y_real'] = dfii10 ? toPoints(dfii10) : null;
  computed['usd_hy_oas'] = hyOas ? toPoints(hyOas) : null;
  computed['usd_dxy'] = dxy ? toPoints(dxy) : null;

  // US Equity
  computed['us_nfci'] = nfci ? toPoints(nfci) : null;
  const vixSource: RawSeriesPoint[] | null = vixYahoo ?? vixFred;
  computed['us_vix'] = vixSource ? toPoints(vixSource) : null;
  computed['us_vxn'] = vxnYahoo ? toPoints(vxnYahoo) : null;
  computed['us_vxn_vix_spread'] =
    vxnYahoo && vixSource
      ? combineAligned([toPoints(vxnYahoo), toPoints(vixSource)], ([vxn, vix]) => vxn - vix, {
          maxStaleDays: 4,
          baseSeriesIndex: 0,
        })
      : null;

  computed['us_vix_term'] =
    vixSource && vix3mYahoo
      ? combineAligned(
          [toPoints(vixSource), toPoints(vix3mYahoo)],
          ([vix, vix3m]) => (vix3m > 0 ? vix / vix3m : NaN),
          { maxStaleDays: 4, baseSeriesIndex: 0 }
        )
      : null;

  computed['us_move'] = moveYahoo ? toPoints(moveYahoo) : null;

  computed['us_breadth_rsp_spy'] =
    rspBars && spyBars
      ? combineAligned(
          [
            rspBars.map((b) => [b.date, b.close] as SeriesPoint),
            spyBars.map((b) => [b.date, b.close] as SeriesPoint),
          ],
          ([rsp, spy]) => (spy > 0 ? rsp / spy : NaN),
          { maxStaleDays: 3, baseSeriesIndex: 0 }
        )
      : null;

  computed['us_spy_turnover'] = spyBars
    ? computeSMA(
        spyBars
          .filter((b) => b.volume > 0)
          .map((b) => [b.date, (b.close * b.volume) / 1e9] as SeriesPoint),
        20
      )
    : null;

  // A-Share
  computed['cn_turnover'] =
    shKline && szKline
      ? combineAligned(
          [
            shKline.map((b) => [b.date, b.turnoverYuan / 1e8] as SeriesPoint),
            szKline.map((b) => [b.date, b.turnoverYuan / 1e8] as SeriesPoint),
          ],
          ([sh, sz]) => sh + sz,
          { maxStaleDays: 1, baseSeriesIndex: 0 }
        )
      : null;

  computed['cn_margin_balance'] = rzrq ? toPoints(rzrq) : null;
  computed['cn_dr007'] = shibor1w ? toPoints(shibor1w) : null;
  computed['cn_m1_m2_spread'] = m1m2 ? toPoints(m1m2) : null;

  computed['cn_us_spread_10y'] =
    cn10y && dgs10
      ? combineAligned([toPoints(cn10y), toPoints(dgs10)], ([cn, us]) => cn - us, {
          maxStaleDays: 7,
          baseSeriesIndex: 0,
        })
      : null;

  const cnhSource = emCnh ?? cnhYahoo ?? dexchus;
  computed['cn_usdcnh'] = cnhSource ? toPoints(cnhSource) : null;

  // Benchmarks
  let csi300Fallback: RawSeriesPoint[] | null = null;
  if (!csi300Kline) {
    csi300Fallback = await safeFetch('Yahoo 000300.SS fallback', () => fetchYahooSeries('000300.SS'));
  }

  const benchmarkSeries: Record<BenchmarkId, SeriesPoint[] | null> = {
    bench_sp500: sp500Yahoo ? toPoints(sp500Yahoo) : null,
    bench_ndx: ndxYahoo ? toPoints(ndxYahoo) : null,
    bench_csi300: csi300Kline
      ? csi300Kline.map((b) => [b.date, b.close] as SeriesPoint)
      : csi300Fallback
      ? toPoints(csi300Fallback)
      : null,
  };

  // 3. Persist series files with graceful fallback to previous cached JSON
  const seriesMap: Record<string, SeriesPoint[]> = {};
  const snapshots: Record<string, IndicatorSnapshot> = {};
  let healthyCount = 0;

  for (const meta of INDICATORS) {
    const fresh = computed[meta.id];
    let points: SeriesPoint[] | null = fresh && fresh.length > 0 ? fresh : null;
    let sourceOk = false;

    if (points) {
      // Keep max 6 years of history to keep static JSON lightweight
      points = points.slice(-2200).map(([d, v]) => [d, Number(v.toFixed(meta.decimals + 1))]);
      await writeSeriesFile(meta.id, meta.name, meta.unit, points, startedAt);
      sourceOk = true;
      healthyCount++;
    } else {
      const cached = await readExistingSeries(meta.id);
      if (cached) {
        points = cached;
        console.warn(`  [FALLBACK] Using cached series for ${meta.id}`);
      }
    }

    if (points && points.length > 0) {
      seriesMap[meta.id] = points;
      snapshots[meta.id] = buildIndicatorSnapshot(meta, points, sourceOk);
    } else {
      throw new Error(`Fatal: no fresh or cached data available for required indicator ${meta.id}`);
    }
  }

  const benchSnapshots: ManifestData['benchmarks'] = {
    bench_sp500: { latestValue: 0, latestDate: '', delta1d: null, delta1w: null },
    bench_ndx: { latestValue: 0, latestDate: '', delta1d: null, delta1w: null },
    bench_csi300: { latestValue: 0, latestDate: '', delta1d: null, delta1w: null },
  };

  for (const benchId of Object.keys(BENCHMARKS) as BenchmarkId[]) {
    const meta = BENCHMARKS[benchId];
    let pts = benchmarkSeries[benchId];
    if (pts && pts.length > 0) {
      pts = pts.slice(-2200).map(([d, v]) => [d, Number(v.toFixed(meta.decimals))]);
      await writeSeriesFile(meta.id, meta.name, meta.unit, pts, startedAt);
    } else {
      pts = await readExistingSeries(meta.id);
    }
    if (pts && pts.length > 0) {
      const latest = pts[pts.length - 1];
      const deltas = computeDeltas(pts);
      benchSnapshots[benchId] = {
        latestValue: Number(latest[1].toFixed(meta.decimals)),
        latestDate: latest[0],
        delta1d: deltas.delta1d !== null ? Number(deltas.delta1d.toFixed(meta.decimals)) : null,
        delta1w: deltas.delta1w !== null ? Number(deltas.delta1w.toFixed(meta.decimals)) : null,
      };
    }
  }

  // 4. Compute scores, alerts, VIX/VXN analysis, and weekly report
  const marketScores = computeMarketScores(INDICATORS, seriesMap, snapshots);
  const alerts = detectAlerts(INDICATORS, snapshots);
  const vixVxn =
    seriesMap['us_vix'] && seriesMap['us_vxn']
      ? analyzeVixVxn(seriesMap['us_vix'], seriesMap['us_vxn'])
      : null;

  const allDates = Object.values(snapshots)
    .map((s) => s.latestDate)
    .sort();
  const dataCutoffDate = allDates[allDates.length - 1] ?? startedAt.slice(0, 10);

  const manifest: ManifestData = {
    generatedAt: startedAt,
    dataCutoffDate,
    totalIndicators: INDICATORS.length,
    healthyIndicators: healthyCount,
    marketScores,
    indicators: snapshots,
    benchmarks: benchSnapshots,
    alerts,
    vixVxn,
  };

  await fs.writeFile(MANIFEST_PATH, JSON.stringify(manifest), 'utf8');

  // 5. Generate and upsert weekly report archive
  let existingReports: WeeklyReport[] = [];
  try {
    const prevRaw = await fs.readFile(WEEKLY_REPORTS_PATH, 'utf8');
    const parsed = JSON.parse(prevRaw);
    if (Array.isArray(parsed)) existingReports = parsed;
  } catch {
    existingReports = [];
  }

  const currentReport = generateWeeklyReport(manifest, seriesMap);
  const updatedReports = upsertWeeklyReports(existingReports, currentReport);
  await fs.writeFile(WEEKLY_REPORTS_PATH, JSON.stringify(updatedReports), 'utf8');

  console.log('\nPipeline Summary:');
  console.log(`- Healthy indicators: ${healthyCount}/${INDICATORS.length}`);
  console.log(`- Cutoff date: ${dataCutoffDate}`);
  for (const s of marketScores) {
    console.log(`- ${s.marketName}: ${s.score} (1W: ${s.delta1w >= 0 ? '+' : ''}${s.delta1w})`);
  }
  console.log(`- Fed Net Liquidity: ${snapshots['usd_net_liquidity']?.latestValue} ${INDICATOR_MAP['usd_net_liquidity'].unit}`);
  if (vixVxn) {
    console.log(`- VIX/VXN: ${vixVxn.vix} / ${vixVxn.vxn} (${vixVxn.label})`);
  }
  console.log(`- Weekly report generated: ${currentReport.weekId}`);

  // 6. Fetch and compute A-share sector liquidity & rotation data (isolated fallback)
  let prevRotation: CnSectorRotationData | null = null;
  try {
    const prevRotRaw = await fs.readFile(CN_ROTATION_PATH, 'utf8');
    prevRotation = JSON.parse(prevRotRaw) as CnSectorRotationData;
  } catch {
    prevRotation = null;
  }

  try {
    console.log('\nFetching A-share sector rotation & sentiment feeds...');
    const shDates =
      shKline && shKline.length >= 2
        ? shKline.map((b) => b.date)
        : (seriesMap['cn_turnover'] ?? []).map((p) => p[0]);
    const tradeDate = shDates[shDates.length - 1] ?? dataCutoffDate;
    const prevTradeDate = shDates[Math.max(0, shDates.length - 2)] ?? tradeDate;
    const tradeDateYmd = tradeDate.replace(/-/g, '');
    const prevTradeDateYmd = prevTradeDate.replace(/-/g, '');

    const sectorCodes = SHENWAN_31_SECTORS.map((s) => s.code);
    const [sectorSnapshots, breadthAndStyle, sentimentPools, hotConceptInputs] = await Promise.all([
      safeFetch('EM Shenwan 31 snapshots', () => fetchEmBoardSnapshots(sectorCodes)),
      safeFetch('EM market breadth & style', () => fetchEmMarketBreadthAndStyle()),
      safeFetch(`EM sentiment pools (${tradeDateYmd})`, () =>
        fetchEmSentimentPools(tradeDateYmd, prevTradeDateYmd)
      ),
      safeFetch('EM hot concepts candidates', () => fetchEmHotConceptCandidates()),
    ]);

    const sectorInputsRaw = await runWithConcurrency(SHENWAN_31_SECTORS, 5, 140, async (sec) => {
      const snap = sectorSnapshots?.[sec.code];
      if (!snap) return null;
      const [kline, flow] = await Promise.all([
        fetchEmBoardKline(sec.code, 65).catch(() => []),
        fetchEmBoardFundFlow(sec.code, 35).catch(() => []),
      ]);
      if (kline.length < 5) return null;
      return {
        code: sec.code,
        snapshot: snap,
        kline,
        flow,
        limitUpCount: sentimentPools?.sectorLimitUpCounts[sec.name] ?? 0,
      } satisfies SectorRawInput;
    });

    const sectorInputs = sectorInputsRaw.filter((x): x is SectorRawInput => x !== null);
    if (sectorInputs.length < 20) {
      throw new Error(`Insufficient Shenwan sectors fetched (${sectorInputs.length}/31)`);
    }

    const cnMarketScore = marketScores.find((m) => m.marketId === 'cn_equity')?.score ?? null;
    const csi300Pts =
      benchmarkSeries['bench_csi300'] ?? (await readExistingSeries('bench_csi300')) ?? [];

    const prevHotConcepts =
      prevRotation && prevRotation.tradeDate !== tradeDate
        ? prevRotation.hotConcepts.map((c) => ({ code: c.code, rank: c.rank }))
        : null;

    const rotationData = buildCnSectorRotationData({
      generatedAt: startedAt,
      tradeDate,
      prevTradeDate,
      cnTurnoverSeries: seriesMap['cn_turnover'] ?? [],
      cnMarginSeries: seriesMap['cn_margin_balance'] ?? null,
      cnLiquidityScore: cnMarketScore,
      csi300Series: csi300Pts,
      breadth: breadthAndStyle
        ? {
            advancers: breadthAndStyle.advancers,
            decliners: breadthAndStyle.decliners,
            flat: breadthAndStyle.flat,
          }
        : { advancers: 2500, decliners: 2500, flat: 100 },
      styleBars: breadthAndStyle?.styleBars ?? {},
      pools: sentimentPools ?? {
        limitUpCount: 0,
        limitDownCount: 0,
        brokenLimitCount: 0,
        strongStockCount: 0,
        prevZtCount: 0,
        maxConsecutiveBoard: 0,
        consecutiveBoardCount: 0,
        sectorLimitUpCounts: {},
      },
      sectorInputs,
      hotConceptInputs: hotConceptInputs ?? [],
      prevHotConcepts,
    });

    await fs.writeFile(CN_ROTATION_PATH, JSON.stringify(rotationData), 'utf8');
    console.log(
      `- A-share rotation generated (${rotationData.tradeDate}): ${rotationData.healthySectors}/31 sectors, sentiment=${rotationData.sentiment.temperature} (${rotationData.sentiment.cycleLabel}), top3=${rotationData.strongSectors.slice(0, 3).map((s) => s.name).join('/')}, conceptsTop3=${rotationData.hotConcepts.slice(0, 3).map((c) => c.name).join('/')}, stance=${rotationData.nextDayPlan.stanceLabel} (${rotationData.nextDayPlan.suggestedPositionRange})`
    );
  } catch (err) {
    console.warn(
      '  [WARN] A-share sector rotation pipeline failed, keeping cached JSON if present:',
      err instanceof Error ? err.message : String(err)
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
