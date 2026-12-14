import { assert, assertEquals } from '@std/assert';

import { geoScore, imageScore, motionScore, scoreCapture, type ScoreInput, speedKmh, THRESHOLDS } from './score.ts';

const base = (over: Partial<ScoreInput> = {}): ScoreInput => ({
  candidates: [
    { workId: 'a', distanceM: 20, radiusM: 150, similarity: 0.93 },
    { workId: 'b', distanceM: 20, radiusM: 150, similarity: 0.71 },
  ],
  accuracyM: 15,
  mocked: false,
  session: 'ok',
  attest: 'valid',
  uploadDelayS: 3,
  motion: { samples: 40, accelStd: 0.03, gyroRms: 0.05 },
  imageSeen: false,
  capturesLastHour: 0,
  capturesLast10Min: 0,
  accountAgeH: 500,
  speedKmhSinceLast: null,
  venueProhibited: false,
  globalBest: null,
  shutterInSession: true,
  trustedTester: false,
  fixAgeS: 1,
  ...over,
});

Deno.test('a clean capture in front of the work is verified', () => {
  const r = scoreCapture(base());
  assertEquals(r.status, 'verified');
  assertEquals(r.workId, 'a');
  assertEquals(r.score, 1);
  assert(r.reasons.includes('image_strong') && r.reasons.includes('inside_geofence'));
});

for (
  const [name, over, reason] of [
    ['mock location', { mocked: true }, 'mock_location'],
    ['missing session', { session: 'missing' }, 'session_missing'],
    ['reused session', { session: 'used' }, 'session_used'],
    ['expired session', { session: 'expired' }, 'session_expired'],
    ['replayed image', { imageSeen: true }, 'replayed_image'],
    ['invalid attest', { attest: 'invalid' }, 'attest_invalid'],
    ['rate limit', { capturesLastHour: 60 }, 'rate_limited'],
    ['impossible travel', { speedKmhSinceLast: 301 }, 'impossible_travel'],
    ['no-photo venue', { venueProhibited: true }, 'venue_no_photo'],
  ] as const
) {
  Deno.test(`hard fail: ${name}`, () => {
    const r = scoreCapture(base(over as Partial<ScoreInput>));
    assertEquals(r.status, 'rejected');
    assertEquals(r.score, 0);
    assertEquals(r.reasons, [reason]);
  });
}

Deno.test('travel at exactly the limit is allowed', () => {
  assertEquals(scoreCapture(base({ speedKmhSinceLast: 300 })).status, 'verified');
});

Deno.test('threshold boundaries', () => {
  // Far outside the geofence: 0.5 + 0 + 0.1 + 0.1 + 0.05 = 0.75, pending.
  const p = scoreCapture(base({ candidates: [{ workId: 'a', distanceM: 900, radiusM: 150, similarity: 0.95 }] }));
  assertEquals(p.status, 'pending');
  assert(p.score >= THRESHOLDS.pending && p.score < THRESHOLDS.verified);
  // Weak image, far away, nothing else: rejected.
  const r = scoreCapture(base({
    attest: 'unavailable',
    motion: null,
    session: 'offline',
    candidates: [{ workId: 'a', distanceM: 900, radiusM: 150, similarity: 0.72 }],
  }));
  assertEquals(r.status, 'rejected');
  assert(r.score < THRESHOLDS.pending);
});

Deno.test('without a valid attestation a capture is pending at best, unless an allowlisted tester', () => {
  const u = scoreCapture(base({ attest: 'unavailable' }));
  assertEquals(u.status, 'pending');
  assert(u.reasons.includes('unattested'));
  assertEquals(scoreCapture(base({ attest: 'unavailable', trustedTester: true })).status, 'verified');
});

Deno.test('a photo that is the catalog image itself is pending', () => {
  const r = scoreCapture(base({ candidates: [{ workId: 'a', distanceM: 0, radiusM: 150, similarity: 0.99 }] }));
  assertEquals(r.status, 'pending');
  assert(r.reasons.includes('near_reference'));
});

Deno.test('indoor mode is pending at best', () => {
  const r = scoreCapture(base({ accuracyM: 300 }));
  assertEquals(r.status, 'pending');
});

Deno.test('shutter outside the session is a hard fail', () => {
  assertEquals(scoreCapture(base({ shutterInSession: false })).reasons, ['shutter_out_of_session']);
});

Deno.test('offline captures are pending at best', () => {
  const r = scoreCapture(
    base({ session: 'offline', candidates: [{ workId: 'a', distanceM: 0, radiusM: 150, similarity: 0.99 }] }),
  );
  assertEquals(r.status, 'pending');
  assert(r.reasons.includes('offline_queue'));
});

Deno.test('indoor mode moves geofence weight to the image', () => {
  const far = [{ workId: 'a', distanceM: 600, radiusM: 150, similarity: 0.95 }];
  const outdoor = scoreCapture(base({ candidates: far, accuracyM: 50 }));
  const indoor = scoreCapture(base({ candidates: far, accuracyM: 200 }));
  assert(indoor.score > outdoor.score, `${indoor.score} <= ${outdoor.score}`);
  assert(indoor.reasons.includes('indoor_mode'));
});

Deno.test('unrecognized and not here', () => {
  const none = scoreCapture(base({ candidates: [] }));
  assertEquals(none.reasons, ['unrecognized']);
  const elsewhere = scoreCapture(
    base({ candidates: [], globalBest: { workId: 'z', similarity: 0.95, inGeofence: false } }),
  );
  assertEquals(elsewhere.reasons, ['not_here']);
  assertEquals(elsewhere.workId, 'z');
  assertEquals(elsewhere.status, 'rejected');
  const weakElsewhere = scoreCapture(
    base({ candidates: [], globalBest: { workId: 'z', similarity: 0.8, inGeofence: false } }),
  );
  assertEquals(weakElsewhere.reasons, ['unrecognized']);
});

Deno.test('ambiguous between two works is flagged', () => {
  const r = scoreCapture(base({
    candidates: [
      { workId: 'a', distanceM: 0, radiusM: 150, similarity: 0.9 },
      { workId: 'b', distanceM: 0, radiusM: 150, similarity: 0.89 },
    ],
  }));
  assert(r.reasons.includes('ambiguous'));
  assert(r.score < 1);
});

Deno.test('component scores', () => {
  assertEquals(imageScore(0.9, null), 1);
  assertEquals(imageScore(0.7, 0.7), 0);
  assertEquals(geoScore(100, 150, 10), 1);
  assertEquals(geoScore(170, 150, 10), 0);
  assertEquals(geoScore(160, 150, 10), 0.5);
  assertEquals(motionScore(null), 0);
  assertEquals(motionScore({ samples: 40, accelStd: 0, gyroRms: 0 }), 0.15);
  assertEquals(motionScore({ samples: 40, accelStd: 0.02, gyroRms: 0.02 }), 0.3);
  assertEquals(speedKmh(1000, 3600), 1);
});

Deno.test('new accounts and bursts lower behavior', () => {
  const r = scoreCapture(base({ accountAgeH: 2, capturesLast10Min: 25 }));
  assertEquals(r.parts.behavior, 0);
  assert(r.reasons.includes('new_account') && r.reasons.includes('burst'));
});

Deno.test('a stale or timeless GPS fix caps a capture at pending', () => {
  for (const fixAgeS of [null, 121, 600, -11]) {
    const r = scoreCapture(base({ fixAgeS }));
    assertEquals(r.status, 'pending', `fixAgeS=${fixAgeS}`);
    assert(r.reasons.includes('stale_fix'));
  }
  for (const fixAgeS of [0, 30, 120, -10]) {
    const r = scoreCapture(base({ fixAgeS }));
    assertEquals(r.status, 'verified', `fixAgeS=${fixAgeS}`);
    assert(!r.reasons.includes('stale_fix'));
  }
});
