import type { QueuedCapture } from '@/lib/capture/queue';
import { isListedUnverified, toUnverified, type UnverifiedRow } from '@/lib/data/unverified';

jest.mock('@/lib/capture/queue', () => ({}));
jest.mock('@/lib/supabase', () => ({ getSupabase: () => null }));
jest.mock('@/lib/auth/session', () => ({ useSession: () => null }));

const now = new Date('2026-12-14T20:00:00Z');

const row = (id: string, over: Partial<UnverifiedRow> = {}): UnverifiedRow => ({
  id,
  status: 'rejected',
  reasons: ['unrecognized'],
  captured_at: '2026-12-14T15:00:00Z',
  photo_path: null,
  works: null,
  venues: { name: 'The Met Fifth Avenue' },
  ...over,
});

const queued = (id: string, over: Partial<QueuedCapture> = {}): QueuedCapture =>
  ({
    v: 1,
    id,
    user_id: 'u1',
    captured_at: '2026-12-14T19:00:00Z',
    queued_at: '2026-12-14T19:00:01Z',
    signals: {},
    note: null,
    uploaded: null,
    ...over,
  }) as QueuedCapture;

describe('unverified captures', () => {
  it('lists pending and unrecognized captures, never other rejections', () => {
    expect(isListedUnverified({ status: 'pending', reasons: ['attest_unavailable'] })).toBe(true);
    expect(isListedUnverified({ status: 'rejected', reasons: ['unrecognized'] })).toBe(true);
    for (const reason of ['mock_location', 'replayed_image', 'venue_no_photo', 'not_here', 'rate_limited']) {
      expect(isListedUnverified({ status: 'rejected', reasons: [reason] })).toBe(false);
    }
    expect(isListedUnverified({ status: 'rejected', reasons: ['unrecognized', 'mock_location'] })).toBe(false);
    expect(isListedUnverified({ status: 'verified', reasons: [] })).toBe(false);
  });

  it('labels each kind and sorts newest first, with the queue first when newest', () => {
    const list = toUnverified(
      [
        row('r1'),
        row('p1', {
          status: 'pending',
          reasons: ['embedder_unavailable'],
          captured_at: '2026-12-14T16:00:00Z',
          photo_path: 'u1/a.jpg',
          works: { title: 'The Harvesters', image_url: 'https://images.metmuseum.org/h.jpg' },
        }),
      ],
      [queued('q1')],
      now,
      new Map([['u1/a.jpg', 'https://signed/a']]),
      (id) => `file:///cache/${id}.jpg`,
    );
    expect(list.map((c) => [c.kind, c.title])).toEqual([
      ['waiting', 'Waiting to upload'],
      ['checking', 'The Harvesters'],
      ['unrecognized', 'Not recognized'],
    ]);
    expect(list[0].imageUri).toBe('file:///cache/q1.jpg');
    // The user's own photo, not the catalog image, when the server kept it.
    expect(list[1].imageUri).toBe('https://signed/a');
    expect(list[1].detail).toBe('Not verified yet · The Met Fifth Avenue · Dec 14');
    expect(list[2].detail).toBe('Not verified · The Met Fifth Avenue · Dec 14');
    expect(list[2].imageUri).toBeNull();
  });

  it('skips queued captures that already uploaded (the server row stands for them)', () => {
    const list = toUnverified([], [queued('q1', { uploaded: { capture_id: 'c1', sensitive: false } })], now);
    expect(list).toEqual([]);
  });

  it('drops unrecognized captures after 30 days but keeps pending ones', () => {
    const old = '2026-11-01T15:00:00Z';
    const list = toUnverified(
      [row('r-old', { captured_at: old }), row('p-old', { status: 'pending', reasons: [], captured_at: old })],
      [],
      now,
    );
    expect(list.map((c) => c.id)).toEqual(['p-old']);
  });

  it('never invents a venue or a title for a pending capture without a work', () => {
    const [c] = toUnverified([row('p', { status: 'pending', reasons: [], venues: null })], [], now);
    expect(c.title).toBe('Checking this capture');
    expect(c.detail).toMatch(/^Not verified yet · Venue not recorded · /);
  });
});
