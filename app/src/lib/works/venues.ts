import type { PublicWork } from '@/lib/works/types';

/**
 * The capture map is snapped to venues (spec section 8): only the venue name
 * and the venue's public coordinate, never where the phone was.
 */
export type VenueCount = { venueName: string; location: PublicWork['location']; count: number };

export function capturesByVenue(works: readonly Pick<PublicWork, 'venueName' | 'location'>[]): VenueCount[] {
  const by = new Map<string, VenueCount>();
  for (const w of works) {
    const v = by.get(w.venueName);
    if (v) v.count++;
    else by.set(w.venueName, { venueName: w.venueName, location: w.location, count: 1 });
  }
  return [...by.values()].sort((a, b) => b.count - a.count || a.venueName.localeCompare(b.venueName));
}
