import { useMemo } from 'react';

import { toTaste, useMyCaptures } from '@/lib/data/my-captures';
import { PREVIEW_TASTE, previewCaptures } from '@/lib/preview/data';
import type { TasteCapture } from '@/lib/taste/your-eye';

/** A capture as the logbook screens show it, from sample data or the user's own rows. */
export type LogCapture = {
  id: string;
  capturedAt: Date;
  points: number;
  work: {
    id: string;
    title: string;
    imageUrl: string | null;
    venueName: string;
  };
};

/**
 * What Home and Profile render. `sample` when signed out (screens label it),
 * `mine` once the user's own captures load (may be empty), `loading` between.
 */
export type Logbook =
  | { mode: 'sample' | 'mine'; captures: LogCapture[]; taste: TasteCapture[] }
  | { mode: 'loading'; captures: []; taste: [] };

export function venueCounts(captures: readonly LogCapture[]): { venueName: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of captures) counts.set(c.work.venueName, (counts.get(c.work.venueName) ?? 0) + 1);
  return [...counts]
    .map(([venueName, count]) => ({ venueName, count }))
    .sort((a, b) => b.count - a.count || a.venueName.localeCompare(b.venueName));
}

export function totalPoints(captures: readonly LogCapture[]): number {
  return captures.reduce((n, c) => n + c.points, 0);
}

export function useLogbook(now: Date): Logbook {
  const { captures, signedIn } = useMyCaptures();
  return useMemo((): Logbook => {
    if (signedIn === false) {
      const sample = previewCaptures(now).map((c) => ({
        id: c.work.id,
        capturedAt: c.capturedAt,
        points: c.points,
        work: {
          id: c.work.id,
          title: c.work.title,
          imageUrl: c.work.imageUrl,
          venueName: c.work.venueName,
        },
      }));
      return { mode: 'sample', captures: sample, taste: PREVIEW_TASTE };
    }
    if (!captures) return { mode: 'loading', captures: [], taste: [] };
    return {
      mode: 'mine',
      captures: captures.map((c) => ({
        id: c.id,
        capturedAt: c.capturedOn,
        points: c.points,
        work: {
          id: c.work.id,
          title: c.work.title,
          imageUrl: c.work.imageUrl,
          venueName: c.work.venueName,
        },
      })),
      taste: toTaste(captures),
    };
  }, [captures, signedIn, now]);
}
