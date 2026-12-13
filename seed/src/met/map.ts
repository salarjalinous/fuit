import { flagSensitivity } from '../flags.ts';
import type { ObjectKind, SeedVenue, SeedWork } from '../types.ts';

/** Fields we use from the Met Collection API object endpoint. */
export type MetObject = {
  objectID: number;
  isPublicDomain: boolean;
  primaryImage?: string;
  primaryImageSmall?: string;
  title?: string;
  artistDisplayName?: string;
  objectDate?: string;
  department?: string;
  objectName?: string;
  classification?: string;
  culture?: string;
  medium?: string;
  GalleryNumber?: string;
  objectURL?: string;
  repository?: string;
  tags?: { term: string }[] | null;
};

// Approximate building entrances; museum works use the venue point until
// gallery-level positions exist.
export const MET_FIFTH_AVENUE: SeedVenue = {
  sourceName: 'met', sourceId: 'fifth-avenue', name: 'The Met Fifth Avenue', kind: 'museum',
  latitude: 40.7794, longitude: -73.9632,
  // The Met allows still photography for personal use in most galleries, without flash.
  photoPolicy: 'no_flash',
};
export const MET_CLOISTERS: SeedVenue = {
  sourceName: 'met', sourceId: 'cloisters', name: 'The Met Cloisters', kind: 'museum',
  latitude: 40.8649, longitude: -73.9319, photoPolicy: 'no_flash',
};

export const MET_IMAGE_LICENSE = 'CC0 1.0 (The Met Open Access)';

export type MapResult = { ok: true; work: SeedWork } | { ok: false; reason: string };

function kindFor(o: MetObject): ObjectKind {
  const c = `${o.classification ?? ''} ${o.objectName ?? ''}`.toLowerCase();
  if (c.includes('painting')) return 'painting';
  if (c.includes('sculpture') || c.includes('statue')) return 'sculpture';
  if (c.includes('fossil')) return 'fossil';
  return 'artifact';
}

const clean = (s: string | undefined | null) => (s && s.trim() ? s.trim() : null);

export function mapMetObject(o: MetObject): MapResult {
  // Art-side rule 3: only open-access (CC0) records, so every image is licensed.
  if (!o.isPublicDomain) return { ok: false, reason: 'not public domain' };
  const gallery = clean(o.GalleryNumber);
  if (!gallery) return { ok: false, reason: 'no gallery number (not on view)' };
  const title = clean(o.title);
  if (!title) return { ok: false, reason: 'no title' };

  const venue = o.department === 'The Cloisters' ? MET_CLOISTERS : MET_FIFTH_AVENUE;
  const image = clean(o.primaryImageSmall) ?? clean(o.primaryImage);
  const flag = flagSensitivity([
    title, o.objectName, o.classification, o.medium, ...(o.tags ?? []).map((t) => t.term),
  ]);

  return {
    ok: true,
    work: {
      sourceName: 'met',
      sourceId: String(o.objectID),
      sourceUrl: clean(o.objectURL),
      title,
      artistDisplay: clean(o.artistDisplayName),
      dateDisplay: clean(o.objectDate),
      objectKind: kindFor(o),
      venue,
      gallery,
      latitude: venue.latitude,
      longitude: venue.longitude,
      displayStatus: 'on_view',
      copyrightStatus: 'public_domain',
      sensitivity: flag.sensitivity,
      sensitivityReason: flag.reason,
      imageUrl: image,
      imageLicense: image ? MET_IMAGE_LICENSE : null,
      sourceRecord: o,
    },
  };
}
