import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { briefErrors, briefRow, metIdsFirst, type BriefEntry } from '../src/briefs.ts';

const file = JSON.parse(readFileSync(new URL('../briefs/nyc.json', import.meta.url), 'utf8')) as { briefs: BriefEntry[] };

const ok: BriefEntry = {
  publishOn: '2027-01-14', kind: 'fact', body: 'A fact.', attribution: 'The Met',
  sourceCitation: 'Catalogue entry', sourceUrl: 'https://www.metmuseum.org/x', work: { sourceName: 'met', sourceId: '1' },
  status: 'draft',
};

test('the NYC briefs file is valid', () => {
  assert.deepEqual(briefErrors(file.briefs), []);
});

test('every NYC brief cites a source and starts unapproved until the curator checks it', () => {
  for (const b of file.briefs) {
    assert.ok(b.sourceCitation.trim());
    assert.ok(['draft', 'approved'].includes(b.status));
  }
  assert.ok(file.briefs.length >= 12);
});

test('rejects banned misattributions, duplicates and missing citations', () => {
  assert.match(briefErrors([{ ...ok, body: '“Good artists copy; great artists steal.”' }]).join(), /banned/);
  assert.match(briefErrors([ok, ok]).join(), /two briefs on one day/);
  assert.match(briefErrors([{ ...ok, sourceCitation: ' ' }]).join(), /citation/);
  assert.match(briefErrors([{ ...ok, body: 'x'.repeat(401) }]).join(), /400/);
});

test('maps to a daily_briefs row', () => {
  assert.deepEqual(briefRow(ok, 'uuid', 'nyc'), {
    city: 'nyc', publish_on: '2027-01-14', kind: 'fact', body: 'A fact.', attribution: 'The Met',
    source_citation: 'Catalogue entry', source_url: 'https://www.metmuseum.org/x', work_id: 'uuid', status: 'draft',
  });
});

test('brief works are fetched first, without duplicates', () => {
  const b = (id: string): BriefEntry => ({ ...ok, work: { sourceName: 'met', sourceId: id } });
  assert.deepEqual(metIdsFirst([1, 2, 3, 4], [b('3'), b('9')]), [3, 9, 1, 2, 4]);
});
