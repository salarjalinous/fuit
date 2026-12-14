import { FALLBACK_BRIEF } from '@/lib/brief/fallback';
import { SAMPLE_WORKS } from '@/lib/works/sample-works';
import { isPubliclyDisplayed, type PublicWork } from '@/lib/works/types';

/**
 * Works the app has already loaded this session, so a detail page opens
 * without another request. Only publicly displayed works are ever stored or
 * returned (art-side rule 1).
 */
const seen = new Map<string, PublicWork>();

export function rememberWorks(works: readonly PublicWork[]): void {
  for (const w of works) if (isPubliclyDisplayed(w)) seen.set(w.id, w);
}

export function findWork(id: string): PublicWork | null {
  const w = seen.get(id) ?? SAMPLE_WORKS.find((x) => x.id === id) ?? (FALLBACK_BRIEF.work.id === id ? FALLBACK_BRIEF.work : null);
  return w && isPubliclyDisplayed(w) ? w : null;
}

export function clearWorkCacheForTests(): void {
  seen.clear();
}
