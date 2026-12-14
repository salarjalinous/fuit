import { communityLine } from '@/lib/community/totals';
import { PREVIEW_TASTE } from '@/lib/preview/data';
import { centuryLabel, yourEye, type TasteCapture } from '@/lib/taste/your-eye';

const c = (over: Partial<TasteCapture> = {}): TasteCapture => ({
  kind: 'painting',
  year: 1660,
  school: 'Dutch',
  venueName: 'The Met Fifth Avenue',
  sensitivity: 'none',
  reaction: null,
  ...over,
});

it('hides below 5 captures', () => {
  expect(yourEye([c(), c(), c(), c()])).toBeNull();
});

it('excludes sensitive works from the count and the read', () => {
  const caps = [c(), c(), c(), c(), c({ sensitivity: 'human_remains' })];
  expect(yourEye(caps)).toBeNull();
});

it('names the century, school and kind in second person', () => {
  const eye = yourEye([c(), c(), c(), c({ year: 1665 }), c({ kind: 'sculpture', year: 1880, school: 'French' })]);
  expect(eye?.basedOn).toBe(5);
  expect(eye?.lines[0]).toBe('You keep returning to the 17th century, mostly Dutch.');
  expect(eye?.lines).toContain('Mostly paintings.');
});

it('never claims time spent or time of day', () => {
  const eye = yourEye(PREVIEW_TASTE)!;
  const text = eye.lines.join(' ');
  expect(text).not.toMatch(/linger|stay|long time|minutes|hours|morning|evening|night/i);
});

it('labels centuries, including BCE', () => {
  expect(centuryLabel(1889)).toBe('19th century');
  expect(centuryLabel(1900)).toBe('19th century');
  expect(centuryLabel(1901)).toBe('20th century');
  expect(centuryLabel(-585)).toBe('6th century BCE');
  expect(centuryLabel(1201)).toBe('13th century');
  expect(centuryLabel(2001)).toBe('21st century');
});

it('community totals hide below 10', () => {
  expect(communityLine({ captures: 9, venues: 3 })).toBeNull();
  expect(communityLine(null)).toBeNull();
  expect(communityLine({ captures: 41, venues: 9 })).toBe('41 captures near you this week, across 9 venues');
});
