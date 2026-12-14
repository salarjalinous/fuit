import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { useSession } from '@/lib/auth/session';
import type { ExhibitTheme } from '@/lib/exhibits/themes';
import { getSupabase } from '@/lib/supabase';
import type { Sensitivity } from '@/lib/works/types';

/**
 * Theatrum (PRD 6.6): exhibits built only from the user's own verified
 * captures. Private by default; "link" makes an unlisted share token that the
 * database creates. Shared views show catalog data only (see shared_exhibit).
 */
export const EXHIBIT_TITLE_MAX = 80;
export const EXHIBIT_INTRO_MAX = 500;
export const EXHIBIT_NOTE_MAX = 280;

export type Visibility = 'private' | 'link';

export type ExhibitSummary = {
  id: string;
  title: string;
  visibility: Visibility;
  count: number;
  coverUrl: string | null;
};

export type ExhibitItem = {
  captureId: string;
  position: number;
  note: string | null;
  work: {
    id: string;
    title: string;
    artist: string | null;
    dateText: string | null;
    imageUrl: string | null;
    imageLicense?: string | null;
    sensitivity: Sensitivity;
    venueName: string;
  };
};

export type Exhibit = {
  id: string;
  title: string;
  intro: string | null;
  visibility: Visibility;
  shareToken: string | null;
  theme: ExhibitTheme;
  items: ExhibitItem[];
};

type WorkRow = {
  id: string;
  title: string;
  artist_display: string | null;
  date_display: string | null;
  image_url: string | null;
  image_license?: string | null;
  sensitivity: Sensitivity;
} | null;

type ItemRow = {
  capture_id: string;
  position: number;
  note: string | null;
  captures: { works: WorkRow; venues: { name: string } | null } | null;
};

type ExhibitRow = {
  id: string;
  title: string;
  intro: string | null;
  visibility: Visibility;
  share_token: string | null;
  theme?: ExhibitTheme | null;
  exhibit_items: ItemRow[] | null;
};

const ITEM_SELECT =
  'capture_id, position, note, captures(works(id, title, artist_display, date_display, image_url, image_license, sensitivity), venues(name))';

/** Items in display order. Items whose work is no longer public are dropped. */
export function rowsToItems(rows: readonly ItemRow[]): ExhibitItem[] {
  return rows
    .filter((r) => r.captures?.works)
    .map((r) => {
      const w = r.captures!.works!;
      return {
        captureId: r.capture_id,
        position: r.position,
        note: r.note,
        work: {
          id: w.id,
          title: w.title,
          artist: w.artist_display,
          dateText: w.date_display,
          imageUrl: w.image_url,
          imageLicense: w.image_license ?? null,
          sensitivity: w.sensitivity,
          venueName: r.captures!.venues?.name ?? 'Venue not recorded',
        },
      };
    })
    .sort((a, b) => a.position - b.position);
}

export function rowToExhibit(row: ExhibitRow): Exhibit {
  return {
    id: row.id,
    title: row.title,
    intro: row.intro,
    visibility: row.visibility,
    shareToken: row.share_token,
    theme: row.theme ?? 'logbook',
    items: rowsToItems(row.exhibit_items ?? []),
  };
}

export function rowToSummary(row: ExhibitRow): ExhibitSummary {
  const items = rowsToItems(row.exhibit_items ?? []);
  return {
    id: row.id,
    title: row.title,
    visibility: row.visibility,
    count: items.length,
    coverUrl: items.find((i) => i.work.imageUrl)?.work.imageUrl ?? null,
  };
}

/**
 * New positions after moving the item at `index` one step up (-1) or down (+1).
 * Returns only the rows whose position changed, or [] when the move is a no-op.
 */
export function moveItem(
  items: readonly Pick<ExhibitItem, 'captureId' | 'position'>[],
  index: number,
  dir: -1 | 1,
): { captureId: string; position: number }[] {
  const target = index + dir;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [];
  const order = items.map((i) => i.captureId);
  [order[index], order[target]] = [order[target], order[index]];
  return order
    .map((captureId, position) => ({ captureId, position }))
    .filter((p) => items.find((i) => i.captureId === p.captureId)!.position !== p.position);
}

/** Next free position at the end of an exhibit. */
export function nextPosition(items: readonly Pick<ExhibitItem, 'position'>[]): number {
  return items.reduce((max, i) => Math.max(max, i.position + 1), 0);
}

/** Unlisted link for a shared exhibit. The fuit.app page ships with the web pages task. */
export function exhibitShareUrl(token: string): string {
  return `https://fuit.app/e/${token}`;
}

export function cleanTitle(title: string): string | null {
  const t = title.trim().replace(/\s+/g, ' ');
  return t.length >= 1 && t.length <= EXHIBIT_TITLE_MAX ? t : null;
}

// Data access --------------------------------------------------------------

function db() {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Exhibits need an account.');
  return supabase;
}

/** The signed-in user's exhibits, most recently changed first. Refreshes on focus. */
export function useMyExhibits(): ExhibitSummary[] | undefined {
  const session = useSession();
  const [exhibits, setExhibits] = useState<ExhibitSummary[] | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      const supabase = getSupabase();
      if (!session || !supabase) return;
      let alive = true;
      (async () => {
        const { data, error } = await supabase
          .from('exhibits')
          .select(`id, title, intro, visibility, share_token, theme, exhibit_items(${ITEM_SELECT})`)
          .order('updated_at', { ascending: false })
          .limit(100);
        if (alive && !error) setExhibits(((data ?? []) as unknown as ExhibitRow[]).map(rowToSummary));
      })();
      return () => {
        alive = false;
      };
    }, [session]),
  );
  return session ? exhibits : undefined;
}

export async function loadExhibit(id: string): Promise<Exhibit | null> {
  const { data, error } = await db()
    .from('exhibits')
    .select(`id, title, intro, visibility, share_token, theme, exhibit_items(${ITEM_SELECT})`)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? rowToExhibit(data as unknown as ExhibitRow) : null;
}

/** Creates an exhibit, then hangs the picked captures in the order they were picked. */
export async function createExhibit(
  title: string,
  opts: { intro?: string; theme?: ExhibitTheme; captureIds?: readonly string[] } = {},
): Promise<string> {
  const clean = cleanTitle(title);
  if (!clean) throw new Error('Give the exhibit a title of up to 80 characters.');
  const intro = opts.intro?.trim() ? opts.intro.trim().slice(0, EXHIBIT_INTRO_MAX) : null;
  const { data, error } = await db()
    .from('exhibits')
    .insert({ title: clean, intro, theme: opts.theme ?? 'logbook' })
    .select('id')
    .single();
  if (error) throw error;
  const id = (data as { id: string }).id;
  if (opts.captureIds?.length) await addItems(id, opts.captureIds, 0);
  return id;
}

export async function updateExhibit(
  id: string,
  patch: Partial<{ title: string; intro: string | null; visibility: Visibility; theme: ExhibitTheme }>,
): Promise<void> {
  const next: Record<string, unknown> = { ...patch };
  if (patch.title !== undefined) {
    const clean = cleanTitle(patch.title);
    if (!clean) throw new Error('Give the exhibit a title of up to 80 characters.');
    next.title = clean;
  }
  if (patch.intro !== undefined)
    next.intro = patch.intro?.trim() ? patch.intro.trim().slice(0, EXHIBIT_INTRO_MAX) : null;
  const { error } = await db().from('exhibits').update(next).eq('id', id);
  if (error) throw error;
}

export async function deleteExhibit(id: string): Promise<void> {
  const { error } = await db().from('exhibits').delete().eq('id', id);
  if (error) throw error;
}

export async function addItems(exhibitId: string, captureIds: readonly string[], start: number): Promise<void> {
  if (!captureIds.length) return;
  const rows = captureIds.map((capture_id, i) => ({ exhibit_id: exhibitId, capture_id, position: start + i }));
  const { error } = await db().from('exhibit_items').insert(rows);
  if (error) throw error;
}

export async function removeItem(exhibitId: string, captureId: string): Promise<void> {
  const { error } = await db().from('exhibit_items').delete().eq('exhibit_id', exhibitId).eq('capture_id', captureId);
  if (error) throw error;
}

export async function setPositions(
  exhibitId: string,
  moves: readonly { captureId: string; position: number }[],
): Promise<void> {
  for (const m of moves) {
    const { error } = await db()
      .from('exhibit_items')
      .update({ position: m.position })
      .eq('exhibit_id', exhibitId)
      .eq('capture_id', m.captureId);
    if (error) throw error;
  }
}

export async function setNote(exhibitId: string, captureId: string, note: string): Promise<void> {
  const clean = note.trim().slice(0, EXHIBIT_NOTE_MAX) || null;
  const { error } = await db()
    .from('exhibit_items')
    .update({ note: clean })
    .eq('exhibit_id', exhibitId)
    .eq('capture_id', captureId);
  if (error) throw error;
}
