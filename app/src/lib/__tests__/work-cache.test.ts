import { clearWorkCacheForTests, findWork, rememberWorks } from '@/lib/works/cache';
import { SAMPLE_WORKS } from '@/lib/works/sample-works';

afterEach(clearWorkCacheForTests);

it('finds sample and remembered works', () => {
  expect(findWork('met-437980')?.title).toBe('Cypresses');
  rememberWorks([{ ...SAMPLE_WORKS[0], id: 'remote-1' }]);
  expect(findWork('remote-1')).not.toBeNull();
});

it('never stores or returns a work that is not publicly displayed', () => {
  rememberWorks([{ ...SAMPLE_WORKS[0], id: 'private-1', displayStatus: 'private' }]);
  expect(findWork('private-1')).toBeNull();
  expect(findWork('nope')).toBeNull();
});
