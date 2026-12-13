import type { SeedVenue, SeedWork } from './types.ts';

/** EWKT accepted by PostGIS geography columns through PostgREST. */
export const ewktPoint = (lat: number, lng: number) => `SRID=4326;POINT(${lng} ${lat})`;

export function venueRow(v: SeedVenue) {
  return {
    source_name: v.sourceName,
    source_id: v.sourceId,
    name: v.name,
    kind: v.kind,
    location: ewktPoint(v.latitude, v.longitude),
    photo_policy: v.photoPolicy,
  };
}

export function workRow(w: SeedWork, venueId: string | null) {
  if (!Number.isFinite(w.latitude) || !Number.isFinite(w.longitude)) {
    throw new Error(`work ${w.sourceName}/${w.sourceId} has no coordinates`);
  }
  if (w.imageUrl && !w.imageLicense) {
    throw new Error(`work ${w.sourceName}/${w.sourceId} has an image without a license`);
  }
  return {
    source_name: w.sourceName,
    source_id: w.sourceId,
    source_url: w.sourceUrl,
    title: w.title,
    artist_display: w.artistDisplay,
    date_display: w.dateDisplay,
    object_kind: w.objectKind,
    venue_id: venueId,
    gallery: w.gallery,
    location: ewktPoint(w.latitude, w.longitude),
    display_status: w.displayStatus,
    copyright_status: w.copyrightStatus,
    sensitivity: w.sensitivity,
    image_url: w.imageUrl,
    image_license: w.imageLicense,
    source_record: w.sourceRecord,
  };
}
