import { useEffect, useState } from 'react';

import { DEFAULT_RADIUS_M, type NearbyWork } from '@/lib/works/nearby';
import { getNearbyWorks, type NearbyResult } from '@/lib/works/repository';
import type { LatLng } from '@/lib/works/types';

export function useNearbyWorks(center: LatLng, radiusM = DEFAULT_RADIUS_M) {
  const [works, setWorks] = useState<NearbyWork[]>([]);
  const [source, setSource] = useState<NearbyResult['source'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { latitude, longitude } = center;

  useEffect(() => {
    let cancelled = false;
    getNearbyWorks({ latitude, longitude }, radiusM)
      .then((r) => {
        if (cancelled) return;
        setWorks(r.works);
        setSource(r.source);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, radiusM]);

  return { works, source, error };
}
