import { DEFAULT_RADIUS_M, MAX_RADIUS_M, type NearbyWork } from '@/lib/works/nearby';
import type { NearbyResult } from '@/lib/works/repository';
import type { LatLng } from '@/lib/works/types';

/** Midtown Manhattan: launch city fallback. */
export const NYC_CENTER: LatLng = { latitude: 40.7616, longitude: -73.9776 };

/** How far the search had to go: near the user, a wider ring, or the launch city. */
export type DiscoverScope = 'nearby' | 'wider' | 'city';

export type DiscoverResult = {
  works: NearbyWork[];
  source: NearbyResult['source'];
  scope: DiscoverScope;
  /** Where the map should look. */
  focus: LatLng;
};

type Fetch = (center: LatLng, radiusM: number) => Promise<NearbyResult>;

/**
 * Finds works to show: near the user first, then a 5 km ring, then NYC (the
 * launch city), so a user outside the seeded area still sees the catalog
 * instead of an empty map. Each request still sends only the coarsened center.
 */
export async function discoverWorks(center: LatLng, fetchNearby: Fetch): Promise<DiscoverResult> {
  const steps: { at: LatLng; radius: number; scope: DiscoverScope }[] = [
    { at: center, radius: DEFAULT_RADIUS_M, scope: 'nearby' },
    { at: center, radius: MAX_RADIUS_M, scope: 'wider' },
    { at: NYC_CENTER, radius: MAX_RADIUS_M, scope: 'city' },
  ];
  let last: NearbyResult = { works: [], source: 'sample' };
  for (const step of steps) {
    last = await fetchNearby(step.at, step.radius);
    if (last.works.length > 0) return { works: last.works, source: last.source, scope: step.scope, focus: step.at };
  }
  return { works: [], source: last.source, scope: 'city', focus: center };
}
