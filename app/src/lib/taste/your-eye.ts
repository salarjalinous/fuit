import type { ObjectKind, Sensitivity } from '@/lib/works/types';

/**
 * "Your eye", the taste read on Profile (spec section 8). Fixed templates, no
 * LLM. Describes objects, never peoples. Never implies dwell time or anything
 * else we do not measure (no times of day, no "you linger"). Sensitive works
 * are excluded. Private to the user.
 */
export const YOUR_EYE_MIN_CAPTURES = 5;

export type TasteCapture = {
  kind: ObjectKind;
  /** Year the work was made, negative for BCE. Null when unknown. */
  year: number | null;
  /** Catalog culture or school, e.g. "Dutch", "Greek". Objects, not people. */
  school: string | null;
  venueName: string;
  sensitivity: Sensitivity;
  reaction: 'moved' | 'glad' | 'not_for_me' | null;
};

export type YourEye = { lines: string[]; basedOn: number };

const KIND_PLURAL: Record<ObjectKind, string> = {
  painting: 'paintings',
  sculpture: 'sculpture',
  monument: 'monuments',
  installation: 'installations',
  artifact: 'ancient objects',
  fossil: 'fossils',
  other: 'other works',
};

export function centuryLabel(year: number): string {
  if (year < 0) {
    const c = Math.ceil(-year / 100);
    return `${ordinal(c)} century BCE`;
  }
  return `${ordinal(Math.floor((year - 1) / 100) + 1)} century`;
}

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${s}`;
}

function top<T>(values: readonly T[]): { value: T; count: number } | null {
  const counts = new Map<T, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best: { value: T; count: number } | null = null;
  for (const [value, count] of counts) if (!best || count > best.count) best = { value, count };
  return best;
}

export function yourEye(captures: readonly TasteCapture[]): YourEye | null {
  const usable = captures.filter((c) => c.sensitivity === 'none');
  if (usable.length < YOUR_EYE_MIN_CAPTURES) return null;
  const n = usable.length;
  const lines: string[] = [];

  const century = top(usable.filter((c) => c.year != null).map((c) => centuryLabel(c.year!)));
  const kind = top(usable.map((c) => c.kind));
  const school = top(usable.map((c) => c.school).filter((s): s is string => !!s));

  if (century && century.count / n >= 0.4) {
    const tail = school && school.count / n >= 0.3 ? `, mostly ${school.value}` : '';
    lines.push(`You keep returning to the ${century.value}${tail}.`);
  } else {
    lines.push('Your captures range widely across the centuries.');
  }
  if (kind && kind.count / n >= 0.5) lines.push(`Mostly ${KIND_PLURAL[kind.value]}.`);

  const venue = top(usable.map((c) => c.venueName));
  if (venue && venue.count >= 3) lines.push(`${venue.value} is your most visited venue.`);

  const moved = usable.filter((c) => c.reaction === 'moved').length;
  if (moved >= 3) lines.push(`${moved} visits moved you.`);

  return { lines, basedOn: n };
}
