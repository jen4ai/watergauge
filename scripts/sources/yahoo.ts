import type { RawSeriesPoint } from './fred.js';

export interface YahooBar {
  date: string;
  close: number;
  volume: number;
}

const YAHOO_TIMEOUT_MS = 15000;

function toUtcDateString(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toISOString().slice(0, 10);
}

async function fetchYahooJson(symbol: string, range = '10y'): Promise<any> {
  const hosts = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
  let lastError: unknown;

  for (let attempt = 0; attempt < 3; attempt++) {
    const host = hosts[attempt % hosts.length];
    const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=1d`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), YAHOO_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
      });
      if (!res.ok) {
        throw new Error(`Yahoo HTTP ${res.status} for ${symbol}`);
      }
      const data = await res.json();
      if (!data?.chart?.result?.[0]) {
        throw new Error(`Yahoo empty chart result for ${symbol}`);
      }
      return data.chart.result[0];
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export async function fetchYahooBars(symbol: string, range = '10y'): Promise<YahooBar[]> {
  const result = await fetchYahooJson(symbol, range);
  const timestamps: number[] = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0] ?? {};
  const closes: (number | null)[] = quote.close ?? [];
  const volumes: (number | null)[] = quote.volume ?? [];

  const byDate = new Map<string, YahooBar>();
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const close = closes[i];
    if (ts == null || close == null || !Number.isFinite(close)) continue;
    const vol = volumes[i] != null && Number.isFinite(volumes[i]) ? (volumes[i] as number) : 0;
    const date = toUtcDateString(ts);
    byDate.set(date, { date, close, volume: vol });
  }

  const bars = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  if (bars.length === 0) {
    throw new Error(`Yahoo returned 0 valid bars for ${symbol}`);
  }
  return bars;
}

export async function fetchYahooSeries(symbol: string, range = '10y'): Promise<RawSeriesPoint[]> {
  const bars = await fetchYahooBars(symbol, range);
  return bars.map((b) => ({ date: b.date, value: b.close }));
}
