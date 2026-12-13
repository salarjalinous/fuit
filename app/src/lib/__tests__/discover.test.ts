import { discoverWorks, NYC_CENTER } from '@/lib/works/discover';
import type { NearbyWork } from '@/lib/works/nearby';
import type { NearbyResult } from '@/lib/works/repository';

const HOME = { latitude: 40.65, longitude: -73.95 };
const w = { id: 'w' } as NearbyWork;
const result = (works: NearbyWork[]): NearbyResult => ({ works, source: 'supabase' });

it('stops at the first ring that has works', async () => {
  const fetch = jest.fn().mockResolvedValueOnce(result([w]));
  const r = await discoverWorks(HOME, fetch);
  expect(r).toMatchObject({ scope: 'nearby', focus: HOME, works: [w] });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(HOME, 1500);
});

it('widens to 5 km, then falls back to NYC', async () => {
  const fetch = jest.fn().mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([w]));
  const r = await discoverWorks(HOME, fetch);
  expect(fetch.mock.calls).toEqual([
    [HOME, 1500],
    [HOME, 5000],
    [NYC_CENTER, 5000],
  ]);
  expect(r).toMatchObject({ scope: 'city', focus: NYC_CENTER });
});

it('returns an empty result focused on the user when nothing exists', async () => {
  const fetch = jest.fn().mockResolvedValue(result([]));
  const r = await discoverWorks(HOME, fetch);
  expect(r.works).toEqual([]);
  expect(r.focus).toEqual(HOME);
});
