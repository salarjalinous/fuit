import { assert, assertEquals } from '@std/assert';

import { fixtureJpeg } from '../_shared/jpeg_test.ts';
import { type Deps, handleVerify, type Signals } from './handler.ts';

const NOW = new Date('2027-01-14T15:00:00Z');
const USER = 'u1';

interface World {
  calls: Array<[string, Record<string, unknown>]>;
  uploads: Array<[string, Uint8Array]>;
  sims: Record<string, number>;
  embedOk: boolean;
  session: string;
  imageSeen: boolean;
}

function fakeDeps(over: Partial<World> = {}): { deps: Deps; world: World } {
  const world: World = {
    calls: [],
    uploads: [],
    sims: { a: 0.93, b: 0.7 },
    embedOk: true,
    session: 'ok',
    imageSeen: false,
    ...over,
  };
  const deps: Deps = {
    now: () => NOW,
    userFromRequest: (req) => Promise.resolve(req.headers.get('authorization') ? { id: USER } : null),
    rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
      world.calls.push([fn, args]);
      const out: Record<string, unknown> = {
        session_nonce: 'n'.repeat(64),
        consume_capture_session: world.session,
        capture_behavior: [{
          captures_last_hour: 0,
          captures_last_10_min: 0,
          last_captured_at: null,
          last_lat: null,
          last_lng: null,
          account_created_at: '2026-12-01T00:00:00Z',
          image_seen: world.imageSeen,
        }],
        capture_candidates: [
          {
            work_id: 'a',
            venue_id: 'met',
            venue_name: 'The Met Fifth Avenue',
            photo_policy: 'allowed',
            sensitivity: 'none',
            distance_m: 30,
            radius_m: 300,
          },
          {
            work_id: 'b',
            venue_id: 'met',
            venue_name: 'The Met Fifth Avenue',
            photo_policy: 'allowed',
            sensitivity: 'none',
            distance_m: 30,
            radius_m: 300,
          },
        ],
        match_embeddings: Object.entries(world.sims).map(([work_id, similarity]) => ({ work_id, similarity })),
        match_global: [],
        record_capture: [{ capture_id: 'c1', captured_on: '2027-01-14', points: 50, repeat: false }],
      };
      return Promise.resolve(out[fn] as T);
    },
    embed: () => Promise.resolve(world.embedOk ? { model: 'm', embedding: [1, 0] } : null),
    uploadPhoto: (path, jpeg) => {
      world.uploads.push([path, jpeg]);
      return Promise.resolve();
    },
    verifyAttest: () => Promise.resolve('unavailable'),
    workSummary: (id) =>
      Promise.resolve({
        id,
        title: 'Wheat Field with Cypresses',
        artist_display: 'Vincent van Gogh',
        date_display: '1889',
        venue_id: 'met',
        venue_name: 'The Met Fifth Avenue',
        sensitivity: 'none',
      }),
  };
  return { deps, world };
}

function request(signals: Partial<Signals> = {}, opts: { auth?: boolean; photo?: Uint8Array } = {}): Request {
  const form = new FormData();
  form.set('photo', new File([(opts.photo ?? fixtureJpeg()) as BlobPart], 'c.jpg', { type: 'image/jpeg' }));
  form.set(
    'signals',
    JSON.stringify({
      session_id: 's1',
      shutter_at: new Date(NOW.getTime() - 4000).toISOString(),
      fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 12, mocked: false },
      motion: { samples: 40, accel_std: 0.03, gyro_rms: 0.04 },
      flash_fired: false,
      ...signals,
    }),
  );
  const headers = opts.auth === false ? undefined : { authorization: 'Bearer t' };
  return new Request('http://x/verify-capture', { method: 'POST', body: form, headers });
}

const recordArgs = (w: World) => w.calls.find(([fn]) => fn === 'record_capture')![1];

Deno.test('requires auth', async () => {
  const { deps } = fakeDeps();
  assertEquals((await handleVerify(request({}, { auth: false }), deps)).status, 401);
});

Deno.test('rejects a non-jpeg photo', async () => {
  const { deps } = fakeDeps();
  const res = await handleVerify(request({}, { photo: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2]) }), deps);
  assertEquals(res.status, 400);
});

Deno.test('verified capture: stores a stripped photo and returns the stamp parts', async () => {
  const { deps, world } = fakeDeps();
  const res = await handleVerify(request(), deps);
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.status, 'verified');
  assertEquals(body.work.title, 'Wheat Field with Cypresses');
  assertEquals(body.place.name, 'The Met Fifth Avenue');
  assertEquals(body.captured_on, '2027-01-14');
  assertEquals(world.uploads.length, 1);
  assert(world.uploads[0][0].startsWith(`${USER}/`));
  assertEquals(new TextDecoder('latin1').decode(world.uploads[0][1]).includes('Exif'), false);
  const args = recordArgs(world);
  assertEquals(args.p_work_id, 'a');
  assertEquals(args.p_venue_id, 'met');
  // Signals stored with the capture never carry coordinates.
  assertEquals(JSON.stringify(args.p_signals).includes('40.77'), false);
});

Deno.test('rejected capture keeps no photo', async () => {
  const { deps, world } = fakeDeps({ sims: { a: 0.4, b: 0.3 } });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.status, 'rejected');
  assertEquals(body.reasons, ['unrecognized']);
  assertEquals(world.uploads.length, 0);
  assertEquals(recordArgs(world).p_photo_path, null);
});

Deno.test('mock location is rejected without calling the model', async () => {
  const { deps, world } = fakeDeps();
  const body =
    await (await handleVerify(request({ fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 5, mocked: true } }), deps))
      .json();
  assertEquals(body.reasons, ['mock_location']);
  assertEquals(world.calls.some(([fn]) => fn === 'match_embeddings'), false);
});

Deno.test('replayed image is rejected and recorded under a distinct hash', async () => {
  const { deps, world } = fakeDeps({ imageSeen: true });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.reasons, ['replayed_image']);
  assert(String(recordArgs(world).p_image_sha256).includes(':replay:'));
});

Deno.test('embedder down: pending, and an aimed-at work outside the candidates is dropped', async () => {
  const { deps, world } = fakeDeps({ embedOk: false });
  const body = await (await handleVerify(request({ work_id: 'somewhere-else' }), deps)).json();
  assertEquals(body.status, 'pending');
  assertEquals(body.reasons, ['embedder_unavailable']);
  assertEquals(recordArgs(world).p_work_id, null);
  const again = fakeDeps({ embedOk: false });
  await handleVerify(request({ work_id: 'a' }), again.deps);
  assertEquals(recordArgs(again.world).p_work_id, 'a');
});

Deno.test('offline queued capture is pending at best; stale queue is refused', async () => {
  const { deps } = fakeDeps();
  const body = await (await handleVerify(
    request({ session_id: null, shutter_at: new Date(NOW.getTime() - 3600_000).toISOString() }),
    deps,
  )).json();
  assertEquals(body.status, 'pending');
  const stale = await handleVerify(
    request({ session_id: null, shutter_at: new Date(NOW.getTime() - 25 * 3600_000).toISOString() }),
    fakeDeps().deps,
  );
  assertEquals(stale.status, 422);
});

Deno.test('a reused session is a hard fail', async () => {
  const { deps } = fakeDeps({ session: 'used' });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.reasons, ['session_used']);
});
