/**
 * Met Collection API v1.1 search (v1 search was retired on Oct 1, 2026 and
 * returns 410). Pages hold at most 500 ids and offset + limit cannot exceed
 * 10,000. Object records still come from the v1 objects endpoint.
 */
export const SEARCH_API = 'https://collectionapi.metmuseum.org/public/collection/v1.1/search';
export const SEARCH_PAGE_SIZE = 500;
export const SEARCH_WINDOW = 10_000;

/** Page URLs covering `total` results, capped at the API's 10,000-result window. */
export function searchPageUrls(total: number): string[] {
  const end = Math.min(Math.max(total, 1), SEARCH_WINDOW);
  const urls: string[] = [];
  for (let offset = 0; offset < end; offset += SEARCH_PAGE_SIZE) {
    const params = new URLSearchParams({
      isOnView: 'true',
      hasImages: 'true',
      offset: String(offset),
      limit: String(SEARCH_PAGE_SIZE),
    });
    urls.push(`${SEARCH_API}?${params}`);
  }
  return urls;
}

/** 403 from the Met's edge means "slow down", like 429. */
export function isRetryable(status: number): boolean {
  return status === 403 || status === 429 || status >= 500;
}

/** Exponential backoff: 5 s, 10 s, 20 s, 40 s for 403/429; 1 s, 2 s, 4 s, 8 s for 5xx. */
export function retryDelayMs(status: number, attempt: number): number {
  const base = status === 403 || status === 429 ? 2500 : 500;
  return base * 2 ** attempt;
}
