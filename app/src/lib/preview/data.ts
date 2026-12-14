/**
 * Sample data for the screens that need an account (captures, exhibits,
 * friends). Sign-in and the captures tables are not live yet, so every screen
 * that uses this module says "Sample" on screen. Delete this module once
 * accounts and captures ship; nothing here is ever sent to a server.
 *
 * Usernames are invented. Works are real Met Open Access records from
 * sample-works.ts.
 */
import type { CommunityTotals } from '@/lib/community/totals';
import type { Exhibit, ExhibitItem } from '@/lib/data/exhibits';
import type { ActivityItem } from '@/lib/social/activity';
import type { TasteCapture } from '@/lib/taste/your-eye';
import { SAMPLE_WORKS } from '@/lib/works/sample-works';
import type { PublicWork } from '@/lib/works/types';

export const PREVIEW_USERNAME = 'salar';
export const PREVIEW_MEMBER_SINCE = 'December 2026';

const work = (id: string): PublicWork => {
  const w = SAMPLE_WORKS.find((x) => x.id === id);
  if (!w) throw new Error(`preview: unknown work ${id}`);
  return w;
};

const daysAgo = (now: Date, n: number) => new Date(now.getTime() - n * 86_400_000);

export type PreviewCapture = { work: PublicWork; capturedAt: Date; points: number };

export function previewCaptures(now: Date): PreviewCapture[] {
  return [
    { work: work('met-437980'), capturedAt: daysAgo(now, 1), points: 40 },
    { work: work('met-437853'), capturedAt: daysAgo(now, 6), points: 60 },
    { work: work('met-435809'), capturedAt: daysAgo(now, 9), points: 50 },
    { work: work('met-253370'), capturedAt: daysAgo(now, 15), points: 70 },
    { work: work('sample-angel-of-the-waters'), capturedAt: daysAgo(now, 22), points: 30 },
    { work: work('met-437881'), capturedAt: daysAgo(now, 29), points: 45 },
    { work: work('sample-met-temple-of-dendur'), capturedAt: daysAgo(now, 30), points: 35 },
  ];
}

export const PREVIEW_TASTE: TasteCapture[] = [
  {
    kind: 'painting',
    year: 1889,
    school: 'Dutch',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: 'moved',
  },
  {
    kind: 'painting',
    year: 1835,
    school: 'British',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: 'moved',
  },
  {
    kind: 'painting',
    year: 1565,
    school: 'Netherlandish',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: 'glad',
  },
  {
    kind: 'sculpture',
    year: -585,
    school: 'Greek',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: 'moved',
  },
  {
    kind: 'sculpture',
    year: 1873,
    school: 'American',
    venueName: 'Central Park',
    sensitivity: 'none',
    reaction: 'glad',
  },
  {
    kind: 'painting',
    year: 1662,
    school: 'Dutch',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: 'glad',
  },
  {
    kind: 'painting',
    year: 1874,
    school: 'French',
    venueName: 'The Met Fifth Avenue',
    sensitivity: 'none',
    reaction: null,
  },
];

export type PreviewExhibit = { id: string; title: string; cover: PublicWork; count: number };

const sampleItem = (id: string, position: number, note: string | null): ExhibitItem => {
  const w = work(id);
  return {
    captureId: `sample-${id}`,
    position,
    note,
    work: {
      id: w.id,
      title: w.title,
      artist: w.artist,
      dateText: w.dateText,
      imageUrl: w.imageUrl,
      imageLicense: w.imageLicense,
      sensitivity: w.sensitivity,
      venueName: w.venueName,
    },
  };
};

/** Full sample exhibits, so signed-out visitors can walk through a room. */
export const PREVIEW_EXHIBIT_DETAIL: Exhibit[] = [
  {
    id: 'ex-water',
    title: 'Water and light',
    intro: 'Four ways of painting and sculpting water, from a Venetian afternoon to a fountain in the park.',
    visibility: 'private',
    shareToken: null,
    theme: 'dark_gallery',
    items: [
      sampleItem('met-437853', 0, 'Turner lets the lagoon dissolve into the sky. Stand back from it.'),
      sampleItem('met-437881', 1, 'The light from the window does all the work.'),
      sampleItem('sample-met-washington-delaware', 2, null),
      sampleItem('sample-angel-of-the-waters', 3, 'Go on a weekday morning, before the crowds.'),
    ],
  },
  {
    id: 'ex-trees',
    title: 'Trees',
    intro: 'Two painters, three centuries apart, looking hard at what grows.',
    visibility: 'private',
    shareToken: null,
    theme: 'old_masters',
    items: [
      sampleItem('met-435809', 0, 'Find the pear tree, then the man asleep under it.'),
      sampleItem('met-437980', 1, 'Painted at Saint-Rémy in 1889, during his year at the asylum there.'),
    ],
  },
];

export const PREVIEW_EXHIBITS: PreviewExhibit[] = PREVIEW_EXHIBIT_DETAIL.map((e) => ({
  id: e.id,
  title: e.title,
  cover: work(e.items[0].work.id),
  count: e.items.length,
}));

export const PREVIEW_COMMUNITY: CommunityTotals = { captures: 41, venues: 9 };

export function previewActivity(now: Date): ActivityItem[] {
  const base = {
    viewerFollows: true,
    blocked: false,
    sharedNote: null,
    workId: null,
    workTitle: null,
    workArtist: null,
    workImageUrl: null,
    workSensitivity: null,
    venueName: null,
  };
  const cap = (id: string, username: string, days: number, note: string | null = null): ActivityItem => {
    const w = work(id);
    return {
      ...base,
      id: `a-${username}-${id}`,
      kind: 'capture',
      username,
      happenedAt: daysAgo(now, days),
      venueName: w.venueName,
      workId: w.id,
      workTitle: w.title,
      workArtist: w.artist,
      workImageUrl: w.imageUrl,
      workSensitivity: w.sensitivity,
      sharedNote: note,
    };
  };
  return [
    cap('met-438817', 'mara.k', 1.2, 'Went for the Degas, stayed for the quiet room behind it.'),
    {
      ...base,
      id: 'a-teo-ex',
      kind: 'exhibit',
      username: 'teo',
      happenedAt: daysAgo(now, 2),
      exhibitTitle: 'Gods and athletes',
    },
    cap('met-253370', 'teo', 2.4),
    cap('sample-met-washington-delaware', 'junebug', 3),
    { ...base, id: 'a-mara-streak', kind: 'streak', username: 'mara.k', happenedAt: daysAgo(now, 4), streakWeeks: 10 },
    // Fewer than 24 hours old: the rules hide it until tomorrow.
    cap('met-435809', 'junebug', 0.3),
  ];
}
