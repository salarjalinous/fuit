import { assert, assertEquals } from '@std/assert';

import { sha256Hex, stripJpegMetadata } from '../_shared/jpeg.ts';
import { fixtureJpeg } from '../_shared/jpeg_test.ts';
import v from '../_shared/testdata/capture-attest-vectors.json' with { type: 'json' };
import { type Deps, fixAgeSeconds, handleVerify, type Signals } from './handler.ts';

const A = '00000000-0000-4000-8000-0000000000aa';
const B = '00000000-0000-4000-8000-0000000000bb';
const NOW = new Date('2027-01-14T15:00:00Z');
const USER = 'u1';

interface World {
  calls: Array<[string, Record<string, unknown>]>;
  uploads: Array<[string, Uint8Array]>;
  sims: Record<string, number>;
  embedOk: boolean;
  session: string;
  imageSeen: boolean;
  trusted?: boolean;
  dbStatus?: string;
}

function fakeDeps(over: Partial<World> = {}): { deps: Deps; world: World } {
  const world: World = {
    calls: [],
    uploads: [],
    sims: { [A]: 0.93, [B]: 0.7 },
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
        consume_capture_session: [{ state: world.session, opened_at: new Date(NOW.getTime() - 60_000).toISOString() }],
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
            work_id: A,
            venue_id: 'met',
            venue_name: 'The Met Fifth Avenue',
            photo_policy: 'allowed',
            sensitivity: 'none',
            distance_m: 30,
            radius_m: 300,
          },
          {
            work_id: B,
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
        record_capture: [{
          capture_id: 'c1',
          captured_on: '2027-01-14',
          points: 20,
          repeat: false,
          status: world.dbStatus ?? 'verified',
          place_scored: 1,
        }],
      };
      return Promise.resolve(out[fn] as T);
    },
    embed: () => Promise.resolve(world.embedOk ? { model: 'm', embedding: [1, 0] } : null),
    uploadPhoto: (path, jpeg) => {
      world.uploads.push([path, jpeg]);
      return Promise.resolve();
    },
    removePhoto: (path) => {
      world.uploads = world.uploads.filter(([p]) => p !== path);
      return Promise.resolve();
    },
    isTrustedTester: () => world.trusted ?? true,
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

function request(
  signals: Partial<Signals> & Record<string, unknown> = {},
  opts: { auth?: boolean; photo?: Uint8Array; appAttest?: string } = {},
): Request {
  const form = new FormData();
  form.set('photo', new File([(opts.photo ?? fixtureJpeg()) as BlobPart], 'c.jpg', { type: 'image/jpeg' }));
  form.set(
    'signals',
    JSON.stringify({
      session_id: '00000000-0000-4000-8000-000000000001',
      shutter_at: new Date(NOW.getTime() - 4000).toISOString(),
      fix: {
        lat: 40.7794,
        lng: -73.9632,
        accuracy_m: 12,
        at: new Date(NOW.getTime() - 6000).toISOString(),
        mocked: false,
      },
      motion: { samples: 40, accel_std: 0.03, gyro_rms: 0.04 },
      flash_fired: false,
      ...signals,
    }),
  );
  if (opts.appAttest !== undefined) form.set('app_attest', opts.appAttest);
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
  assertEquals(args.p_work_id, A);
  assertEquals(args.p_venue_id, 'met');
  // Signals stored with the capture never carry coordinates.
  assertEquals(JSON.stringify(args.p_signals).includes('40.77'), false);
});

Deno.test('rejected capture keeps no photo', async () => {
  const { deps, world } = fakeDeps({ sims: { [A]: 0.4, [B]: 0.3 } });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.status, 'rejected');
  assertEquals(body.reasons, ['unrecognized']);
  assertEquals(world.uploads.length, 0);
  assertEquals(recordArgs(world).p_photo_path, null);
});

Deno.test('an unrecognized capture at a venue keeps its fingerprint, not its photo', async () => {
  const { deps, world } = fakeDeps({ sims: { [A]: 0.4, [B]: 0.3 } });
  await handleVerify(request(), deps);
  const saved = world.calls.filter(([fn]) => fn === 'save_capture_fingerprint');
  assertEquals(saved.length, 1);
  assertEquals(saved[0][1], { p_capture_id: 'c1', p_embedding: '[1,0]', p_model: 'm' });
  assertEquals(world.uploads.length, 0);
});

Deno.test('no fingerprint for a match, a spoofed fix, or a failed save that would fail the capture', async () => {
  const matched = fakeDeps();
  await handleVerify(request(), matched.deps);
  assertEquals(matched.world.calls.some(([fn]) => fn === 'save_capture_fingerprint'), false);

  const spoofed = fakeDeps({ sims: { [A]: 0.4, [B]: 0.3 } });
  await handleVerify(request({ fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 5, mocked: true } }), spoofed.deps);
  assertEquals(spoofed.world.calls.some(([fn]) => fn === 'save_capture_fingerprint'), false);

  const failing = fakeDeps({ sims: { [A]: 0.4, [B]: 0.3 } });
  const rpc = failing.deps.rpc.bind(failing.deps);
  failing.deps.rpc = <T>(fn: string, args: Record<string, unknown>) =>
    fn === 'save_capture_fingerprint' ? Promise.reject(new Error('db down')) : rpc<T>(fn, args);
  const res = await handleVerify(request(), failing.deps);
  assertEquals(res.status, 200);
  assertEquals((await res.json()).reasons, ['unrecognized']);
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
  const body = await (await handleVerify(request({ work_id: '00000000-0000-4000-8000-0000000000ff' }), deps)).json();
  assertEquals(body.status, 'pending');
  assertEquals(body.reasons, ['embedder_unavailable']);
  assertEquals(recordArgs(world).p_work_id, null);
  const again = fakeDeps({ embedOk: false });
  await handleVerify(request({ work_id: A }), again.deps);
  assertEquals(recordArgs(again.world).p_work_id, A);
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

Deno.test('without attest or the tester allowlist a capture is pending', async () => {
  const { deps } = fakeDeps({ trusted: false });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.status, 'pending');
  assert(body.reasons.includes('unattested'));
});

Deno.test('a shutter time before the session opened is a hard fail', async () => {
  const { deps } = fakeDeps();
  const body =
    await (await handleVerify(request({ shutter_at: new Date(NOW.getTime() - 3600_000).toISOString() }), deps)).json();
  assertEquals(body.reasons, ['shutter_out_of_session']);
});

Deno.test('the database cap wins and the photo is removed', async () => {
  const { deps, world } = fakeDeps({ dbStatus: 'rejected' });
  const body = await (await handleVerify(request(), deps)).json();
  assertEquals(body.status, 'rejected');
  assertEquals(body.reasons, ['rate_limited']);
  assertEquals(world.uploads.length, 0);
});

Deno.test('malformed signals are a 400, not a crash', async () => {
  const { deps } = fakeDeps();
  assertEquals((await handleVerify(request({ session_id: 'nope' }), deps)).status, 400);
  assertEquals((await handleVerify(request({ motion: { samples: 'x' } as never }), deps)).status, 400);
});

Deno.test('oversized bodies are refused before parsing', async () => {
  const { deps } = fakeDeps();
  const req = new Request('http://x', {
    method: 'POST',
    headers: { authorization: 'Bearer t', 'content-length': '9000000' },
    body: 'x',
  });
  assertEquals((await handleVerify(req, deps)).status, 413);
});

type AttestInput = Parameters<Deps['verifyAttest']>[0];

Deno.test('app attest: the assertion field is verified over nonce, stripped image hash and raw signals hash', async () => {
  const { deps, world } = fakeDeps({ trusted: false });
  const seen: AttestInput[] = [];
  deps.verifyAttest = (input) => {
    seen.push(input);
    return Promise.resolve('valid');
  };
  const req = request({}, { appAttest: JSON.stringify({ key_id: 'k1', assertion: 'YXNzZXJ0aW9u' }) });
  const form = await req.clone().formData();
  const rawSignals = form.get('signals') as string;
  const res = await handleVerify(req, deps);
  assertEquals(res.status, 200);
  assertEquals(seen.length, 1);
  const imageSha = await sha256Hex(stripJpegMetadata(fixtureJpeg()));
  const signalsSha = await sha256Hex(new TextEncoder().encode(rawSignals));
  assertEquals(seen[0], {
    userId: USER,
    keyId: 'k1',
    assertion: 'YXNzZXJ0aW9u',
    clientData: 'n'.repeat(64) + imageSha + signalsSha,
  });
  assertEquals((await res.json()).status, 'verified');
  assertEquals((recordArgs(world).p_signals as { attest: string }).attest, 'valid');
});

Deno.test('app attest: an invalid assertion is a hard fail', async () => {
  const { deps } = fakeDeps();
  deps.verifyAttest = () => Promise.resolve('invalid');
  const res = await handleVerify(request({}, { appAttest: JSON.stringify({ key_id: 'k1', assertion: 'eA==' }) }), deps);
  const body = await res.json();
  assertEquals(body.status, 'rejected');
  assert(body.reasons.includes('attest_invalid'));
});

Deno.test('app attest: a malformed field is invalid without calling the verifier', async () => {
  const { deps } = fakeDeps();
  let called = false;
  deps.verifyAttest = () => {
    called = true;
    return Promise.resolve('valid');
  };
  const body = await (await handleVerify(request({}, { appAttest: '{"key_id":5}' }), deps)).json();
  assertEquals(called, false);
  assert(body.reasons.includes('attest_invalid'));
});

Deno.test('app attest: ignored inside signals and without a live session', async () => {
  const { deps } = fakeDeps({ trusted: false });
  let calls = 0;
  deps.verifyAttest = () => {
    calls++;
    return Promise.resolve('valid');
  };
  // Inside signals it is ignored (it could not sign a hash of itself).
  const inSignals = await handleVerify(request({ app_attest: { key_id: 'k1', assertion: 'eA==' } }), deps);
  assertEquals((await inSignals.json()).status, 'pending');
  // Offline queue: no session, no nonce, so nothing to verify.
  const offline = request({ session_id: null }, { appAttest: JSON.stringify({ key_id: 'k1', assertion: 'eA==' }) });
  assertEquals((await (await handleVerify(offline, deps)).json()).status, 'pending');
  assertEquals(calls, 0);
});

Deno.test('app attest: clientData matches the vectors the app is tested against', async () => {
  const bytes = new Uint8Array(v.jpegHex.match(/../g)!.map((h) => parseInt(h, 16)));
  const { deps } = fakeDeps();
  const rpc = deps.rpc.bind(deps);
  deps.rpc = <T>(fn: string, args: Record<string, unknown>) =>
    fn === 'session_nonce' ? Promise.resolve(v.nonce as unknown as T) : rpc<T>(fn, args);
  let clientData = '';
  deps.verifyAttest = (input) => {
    clientData = input.clientData;
    return Promise.resolve('valid');
  };
  const form = new FormData();
  form.set('photo', new File([bytes], 'c.jpg', { type: 'image/jpeg' }));
  form.set('signals', v.rawSignals);
  form.set('app_attest', JSON.stringify({ key_id: 'k1', assertion: 'eA==' }));
  const req = new Request('http://x', { method: 'POST', body: form, headers: { authorization: 'Bearer t' } });
  assertEquals((await handleVerify(req, deps)).status, 200);
  assertEquals(clientData, v.clientData);
});

Deno.test('a fix taken long before the shutter is pending at best', async () => {
  const { deps, world } = fakeDeps();
  const at = new Date(NOW.getTime() - 30 * 60_000).toISOString();
  const res = await handleVerify(
    request({ fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 12, at, mocked: false } }),
    deps,
  );
  assertEquals(res.status, 200);
  const body = await res.json();
  assertEquals(body.status, 'pending');
  assert(body.reasons.includes('stale_fix'));
  assertEquals(recordArgs(world).p_status, 'pending');
});

Deno.test('fixAgeSeconds reads the fix time against the shutter', () => {
  const shutter = new Date('2026-12-14T12:00:00Z');
  assertEquals(fixAgeSeconds('2026-12-14T11:59:30Z', shutter), 30);
  assertEquals(fixAgeSeconds(undefined, shutter), null);
  assertEquals(fixAgeSeconds('not a time', shutter), null);
});
