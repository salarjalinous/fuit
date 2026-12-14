/**
 * Validates briefs/<city>.json and upserts it into daily_briefs, one row per day.
 * Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node src/load-briefs.ts briefs/nyc.json [nyc]
 * Works are looked up by source id, so load the catalog first.
 */
import { readFile } from 'node:fs/promises';

import { createClient } from '@supabase/supabase-js';

import { briefErrors, briefRow, type BriefEntry } from './briefs.ts';

const [file, city = 'nyc'] = process.argv.slice(2);
if (!file) throw new Error('pass the briefs JSON file');
const { briefs } = JSON.parse(await readFile(file, 'utf8')) as { briefs: BriefEntry[] };
const errors = briefErrors(briefs);
if (errors.length) throw new Error(`briefs file has problems:\n${errors.join('\n')}`);

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
const db = createClient(url, key, { auth: { persistSession: false } });

const rows = [];
for (const b of briefs) {
  const { data, error } = await db
    .from('works')
    .select('id')
    .eq('source_name', b.work.sourceName)
    .eq('source_id', b.work.sourceId)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    // The catalog fetch is capped, so a paired work can be missing. Skip that day; the app falls back.
    console.warn(`skipped ${b.publishOn}: work ${b.work.sourceName}/${b.work.sourceId} is not in the catalog`);
    continue;
  }
  rows.push(briefRow(b, data.id as string, city));
}
if (!rows.length) throw new Error('no brief matched a catalog work; load the catalog first');
const { error } = await db.from('daily_briefs').upsert(rows, { onConflict: 'city,publish_on' });
if (error) throw error;
console.log(`upserted ${rows.length} briefs (${rows.filter((r) => r.status === 'approved').length} approved)`);
