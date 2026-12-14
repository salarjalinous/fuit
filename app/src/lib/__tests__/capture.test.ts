import { pointsLine, rejectCopy, statusLine } from '@/lib/capture/copy';
import { flashFired } from '@/lib/capture/exif';
import { pushBounded, summarizeMotion } from '@/lib/capture/motion';
import { cleanNote, isEmptyNote } from '@/lib/capture/notes';
import { formatStamp, formatStampDate } from '@/lib/capture/stamp';

describe('stamp', () => {
  it('writes the witness line with a calendar date', () => {
    expect(formatStamp('salar', '2027-01-14', 'The Met Fifth Avenue')).toBe(
      'salar fuit hic, 14 Jan 2027, The Met Fifth Avenue',
    );
  });
  it('never shifts the date by time zone', () => {
    expect(formatStampDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatStampDate('2027-03-01')).toBe('1 Mar 2027');
  });
});

describe('motion', () => {
  it('reports jitter for a hand-held trace and none for a still one', () => {
    const still = Array.from({ length: 20 }, () => ({ x: 0, y: 0, z: -1 }));
    const shaky = Array.from({ length: 20 }, (_, i) => ({ x: 0.01 * (i % 3), y: 0, z: -1 + 0.02 * (i % 3) }));
    expect(summarizeMotion(still, still)?.accel_std).toBe(0);
    expect(summarizeMotion(shaky, [])!.accel_std).toBeGreaterThan(0.005);
    expect(summarizeMotion([], [])).toBeNull();
  });
  it('keeps a bounded buffer', () => {
    const list: number[] = [];
    for (let i = 0; i < 100; i++) pushBounded(list, i, 10);
    expect(list).toEqual([90, 91, 92, 93, 94, 95, 96, 97, 98, 99]);
  });
});

describe('flash', () => {
  it('reads bit 0 of the EXIF Flash tag', () => {
    expect(flashFired({ Flash: 16 })).toBe(false);
    expect(flashFired({ Flash: 25 })).toBe(true);
    expect(flashFired({ '{Exif}': { Flash: 1 } })).toBe(true);
    expect(flashFired(undefined)).toBe(false);
  });
});

describe('copy', () => {
  it('maps reasons to a title and a tip', () => {
    expect(rejectCopy(['unrecognized']).title).toBe("We couldn't recognize this yet");
    expect(rejectCopy(['whatever']).title).toBe("That didn't count");
    expect(statusLine('verified', true)).toBe('Captured again.');
    expect(statusLine('pending', false)).toContain('confirm');
  });
  it('describes points as visit points, then the daily limit at a place', () => {
    const v = { status: 'verified' as const, sensitive: false };
    expect(pointsLine({ ...v, points: 20, place_scored: 1 })).toBe("+20 points for today's visit");
    expect(pointsLine({ ...v, points: 5, place_scored: 3 })).toBe('+5 points, 3 of 5 here today');
    expect(pointsLine({ ...v, points: 0, place_scored: 5 })).toBe(
      "That's today's points here. Keep capturing for your exhibits.",
    );
    // A repeat today or a flash photo: nothing to say about points.
    expect(pointsLine({ ...v, points: 0, place_scored: 2 })).toBe('');
    // Pending and sensitive captures never show a points line; older servers omit place_scored.
    expect(pointsLine({ status: 'pending', sensitive: false, points: 0, place_scored: 0 })).toBe('');
    expect(pointsLine({ ...v, sensitive: true, points: 0, place_scored: 0 })).toBe('');
    expect(pointsLine({ ...v, points: 30 })).toBe("+30 points for today's visit");
  });
  it('never uses em dashes', () => {
    const all = JSON.stringify([rejectCopy(['unrecognized']), rejectCopy(['not_here']), rejectCopy(['x'])]);
    expect(all).not.toContain('—');
  });
});

describe('field notes', () => {
  it('keeps known feelings, at most three, and 280 characters', () => {
    const n = cleanNote({ reaction: 'glad', feelings: ['calm', 'calm', 'bogus', 'awed', 'curious', 'moved'], body: ` ${'x'.repeat(400)} ` });
    expect(n.feelings).toEqual(['calm', 'awed', 'curious']);
    expect(n.body).toHaveLength(280);
  });
  it('detects an empty note', () => {
    expect(isEmptyNote({ reaction: null, feelings: [], body: '  ' })).toBe(true);
    expect(isEmptyNote({ reaction: 'moved', feelings: [], body: '' })).toBe(false);
  });
});
