import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { MET_CLOISTERS, MET_FIFTH_AVENUE, MET_IMAGE_LICENSE, mapMetObject, type MetObject } from '../src/met/map.ts';

const objects = JSON.parse(
  readFileSync(new URL('./fixtures/met-objects.json', import.meta.url), 'utf8'),
) as MetObject[];
const byId = (id: number) => mapMetObject(objects.find((o) => o.objectID === id)!);

test('maps an on-view public-domain painting with a licensed image', () => {
  const r = byId(1001);
  assert.ok(r.ok);
  const w = r.work;
  assert.equal(w.sourceId, '1001');
  assert.equal(w.objectKind, 'painting');
  assert.equal(w.venue, MET_FIFTH_AVENUE);
  assert.equal(w.latitude, MET_FIFTH_AVENUE.latitude);
  assert.equal(w.displayStatus, 'on_view');
  assert.equal(w.copyrightStatus, 'public_domain');
  assert.equal(w.sensitivity, 'none');
  assert.equal(w.imageUrl, 'https://images.metmuseum.org/example/web-large.jpg');
  assert.equal(w.imageLicense, MET_IMAGE_LICENSE);
});

test('places Cloisters works at the Cloisters and flags reliquaries for review', () => {
  const r = byId(1002);
  assert.ok(r.ok);
  assert.equal(r.work.venue, MET_CLOISTERS);
  assert.equal(r.work.sensitivity, 'needs_review');
  assert.equal(r.work.imageUrl, null);
  assert.equal(r.work.imageLicense, null);
});

test('flags human remains', () => {
  const r = byId(1003);
  assert.ok(r.ok);
  assert.equal(r.work.sensitivity, 'human_remains');
});

test('skips non-public-domain and off-view records', () => {
  assert.deepEqual(byId(1004), { ok: false, reason: 'not public domain' });
  assert.deepEqual(byId(1005), { ok: false, reason: 'no gallery number (not on view)' });
});
