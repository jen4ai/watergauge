import { useCallback, useEffect, useRef, useState } from 'react';
import type { ManifestData, SeriesFile, SeriesPoint, WeeklyReport } from '../types/liquidity';

export function useLiquidityData() {
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seriesCache = useRef<Map<string, SeriesPoint[]>>(new Map());
  const pendingRef = useRef<Map<string, Promise<SeriesPoint[]>>>(new Map());

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [mRes, wRes] = await Promise.all([
          fetch('./data/manifest.json'),
          fetch('./data/weekly-reports.json'),
        ]);
        if (!mRes.ok) throw new Error(`无法加载 manifest.json (${mRes.status})`);
        const mJson = (await mRes.json()) as ManifestData;
        const wJson = wRes.ok ? ((await wRes.json()) as WeeklyReport[]) : [];
        if (active) {
          setManifest(mJson);
          setWeeklyReports(Array.isArray(wJson) ? wJson : []);
          setLoading(false);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  const loadSeries = useCallback(async (id: string): Promise<SeriesPoint[]> => {
    const cached = seriesCache.current.get(id);
    if (cached) return cached;

    const inflight = pendingRef.current.get(id);
    if (inflight) return inflight;

    const promise = fetch(`./data/series/${encodeURIComponent(id)}.json`)
      .then((res) => {
        if (!res.ok) throw new Error(`加载序列 ${id} 失败 (${res.status})`);
        return res.json() as Promise<SeriesFile>;
      })
      .then((file) => {
        const pts = file.points ?? [];
        seriesCache.current.set(id, pts);
        pendingRef.current.delete(id);
        return pts;
      })
      .catch((err) => {
        pendingRef.current.delete(id);
        throw err;
      });

    pendingRef.current.set(id, promise);
    return promise;
  }, []);

  return { manifest, weeklyReports, loading, error, loadSeries };
}
