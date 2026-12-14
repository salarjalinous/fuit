// verify-capture: score a capture with The Line and record it.
// Contract: docs/specs/capture.md section 4. All I/O goes through `Deps`, so
// the flow is tested without a network.

import { isJpeg, sha256Hex, stripJpegMetadata } from '../_shared/jpeg.ts';
import {
  type AttestState,
  type Candidate,
  HARD_FAILS,
  haversineM,
  MAX_PER_HOUR,
  scoreCapture,
  type SessionState,
  speedKmh,
} from '../_shared/score.ts';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_QUEUE_AGE_S = 24 * 3600;
const SESSION_SLACK_MS = 5000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Signals {
  session_id: string | null;
  work_id?: string | null;
  shutter_at: string;
  fix: { lat: number; lng: number; accuracy_m: number; at?: string; mocked?: boolean };
  motion?: { samples: number; accel_std: number; gyro_rms: number } | null;
  flash_fired?: boolean;
  image_sha256?: string;
}

/**
 * The App Attest assertion travels in its own multipart field, `app_attest`,
 * because it signs a hash of the raw `signals` string and so cannot sit inside it.
 */
export interface AppAttestField {
  key_id: string;
  assertion: string;
}

export interface CandidateRow {
  work_id: string;
  venue_id: string | null;
  venue_name: string;
  photo_policy: string;
  sensitivity: string;
  distance_m: number;
  radius_m: number;
}

export interface Deps {
  now(): Date;
  userFromRequest(req: Request): Promise<{ id: string } | null>;
  rpc<T>(fn: string, args: Record<string, unknown>): Promise<T>;
  embed(jpeg: Uint8Array<ArrayBuffer>): Promise<{ model: string; embedding: number[] } | null>;
  uploadPhoto(path: string, jpeg: Uint8Array<ArrayBuffer>): Promise<void>;
  removePhoto(path: string): Promise<void>;
  /** Field testers allowed to reach verified without App Attest (simulators, Android). */
  isTrustedTester(userId: string): boolean;
  /** 'unavailable' when the key is not registered for this user; 'invalid' when present but failing. */
  verifyAttest(input: { userId: string; keyId: string; assertion: string; clientData: string }): Promise<AttestState>;
  workSummary(
    workId: string,
  ): Promise<
    {
      id: string;
      title: string;
      artist_display: string | null;
      date_display: string | null;
      venue_id: string | null;
      venue_name: string | null;
      sensitivity: string;
    } | null
  >;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export function parseSignals(raw: unknown): Signals | string {
  if (typeof raw !== 'string') return 'signals missing';
  let s: Signals;
  try {
    s = JSON.parse(raw);
  } catch {
    return 'signals not json';
  }
  const f = s?.fix;
  if (!f || !Number.isFinite(f.lat) || !Number.isFinite(f.lng) || Math.abs(f.lat) > 90 || Math.abs(f.lng) > 180) {
    return 'fix invalid';
  }
  if (!Number.isFinite(f.accuracy_m) || f.accuracy_m < 0) return 'accuracy invalid';
  if (typeof s.shutter_at !== 'string' || Number.isNaN(Date.parse(s.shutter_at))) return 'shutter_at invalid';
  if (s.session_id != null && !UUID.test(String(s.session_id))) return 'session_id invalid';
  if (s.work_id != null && !UUID.test(String(s.work_id))) return 'work_id invalid';
  const m = s.motion;
  if (m != null && ![m.samples, m.accel_std, m.gyro_rms].every((x) => typeof x === 'number' && Number.isFinite(x))) {
    return 'motion invalid';
  }
  return s;
}

/** Seconds from the GPS fix to the shutter, or null when the fix carries no parseable time. */
export function fixAgeSeconds(fixAt: unknown, shutterAt: Date): number | null {
  if (typeof fixAt !== 'string') return null;
  const t = Date.parse(fixAt);
  return Number.isNaN(t) ? null : (shutterAt.getTime() - t) / 1000;
}

/** Parses the `app_attest` form field: null when absent, 'malformed' when present but unusable. */
export function parseAppAttest(raw: unknown): AppAttestField | 'malformed' | null {
  if (raw == null || raw === '') return null;
  if (typeof raw !== 'string' || raw.length > 4096) return 'malformed';
  try {
    const v = JSON.parse(raw);
    if (
      typeof v?.key_id === 'string' && typeof v?.assertion === 'string' && v.key_id.length > 0 &&
      v.key_id.length <= 64 && v.assertion.length > 0 && v.assertion.length <= 2048
    ) return { key_id: v.key_id, assertion: v.assertion };
  } catch {
    // fall through
  }
  return 'malformed';
}

export async function handleVerify(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const user = await deps.userFromRequest(req);
  if (!user) return json(401, { error: 'unauthorized' });

  // Refuse oversized bodies before parsing them.
  const declared = Number(req.headers.get('content-length') ?? '0');
  if (declared > MAX_PHOTO_BYTES + 200_000) return json(413, { error: 'photo too large' });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json(400, { error: 'expected multipart form data' });
  }
  const photo = form.get('photo');
  if (!(photo instanceof File)) return json(400, { error: 'photo missing' });
  if (photo.size > MAX_PHOTO_BYTES) return json(413, { error: 'photo too large' });
  const original = new Uint8Array(await photo.arrayBuffer());
  if (!isJpeg(original)) return json(400, { error: 'photo must be jpeg' });
  const rawSignals = form.get('signals');
  const signals = parseSignals(rawSignals);
  if (typeof signals === 'string') return json(400, { error: signals });

  let jpeg: Uint8Array<ArrayBuffer>;
  try {
    jpeg = stripJpegMetadata(original);
  } catch {
    return json(400, { error: 'photo unreadable' });
  }
  // Hash the stripped bytes, so changing metadata does not make a new image.
  const imageSha = await sha256Hex(jpeg);
  const signalsSha = await sha256Hex(new TextEncoder().encode(rawSignals as string));
  const now = deps.now();
  const shutterAt = new Date(signals.shutter_at);
  const delayS = (now.getTime() - shutterAt.getTime()) / 1000;
  if (delayS > MAX_QUEUE_AGE_S) return json(422, { error: 'capture too old' });
  if (delayS < -120) return json(422, { error: 'shutter_at in the future' });

  // Camera session: live captures carry one; offline queued captures do not.
  let session: SessionState = 'offline';
  let nonce: string | null = null;
  let shutterInSession = true;
  if (signals.session_id) {
    nonce = await deps.rpc<string | null>('session_nonce', { p_session_id: signals.session_id, p_user_id: user.id });
    const [consumed] = await deps.rpc<Array<{ state: string; opened_at: string | null }>>('consume_capture_session', {
      p_session_id: signals.session_id,
      p_user_id: user.id,
    });
    session = (consumed?.state ?? 'missing') as SessionState;
    // A live capture's shutter time must fall inside its camera session.
    if (consumed?.opened_at) {
      const t = shutterAt.getTime();
      shutterInSession = t >= Date.parse(consumed.opened_at) - SESSION_SLACK_MS &&
        t <= now.getTime() + SESSION_SLACK_MS;
    }
  }

  // App Attest needs the live session's nonce; offline captures stay unavailable (pending at best).
  let attest: AttestState = 'unavailable';
  const appAttest = parseAppAttest(form.get('app_attest'));
  if (appAttest && nonce) {
    attest = appAttest === 'malformed' ? 'invalid' : await deps.verifyAttest({
      userId: user.id,
      keyId: appAttest.key_id,
      assertion: appAttest.assertion,
      // The assertion covers the image and every signal, so a proxy cannot rewrite the fix.
      // The app builds the same string in app/src/lib/capture/attest.ts (buildClientData).
      clientData: `${nonce}${imageSha}${signalsSha}`,
    });
  }

  const [behavior] = await deps.rpc<
    Array<{
      captures_last_hour: number;
      captures_last_10_min: number;
      last_captured_at: string | null;
      last_lat: number | null;
      last_lng: number | null;
      account_created_at: string | null;
      image_seen: boolean;
    }>
  >('capture_behavior', { p_user_id: user.id, p_image_sha256: imageSha });

  let speed: number | null = null;
  if (behavior?.last_captured_at && behavior.last_lat != null && behavior.last_lng != null) {
    const d = haversineM(behavior.last_lat, behavior.last_lng, signals.fix.lat, signals.fix.lng);
    speed = speedKmh(d, (shutterAt.getTime() - Date.parse(behavior.last_captured_at)) / 1000);
  }

  const rows = await deps.rpc<CandidateRow[]>('capture_candidates', {
    lat: signals.fix.lat,
    lng: signals.fix.lng,
    accuracy_m: signals.fix.accuracy_m,
  });
  const nearestVenue = rows.find((r) => r.venue_id) ?? null;
  const venueProhibited = rows.length > 0 && rows.every((r) => r.photo_policy === 'prohibited');

  // Embed only when the capture can still pass, to save the model call.
  let model: string | null = null;
  let vector: string | null = null;
  let candidates: Candidate[] = rows.map((r) => ({
    workId: r.work_id,
    distanceM: r.distance_m,
    radiusM: r.radius_m,
    similarity: null,
  }));
  let globalBest: { workId: string; similarity: number; inGeofence: boolean } | null = null;
  let embedderDown = false;
  const preFail = signals.fix.mocked || ['missing', 'used', 'expired'].includes(session) || behavior?.image_seen ||
    venueProhibited || !shutterInSession || (behavior?.captures_last_hour ?? 0) >= MAX_PER_HOUR || attest === 'invalid';
  if (!preFail) {
    const emb = await deps.embed(jpeg).catch(() => null);
    if (!emb) {
      embedderDown = true;
    } else {
      model = emb.model;
      vector = `[${emb.embedding.join(',')}]`;
      if (rows.length > 0) {
        const sims = await deps.rpc<Array<{ work_id: string; similarity: number }>>('match_embeddings', {
          query: vector,
          work_ids: rows.map((r) => r.work_id),
          p_model: model,
        });
        const bySim = new Map(sims.map((s) => [s.work_id, s.similarity]));
        candidates = candidates.map((c) => ({ ...c, similarity: bySim.get(c.workId) ?? null }));
      }
      const best = Math.max(-1, ...candidates.map((c) => c.similarity ?? -1));
      if (best < 0.7) {
        const g = await deps.rpc<Array<{ work_id: string; similarity: number }>>('match_global', {
          query: vector,
          p_model: model,
        });
        if (g[0]) {
          globalBest = {
            workId: g[0].work_id,
            similarity: g[0].similarity,
            inGeofence: rows.some((r) => r.work_id === g[0].work_id),
          };
        }
      }
    }
  }

  const accountAgeH = behavior?.account_created_at
    ? (now.getTime() - Date.parse(behavior.account_created_at)) / 3600000
    : 0;
  let result = scoreCapture({
    candidates,
    accuracyM: signals.fix.accuracy_m,
    mocked: !!signals.fix.mocked,
    session,
    attest,
    uploadDelayS: delayS,
    motion: signals.motion
      ? { samples: signals.motion.samples, accelStd: signals.motion.accel_std, gyroRms: signals.motion.gyro_rms }
      : null,
    imageSeen: !!behavior?.image_seen,
    capturesLastHour: behavior?.captures_last_hour ?? 0,
    capturesLast10Min: behavior?.captures_last_10_min ?? 0,
    accountAgeH,
    speedKmhSinceLast: speed,
    venueProhibited,
    globalBest,
    shutterInSession,
    trustedTester: deps.isTrustedTester(user.id),
    fixAgeS: fixAgeSeconds(signals.fix.at, shutterAt),
  });
  if (embedderDown && !result.reasons.some((r) => HARD_FAILS.has(r))) {
    // Not the user's fault: keep it pending and re-score later. The aimed-at
    // work is kept only if it is one of the public candidates here.
    const hint = rows.some((r) => r.work_id === signals.work_id) ? signals.work_id ?? null : null;
    result = { ...result, status: 'pending', workId: hint, reasons: ['embedder_unavailable'] };
  }

  // A replayed image would collide with the stored hash; record it under a salted hash.
  const storedSha = result.reasons[0] === 'replayed_image' ? `${imageSha}:replay:${crypto.randomUUID()}` : imageSha;
  const captureVenue = rows.find((r) => r.work_id === result.workId)?.venue_id ?? nearestVenue?.venue_id ?? null;

  const keepPhoto = result.status !== 'rejected';
  const photoPath = keepPhoto ? `${user.id}/${crypto.randomUUID()}.jpg` : null;
  if (photoPath) await deps.uploadPhoto(photoPath, jpeg);

  type Recorded = {
    capture_id: string;
    captured_on: string;
    points: number;
    repeat: boolean;
    status: string;
    /** Captures that have scored at this place today, this one included (at most 5). */
    place_scored: number;
  };
  let rec: Recorded;
  try {
    [rec] = await deps.rpc<Recorded[]>('record_capture', {
      p_user_id: user.id,
      p_work_id: result.workId,
      p_venue_id: captureVenue,
      p_session_id: session === 'offline' ? null : signals.session_id,
      p_captured_at: shutterAt.toISOString(),
      p_status: result.status,
      p_score: result.score,
      p_reasons: result.reasons,
      p_signals: {
        parts: result.parts,
        session,
        attest,
        upload_delay_s: Math.round(delayS),
        accuracy_m: signals.fix.accuracy_m,
        motion: signals.motion ?? null,
        candidates: rows.length,
        hint_work_id: signals.work_id ?? null,
      },
      p_image_sha256: storedSha,
      p_model: model,
      p_flash_fired: !!signals.flash_fired,
      p_lat: signals.fix.lat,
      p_lng: signals.fix.lng,
      p_accuracy_m: signals.fix.accuracy_m,
      p_photo_path: photoPath,
    });
  } catch (e) {
    if (photoPath) await deps.removePhoto(photoPath).catch(() => {});
    console.error('record_capture failed', e instanceof Error ? e.message : e);
    return json(500, { error: 'internal' });
  }
  // The database has the last word (it re-checks the hourly cap under a lock).
  if (rec.status === 'rejected' && result.status !== 'rejected') {
    result = { ...result, status: 'rejected', reasons: ['rate_limited'] };
    if (photoPath) await deps.removePhoto(photoPath).catch(() => {});
  }

  // Works not in the catalog (decided by Salar 2026-12-14): keep the image fingerprint, never the
  // photo, so the capture can verify later if the work is added at this venue. The database
  // re-checks that the stored capture is rejected for `unrecognized` alone and has a venue.
  if (vector && model && captureVenue && result.status === 'rejected' && result.reasons.join() === 'unrecognized') {
    await deps
      .rpc('save_capture_fingerprint', { p_capture_id: rec.capture_id, p_embedding: vector, p_model: model })
      .catch((e) => console.error('save_capture_fingerprint failed', e instanceof Error ? e.message : e));
  }

  const work = result.workId && result.status !== 'rejected' ? await deps.workSummary(result.workId) : null;
  return json(200, {
    capture_id: rec.capture_id,
    status: result.status,
    score: result.score,
    reasons: result.reasons,
    work: work &&
      { id: work.id, title: work.title, artist_display: work.artist_display, date_display: work.date_display },
    place: work?.venue_id
      ? { venue_id: work.venue_id, name: work.venue_name }
      : work
      ? { venue_id: null, name: work.title }
      : nearestVenue
      ? { venue_id: nearestVenue.venue_id, name: nearestVenue.venue_name }
      : null,
    captured_on: rec.captured_on,
    points: rec.points,
    place_scored: rec.place_scored ?? 0,
    repeat: rec.repeat,
    sensitive: work ? work.sensitivity !== 'none' : false,
  });
}
