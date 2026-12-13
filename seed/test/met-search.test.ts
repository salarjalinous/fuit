import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isRetryable, retryDelayMs, SEARCH_API, searchPageUrls } from '../src/met/search.ts';

test('first page uses v1.1 with on-view and image filters', () => {
  const [url] = searchPageUrls(1);
  const u = new URL(url);
  assert.equal(`${u.origin}${u.pathname}`, SEARCH_API);
  assert.equal(u.searchParams.get('isOnView'), 'true');
  assert.equal(u.searchParams.get('hasImages'), 'true');
  assert.equal(u.searchParams.get('offset'), '0');
  assert.equal(u.searchParams.get('limit'), '500');
  assert.equal(u.searchParams.get('q'), null);
});

test('pages cover the total in 500s', () => {
  const urls = searchPageUrls(1200);
  assert.deepEqual(
    urls.map((x) => new URL(x).searchParams.get('offset')),
    ['0', '500', '1000'],
  );
});

test('never asks past the 10,000-result window', () => {
  const urls = searchPageUrls(45_000);
  assert.equal(urls.length, 20);
  const last = new URL(urls.at(-1)!).searchParams;
  assert.ok(Number(last.get('offset')) + Number(last.get('limit')) <= 10_000);
});

test('403 and 429 back off longer than server errors', () => {
  assert.ok(isRetryable(403) && isRetryable(429) && isRetryable(503));
  assert.ok(!isRetryable(404));
  assert.equal(retryDelayMs(403, 1), 5000);
  assert.equal(retryDelayMs(429, 4), 40000);
  assert.equal(retryDelayMs(500, 1), 1000);
});
