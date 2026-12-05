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

    const manifestPromise = fetch('./data/manifest.json')
      .then((res) => {
        if (!res.ok) throw new Error(`无法加载 manifest.json (${res.status})`);
        return res.json() as Promise<ManifestData>;
      })
      .then((mJson) => {
        if (active) {
          setManifest(mJson);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : String(err));
          setLoading(false);
        }
      });

    const reportsPromise = fetch('./data/weekly-reports.json')
      .then((res) => (res.ok ? (res.json() as Promise<WeeklyReport[]>) : []))
      .then((wJson) => {
        if (active) {
          setWeeklyReports(Array.isArray(wJson) ? wJson : []);
        }
      })
      .catch(() => {});

    void Promise.all([manifestPromise, reportsPromise]);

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
