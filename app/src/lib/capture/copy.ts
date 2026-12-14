import type { CaptureStatus, VerifyResponse } from './types';

/** User-facing words for a result. Short, plain, and never blames the user for our limits. */
const REJECT_COPY: Record<string, { title: string; tip: string }> = {
  unrecognized: {
    title: "We couldn't recognize this yet",
    tip: 'Fill the frame with the work, step out of glare, and try again.',
  },
  not_here: {
    title: 'This work is somewhere else',
    tip: 'It looks like a work we know at another place. Captures count where the work is.',
  },
  mock_location: {
    title: 'Location looks simulated',
    tip: 'Turn off any location simulation app and try again.',
  },
  venue_no_photo: {
    title: 'No photos here',
    tip: 'This venue does not allow photography. You can still read about the works.',
  },
  replayed_image: { title: 'This photo was already used', tip: 'Take a new photo in front of the work.' },
  rate_limited: { title: 'Lots of captures this hour', tip: 'Take a break and come back in a little while.' },
  impossible_travel: {
    title: "That was fast",
    tip: 'Your last capture was too far away for the time between them.',
  },
  session_expired: { title: 'The camera timed out', tip: 'Open the camera again and take the photo.' },
  session_used: { title: 'The camera timed out', tip: 'Open the camera again and take the photo.' },
  session_missing: { title: 'The camera timed out', tip: 'Open the camera again and take the photo.' },
  attest_invalid: { title: "We couldn't check this device", tip: 'Update the app and try again.' },
};

const FALLBACK = { title: "That didn't count", tip: 'Move closer, fill the frame, and try again.' };

export function rejectCopy(reasons: string[]): { title: string; tip: string } {
  for (const r of reasons) if (REJECT_COPY[r]) return REJECT_COPY[r];
  return FALLBACK;
}

export function statusLine(status: CaptureStatus, repeat: boolean): string {
  if (status === 'pending') return "We'll confirm this one soon.";
  if (status === 'verified' && repeat) return 'Captured again.';
  return '';
}

/** Most captures that score at one place in one day (the visit, then four more). */
export const SCORING_CAPTURES_PER_VISIT = 5;

/**
 * The points line under the stamp. Points come from the visit, not from each work: the first
 * capture at a place today earns the visit, up to four more add a little, then none that day.
 */
export function pointsLine(r: Pick<VerifyResponse, 'status' | 'points' | 'place_scored' | 'sensitive'>): string {
  if (r.status !== 'verified' || r.sensitive) return '';
  const scored = r.place_scored ?? 0;
  if (r.points > 0 && scored <= 1) return `+${r.points} points for today's visit`;
  if (r.points > 0) return `+${r.points} points, ${scored} of ${SCORING_CAPTURES_PER_VISIT} here today`;
  if (scored >= SCORING_CAPTURES_PER_VISIT) return "That's today's points here. Keep capturing for your exhibits.";
  return '';
}

/** Shown when a capture is saved on the phone to send later (offline queue). */
export const QUEUED_COPY = {
  title: 'Saved',
  body: "We'll check it when you're back online. It waits on this phone for up to a day.",
};

export function queuedLine(count: number): string {
  return `${count} ${count === 1 ? 'capture' : 'captures'} waiting to upload`;
}

export const VISIT_REACTIONS = [
  { value: 'moved', label: 'Moved me' },
  { value: 'glad', label: 'Glad I saw it' },
  { value: 'not_for_me', label: 'Not for me' },
] as const;

export const FEELINGS = [
  'awed',
  'calm',
  'curious',
  'unsettled',
  'joyful',
  'moved',
  'puzzled',
  'inspired',
  'nostalgic',
  'overwhelmed',
  'peaceful',
  'surprised',
] as const;
