import type { NearbyWork } from '@/lib/works/nearby';

/**
 * Client-side hint only: works within this distance of the coarse fix are
 * listed as "in range". The capture flow's geofence check on the server is
 * what decides a capture; this never awards anything.
 */
export const IN_RANGE_HINT_M = 150;

export function worksInRange(works: readonly NearbyWork[]): NearbyWork[] {
  return works.filter((w) => w.distanceM <= IN_RANGE_HINT_M);
}
