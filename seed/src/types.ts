// Mirrors the enums in supabase/migrations/*_public_catalog.sql.
export type DisplayStatus = 'on_view' | 'outdoor' | 'off_view' | 'private' | 'unknown';
export type CopyrightStatus = 'public_domain' | 'copyrighted' | 'unknown';
export type Sensitivity = 'none' | 'human_remains' | 'sacred' | 'contested' | 'needs_review';
export type ObjectKind =
  | 'painting' | 'sculpture' | 'monument' | 'installation' | 'artifact' | 'fossil' | 'other';
export type VenueKind = 'museum' | 'park' | 'street' | 'other';
export type PhotoPolicy = 'allowed' | 'no_flash' | 'prohibited' | 'unknown';

export type SeedVenue = {
  sourceName: string;
  sourceId: string;
  name: string;
  kind: VenueKind;
  latitude: number;
  longitude: number;
  photoPolicy: PhotoPolicy;
};

export type SeedWork = {
  sourceName: string;
  sourceId: string;
  sourceUrl: string | null;
  title: string;
  artistDisplay: string | null;
  dateDisplay: string | null;
  objectKind: ObjectKind;
  venue: SeedVenue | null;
  gallery: string | null;
  latitude: number;
  longitude: number;
  displayStatus: DisplayStatus;
  copyrightStatus: CopyrightStatus;
  sensitivity: Sensitivity;
  /** Why the sensitivity flag was set, for the human review list. */
  sensitivityReason: string | null;
  imageUrl: string | null;
  imageLicense: string | null;
  sourceRecord: unknown;
};
