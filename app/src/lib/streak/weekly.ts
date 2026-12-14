/**
 * Nulla Dies, weekly streaks (decided 2026-12-13). A week counts when it has at
 * least one verified capture. Weeks start on Monday, in the user's local time.
 */

export type WeekMark = { weekStart: string; captured: boolean; current: boolean };

export function weekStart(d: Date): Date {
  const s = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (s.getDay() + 6) % 7; // Monday = 0
  s.setDate(s.getDate() - day);
  return s;
}

const key = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The last `count` weeks, oldest first, ending with the current week. */
export function weekMarks(captureDates: readonly Date[], now: Date, count = 8): WeekMark[] {
  const weeks = new Set(captureDates.map((d) => key(weekStart(d))));
  const current = weekStart(now);
  const marks: WeekMark[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const w = new Date(current);
    w.setDate(w.getDate() - 7 * i);
    marks.push({ weekStart: key(w), captured: weeks.has(key(w)), current: i === 0 });
  }
  return marks;
}

/**
 * Consecutive captured weeks ending this week, or ending last week if this
 * week has no capture yet (the streak is still alive until Sunday ends).
 */
export function streakWeeks(captureDates: readonly Date[], now: Date): number {
  const weeks = new Set(captureDates.map((d) => key(weekStart(d))));
  const w = weekStart(now);
  if (!weeks.has(key(w))) w.setDate(w.getDate() - 7);
  let n = 0;
  while (weeks.has(key(w))) {
    n++;
    w.setDate(w.getDate() - 7);
  }
  return n;
}

export function streakLine(captureDates: readonly Date[], now: Date): string {
  const n = streakWeeks(captureDates, now);
  const thisWeek = captureDates.some((d) => key(weekStart(d)) === key(weekStart(now)));
  if (n === 0) return 'Your first capture starts a streak.';
  if (thisWeek) return `${n}-week streak. This week is done.`;
  return `${n}-week streak. One capture this week keeps it.`;
}
