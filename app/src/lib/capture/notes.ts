import { getSupabase } from '@/lib/supabase';

import { FEELINGS } from './copy';

export type FieldNote = {
  reaction: 'moved' | 'glad' | 'not_for_me' | null;
  feelings: string[];
  body: string;
};

export const MAX_NOTE_LENGTH = 280;

/** Normalizes a note to what the database accepts: known feelings, at most 3, 280 characters. */
export function cleanNote(note: FieldNote): FieldNote {
  const known = new Set<string>(FEELINGS);
  const feelings = [...new Set(note.feelings.filter((f) => known.has(f)))].slice(0, 3);
  return { reaction: note.reaction, feelings, body: note.body.trim().slice(0, MAX_NOTE_LENGTH) };
}

export function isEmptyNote(note: FieldNote): boolean {
  return !note.reaction && note.feelings.length === 0 && note.body.trim() === '';
}

/** Saves a private field note. Notes never change points. */
export async function saveFieldNote(captureId: string, userId: string, note: FieldNote): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) throw new Error('Not configured');
  const n = cleanNote(note);
  const { error } = await supabase.from('capture_notes').upsert({
    capture_id: captureId,
    user_id: userId,
    reaction: n.reaction,
    feelings: n.feelings,
    body: n.body || null,
  });
  if (error) throw new Error(error.message);
}
