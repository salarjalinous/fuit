/**
 * Fetches on-view, public-domain Met works and writes:
 *   out/met.ndjson       one SeedWork per line
 *   out/met-review.csv   records flagged for human review (art-side rule 5)
 *
 * Usage: node src/met/fetch.ts [--limit 2000] [--concurrency 1] [--delay-ms 300]
 * Runs in GitHub Actions (the dev container's network blocks the Met API).
 * The Met documents 80 requests per second, but its edge returns 403 to bursts
 * from CI runners well below that, so we go one request at a time with a pause,
 * back off on 403/429, and stop after a run of consecutive failures.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';

import { metIdsFirst, type BriefEntry } from '../briefs.ts';
import { csvCell } from '../csv.ts';
import { mapMetObject, type MetObject } from './map.ts';
import { isRetryable, retryDelayMs, searchPageUrls, SEARCH_PAGE_SIZE } from './search.ts';
import type { SeedWork } from '../types.ts';

const API = 'https://collectionapi.metmuseum.org/public/collection/v1';

const { values } = parseArgs({
  options: {
    limit: { type: 'string', default: '2000' },
    concurrency: { type: 'string', default: '1' },
    'delay-ms': { type: 'string', default: '300' },
    out: { type: 'string', default: 'out' },
  },
});
const limit = Number(values.limit);
const concurrency = Number(values.concurrency);
const delayMs = Number(values['delay-ms']);
const MAX_CONSECUTIVE_FAILURES = 25;

async function getJson<T>(url: string, attempt = 1): Promise<T> {
  const res = await fetch(url, { headers: { 'user-agent': 'fuit-seed/0.1 (+https://fuit.app)' } });
  if (res.ok) return (await res.json()) as T;
  if (attempt < 5 && isRetryable(res.status)) {
    await new Promise((r) => setTimeout(r, retryDelayMs(res.status, attempt)));
    return getJson<T>(url, attempt + 1);
  }
  throw new Error(`${res.status} ${url}`);
}

async function main() {
  // v1 search returns 410 since Oct 1, 2026; v1.1 is paginated (500 per page, 10,000 max).
  type Page = { total: number; objectIDs: number[] | null };
  const first = await getJson<Page>(searchPageUrls(1)[0]);
  const ids = [...(first.objectIDs ?? [])];
  for (const url of searchPageUrls(first.total).slice(1)) {
    const page = await getJson<Page>(url);
    ids.push(...(page.objectIDs ?? []));
    if ((page.objectIDs ?? []).length < SEARCH_PAGE_SIZE) break;
  }
  console.log(`search returned ${ids.length} of ${first.total} on-view object ids`);
  // Works paired with daily briefs go first so the capped run always includes them.
  const { briefs } = JSON.parse(await readFile(new URL('../../briefs/nyc.json', import.meta.url), 'utf8')) as {
    briefs: BriefEntry[];
  };
  ids.splice(0, ids.length, ...metIdsFirst(ids, briefs));

  const works: SeedWork[] = [];
  const skipped = new Map<string, number>();
  let next = 0;
  let consecutiveFailures = 0;

  async function worker() {
    while (works.length < limit && next < ids.length && consecutiveFailures < MAX_CONSECUTIVE_FAILURES) {
      const id = ids[next++];
      try {
        const obj = await getJson<MetObject>(`${API}/objects/${id}`);
        const r = mapMetObject(obj);
        consecutiveFailures = 0;
        if (r.ok) works.push(r.work);
        else skipped.set(r.reason, (skipped.get(r.reason) ?? 0) + 1);
      } catch (e) {
        consecutiveFailures++;
        skipped.set('fetch error', (skipped.get('fetch error') ?? 0) + 1);
        console.warn(String(e));
      }
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
    console.warn(`stopped after ${MAX_CONSECUTIVE_FAILURES} consecutive fetch failures; writing what we have`);
  }

  await mkdir(values.out!, { recursive: true });
  await writeFile(`${values.out}/met.ndjson`, works.map((w) => JSON.stringify(w)).join('\n') + '\n');
  const flagged = works.filter((w) => w.sensitivity !== 'none');
  await writeFile(
    `${values.out}/met-review.csv`,
    ['source_id,title,sensitivity,reason,url']
      .concat(flagged.map((w) => [w.sourceId, w.title, w.sensitivity, w.sensitivityReason, w.sourceUrl].map(csvCell).join(',')))
      .join('\n') + '\n',
  );
  console.log(`kept ${works.length}, flagged for review ${flagged.length}`);
  console.log('skipped:', Object.fromEntries(skipped));
  if (works.length === 0) process.exitCode = 1;
}

await main();
