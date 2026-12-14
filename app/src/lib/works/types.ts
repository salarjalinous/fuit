/**
 * Public catalog types shared by the map, the repository, and tests.
 *
 * Art-side rule: only works that are publicly displayed ever reach the client.
 * `DisplayStatus` values other than the PUBLIC ones must never be rendered.
 */

export type DisplayStatus = 'on_view' | 'outdoor' | 'off_view' | 'private' | 'unknown';

export const PUBLIC_DISPLAY_STATUSES: readonly DisplayStatus[] = ['on_view', 'outdoor'];

/** Copyright of the underlying work (not of the photo). */
export type CopyrightStatus = 'public_domain' | 'copyrighted' | 'unknown';

/**
 * Sensitive-object handling. Anything other than `none` is excluded from
 * points by default and shown with context instead.
 */
export type Sensitivity = 'none' | 'human_remains' | 'sacred' | 'contested' | 'needs_review';

export type ObjectKind =
  | 'painting'
  | 'sculpture'
  | 'monument'
  | 'installation'
  | 'artifact'
  | 'fossil'
  | 'other';

export type LatLng = { latitude: number; longitude: number };

export type PublicWork = {
  id: string;
  title: string;
  artist: string | null;
  dateText: string | null;
  kind: ObjectKind;
  venueName: string;
  location: LatLng;
  displayStatus: DisplayStatus;
  copyrightStatus: CopyrightStatus;
  sensitivity: Sensitivity;
  /** Only open-access images; null when no license allows display. */
  imageUrl: string | null;
  imageLicense: string | null;
  /** Holder's credit line, shown under the image with the license. */
  creditLine?: string | null;
  sourceName: string;
  sourceUrl: string | null;
};

export function isPubliclyDisplayed(work: Pick<PublicWork, 'displayStatus'>): boolean {
  return PUBLIC_DISPLAY_STATUSES.includes(work.displayStatus);
}

/** Points are withheld for sensitive objects (human remains, sacred, contested, unreviewed). */
export function earnsPoints(work: Pick<PublicWork, 'sensitivity'>): boolean {
  return work.sensitivity === 'none';
}
