import { useEffect, useState } from 'react';

import { rememberWorks } from '@/lib/works/cache';
import { discoverWorks, type DiscoverResult } from '@/lib/works/discover';
import { getNearbyWorks } from '@/lib/works/repository';
import type { LatLng } from '@/lib/works/types';

export function useNearbyWorks(center: LatLng) {
  const [result, setResult] = useState<DiscoverResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { latitude, longitude } = center;

  useEffect(() => {
    let cancelled = false;
    discoverWorks({ latitude, longitude }, getNearbyWorks)
      .then((r) => {
        if (cancelled) return;
        rememberWorks(r.works);
        setResult(r);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);

  return {
    works: result?.works ?? [],
    source: result?.source ?? null,
    scope: result?.scope ?? null,
    focus: result?.focus ?? center,
    error,
  };
}
