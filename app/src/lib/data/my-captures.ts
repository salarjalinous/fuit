import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useSession } from '@/lib/auth/session';
import { yearFromDate } from '@/lib/data/year';
import { getSupabase } from '@/lib/supabase';
import type { TasteCapture } from '@/lib/taste/your-eye';
import type { ObjectKind, PublicWork, Sensitivity } from '@/lib/works/types';

/** One of the signed-in user's verified captures, with the catalog work. */
export type MyCapture = {
  id: string;
  capturedOn: Date;
  points: number;
  reaction: TasteCapture['reaction'];
  work: Pick<
    PublicWork,
    'id' | 'title' | 'artist' | 'dateText' | 'kind' | 'imageUrl' | 'imageLicense' | 'sensitivity' | 'venueName'
  >;
};

type Row = {
  id: string;
  captured_on: string;
  works: {
    id: string;
    title: string;
    artist_display: string | null;
    date_display: string | null;
    object_kind: ObjectKind;
    image_url: string | null;
    image_license: string | null;
    sensitivity: Sensitivity;
  } | null;
  venues: { name: string } | null;
  capture_notes: { reaction: TasteCapture['reaction'] } | { reaction: TasteCapture['reaction'] }[] | null;
};

/** Local date from a YYYY-MM-DD string (the venue's calendar day). */
const day = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function rowsToCaptures(rows: readonly Row[], points: ReadonlyMap<string, number>): MyCapture[] {
  return rows
    .filter((r) => r.works)
    .map((r) => {
      const w = r.works!;
      const note = Array.isArray(r.capture_notes) ? r.capture_notes[0] : r.capture_notes;
      return {
        id: r.id,
        capturedOn: day(r.captured_on),
        points: points.get(r.id) ?? 0,
        reaction: note?.reaction ?? null,
        work: {
          id: w.id,
          title: w.title,
          artist: w.artist_display,
          dateText: w.date_display,
          kind: w.object_kind,
          imageUrl: w.image_url,
          imageLicense: w.image_license,
          sensitivity: w.sensitivity,
          venueName: r.venues?.name ?? 'Venue not recorded',
        },
      };
    });
}

export function toTaste(captures: readonly MyCapture[]): TasteCapture[] {
  return captures.map((c) => ({
    kind: c.work.kind,
    year: yearFromDate(c.work.dateText),
    school: null,
    venueName: c.work.venueName,
    sensitivity: c.work.sensitivity,
    reaction: c.reaction,
  }));
}

/**
 * The signed-in user's verified captures, newest first. `undefined` while
 * loading or signed out (`signedIn` says which). Reads only the user's own rows
 * (RLS); the catalog join only returns works that are still public.
 */
export function useMyCaptures(): {
  captures: MyCapture[] | undefined;
  signedIn: boolean | undefined;
} {
  const session = useSession();
  const [captures, setCaptures] = useState<MyCapture[] | undefined>(undefined);
  // Re-read when a tab regains focus, so a new capture shows up on return.
  const [tick, setTick] = useState(0);
  useFocusEffect(useCallback(() => setTick((t) => t + 1), []));
  useEffect(() => {
    const supabase = getSupabase();
    if (!session || !supabase) return;
    let alive = true;
    (async () => {
      const [caps, ledger] = await Promise.all([
        supabase
          .from('captures')
          .select(
            'id, captured_on, works(id, title, artist_display, date_display, object_kind, image_url, image_license, sensitivity), venues(name), capture_notes(reaction)',
          )
          .eq('status', 'verified')
          .order('captured_at', { ascending: false })
          .limit(500),
        supabase.from('points_ledger').select('capture_id, points').limit(5000),
      ]);
      if (!alive || caps.error) return;
      const points = new Map<string, number>();
      for (const p of (ledger.data ?? []) as {
        capture_id: string | null;
        points: number;
      }[]) {
        if (p.capture_id) points.set(p.capture_id, (points.get(p.capture_id) ?? 0) + p.points);
      }
      setCaptures(rowsToCaptures((caps.data ?? []) as unknown as Row[], points));
    })();
    return () => {
      alive = false;
    };
  }, [session, tick]);
  return {
    captures: session ? captures : undefined,
    signedIn: session === undefined ? undefined : !!session,
  };
}
