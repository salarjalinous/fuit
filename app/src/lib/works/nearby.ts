import { distanceMeters, isValidLatLng } from '@/lib/geo/distance';
import { isPubliclyDisplayed, type LatLng, type PublicWork } from '@/lib/works/types';

export const MAX_RADIUS_M = 5_000;
export const DEFAULT_RADIUS_M = 1_500;
export const MAX_RESULTS = 500;

export type NearbyWork = PublicWork & { distanceM: number };

/**
 * Client-side equivalent of the `nearby_works` Postgres function, used for the
 * offline sample catalog and as the reference behavior in tests.
 * Never returns works that are not publicly displayed.
 */
export function filterNearby(
  works: readonly PublicWork[],
  center: LatLng,
  radiusM: number = DEFAULT_RADIUS_M,
): NearbyWork[] {
  if (!isValidLatLng(center)) return [];
  const radius = Math.min(Math.max(radiusM, 0), MAX_RADIUS_M);
  return works
    .filter(isPubliclyDisplayed)
    .map((w) => ({ ...w, distanceM: distanceMeters(center, w.location) }))
    .filter((w) => w.distanceM <= radius)
    .sort((a, b) => a.distanceM - b.distanceM)
    .slice(0, MAX_RESULTS);
}
