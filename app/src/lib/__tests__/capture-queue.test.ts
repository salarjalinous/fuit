import { isLocationKey } from '@/lib/analytics/scrub';
import { CaptureError, submitCapture } from '@/lib/capture/client';
import type { CameraCapture } from '@/lib/capture/handoff';
import { saveFieldNote, type FieldNote } from '@/lib/capture/notes';
import {
  clearCaptureQueue,
  countQueued,
  enqueueCapture,
  flushCaptureQueue,
  listQueued,
  QUEUE_LIMIT,
  QUEUE_MAX_AGE_MS,
  setQueuedNote,
} from '@/lib/capture/queue';
import type { VerifyResponse } from '@/lib/capture/types';

// In-memory stand-in for the expo-file-system File / Directory API (SDK 58).
jest.mock('expo-file-system', () => {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const join = (parts: unknown[]) => parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split('/').pop()!;
    }
    get exists() {
      return files.has(this.uri);
    }
    async text() {
      if (!files.has(this.uri)) throw new Error('missing');
      return files.get(this.uri)!;
    }
    async write(content: string) {
      files.set(this.uri, content);
    }
    delete() {
      if (!files.delete(this.uri)) throw new Error('missing');
    }
    async copy(dest: File) {
      if (!files.has(this.uri)) throw new Error('missing');
      files.set(dest.uri, files.get(this.uri)!);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(parts);
    }
    get exists() {
      return dirs.has(this.uri);
    }
    create() {
      dirs.add(this.uri);
    }
    delete() {
      dirs.delete(this.uri);
      for (const k of [...files.keys()]) if (k.startsWith(`${this.uri}/`)) files.delete(k);
    }
    list() {
      return [...files.keys()]
        .filter((k) => k.startsWith(`${this.uri}/`) && !k.slice(this.uri.length + 1).includes('/'))
        .map((k) => new File(k));
    }
  }
  return { File, Directory, Paths: { cache: new Directory('file:///cache') }, __files: files, __dirs: dirs };
});

let mockUuid = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockUuid}` }));

const mockAuth: { userId: string | null } = { userId: 'u1' };
jest.mock('@/lib/supabase', () => ({
  getSupabase: () => ({
    auth: { getSession: async () => ({ data: { session: mockAuth.userId ? { user: { id: mockAuth.userId } } : null } }) },
  }),
}));
jest.mock('@/lib/capture/client', () => ({ ...jest.requireActual('@/lib/capture/client'), submitCapture: jest.fn() }));
jest.mock('@/lib/capture/notes', () => ({ ...jest.requireActual('@/lib/capture/notes'), saveFieldNote: jest.fn() }));
jest.mock('@/lib/analytics', () => ({ track: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('expo-file-system') as { __files: Map<string, string>; __dirs: Set<string> };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { track } = require('@/lib/analytics') as { track: jest.Mock };
const submit = submitCapture as jest.Mock;
const saveNote = saveFieldNote as jest.Mock;

// The cache folder: left out of iCloud, computer, and Android Auto Backup.
const DIR = 'file:///cache/capture-queue';
const NOW = Date.parse('2027-01-14T15:00:00Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3600_000).toISOString();

let shot = 0;
function photo(capturedAt = hoursAgo(1), sessionId: string | null = 'live-session'): CameraCapture {
  const uri = `file:///cache/ImageManipulator/${++shot}.jpg`;
  fs.__files.set(uri, `jpeg-${shot}`);
  return {
    uri,
    signals: {
      session_id: sessionId,
      work_id: null,
      shutter_at: capturedAt,
      fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 12, at: capturedAt, mocked: false },
      motion: null,
      flash_fired: false,
    },
  };
}

const note: FieldNote = { reaction: 'moved', feelings: ['calm'], body: 'The light at four' };

function result(status: VerifyResponse['status'], extra: Partial<VerifyResponse> = {}): VerifyResponse {
  return {
    capture_id: `cap-${submit.mock.calls.length}`,
    status,
    score: 0.6,
    reasons: [],
    work: null,
    place: null,
    captured_on: '2027-01-14',
    points: 0,
    repeat: false,
    sensitive: false,
    ...extra,
  };
}

const queueFiles = () => [...fs.__files.keys()].filter((k) => k.startsWith(DIR)).sort();

beforeEach(() => {
  fs.__files.clear();
  fs.__dirs.clear();
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  mockAuth.userId = 'u1';
});
afterEach(() => jest.useRealTimers());

describe('enqueue and list', () => {
  it('copies the photo into the queue with a record, and never keeps the session', async () => {
    const p = photo();
    const r = await enqueueCapture(p, 'u1', note, NOW);
    expect(r.signals.session_id).toBeNull();
    expect(r.signals.fix.lat).toBe(40.7794);
    expect(r.captured_at).toBe(p.signals.shutter_at);
    expect(r.note).toEqual(note);
    expect(fs.__files.get(`${DIR}/${r.id}.jpg`)).toBe(fs.__files.get(p.uri));
    expect(JSON.parse(fs.__files.get(`${DIR}/${r.id}.json`)!).signals.session_id).toBeNull();
    expect(await listQueued('u1', NOW)).toHaveLength(1);
  });

  it('lists only the given user, oldest first', async () => {
    await enqueueCapture(photo(hoursAgo(1)), 'u1', null, NOW);
    await enqueueCapture(photo(hoursAgo(3)), 'u1', null, NOW);
    await enqueueCapture(photo(hoursAgo(2)), 'u2', null, NOW);
    const mine = await listQueued('u1', NOW);
    expect(mine.map((r) => r.captured_at)).toEqual([hoursAgo(3), hoursAgo(1)]);
    expect(await countQueued('u2')).toBe(1);
  });

  it('accepts only local JPEGs, the camera output', async () => {
    const p = photo();
    await expect(enqueueCapture({ ...p, uri: 'content://media/external/images/1' }, 'u1')).rejects.toThrow(/in-app camera/);
    await expect(enqueueCapture({ ...p, uri: 'ph://asset-1' }, 'u1')).rejects.toThrow(/in-app camera/);
    await expect(enqueueCapture({ ...p, uri: 'https://example.com/a.jpg' }, 'u1')).rejects.toThrow(/in-app camera/);
    await expect(enqueueCapture(p, '')).rejects.toThrow(/signed-in user/);
    expect(queueFiles()).toEqual([]);
  });

  it('drops items older than 24 hours, photo and record', async () => {
    await enqueueCapture(photo(hoursAgo(25)), 'u1', null, NOW - 2 * 3600_000);
    const fresh = await enqueueCapture(photo(hoursAgo(23)), 'u1', null, NOW);
    expect(QUEUE_MAX_AGE_MS).toBe(24 * 3600_000);
    const left = await listQueued('u1', NOW);
    expect(left.map((r) => r.id)).toEqual([fresh.id]);
    expect(queueFiles()).toEqual([`${DIR}/${fresh.id}.jpg`, `${DIR}/${fresh.id}.json`]);
  });

  it('caps the queue, letting the oldest go', async () => {
    const ids: string[] = [];
    for (let i = 0; i < QUEUE_LIMIT + 1; i++) {
      ids.push((await enqueueCapture(photo(hoursAgo(QUEUE_LIMIT + 1 - i)), 'u1', null, NOW)).id);
    }
    const left = await listQueued(undefined, NOW);
    expect(left).toHaveLength(QUEUE_LIMIT);
    expect(left.map((r) => r.id)).not.toContain(ids[0]);
    expect(left[left.length - 1].id).toBe(ids[QUEUE_LIMIT]);
  });

  it('cleans up orphaned and broken files', async () => {
    const r = await enqueueCapture(photo(), 'u1', null, NOW);
    fs.__files.set(`${DIR}/stray.jpg`, 'x');
    fs.__files.set(`${DIR}/broken.json`, '{not json');
    fs.__files.delete(`${DIR}/${r.id}.jpg`);
    expect(await listQueued(undefined, NOW)).toEqual([]);
    expect(queueFiles()).toEqual([]);
  });

  it('attaches a note later and clears everything on request', async () => {
    const r = await enqueueCapture(photo(), 'u1', null, NOW);
    await setQueuedNote(r.id, note);
    expect((await listQueued('u1', NOW))[0].note).toEqual(note);
    await clearCaptureQueue();
    expect(queueFiles()).toEqual([]);
  });
});

describe('flush', () => {
  it('uploads oldest first with no session and deletes each item on success', async () => {
    await enqueueCapture(photo(hoursAgo(1)), 'u1', null, NOW);
    const old = await enqueueCapture(photo(hoursAgo(5)), 'u1', null, NOW);
    submit.mockResolvedValueOnce(result('pending')).mockResolvedValueOnce(result('verified'));
    const out = await flushCaptureQueue();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(submit.mock.calls[0][0]).toBe(`${DIR}/${old.id}.jpg`);
    expect(submit.mock.calls.every(([, s]) => s.session_id === null)).toBe(true);
    expect(out).toMatchObject({ uploaded: 2, pending: 1, verified: 1, remaining: 0, stopped: null });
    expect(queueFiles()).toEqual([]);
  });

  it('stops at the first network error and keeps everything for later', async () => {
    await enqueueCapture(photo(hoursAgo(2)), 'u1', null, NOW);
    await enqueueCapture(photo(hoursAgo(1)), 'u1', null, NOW);
    submit.mockRejectedValue(new CaptureError('No connection.', true));
    const out = await flushCaptureQueue();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(out).toMatchObject({ uploaded: 0, remaining: 2, stopped: 'offline' });
    expect(queueFiles()).toHaveLength(4);
    expect(track).not.toHaveBeenCalledWith('capture_queue_flushed', expect.anything());
  });

  it('keeps an item after a server error and moves on to the next', async () => {
    const first = await enqueueCapture(photo(hoursAgo(2)), 'u1', null, NOW);
    await enqueueCapture(photo(hoursAgo(1)), 'u1', null, NOW);
    submit.mockRejectedValueOnce(new CaptureError('Verification failed (503).')).mockResolvedValueOnce(result('pending'));
    const out = await flushCaptureQueue();
    expect(out).toMatchObject({ uploaded: 1, remaining: 1 });
    expect((await listQueued('u1')).map((r) => r.id)).toEqual([first.id]);
  });

  it('saves the queued note for a verified or pending capture', async () => {
    await enqueueCapture(photo(), 'u1', note, NOW);
    submit.mockResolvedValueOnce({ ...result('pending'), capture_id: 'cap-9' });
    await flushCaptureQueue();
    expect(saveNote).toHaveBeenCalledWith('cap-9', 'u1', note);
    expect(queueFiles()).toEqual([]);
  });

  it('discards the note when the capture is rejected', async () => {
    await enqueueCapture(photo(), 'u1', note, NOW);
    submit.mockResolvedValueOnce(result('rejected', { reasons: ['unrecognized'] }));
    const out = await flushCaptureQueue();
    expect(saveNote).not.toHaveBeenCalled();
    expect(out.rejected).toBe(1);
    expect(queueFiles()).toEqual([]);
  });

  it('keeps only the text of a note on a sensitive work', async () => {
    await enqueueCapture(photo(), 'u1', note, NOW);
    submit.mockResolvedValueOnce({ ...result('verified', { sensitive: true }), capture_id: 'cap-s' });
    await flushCaptureQueue();
    expect(saveNote).toHaveBeenCalledWith('cap-s', 'u1', { reaction: null, feelings: [], body: note.body });
  });

  it('retries a failed note without uploading the photo again', async () => {
    const r = await enqueueCapture(photo(), 'u1', note, NOW);
    submit.mockResolvedValueOnce({ ...result('verified'), capture_id: 'cap-n' });
    saveNote.mockRejectedValueOnce(new Error('Network request failed'));
    await flushCaptureQueue();
    expect(queueFiles()).toEqual([`${DIR}/${r.id}.json`]);
    await flushCaptureQueue();
    expect(submit).toHaveBeenCalledTimes(1);
    expect(saveNote).toHaveBeenLastCalledWith('cap-n', 'u1', note);
    expect(queueFiles()).toEqual([]);
  });

  it("sends only the signed-in user's captures, and nothing when signed out", async () => {
    await enqueueCapture(photo(), 'u2', null, NOW);
    submit.mockResolvedValue(result('pending'));
    await flushCaptureQueue();
    expect(submit).not.toHaveBeenCalled();
    mockAuth.userId = null;
    expect((await flushCaptureQueue()).stopped).toBe('signed_out');
    mockAuth.userId = 'u2';
    await flushCaptureQueue();
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('deletes expired items on a flush even when signed out', async () => {
    await enqueueCapture(photo(hoursAgo(23)), 'u1', null, NOW);
    mockAuth.userId = null;
    jest.setSystemTime(NOW + 2 * 3600_000);
    await flushCaptureQueue();
    expect(queueFiles()).toEqual([]);
    expect(submit).not.toHaveBeenCalled();
  });

  it('runs one flush at a time', async () => {
    await enqueueCapture(photo(), 'u1', null, NOW);
    submit.mockResolvedValue(result('pending'));
    const [a, b] = [flushCaptureQueue(), flushCaptureQueue()];
    expect(a).toBe(b);
    await a;
    expect(submit).toHaveBeenCalledTimes(1);
  });
});

describe('analytics', () => {
  it('sends counts only, never location', async () => {
    await enqueueCapture(photo(), 'u1', null, NOW);
    submit.mockResolvedValueOnce(result('verified'));
    await flushCaptureQueue();
    expect(track).toHaveBeenCalledWith('capture_queued', { queue_size: 1 });
    expect(track).toHaveBeenCalledWith('capture_queue_flushed', {
      uploaded: 1,
      verified: 1,
      pending: 0,
      rejected: 0,
      remaining: 0,
    });
    for (const [, props] of track.mock.calls) {
      expect(Object.keys(props).some(isLocationKey)).toBe(false);
    }
  });
});
