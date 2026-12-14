import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';

import { track } from '@/lib/analytics';
import { getSupabase } from '@/lib/supabase';

import { CaptureError, submitCapture } from './client';
import type { CameraCapture } from './handoff';
import { cleanNote, type FieldNote, isEmptyNote, saveFieldNote } from './notes';
import type { CaptureSignals, CaptureStatus } from './types';

/**
 * Offline capture queue (docs/specs/capture.md, Offline). A capture whose
 * upload fails for lack of a connection waits here: the re-encoded JPEG (no
 * EXIF) plus one JSON record with its signals and an optional field note.
 * Queued captures carry no session, so the server caps them at pending. Each
 * item is deleted after upload or after 24 h, whichever comes first, and with
 * it the only copy of its precise fix kept on the phone.
 *
 * The queue lives in the app's cache folder, which iOS and Android leave out of
 * iCloud, computer, and Android Auto Backup, so no backup ever holds a queued
 * photo or fix past the 24 h. The system may clear that folder when the phone
 * is nearly full; a waiting capture is then lost, which we accept.
 */
export const QUEUE_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const QUEUE_LIMIT = 20;
const DIR_NAME = 'capture-queue';

export type QueuedCapture = {
  v: 1;
  id: string;
  user_id: string;
  captured_at: string;
  queued_at: string;
  signals: CaptureSignals;
  note: FieldNote | null;
  /** Set once the photo is uploaded and only the note is left to save. */
  uploaded: { capture_id: string; sensitive: boolean } | null;
};

export type FlushOutcome = {
  uploaded: number;
  verified: number;
  pending: number;
  rejected: number;
  remaining: number;
  stopped: 'offline' | 'signed_out' | null;
};

// Every read and write of the queue directory runs one at a time, so a listing
// never sees a photo whose record is still being written. Network calls run
// outside the lock.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
}

const listeners = new Set<() => void>();
function notify(): void {
  listeners.forEach((l) => l());
}

/** Called after any change to the queue. Returns an unsubscribe function. */
export function subscribeCaptureQueue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const queueRoot = () => new Directory(Paths.cache, DIR_NAME);

function queueDir(): Directory {
  const dir = queueRoot();
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const photoFile = (id: string) => new File(queueDir(), `${id}.jpg`);
const recordFile = (id: string) => new File(queueDir(), `${id}.json`);

function remove(file: File): void {
  if (file.exists) file.delete();
}

function deleteItem(id: string): void {
  remove(photoFile(id));
  remove(recordFile(id));
}

function isRecord(x: unknown): x is QueuedCapture {
  const r = x as QueuedCapture | null;
  return (
    !!r &&
    r.v === 1 &&
    typeof r.id === 'string' &&
    typeof r.user_id === 'string' &&
    typeof r.captured_at === 'string' &&
    !!r.signals &&
    typeof r.signals === 'object'
  );
}

function expired(r: QueuedCapture, now: number): boolean {
  const at = Date.parse(r.captured_at);
  return !Number.isFinite(at) || now - at > QUEUE_MAX_AGE_MS;
}

/** Reads every record, deleting expired, broken, and orphaned files on the way. Oldest first. */
async function readAll(now: number): Promise<QueuedCapture[]> {
  const dir = queueDir();
  const entries = dir.list().filter((e): e is File => e instanceof File);
  const records: QueuedCapture[] = [];
  const ids = new Set<string>();
  let changed = false;
  for (const f of entries.filter((e) => e.name.endsWith('.json'))) {
    const id = f.name.slice(0, -'.json'.length);
    let r: unknown = null;
    try {
      r = JSON.parse(await f.text());
    } catch {
      r = null;
    }
    const usable = isRecord(r) && r.id === id && !expired(r, now) && (r.uploaded || photoFile(id).exists);
    if (!usable) {
      deleteItem(id);
      changed = true;
      continue;
    }
    records.push(r as QueuedCapture);
    ids.add(id);
  }
  for (const f of entries.filter((e) => e.name.endsWith('.jpg'))) {
    if (!ids.has(f.name.slice(0, -'.jpg'.length))) {
      remove(f);
      changed = true;
    }
  }
  if (changed) notify();
  return records.sort((a, b) => Date.parse(a.captured_at) - Date.parse(b.captured_at));
}

async function writeRecord(r: QueuedCapture): Promise<void> {
  await recordFile(r.id).write(JSON.stringify(r));
}

/**
 * Queues a photo from the in-app camera. Takes only the camera's handoff
 * object, and only a local JPEG, so nothing picked from elsewhere can enter.
 * The session is dropped: a later session must never vouch for an old photo.
 */
export function enqueueCapture(
  capture: CameraCapture,
  userId: string,
  note: FieldNote | null = null,
  now = Date.now(),
): Promise<QueuedCapture> {
  return locked(async () => {
    if (!userId) throw new Error('A queued capture needs the signed-in user.');
    if (!/^file:\/\/.+\.jpe?g$/i.test(capture.uri)) throw new Error('Only photos from the in-app camera can be queued.');
    const items = await readAll(now);
    // Full: let the oldest go first; it is the closest to expiring anyway.
    for (const old of items.slice(0, Math.max(0, items.length - QUEUE_LIMIT + 1))) deleteItem(old.id);
    const id = Crypto.randomUUID();
    const record: QueuedCapture = {
      v: 1,
      id,
      user_id: userId,
      captured_at: capture.signals.shutter_at,
      queued_at: new Date(now).toISOString(),
      signals: { ...capture.signals, session_id: null },
      note: note && !isEmptyNote(note) ? cleanNote(note) : null,
      uploaded: null,
    };
    await new File(capture.uri).copy(photoFile(id));
    try {
      await writeRecord(record);
    } catch (e) {
      deleteItem(id);
      throw e;
    }
    notify();
    track('capture_queued', { queue_size: Math.min(items.length, QUEUE_LIMIT - 1) + 1 });
    return record;
  });
}

/** Attaches or replaces the field note on a queued capture. Saved with it, discarded if it is rejected. */
export function setQueuedNote(id: string, note: FieldNote): Promise<void> {
  return locked(async () => {
    const r = (await readAll(Date.now())).find((x) => x.id === id);
    if (!r) return;
    await writeRecord({ ...r, note: isEmptyNote(note) ? null : cleanNote(note) });
  });
}

/** Queued captures, oldest first; only the given user's when a user id is passed. */
export async function listQueued(userId?: string, now = Date.now()): Promise<QueuedCapture[]> {
  const all = await locked(() => readAll(now));
  return userId === undefined ? all : all.filter((r) => r.user_id === userId);
}

/** The local photo of a queued capture, for showing it before upload. Null once uploaded or gone. */
export function queuedPhotoUri(id: string): string | null {
  try {
    const f = photoFile(id);
    return f.exists ? f.uri : null;
  } catch {
    return null;
  }
}

/** How many captures this user has waiting. Zero if the queue cannot be read. */
export async function countQueued(userId: string): Promise<number> {
  try {
    return (await listQueued(userId)).length;
  } catch {
    return 0;
  }
}

/** Deletes every queued photo and record: on sign-out and when the account is deleted. */
export function clearCaptureQueue(): Promise<void> {
  return locked(async () => {
    const dir = queueRoot();
    if (dir.exists) dir.delete();
    notify();
  });
}

function dropItem(id: string): Promise<void> {
  return locked(async () => {
    deleteItem(id);
    notify();
  });
}

/** The photo is on the server; keep only what the note still needs. */
function markUploaded(r: QueuedCapture, uploaded: NonNullable<QueuedCapture['uploaded']>): Promise<void> {
  return locked(async () => {
    remove(photoFile(r.id));
    await writeRecord({ ...r, uploaded });
  });
}

/** Sensitive works take a context note only: no reaction, no feeling words (field note spec). */
function noteFor(note: FieldNote, sensitive: boolean): FieldNote | null {
  const n = sensitive ? { reaction: null, feelings: [], body: note.body } : note;
  return isEmptyNote(n) ? null : n;
}

export async function sessionUserId(): Promise<string | null> {
  try {
    const { data } = (await getSupabase()?.auth.getSession()) ?? { data: { session: null } };
    return data.session?.user.id ?? null;
  } catch {
    return null;
  }
}

async function runFlush(): Promise<FlushOutcome> {
  const out: FlushOutcome = { uploaded: 0, verified: 0, pending: 0, rejected: 0, remaining: 0, stopped: null };
  const userId = await sessionUserId();
  if (!userId) {
    // Still let expired photos and fixes go, whoever is signed in.
    await listQueued();
    return { ...out, stopped: 'signed_out' };
  }
  const items = await listQueued(userId);
  for (const item of items) {
    // Only the account that took the photo may send it, even if someone signs in mid-flush.
    if ((await sessionUserId()) !== item.user_id) {
      out.stopped = 'signed_out';
      break;
    }
    try {
      let uploaded = item.uploaded;
      if (!uploaded) {
        const result = await submitCapture(photoFile(item.id).uri, { ...item.signals, session_id: null });
        out.uploaded++;
        out[result.status satisfies CaptureStatus]++;
        const note = item.note && result.status !== 'rejected' ? noteFor(item.note, result.sensitive) : null;
        if (!note) {
          // Rejected captures keep no photo and no note.
          await dropItem(item.id);
          continue;
        }
        uploaded = { capture_id: result.capture_id, sensitive: result.sensitive };
        await markUploaded(item, uploaded);
      }
      const note = item.note ? noteFor(item.note, uploaded.sensitive) : null;
      if (note) await saveFieldNote(uploaded.capture_id, item.user_id, note);
      await dropItem(item.id);
    } catch (e) {
      if (e instanceof CaptureError && e.offline) {
        out.stopped = 'offline';
        break;
      }
      // A server or note error: keep the item for the next flush. Expiry bounds the retries.
    }
  }
  out.remaining = (await listQueued(userId)).length;
  if (out.uploaded > 0) {
    track('capture_queue_flushed', {
      uploaded: out.uploaded,
      verified: out.verified,
      pending: out.pending,
      rejected: out.rejected,
      remaining: out.remaining,
    });
  }
  return out;
}

let inflight: Promise<FlushOutcome> | null = null;

/**
 * Sends the signed-in user's queued captures one at a time, oldest first.
 * Stops at the first network error and waits for the next trigger (app start,
 * foreground, sign-in, or a capture that went through). One flush at a time.
 */
export function flushCaptureQueue(): Promise<FlushOutcome> {
  inflight ??= runFlush()
    .catch((): FlushOutcome => ({ uploaded: 0, verified: 0, pending: 0, rejected: 0, remaining: 0, stopped: null }))
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
