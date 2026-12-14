import { streakLine, streakWeeks, weekMarks, weekStart } from '@/lib/streak/weekly';

// Sunday 13 December 2026, local time.
const NOW = new Date(2026, 11, 13, 18, 0);
const d = (m: number, day: number) => new Date(2026, m, day, 12, 0);

it('weeks start on Monday', () => {
  expect(weekStart(NOW).getDay()).toBe(1);
  expect(weekStart(NOW).getDate()).toBe(7);
});

it('counts consecutive captured weeks ending this week', () => {
  expect(streakWeeks([d(11, 13), d(11, 2), d(10, 24)], NOW)).toBe(3);
});

it('keeps the streak alive until the current week ends', () => {
  expect(streakWeeks([d(11, 2), d(10, 24)], NOW)).toBe(2);
  expect(streakLine([d(11, 2), d(10, 24)], NOW)).toBe('2-week streak. One capture this week keeps it.');
});

it('breaks on a missed week', () => {
  expect(streakWeeks([d(10, 24)], NOW)).toBe(0);
  expect(streakLine([], NOW)).toBe('Your first capture starts a streak.');
});

it('marks the last 8 weeks, oldest first, current last', () => {
  const marks = weekMarks([d(11, 13), d(10, 25)], NOW);
  expect(marks).toHaveLength(8);
  expect(marks[7]).toMatchObject({ current: true, captured: true });
  expect(marks[5]).toMatchObject({ captured: true }); // week of 23 Nov
  expect(marks[6]).toMatchObject({ captured: false });
});
