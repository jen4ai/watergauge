export interface RawSeriesPoint {
  date: string; // YYYY-MM-DD
  value: number;
}

const FRED_TIMEOUT_MS = 15000;

async function fetchWithRetry(url: string, retries = 2): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FRED_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; FianceSight/1.0)',
          Accept: 'text/csv,text/plain,*/*',
        },
      });
      if (!res.ok) {
        throw new Error(`FRED HTTP ${res.status} for ${url}`);
      }
      return await res.text();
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

export async function fetchFredSeries(seriesId: string): Promise<RawSeriesPoint[]> {
  const url = `https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(seriesId)}`;
  const csv = await fetchWithRetry(url);
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) {
    throw new Error(`FRED CSV empty for ${seriesId}`);
  }

  const points: RawSeriesPoint[] = [];
  // Always skip row 0 (header may be DATE or observation_date)
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const commaIdx = line.indexOf(',');
    if (commaIdx === -1) continue;
    const date = line.slice(0, commaIdx).trim();
    const rawVal = line.slice(commaIdx + 1).trim();
    if (!date || !rawVal || rawVal === '.') continue;
    const value = Number(rawVal);
    if (!Number.isFinite(value)) continue;
    points.push({ date, value });
  }

  if (points.length === 0) {
    throw new Error(`FRED series ${seriesId} produced 0 valid points`);
  }
  return points;
}
