import { coarsen } from '@/lib/geo/distance';
import { getSupabase } from '@/lib/supabase';
import { filterNearby, MAX_RADIUS_M, type NearbyWork } from '@/lib/works/nearby';
import { SAMPLE_WORKS } from '@/lib/works/sample-works';
import { isPubliclyDisplayed, type LatLng, type PublicWork } from '@/lib/works/types';

/** Row shape returned by the `nearby_works` Postgres function. */
export type NearbyWorkRow = {
  id: string;
  title: string;
  artist_display: string | null;
  date_display: string | null;
  object_kind: PublicWork['kind'];
  venue_name: string;
  latitude: number;
  longitude: number;
  display_status: PublicWork['displayStatus'];
  copyright_status: PublicWork['copyrightStatus'];
  sensitivity: PublicWork['sensitivity'];
  image_url: string | null;
  image_license: string | null;
  source_name: string;
  source_url: string | null;
  distance_m: number;
};

export function rowToWork(row: NearbyWorkRow): NearbyWork {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist_display,
    dateText: row.date_display,
    kind: row.object_kind,
    venueName: row.venue_name,
    location: { latitude: row.latitude, longitude: row.longitude },
    displayStatus: row.display_status,
    copyrightStatus: row.copyright_status,
    sensitivity: row.sensitivity,
    imageUrl: row.image_url,
    imageLicense: row.image_license,
    sourceName: row.source_name,
    sourceUrl: row.source_url,
    distanceM: row.distance_m,
  };
}

export type NearbyResult = { works: NearbyWork[]; source: 'supabase' | 'sample' };

/**
 * Loads publicly displayed works near `center`. The center is coarsened to
 * about 110 m before it is sent anywhere. Falls back to the sample catalog when
 * Supabase is not configured.
 */
export async function getNearbyWorks(center: LatLng, radiusM: number): Promise<NearbyResult> {
  const supabase = getSupabase();
  if (!supabase) {
    return { works: filterNearby(SAMPLE_WORKS, center, radiusM), source: 'sample' };
  }
  const q = coarsen(center);
  const { data, error } = await supabase.rpc('nearby_works', {
    lat: q.latitude,
    lng: q.longitude,
    radius_m: Math.min(radiusM, MAX_RADIUS_M),
  });
  if (error) throw new Error(`nearby_works failed: ${error.message}`);
  // Defense in depth: the database already filters, but never render a non-public work.
  const works = ((data ?? []) as NearbyWorkRow[]).map(rowToWork).filter(isPubliclyDisplayed);
  return { works, source: 'supabase' };
}
