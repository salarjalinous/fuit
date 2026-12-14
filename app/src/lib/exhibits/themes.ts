/**
 * Theatrum room themes: the room an exhibit's works hang in. A fixed list that
 * matches the `exhibits.theme` check in the database. Rooms frame the art and never
 * touch it: no tint, crop or overlay on the image (design rule 1), and the wall label
 * always carries the credit line.
 */

export const EXHIBIT_THEMES = ['logbook', 'dark_gallery', 'old_masters', 'modern', 'storefront'] as const;
export type ExhibitTheme = (typeof EXHIBIT_THEMES)[number];

export type Room = {
  id: ExhibitTheme;
  name: string;
  /** One line under the name in the picker. */
  line: string;
  wall: string;
  floor: string;
  /** Height of the floor band as a share of the screen. */
  floorShare: number;
  ink: string;
  inkSecondary: string;
  /** Picture frame, or null for unframed hanging. */
  frame: { color: string; width: number; inner?: string } | null;
  /** A soft pool of light on the wall behind each work, or null. */
  light: { color: string; opacity: number } | null;
  /** How much of the wall width a work may take: smaller reads as a more intimate room. */
  workWidth: number;
  /** Label face: the display serif for historic rooms, the UI sans for contemporary ones. */
  labelFace: 'serif' | 'sans';
};

export const ROOMS: Record<ExhibitTheme, Room> = {
  logbook: {
    id: 'logbook',
    name: 'Logbook',
    line: 'Paper and ink, like the rest of Fuit',
    wall: '#F3EEE5',
    floor: '#E6DED1',
    floorShare: 0.12,
    ink: '#241F1B',
    inkSecondary: '#5E554C',
    frame: null,
    light: null,
    workWidth: 0.84,
    labelFace: 'serif',
  },
  dark_gallery: {
    id: 'dark_gallery',
    name: 'Dark gallery',
    line: 'Near-black walls, one light on each work',
    wall: '#151312',
    floor: '#0D0C0B',
    floorShare: 0.14,
    ink: '#ECE5D7',
    inkSecondary: '#A39A8B',
    frame: { color: '#050505', width: 3 },
    light: { color: '#F6EBD9', opacity: 0.08 },
    workWidth: 0.78,
    labelFace: 'serif',
  },
  old_masters: {
    id: 'old_masters',
    name: 'Old masters',
    line: 'Deep green walls, gilt frames, warm light, as in a Renaissance or Baroque gallery',
    wall: '#2F3B33',
    floor: '#4B3828',
    floorShare: 0.13,
    ink: '#EDE5D2',
    inkSecondary: '#B9AE96',
    frame: { color: '#A8853F', width: 7, inner: '#6E5524' },
    light: { color: '#F3D9A4', opacity: 0.07 },
    workWidth: 0.76,
    labelFace: 'serif',
  },
  modern: {
    id: 'modern',
    name: 'Modern show',
    line: 'White walls, grey floor, unframed, plenty of space',
    wall: '#F8F8F6',
    floor: '#D8D7D3',
    floorShare: 0.1,
    ink: '#1C1C1B',
    inkSecondary: '#6B6A66',
    frame: null,
    light: null,
    workWidth: 0.7,
    labelFace: 'sans',
  },
  storefront: {
    id: 'storefront',
    name: 'Small NYC gallery',
    line: 'A one-room space downtown: painted walls, wood floor, thin black frames',
    wall: '#EFEDE8',
    floor: '#76634F',
    floorShare: 0.16,
    ink: '#222120',
    inkSecondary: '#6A655E',
    frame: { color: '#151515', width: 2 },
    light: null,
    workWidth: 0.62,
    labelFace: 'sans',
  },
};

export function roomFor(theme: string | null | undefined): Room {
  return ROOMS[(EXHIBIT_THEMES as readonly string[]).includes(theme ?? '') ? (theme as ExhibitTheme) : 'logbook'];
}
