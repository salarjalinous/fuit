import type { NearbyWork } from '@/lib/works/nearby';
import type { LatLng } from '@/lib/works/types';

/**
 * Museum works share their venue's coordinates, so the map shows one marker
 * per place and a list of the works there.
 */
export type Place = {
  key: string;
  name: string;
  location: LatLng;
  works: NearbyWork[];
  distanceM: number;
};

const placeKey = (p: LatLng) => `${p.latitude.toFixed(5)},${p.longitude.toFixed(5)}`;

export function groupByPlace(works: readonly NearbyWork[]): Place[] {
  const places = new Map<string, Place>();
  for (const work of works) {
    const key = placeKey(work.location);
    const existing = places.get(key);
    if (existing) {
      existing.works.push(work);
      existing.distanceM = Math.min(existing.distanceM, work.distanceM);
    } else {
      places.set(key, {
        key,
        name: work.venueName,
        location: work.location,
        works: [work],
        distanceM: work.distanceM,
      });
    }
  }
  return [...places.values()].sort((a, b) => a.distanceM - b.distanceM);
}

export function placesToGeoJSON(places: readonly Place[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: places.map((p) => ({
      type: 'Feature',
      id: p.key,
      properties: { key: p.key, count: p.works.length },
      geometry: { type: 'Point', coordinates: [p.location.longitude, p.location.latitude] },
    })),
  };
}
