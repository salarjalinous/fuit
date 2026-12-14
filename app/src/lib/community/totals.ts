/** Community numbers hide below this floor (spec section 3 and 11). Counts only, never names. */
export const COMMUNITY_FLOOR = 10;

export type CommunityTotals = { captures: number; venues: number };

export function communityLine(t: CommunityTotals | null): string | null {
  if (!t || t.captures < COMMUNITY_FLOOR) return null;
  const venues = t.venues === 1 ? '1 venue' : `${t.venues} venues`;
  return `${t.captures} captures near you this week, across ${venues}`;
}
