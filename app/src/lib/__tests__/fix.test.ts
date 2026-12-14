import { FIX_MAX_AGE_MS, freshFix } from '@/lib/capture/fix';

const NOW = Date.parse('2027-01-14T15:00:00Z');
const at = (msAgo: number) => ({
  timestamp: NOW - msAgo,
  coords: { latitude: 40.7794, longitude: -73.9632 },
});

it('keeps a fix from the last 30 seconds', () => {
  expect(freshFix(at(0), NOW)).not.toBeNull();
  expect(freshFix(at(FIX_MAX_AGE_MS), NOW)).not.toBeNull();
});

it('drops a cached fix from earlier, so an old visit cannot vouch for a new photo', () => {
  expect(freshFix(at(FIX_MAX_AGE_MS + 1), NOW)).toBeNull();
  expect(freshFix(at(30 * 60_000), NOW)).toBeNull();
});

it('drops missing fixes and fixes from the future', () => {
  expect(freshFix(null, NOW)).toBeNull();
  expect(freshFix(undefined, NOW)).toBeNull();
  expect(freshFix(at(-60_000), NOW)).toBeNull();
  expect(freshFix({ timestamp: Number.NaN }, NOW)).toBeNull();
});
