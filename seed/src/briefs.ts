/**
 * Daily briefs (app-structure spec section 3). Content lives in briefs/<city>.json,
 * starts as draft, and is approved by chief-curator after checking the cited
 * source. This module validates the file; load-briefs.ts upserts it.
 */
export type BriefEntry = {
  publishOn: string;
  kind: 'quote' | 'fact';
  body: string;
  attribution: string;
  sourceCitation: string;
  sourceUrl: string | null;
  work: { sourceName: string; sourceId: string };
  status: 'draft' | 'approved';
};

/** Quotes we never publish (spec section 3). Mirrors app/src/lib/brief/eligibility.ts. */
export const BANNED_MISATTRIBUTIONS = [
  'Good artists copy, great artists steal',
  'Every child is an artist',
  'Art washes away from the soul the dust of everyday life',
  'Simplicity is the ultimate sophistication',
  'Art is never finished, only abandoned',
  'I saw the angel in the marble',
  'Ancora imparo',
];

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ');

export function briefErrors(entries: readonly BriefEntry[]): string[] {
  const errors: string[] = [];
  const dates = new Set<string>();
  for (const b of entries) {
    const at = b.publishOn;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.publishOn)) errors.push(`${at}: publishOn must be YYYY-MM-DD`);
    if (dates.has(b.publishOn)) errors.push(`${at}: two briefs on one day`);
    dates.add(b.publishOn);
    if (b.kind !== 'quote' && b.kind !== 'fact') errors.push(`${at}: kind must be quote or fact`);
    if (!b.body.trim() || b.body.length > 400) errors.push(`${at}: body must be 1 to 400 characters`);
    if (!b.attribution.trim()) errors.push(`${at}: attribution is required`);
    if (!b.sourceCitation.trim()) errors.push(`${at}: source citation is required`);
    if (b.sourceUrl !== null && !b.sourceUrl.startsWith('https://')) errors.push(`${at}: source URL must be https`);
    if (!b.work?.sourceName || !b.work?.sourceId) errors.push(`${at}: work source is required`);
    if (b.status !== 'draft' && b.status !== 'approved') errors.push(`${at}: status must be draft or approved`);
    if (BANNED_MISATTRIBUTIONS.some((q) => normalise(b.body).includes(normalise(q)))) {
      errors.push(`${at}: quote is on the banned misattribution list`);
    }
  }
  return errors;
}

export function briefRow(b: BriefEntry, workId: string, city: string) {
  return {
    city,
    publish_on: b.publishOn,
    kind: b.kind,
    body: b.body,
    attribution: b.attribution,
    source_citation: b.sourceCitation,
    source_url: b.sourceUrl,
    work_id: workId,
    status: b.status,
  };
}

/** Met object ids paired with briefs, fetched first so a capped catalog run still includes them. */
export function metIdsFirst(ids: readonly number[], entries: readonly BriefEntry[]): number[] {
  const wanted = entries.filter((b) => b.work.sourceName === 'met').map((b) => Number(b.work.sourceId));
  const set = new Set(wanted);
  return [...new Set(wanted), ...ids.filter((id) => !set.has(id))];
}
