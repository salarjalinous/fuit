/**
 * Upserts seed output into Supabase with the service role key.
 * Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node src/load.ts out/met.ndjson [more.ndjson]
 * The service role bypasses RLS: run only in CI or locally, never ship this key.
 */
import { readFile } from 'node:fs/promises';

import { createClient } from '@supabase/supabase-js';

import { venueRow, workRow } from './rows.ts';
import type { SeedVenue, SeedWork } from './types.ts';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
const files = process.argv.slice(2);
if (files.length === 0) throw new Error('pass at least one .ndjson file');

const db = createClient(url, key, { auth: { persistSession: false } });

const works: SeedWork[] = [];
for (const f of files) {
  const text = await readFile(f, 'utf8');
  for (const line of text.split('\n')) if (line.trim()) works.push(JSON.parse(line) as SeedWork);
}

const venues = new Map<string, SeedVenue>();
for (const w of works) if (w.venue) venues.set(`${w.venue.sourceName}/${w.venue.sourceId}`, w.venue);

const venueIds = new Map<string, string>();
if (venues.size) {
  const { data, error } = await db
    .from('venues')
    .upsert([...venues.values()].map(venueRow), { onConflict: 'source_name,source_id' })
    .select('id, source_name, source_id');
  if (error) throw error;
  for (const v of data) venueIds.set(`${v.source_name}/${v.source_id}`, v.id);
}

const BATCH = 500;
for (let i = 0; i < works.length; i += BATCH) {
  const rows = works.slice(i, i + BATCH).map((w) =>
    workRow(w, w.venue ? venueIds.get(`${w.venue.sourceName}/${w.venue.sourceId}`) ?? null : null),
  );
  const { error } = await db.from('works').upsert(rows, { onConflict: 'source_name,source_id' });
  if (error) throw error;
  console.log(`upserted ${Math.min(i + BATCH, works.length)} / ${works.length}`);
}
