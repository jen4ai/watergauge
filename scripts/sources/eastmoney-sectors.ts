import {
  CONCEPT_NOISE_REGEX,
  resolveShenwanIndustryName,
  SHENWAN_31_SECTORS,
  STYLE_INDEX_DEFS,
} from '../../src/config/cnSectors.js';

const EM_TIMEOUT_MS = 12000;

const EM_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://data.eastmoney.com/',
  Accept: 'application/json,text/plain,*/*',
};

function numOrZero(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function strOrEmpty(val: unknown): string {
  return typeof val === 'string' && val !== '-' ? val.trim() : '';
}

async function fetchJsonWithRetry(url: string, retries = 2, timeoutMs = EM_TIMEOUT_MS): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: EM_HEADERS });
      if (!res.ok) {
        throw new Error(`Eastmoney HTTP ${res.status} for ${url}`);
      }
      const text = await res.text();
      return JSON.parse(text);
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  delayMs: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;

  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
      if (delayMs > 0 && cursor < items.length) {
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => next());
  await Promise.all(runners);
  return results;
}

export interface EmBoardSnapshot {
  code: string;
  name: string;
  close: number;
  pct1d: number;
  turnoverYuan: number;
  turnoverRate: number;
  volumeRatio: number;
  totalMarketCapYuan: number;
  floatMarketCapYuan: number;
  mainFlow1dYuan: number;
  mainFlowRatio1dPct: number;
  advancers: number;
  decliners: number;
  flat: number;
  leaderName: string;
  leaderCode: string;
  leaderPct: number;
}

function parseSnapshotRow(r: Record<string, unknown>): EmBoardSnapshot | null {
  const code = strOrEmpty(r.f12);
  const name = strOrEmpty(r.f14);
  if (!code || !name) return null;
  return {
    code,
    name,
    close: numOrZero(r.f2),
    pct1d: numOrZero(r.f3),
    turnoverYuan: numOrZero(r.f6),
    turnoverRate: numOrZero(r.f8),
    volumeRatio: numOrZero(r.f10),
    totalMarketCapYuan: numOrZero(r.f20),
    floatMarketCapYuan: numOrZero(r.f21),
    mainFlow1dYuan: numOrZero(r.f62),
    mainFlowRatio1dPct: numOrZero(r.f184),
    advancers: numOrZero(r.f104),
    decliners: numOrZero(r.f105),
    flat: numOrZero(r.f106),
    leaderName: strOrEmpty(r.f128),
    leaderCode: strOrEmpty(r.f140),
    leaderPct: numOrZero(r.f136),
  };
}

const SNAPSHOT_FIELDS = 'f12,f14,f2,f3,f6,f8,f10,f20,f21,f62,f184,f104,f105,f106,f128,f140,f136';

export async function fetchEmBoardSnapshots(bkCodes: string[]): Promise<Record<string, EmBoardSnapshot>> {
  const out: Record<string, EmBoardSnapshot> = {};
  const chunkSize = 180;
  for (let i = 0; i < bkCodes.length; i += chunkSize) {
    const chunk = bkCodes.slice(i, i + chunkSize);
    const secids = chunk.map((c) => `90.${c}`).join(',');
    const url =
      `https://push2.eastmoney.com/api/qt/ulist.np/get` +
      `?fltt=2&invt=2&fields=${SNAPSHOT_FIELDS}&secids=${secids}`;
    const json = await fetchJsonWithRetry(url);
    const diff: Record<string, unknown>[] = json?.data?.diff ?? [];
    for (const row of diff) {
      const parsed = parseSnapshotRow(row);
      if (parsed) {
        out[parsed.code] = parsed;
      }
    }
    if (i + chunkSize < bkCodes.length) {
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  return out;
}

export interface EmBoardKlineBar {
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  turnoverYuan: number;
  amplitude: number;
  pctChg: number;
  turnoverRate: number;
}

export async function fetchEmBoardKline(bkCode: string, limit = 65): Promise<EmBoardKlineBar[]> {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get` +
    `?secid=90.${encodeURIComponent(bkCode)}` +
    `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61` +
    `&klt=101&fqt=0&lmt=${limit}&end=20500101`;
  const json = await fetchJsonWithRetry(url);
  const klines: string[] | undefined = json?.data?.klines;
  if (!Array.isArray(klines) || klines.length === 0) {
    throw new Error(`Eastmoney board kline empty for ${bkCode}`);
  }
  const bars: EmBoardKlineBar[] = [];
  for (const row of klines) {
    const p = row.split(',');
    const date = p[0];
    const close = Number(p[2]);
    if (!date || !Number.isFinite(close)) continue;
    bars.push({
      date,
      open: numOrZero(Number(p[1])),
      close,
      high: numOrZero(Number(p[3])),
      low: numOrZero(Number(p[4])),
      volume: numOrZero(Number(p[5])),
      turnoverYuan: numOrZero(Number(p[6])),
      amplitude: numOrZero(Number(p[7])),
      pctChg: numOrZero(Number(p[8])),
      turnoverRate: numOrZero(Number(p[10])),
    });
  }
  return bars.sort((a, b) => a.date.localeCompare(b.date));
}

export interface EmBoardFlowBar {
  date: string;
  mainNetYuan: number;
  superLargeNetYuan: number;
  mainNetPct: number;
}

export async function fetchEmBoardFundFlow(bkCode: string, limit = 35): Promise<EmBoardFlowBar[]> {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get` +
    `?secid=90.${encodeURIComponent(bkCode)}` +
    `&lmt=${limit}&klt=101&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63`;
  const json = await fetchJsonWithRetry(url);
  const klines: string[] | undefined = json?.data?.klines;
  if (!Array.isArray(klines)) return [];
  const out: EmBoardFlowBar[] = [];
  for (const row of klines) {
    const p = row.split(',');
    const date = p[0];
    const mainNetYuan = Number(p[1]);
    if (!date || !Number.isFinite(mainNetYuan)) continue;
    out.push({
      date,
      mainNetYuan,
      superLargeNetYuan: numOrZero(Number(p[5])),
      mainNetPct: numOrZero(Number(p[6])),
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export interface EmIndexKlineBar {
  date: string;
  close: number;
  turnoverYuan: number;
  pctChg: number;
}

export interface EmMarketBreadthAndStyleRaw {
  advancers: number;
  decliners: number;
  flat: number;
  styleBars: Record<string, EmIndexKlineBar[]>;
}

export async function fetchEmMarketBreadthAndStyle(): Promise<EmMarketBreadthAndStyleRaw> {
  const breadthUrl =
    `https://push2.eastmoney.com/api/qt/ulist.np/get` +
    `?fltt=2&invt=2&fields=f12,f14,f104,f105,f106&secids=1.000001,0.399001`;
  const breadthJson = await fetchJsonWithRetry(breadthUrl);
  const diff: Record<string, unknown>[] = breadthJson?.data?.diff ?? [];

  let advancers = 0;
  let decliners = 0;
  let flat = 0;
  for (const item of diff) {
    advancers += numOrZero(item.f104);
    decliners += numOrZero(item.f105);
    flat += numOrZero(item.f106);
  }

  const styleBars: Record<string, EmIndexKlineBar[]> = {};
  await Promise.all(
    STYLE_INDEX_DEFS.map(async (def) => {
      try {
        const url =
          `https://push2his.eastmoney.com/api/qt/stock/kline/get` +
          `?secid=${def.secid}&fields1=f1,f2,f3&fields2=f51,f53,f57,f59&klt=101&fqt=0&lmt=30&end=20500101`;
        const json = await fetchJsonWithRetry(url);
        const klines: string[] = json?.data?.klines ?? [];
        styleBars[def.code] = klines
          .map((row) => {
            const p = row.split(',');
            return {
              date: p[0],
              close: numOrZero(Number(p[1])),
              turnoverYuan: numOrZero(Number(p[2])),
              pctChg: numOrZero(Number(p[3])),
            };
          })
          .filter((b) => Boolean(b.date) && b.close > 0)
          .sort((a, b) => a.date.localeCompare(b.date));
      } catch {
        styleBars[def.code] = [];
      }
    })
  );

  return { advancers, decliners, flat, styleBars };
}

export interface EmSentimentPoolsRaw {
  limitUpCount: number;
  limitDownCount: number;
  brokenLimitCount: number;
  strongStockCount: number;
  prevZtCount: number;
  maxConsecutiveBoard: number;
  consecutiveBoardCount: number;
  sectorLimitUpCounts: Record<string, number>;
}

export async function fetchEmSentimentPools(
  tradeDateYmd: string,
  prevTradeDateYmd: string
): Promise<EmSentimentPoolsRaw> {
  const base = 'https://push2ex.eastmoney.com';
  const ut = 'ut=7eea3edcaed734bea9cbfc24409ed989&dpt=wz.ztzt&Pageindex=0&pagesize=300';

  const [ztRes, dtRes, zbRes, qsRes, prevZtRes] = await Promise.all([
    fetchJsonWithRetry(`${base}/getTopicZTPool?${ut}&sort=fbt:asc&date=${tradeDateYmd}`).catch(() => null),
    fetchJsonWithRetry(`${base}/getTopicDTPool?${ut}&sort=fund:asc&date=${tradeDateYmd}`).catch(() => null),
    fetchJsonWithRetry(`${base}/getTopicZBPool?${ut}&sort=fbt:asc&date=${tradeDateYmd}`).catch(() => null),
    fetchJsonWithRetry(`${base}/getTopicQSPool?${ut}&sort=zdp:desc&date=${tradeDateYmd}`).catch(() => null),
    fetchJsonWithRetry(`${base}/getTopicZTPool?${ut}&sort=fbt:asc&date=${prevTradeDateYmd}`).catch(() => null),
  ]);

  const ztPool: any[] = Array.isArray(ztRes?.data?.pool) ? ztRes.data.pool : [];
  const limitUpCount = typeof ztRes?.data?.tc === 'number' ? ztRes.data.tc : ztPool.length;
  const limitDownCount = typeof dtRes?.data?.tc === 'number' ? dtRes.data.tc : (dtRes?.data?.pool?.length ?? 0);
  const brokenLimitCount = typeof zbRes?.data?.tc === 'number' ? zbRes.data.tc : (zbRes?.data?.pool?.length ?? 0);
  const strongStockCount = typeof qsRes?.data?.tc === 'number' ? qsRes.data.tc : (qsRes?.data?.pool?.length ?? 0);
  const prevZtCount = typeof prevZtRes?.data?.tc === 'number' ? prevZtRes.data.tc : (prevZtRes?.data?.pool?.length ?? 0);

  let maxConsecutiveBoard = 0;
  let consecutiveBoardCount = 0;
  const sectorLimitUpCounts: Record<string, number> = {};

  for (const item of ztPool) {
    const lbc = numOrZero(item?.lbc);
    if (lbc > maxConsecutiveBoard) maxConsecutiveBoard = lbc;
    if (lbc >= 2) consecutiveBoardCount++;
    const resolved = resolveShenwanIndustryName(item?.hybk);
    if (resolved) {
      sectorLimitUpCounts[resolved] = (sectorLimitUpCounts[resolved] ?? 0) + 1;
    }
  }

  return {
    limitUpCount,
    limitDownCount,
    brokenLimitCount,
    strongStockCount,
    prevZtCount,
    maxConsecutiveBoard,
    consecutiveBoardCount,
    sectorLimitUpCounts,
  };
}

export interface EmHotConceptRaw {
  snapshot: EmBoardSnapshot;
  kline: EmBoardKlineBar[];
  flow: EmBoardFlowBar[];
}

const SHENWAN_NAME_SET = new Set(SHENWAN_31_SECTORS.map((s) => s.name));

function isGenuineThematicConcept(snap: EmBoardSnapshot): boolean {
  if (!snap.name || !snap.code) return false;
  if (SHENWAN_NAME_SET.has(snap.name)) return false;
  if (/[ⅡⅢ]$/.test(snap.name)) return false;
  if (CONCEPT_NOISE_REGEX.test(snap.name)) return false;
  const stockCount = snap.advancers + snap.decliners + snap.flat;
  if (stockCount > 0 && stockCount < 5) return false;
  if (snap.turnoverYuan < 1.5e9) return false; // < 15亿 too illiquid
  return true;
}

export async function fetchEmHotConceptCandidates(): Promise<EmHotConceptRaw[]> {
  let candidates: EmBoardSnapshot[] = [];

  // Primary: clist/get (fast when available)
  try {
    const clistUrl =
      `https://push2.eastmoney.com/api/qt/clist/get` +
      `?pn=1&pz=120&po=1&np=1&fltt=2&invt=2&fid=f3&fs=m:90+t:3+f:!50&fields=${SNAPSHOT_FIELDS}`;
    const json = await fetchJsonWithRetry(clistUrl, 0, 5000);
    const diff: Record<string, unknown>[] = json?.data?.diff ?? [];
    candidates = diff.map(parseSnapshotRow).filter((x): x is EmBoardSnapshot => x !== null);
  } catch {
    candidates = [];
  }

  // Automatic fallback via ulist.np/get if clist returns 502 or empty
  if (candidates.length === 0) {
    const ranges: [number, number][] = [
      [800, 999],
      [1000, 1199],
      [1780, 1900],
    ];
    const codes: string[] = [];
    for (const [start, end] of ranges) {
      for (let i = start; i <= end; i++) {
        codes.push(`BK${String(i).padStart(4, '0')}`);
      }
    }
    const snapMap = await fetchEmBoardSnapshots(codes);
    candidates = Object.values(snapMap);
  }

  const filtered = candidates.filter(isGenuineThematicConcept);

  // Rank candidates before fetching detailed kline/flow so we only query top ~14 candidates
  const preRanked = filtered
    .map((c) => {
      const stockCount = Math.max(1, c.advancers + c.decliners + c.flat);
      const breadth = (c.advancers / stockCount) * 100;
      const flowRatio = c.turnoverYuan > 0 ? (c.mainFlow1dYuan / c.turnoverYuan) * 100 : 0;
      const turnoverBonus = Math.min(25, Math.sqrt(c.turnoverYuan / 1e8) * 0.65);
      const preScore =
        c.pct1d * 8 +
        flowRatio * 2.2 +
        (breadth - 50) * 0.25 +
        turnoverBonus +
        (c.volumeRatio > 0 ? Math.min(8, (c.volumeRatio - 1) * 6) : 0);
      return { snap: c, preScore };
    })
    .sort((a, b) => b.preScore - a.preScore)
    .slice(0, 14);

  const enriched = await runWithConcurrency(preRanked, 5, 120, async ({ snap }) => {
    const [kline, flow] = await Promise.all([
      fetchEmBoardKline(snap.code, 25).catch(() => []),
      fetchEmBoardFundFlow(snap.code, 10).catch(() => []),
    ]);
    return { snapshot: snap, kline, flow };
  });

  return enriched.filter((e) => e.kline.length >= 5);
}
