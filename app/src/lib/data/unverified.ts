import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { useSession } from '@/lib/auth/session';
import { listQueued, queuedPhotoUri, subscribeCaptureQueue, type QueuedCapture } from '@/lib/capture/queue';
import { getSupabase } from '@/lib/supabase';

/**
 * Captures that are not verified, as the owner's logbook lists them. They earn
 * no points, stay out of the streak and Your eye, and only the owner sees them.
 *
 * - waiting: still on the phone, sent when there is a connection
 * - checking: on the server as pending (a person or a retry confirms it)
 * - unrecognized: rejected only because no catalog work matched; we may not know the work yet
 *
 * Captures rejected for anything else (simulated location, a reused photo, a
 * no-photo venue, the work being elsewhere, the hourly cap) are never listed:
 * the logbook does not keep a trophy of a failed check.
 */
export type UnverifiedKind = 'waiting' | 'checking' | 'unrecognized';

export type UnverifiedCapture = {
  id: string;
  kind: UnverifiedKind;
  takenAt: Date;
  title: string;
  detail: string;
  imageUri: string | null;
};

export type UnverifiedRow = {
  id: string;
  status: 'pending' | 'rejected' | 'verified';
  reasons: string[] | null;
  captured_at: string;
  photo_path: string | null;
  works: { title: string; image_url: string | null } | null;
  venues: { name: string } | null;
};

/** Unrecognized captures drop off the list after this long; the row itself stays in the database. */
export const UNRECOGNIZED_DAYS = 30;
export const UNVERIFIED_LIMIT = 30;

const shortDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function isListedUnverified(row: Pick<UnverifiedRow, 'status' | 'reasons'>): boolean {
  if (row.status === 'pending') return true;
  return row.status === 'rejected' && (row.reasons ?? []).length === 1 && row.reasons![0] === 'unrecognized';
}

/**
 * Merges the phone's queue with the server's pending and unrecognized rows,
 * newest first. `photoUrls` maps a stored photo path to a short-lived URL.
 */
export function toUnverified(
  rows: readonly UnverifiedRow[],
  queued: readonly QueuedCapture[],
  now: Date,
  photoUrls: ReadonlyMap<string, string> = new Map(),
  localPhoto: (id: string) => string | null = () => null,
): UnverifiedCapture[] {
  const cutoff = now.getTime() - UNRECOGNIZED_DAYS * 86_400_000;
  const fromQueue: UnverifiedCapture[] = queued
    .filter((q) => !q.uploaded)
    .map((q) => {
      const takenAt = new Date(q.captured_at);
      return {
        id: `queued-${q.id}`,
        kind: 'waiting',
        takenAt,
        title: 'Waiting to upload',
        detail: `Sends when you are online · ${shortDate(takenAt)}`,
        imageUri: localPhoto(q.id),
      };
    });
  const fromServer: UnverifiedCapture[] = rows
    .filter(isListedUnverified)
    .map((r): UnverifiedCapture => {
      const takenAt = new Date(r.captured_at);
      const venue = r.venues?.name ?? 'Venue not recorded';
      if (r.status === 'pending') {
        return {
          id: r.id,
          kind: 'checking',
          takenAt,
          title: r.works?.title ?? 'Checking this capture',
          detail: `Not verified yet · ${venue} · ${shortDate(takenAt)}`,
          imageUri: (r.photo_path && photoUrls.get(r.photo_path)) || r.works?.image_url || null,
        };
      }
      return {
        id: r.id,
        kind: 'unrecognized',
        takenAt,
        title: 'Not recognized',
        detail: `Not verified · ${venue} · ${shortDate(takenAt)}`,
        imageUri: null,
      };
    })
    .filter((c) => c.kind !== 'unrecognized' || c.takenAt.getTime() >= cutoff);
  return [...fromQueue, ...fromServer]
    .sort((a, b) => b.takenAt.getTime() - a.takenAt.getTime())
    .slice(0, UNVERIFIED_LIMIT);
}

/**
 * The signed-in user's unverified captures. Empty when signed out or while
 * loading. Re-reads on focus and whenever the queue changes (an upload moves a
 * capture from waiting to checking, verified, or unrecognized).
 */
export function useUnverifiedCaptures(now: Date): UnverifiedCapture[] {
  const session = useSession();
  const userId = session ? session.user.id : null;
  const [list, setList] = useState<UnverifiedCapture[]>([]);
  const [tick, setTick] = useState(0);
  useFocusEffect(useCallback(() => setTick((t) => t + 1), []));
  useEffect(() => subscribeCaptureQueue(() => setTick((t) => t + 1)), []);
  useEffect(() => {
    const supabase = getSupabase();
    if (!userId || !supabase) return;
    let alive = true;
    (async () => {
      const [res, queued] = await Promise.all([
        supabase
          .from('captures')
          .select('id, status, reasons, captured_at, photo_path, works(title, image_url), venues(name)')
          .in('status', ['pending', 'rejected'])
          .order('captured_at', { ascending: false })
          .limit(100),
        listQueued(userId).catch(() => [] as QueuedCapture[]),
      ]);
      if (!alive) return;
      const rows = res.error ? [] : ((res.data ?? []) as unknown as UnverifiedRow[]);
      const paths = rows.filter((r) => r.status === 'pending' && r.photo_path).map((r) => r.photo_path!);
      const urls = new Map<string, string>();
      if (paths.length) {
        // The owner's own photos, from the private bucket; the links expire in an hour.
        const signed = await supabase.storage.from('captures').createSignedUrls(paths, 3600);
        for (const s of signed.data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
      }
      if (alive) setList(toUnverified(rows, queued, now, urls, queuedPhotoUri));
    })().catch(() => {});
    return () => {
      alive = false;
    };
  }, [userId, tick, now]);
  return userId ? list : [];
}
