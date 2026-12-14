import type { DailyBrief } from '@/lib/brief/types';
import { isPubliclyDisplayed } from '@/lib/works/types';

/**
 * Daily brief rules (app-structure spec section 3, chief-curator): the paired
 * work must be on view or outdoor, carry an open-access image with its license,
 * and not be a sensitive object. The quote or fact must cite a source.
 */
export function briefProblems(brief: DailyBrief): string[] {
  const problems: string[] = [];
  const w = brief.work;
  if (!isPubliclyDisplayed(w)) problems.push('work is not on view or outdoor');
  if (!w.imageUrl) problems.push('work has no image');
  if (w.imageUrl && !w.imageLicense) problems.push('image has no license');
  if (w.sensitivity !== 'none') problems.push('work is a sensitive object');
  if (!brief.sourceCitation.trim()) problems.push('no source citation');
  if (BANNED_MISATTRIBUTIONS.some((b) => normalise(brief.body).includes(normalise(b)))) {
    problems.push('quote is on the banned misattribution list');
  }
  return problems;
}

export function isBriefEligible(brief: DailyBrief): boolean {
  return briefProblems(brief).length === 0;
}

/** Pick today's brief, else the most recent eligible one before today. */
export function pickBrief(briefs: readonly DailyBrief[], today: string): DailyBrief | null {
  const ok = briefs
    .filter((b) => b.publishOn <= today && isBriefEligible(b))
    .sort((a, b) => (a.publishOn < b.publishOn ? 1 : -1));
  return ok[0] ?? null;
}

const normalise = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ');

/** Spec section 3. provenance-researcher confirms the list before launch. */
export const BANNED_MISATTRIBUTIONS = [
  'Good artists copy, great artists steal',
  'Every child is an artist',
  'Art washes away from the soul the dust of everyday life',
  'Simplicity is the ultimate sophistication',
  'Art is never finished, only abandoned',
  'I saw the angel in the marble',
  'Ancora imparo',
];
