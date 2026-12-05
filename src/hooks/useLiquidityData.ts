import { useCallback, useEffect, useRef, useState } from 'react';
import type { CnAiDailyBrief, CnSectorRotationData } from '../types/cnRotation';
import type { ManifestData, SeriesFile, SeriesPoint, WeeklyReport } from '../types/liquidity';

export function useLiquidityData() {
  const [manifest, setManifest] = useState<ManifestData | null>(null);
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const seriesCache = useRef<Map<string, SeriesPoint[]>>(new Map());
  const pendingRef = useRef<Map<string, Promise<SeriesPoint[]>>>(new Map());
  const cnRotationCache = useRef<CnSectorRotationData | null>(null);
  const cnRotationPendingRef = useRef<Promise<CnSectorRotationData> | null>(null);
  const cnAiBriefCache = useRef<CnAiDailyBrief | null | undefined>(undefined);
  const cnAiBriefPendingRef = useRef<Promise<CnAiDailyBrief | null> | null>(null);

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

  const loadCnRotation = useCallback(async (): Promise<CnSectorRotationData> => {
    if (cnRotationCache.current) return cnRotationCache.current;
    if (cnRotationPendingRef.current) return cnRotationPendingRef.current;

    const promise = fetch('./data/cn-sector-rotation.json')
      .then((res) => {
        if (!res.ok) throw new Error(`加载A股板块轮动数据失败 (${res.status})`);
        return res.json() as Promise<CnSectorRotationData>;
      })
      .then((data) => {
        cnRotationCache.current = data;
        cnRotationPendingRef.current = null;
        return data;
      })
      .catch((err) => {
        cnRotationPendingRef.current = null;
        throw err;
      });

    cnRotationPendingRef.current = promise;
    return promise;
  }, []);

  const loadCnAiBrief = useCallback(async (): Promise<CnAiDailyBrief | null> => {
    if (cnAiBriefCache.current !== undefined) return cnAiBriefCache.current;
    if (cnAiBriefPendingRef.current) return cnAiBriefPendingRef.current;

    const promise = fetch('./data/cn-ai-brief.json')
      .then((res) => {
        if (!res.ok) return null;
        return res.json() as Promise<CnAiDailyBrief>;
      })
      .then((data) => {
        const valid = data && typeof data.headline === 'string' ? data : null;
        cnAiBriefCache.current = valid;
        cnAiBriefPendingRef.current = null;
        return valid;
      })
      .catch(() => {
        cnAiBriefCache.current = null;
        cnAiBriefPendingRef.current = null;
        return null;
      });

    cnAiBriefPendingRef.current = promise;
    return promise;
  }, []);

  return { manifest, weeklyReports, loading, error, loadSeries, loadCnRotation, loadCnAiBrief };
}
