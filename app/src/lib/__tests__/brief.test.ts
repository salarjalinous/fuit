import { briefProblems, isBriefEligible, pickBrief } from '@/lib/brief/eligibility';
import { FALLBACK_BRIEF } from '@/lib/brief/fallback';
import type { DailyBrief } from '@/lib/brief/types';

const brief = (over: Partial<DailyBrief> = {}, work: Partial<DailyBrief['work']> = {}): DailyBrief => ({
  ...FALLBACK_BRIEF,
  ...over,
  work: { ...FALLBACK_BRIEF.work, ...work },
});

it('bundled fallback brief passes every rule', () => {
  expect(briefProblems(FALLBACK_BRIEF)).toEqual([]);
});

it.each([
  [{ displayStatus: 'off_view' as const }, 'work is not on view or outdoor'],
  [{ displayStatus: 'private' as const }, 'work is not on view or outdoor'],
  [{ imageLicense: null }, 'image has no license'],
  [{ imageUrl: null }, 'work has no image'],
  [{ sensitivity: 'sacred' as const }, 'work is a sensitive object'],
  [{ sensitivity: 'needs_review' as const }, 'work is a sensitive object'],
])('rejects a brief whose work has %o', (work, problem) => {
  expect(briefProblems(brief({}, work))).toContain(problem);
});

it('rejects banned misattributions however they are punctuated', () => {
  expect(isBriefEligible(brief({ body: 'Good artists copy; great artists STEAL.' }))).toBe(false);
});

it('rejects a brief with no source', () => {
  expect(isBriefEligible(brief({ sourceCitation: ' ' }))).toBe(false);
});

it("picks today's brief, else the most recent eligible one", () => {
  const a = brief({ publishOn: '2026-12-10' });
  const b = brief({ publishOn: '2026-12-12' });
  const offView = brief({ publishOn: '2026-12-13' }, { displayStatus: 'off_view' });
  const future = brief({ publishOn: '2026-12-14' });
  expect(pickBrief([a, b, offView, future], '2026-12-13')).toBe(b);
  expect(pickBrief([future], '2026-12-13')).toBeNull();
});
