import type { PublicWork } from '@/lib/works/types';

/** One daily brief: a line of art history paired with a work on view in the city. */
export type DailyBrief = {
  publishOn: string; // YYYY-MM-DD
  city: 'nyc';
  kind: 'quote' | 'fact';
  body: string;
  /** Who said it, or the source of the fact, as shown under the quote. */
  attribution: string;
  sourceCitation: string;
  sourceUrl: string | null;
  work: PublicWork & { creditLine: string | null; holder: string };
  /** Curator sign-off (chief-curator). Unchecked briefs never ship in production. */
  checked: boolean;
};
