// The Line: pure scoring for a capture (docs/specs/capture.md section 3).
// No I/O here, so every rule is unit tested. Weights and thresholds are
// initial values, tuned in the field test.

export const WEIGHTS = { image: 0.5, geo: 0.25, device: 0.1, capture: 0.1, behavior: 0.05 } as const;
export const THRESHOLDS = { verified: 0.8, pending: 0.5 } as const;
export const IMAGE_RAMP = { low: 0.7, high: 0.9, margin: 0.05 } as const;
export const NOT_HERE_SIMILARITY = 0.9;
export const INDOOR_ACCURACY_M = 100;
export const MAX_SPEED_KMH = 300;
export const MAX_PER_HOUR = 60;
export const BURST_PER_10_MIN = 20;
export const MAX_UPLOAD_DELAY_S = 120;
/** A real photo almost never matches the catalog image this closely: likely the reference itself. */
export const NEAR_REFERENCE_SIMILARITY = 0.97;
/**
 * Oldest GPS fix, in seconds before the shutter, that still counts as where the photo was taken.
 * The app only uses fixes up to 30 s old; this is the server's backstop for older builds.
 */
export const MAX_FIX_AGE_S = 120;
/** A fix stamped after the shutter can only come from clock trouble or a modified client. */
export const MAX_FIX_LEAD_S = 10;

export const HARD_FAILS = new Set([
  'mock_location',
  'session_missing',
  'session_used',
  'session_expired',
  'shutter_out_of_session',
  'replayed_image',
  'attest_invalid',
  'rate_limited',
  'impossible_travel',
  'venue_no_photo',
]);

export type Status = 'verified' | 'pending' | 'rejected';
export type SessionState = 'ok' | 'missing' | 'expired' | 'used' | 'offline';
export type AttestState = 'valid' | 'invalid' | 'unavailable';

export interface Candidate {
  workId: string;
  distanceM: number;
  radiusM: number;
  similarity: number | null; // best similarity to any reference image, null if no embedding
}

export interface Motion {
  samples: number;
  accelStd: number;
  gyroRms: number;
}

export interface ScoreInput {
  candidates: Candidate[];
  accuracyM: number;
  mocked: boolean;
  session: SessionState;
  attest: AttestState;
  uploadDelayS: number;
  motion: Motion | null;
  imageSeen: boolean;
  capturesLastHour: number;
  capturesLast10Min: number;
  accountAgeH: number;
  speedKmhSinceLast: number | null;
  venueProhibited: boolean;
  globalBest: { workId: string; similarity: number; inGeofence: boolean } | null;
  /** Shutter time falls inside the camera session (checked by the caller). */
  shutterInSession: boolean;
  /** Allowlisted field tester (TRUSTED_TESTER_IDS): may reach verified without a valid App Attest assertion. */
  trustedTester: boolean;
  /** Seconds from the GPS fix to the shutter (shutter_at minus fix.at); null when the fix has no usable time. */
  fixAgeS: number | null;
}

export interface ScoreResult {
  status: Status;
  score: number;
  workId: string | null;
  reasons: string[];
  parts: { image: number; geo: number; device: number; capture: number; behavior: number };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (x: number, lo: number, hi: number) => clamp01((x - lo) / (hi - lo));
const round3 = (x: number) => Math.round(x * 1000) / 1000;

export function imageScore(top1: number, runnerUp: number | null): number {
  const margin = runnerUp == null ? IMAGE_RAMP.margin : top1 - runnerUp;
  return 0.8 * ramp(top1, IMAGE_RAMP.low, IMAGE_RAMP.high) + 0.2 * ramp(margin, 0, IMAGE_RAMP.margin);
}

export function geoScore(distanceM: number, radiusM: number, accuracyM: number): number {
  if (distanceM <= radiusM) return 1;
  const falloff = Math.max(2 * accuracyM, 1);
  return clamp01(1 - (distanceM - radiusM) / falloff);
}

/** Handheld phones jitter a little; a phone on a table or an emulator does not. */
export function motionScore(m: Motion | null): number {
  if (!m || m.samples < 5) return 0;
  const handheld = m.accelStd >= 0.005 || m.gyroRms >= 0.01;
  return handheld ? 0.3 : 0.15;
}

export function captureScore(session: SessionState, uploadDelayS: number, motion: Motion | null): number {
  const live = session === 'ok' ? 0.5 : 0;
  const quick = session === 'ok' && uploadDelayS >= 0 && uploadDelayS <= MAX_UPLOAD_DELAY_S ? 0.2 : 0;
  return live + quick + motionScore(motion);
}

export function behaviorScore(accountAgeH: number, capturesLast10Min: number): number {
  let s = 1;
  if (accountAgeH < 24) s -= 0.5;
  if (capturesLast10Min >= BURST_PER_10_MIN) s -= 0.5;
  return clamp01(s);
}

function hardFail(input: ScoreInput): string | null {
  if (input.mocked) return 'mock_location';
  if (input.session === 'missing' || input.session === 'used' || input.session === 'expired') {
    return `session_${input.session}`;
  }
  if (input.session === 'ok' && !input.shutterInSession) return 'shutter_out_of_session';
  if (input.imageSeen) return 'replayed_image';
  if (input.attest === 'invalid') return 'attest_invalid';
  if (input.capturesLastHour >= MAX_PER_HOUR) return 'rate_limited';
  if (input.speedKmhSinceLast != null && input.speedKmhSinceLast > MAX_SPEED_KMH) return 'impossible_travel';
  if (input.venueProhibited) return 'venue_no_photo';
  return null;
}

export function scoreCapture(input: ScoreInput): ScoreResult {
  const zero = { image: 0, geo: 0, device: 0, capture: 0, behavior: 0 };
  const fail = hardFail(input);
  if (fail) return { status: 'rejected', score: 0, workId: null, reasons: [fail], parts: zero };

  const ranked = input.candidates
    .filter((c) => c.similarity != null)
    .sort((a, b) => (b.similarity as number) - (a.similarity as number));
  const best = ranked[0];
  const runnerUp = ranked[1]?.similarity ?? null;
  const reasons: string[] = [];

  if (!best || (best.similarity as number) < IMAGE_RAMP.low) {
    const g = input.globalBest;
    if (g && !g.inGeofence && g.similarity >= NOT_HERE_SIMILARITY) {
      return { status: 'rejected', score: 0, workId: g.workId, reasons: ['not_here'], parts: zero };
    }
    return { status: 'rejected', score: 0, workId: null, reasons: ['unrecognized'], parts: zero };
  }

  const indoor = input.accuracyM > INDOOR_ACCURACY_M;
  const parts = {
    image: imageScore(best.similarity as number, runnerUp),
    geo: geoScore(best.distanceM, best.radiusM, input.accuracyM),
    device: input.attest === 'valid' ? 1 : 0.5,
    capture: captureScore(input.session, input.uploadDelayS, input.motion),
    behavior: behaviorScore(input.accountAgeH, input.capturesLast10Min),
  };
  // Indoors GPS is weak: half of the geofence weight moves to the image.
  const wGeo = indoor ? WEIGHTS.geo / 2 : WEIGHTS.geo;
  const wImage = indoor ? WEIGHTS.image + WEIGHTS.geo / 2 : WEIGHTS.image;
  const score = round3(
    wImage * parts.image +
      wGeo * parts.geo +
      WEIGHTS.device * parts.device +
      WEIGHTS.capture * parts.capture +
      WEIGHTS.behavior * parts.behavior,
  );

  reasons.push(parts.image >= 0.8 ? 'image_strong' : parts.image >= 0.4 ? 'image_partial' : 'image_weak');
  if (runnerUp != null && (best.similarity as number) - runnerUp < IMAGE_RAMP.margin / 2) reasons.push('ambiguous');
  reasons.push(parts.geo === 1 ? 'inside_geofence' : parts.geo > 0 ? 'near_geofence' : 'outside_geofence');
  if (indoor) reasons.push('indoor_mode');
  if (input.attest !== 'valid') reasons.push('attest_unavailable');
  if (input.session === 'offline') reasons.push('offline_queue');
  if (motionScore(input.motion) < 0.3) reasons.push('motion_still');
  if (input.accountAgeH < 24) reasons.push('new_account');
  if (input.capturesLast10Min >= BURST_PER_10_MIN) reasons.push('burst');

  let status: Status = score >= THRESHOLDS.verified ? 'verified' : score >= THRESHOLDS.pending ? 'pending' : 'rejected';
  // Caps: each of these can be at most pending, whatever the score.
  const cap = (reason: string) => {
    if (status === 'verified') status = 'pending';
    if (!reasons.includes(reason)) reasons.push(reason);
  };
  if (input.session !== 'ok') cap('offline_queue');
  // Without a valid device attestation every signal is client-asserted.
  if (input.attest !== 'valid' && !input.trustedTester) cap('unattested');
  if ((best.similarity as number) >= NEAR_REFERENCE_SIMILARITY) cap('near_reference');
  // Weak GPS means the geofence proves little.
  if (indoor) cap('indoor_mode');
  // A cached fix from earlier says where the phone was, not where the photo was taken.
  if (input.fixAgeS == null || input.fixAgeS > MAX_FIX_AGE_S || input.fixAgeS < -MAX_FIX_LEAD_S) cap('stale_fix');
  return { status, score, workId: best.workId, reasons, parts };
}

/** Great-circle distance in meters. */
export function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}

export function speedKmh(distM: number, seconds: number): number {
  if (seconds <= 0) return distM > 50 ? Infinity : 0;
  return (distM / 1000) / (seconds / 3600);
}
