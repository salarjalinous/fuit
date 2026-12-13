import assert from 'node:assert/strict';
import { test } from 'node:test';

import { flagSensitivity } from '../src/flags.ts';

test('unflagged text is none', () => {
  assert.deepEqual(flagSensitivity(['Portrait of a Woman', 'Oil on canvas']), { sensitivity: 'none', reason: null });
});

test('strongest match wins', () => {
  assert.equal(flagSensitivity(['Funerary mask', 'Mummy of a priest']).sensitivity, 'human_remains');
  assert.equal(flagSensitivity(['Power figure (nkisi)']).sensitivity, 'sacred');
  assert.equal(flagSensitivity(['Ceremonial vessel']).sensitivity, 'needs_review');
});

test('ignores null and empty fields', () => {
  assert.equal(flagSensitivity([null, undefined, '']).sensitivity, 'none');
});

test('matches whole words only', () => {
  // "skullcap" (a hat) is not a skull.
  assert.equal(flagSensitivity(['Embroidered skullcap']).sensitivity, 'none');
});
