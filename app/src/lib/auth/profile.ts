import { useCallback, useEffect, useState } from 'react';

import { getSupabase } from '@/lib/supabase';

import { useSession } from './session';
import { normalizeUsername } from './username';

export type Profile = { id: string; username: string | null; memberSince: string };

/** The signed-in user's own profile. `undefined` while loading, null when signed out. */
export function useProfile(): { profile: Profile | null | undefined; reload(): void } {
  const session = useSession();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (session === undefined) return;
    let alive = true;
    const load = async (): Promise<Profile | null> => {
      if (!session) return null;
      const { data } = await getSupabase()!
        .from('profiles')
        .select('id, username, created_at')
        .eq('id', session.user.id)
        .maybeSingle();
      return data ? { id: data.id, username: data.username, memberSince: data.created_at } : null;
    };
    load().then((p) => alive && setProfile(p));
    return () => {
      alive = false;
    };
  }, [session, tick]);
  return { profile, reload: useCallback(() => setTick((t) => t + 1), []) };
}

export async function usernameAvailable(name: string): Promise<boolean> {
  const { data, error } = await getSupabase()!.rpc('username_available', { p_username: normalizeUsername(name) });
  if (error) throw new Error(error.message);
  return data === true;
}

export async function saveUsername(userId: string, name: string): Promise<'ok' | 'taken'> {
  const { error } = await getSupabase()!
    .from('profiles')
    .update({ username: normalizeUsername(name) })
    .eq('id', userId);
  if (!error) return 'ok';
  if (error.code === '23505' || error.code === '23514') return 'taken';
  throw new Error(error.message);
}

/** Deletes the account, captures, photos, and notes, then signs out. */
export async function deleteAccount(): Promise<void> {
  const supabase = getSupabase()!;
  const { error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw new Error(error.message);
  await supabase.auth.signOut();
}
