import type { RawSeriesPoint } from './fred.js';

const EM_TIMEOUT_MS = 15000;

const EM_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://data.eastmoney.com/',
  Accept: 'application/json,text/plain,*/*',
};

async function fetchJsonWithRetry(url: string, retries = 2): Promise<any> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), EM_TIMEOUT_MS);
    try {
      const res = await fetch(url, { signal: controller.signal, headers: EM_HEADERS });
      if (!res.ok) {
        throw new Error(`Eastmoney HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export interface EmKlineBar {
  date: string;
  close: number;
  turnoverYuan: number;
}

export async function fetchEmKline(secid: string, limit = 1500): Promise<EmKlineBar[]> {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get` +
    `?secid=${encodeURIComponent(secid)}` +
    `&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f52,f53,f54,f55,f56,f57` +
    `&klt=101&fqt=0&lmt=${limit}&end=20500101`;

  const json = await fetchJsonWithRetry(url);
  const klines: string[] | undefined = json?.data?.klines;
  if (!Array.isArray(klines) || klines.length === 0) {
    throw new Error(`Eastmoney kline empty for ${secid}`);
  }

  const out: EmKlineBar[] = [];
  for (const row of klines) {
    const parts = row.split(',');
    const date = parts[0];
    const close = Number(parts[2]);
    const turnoverYuan = Number(parts[6] ?? 0);
    if (!date || !Number.isFinite(close)) continue;
    out.push({
      date,
      close,
      turnoverYuan: Number.isFinite(turnoverYuan) ? turnoverYuan : 0,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchEmChina10YBondYield(limit = 1500): Promise<RawSeriesPoint[]> {
  return fetchEmSimpleSeries('171.CN10Y', 'Eastmoney 171.CN10Y', limit);
}

export async function fetchEmUsdCnh(limit = 1500): Promise<RawSeriesPoint[]> {
  return fetchEmSimpleSeries('133.USDCNH', 'Eastmoney 133.USDCNH', limit);
}

async function fetchEmSimpleSeries(secid: string, label: string, limit = 1500): Promise<RawSeriesPoint[]> {
  const url =
    `https://push2his.eastmoney.com/api/qt/stock/kline/get` +
    `?secid=${encodeURIComponent(secid)}&fields1=f1,f2,f3&fields2=f51,f53&klt=101&fqt=0&lmt=${limit}&end=20500101`;
  const json = await fetchJsonWithRetry(url);
  const klines: string[] | undefined = json?.data?.klines;
  if (!Array.isArray(klines) || klines.length === 0) {
    throw new Error(`${label} klines empty`);
  }
  const out: RawSeriesPoint[] = [];
  for (const row of klines) {
    const [date, valStr] = row.split(',');
    const value = Number(valStr);
    if (date && Number.isFinite(value)) {
      out.push({ date, value });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

async function fetchDatacenterPaged(
  reportName: string,
  sortColumn: string,
  pageSize: number,
  pages: number,
  filter?: string
): Promise<any[]> {
  const allRows: any[] = [];
  for (let page = 1; page <= pages; page++) {
    const params = new URLSearchParams({
      reportName,
      columns: 'ALL',
      pageNumber: String(page),
      pageSize: String(pageSize),
      sortColumns: sortColumn,
      sortTypes: '-1',
    });
    if (filter) {
      params.set('filter', filter);
    }
    const url = `https://datacenter-web.eastmoney.com/api/data/v1/get?${params.toString()}`;
    const json = await fetchJsonWithRetry(url);
    const data = json?.result?.data;
    if (!Array.isArray(data) || data.length === 0) break;
    allRows.push(...data);
    if (data.length < pageSize) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return allRows;
}

/**
 * Fetch A-share total margin financing & securities lending balance (两融余额, in 亿元).
 */
export async function fetchEmMarginBalance(): Promise<RawSeriesPoint[]> {
  const rows = await fetchDatacenterPaged('RPTA_RZRQ_LSHJ', 'DIM_DATE', 500, 3);
  const out: RawSeriesPoint[] = [];
  for (const r of rows) {
    const date = typeof r.DIM_DATE === 'string' ? r.DIM_DATE.slice(0, 10) : '';
    const yuan = Number(r.RZRQYE ?? r.RZYE);
    if (!date || !Number.isFinite(yuan) || yuan <= 0) continue;
    out.push({ date, value: yuan / 1e8 }); // convert yuan -> 亿元
  }
  if (out.length === 0) {
    throw new Error('Eastmoney RPTA_RZRQ_LSHJ returned 0 rows');
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Fetch Shibor 1-Week rate (银行间7天期利率, in %).
 */
export async function fetchEmShibor1W(): Promise<RawSeriesPoint[]> {
  const rows = await fetchDatacenterPaged(
    'RPT_IMP_INTRESTRATEN',
    'REPORT_DATE',
    500,
    3,
    '(MARKET_CODE="001")(INDICATOR_ID="101")'
  );
  const out: RawSeriesPoint[] = [];
  for (const r of rows) {
    const date = typeof r.REPORT_DATE === 'string' ? r.REPORT_DATE.slice(0, 10) : '';
    const rate = Number(r.IR_RATE);
    if (!date || !Number.isFinite(rate)) continue;
    out.push({ date, value: rate });
  }
  if (out.length === 0) {
    throw new Error('Eastmoney Shibor 1W returned 0 rows');
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Fetch China M1 YoY - M2 YoY spread (M1 - M2 剪刀差, in %).
 */
export async function fetchEmM1M2Spread(): Promise<RawSeriesPoint[]> {
  const rows = await fetchDatacenterPaged('RPT_ECONOMY_CURRENCY_SUPPLY', 'REPORT_DATE', 120, 1);
  const out: RawSeriesPoint[] = [];
  for (const r of rows) {
    const date = typeof r.REPORT_DATE === 'string' ? r.REPORT_DATE.slice(0, 10) : '';
    const m1YoY = Number(r.CURRENCY_SAME);
    const m2YoY = Number(r.BASIC_CURRENCY_SAME);
    if (!date || !Number.isFinite(m1YoY) || !Number.isFinite(m2YoY)) continue;
    out.push({ date, value: m1YoY - m2YoY });
  }
  if (out.length === 0) {
    throw new Error('Eastmoney M1/M2 returned 0 rows');
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
