import assert from 'node:assert/strict';
import { test } from 'node:test';

import { csvCell } from '../src/csv.ts';
import { ewktPoint, workRow } from '../src/rows.ts';
import type { SeedWork } from '../src/types.ts';

const work: SeedWork = {
  sourceName: 'met', sourceId: '1', sourceUrl: null, title: 'T', artistDisplay: null, dateDisplay: null,
  objectKind: 'painting', venue: null, gallery: '1', latitude: 40.7794, longitude: -73.9632,
  displayStatus: 'on_view', copyrightStatus: 'public_domain', sensitivity: 'none', sensitivityReason: null,
  imageUrl: null, imageLicense: null, sourceRecord: {},
};

test('EWKT is longitude first', () => {
  assert.equal(ewktPoint(40.7794, -73.9632), 'SRID=4326;POINT(-73.9632 40.7794)');
});

test('refuses an image without a license', () => {
  assert.throws(() => workRow({ ...work, imageUrl: 'https://x/y.jpg' }, null), /without a license/);
});

test('refuses missing coordinates', () => {
  assert.throws(() => workRow({ ...work, latitude: NaN }, null), /no coordinates/);
});

test('csv escaping', () => {
  assert.equal(csvCell('a,"b"'), '"a,""b"""');
  assert.equal(csvCell(null), '');
});
