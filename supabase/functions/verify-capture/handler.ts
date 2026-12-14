// verify-capture: score a capture with The Line and record it.
// Contract: docs/specs/capture.md section 4. All I/O goes through `Deps`, so
// the flow is tested without a network.

import { isJpeg, sha256Hex, stripJpegMetadata } from '../_shared/jpeg.ts';
import {
  type AttestState,
  type Candidate,
  haversineM,
  scoreCapture,
  type SessionState,
  speedKmh,
} from '../_shared/score.ts';

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const MAX_QUEUE_AGE_S = 24 * 3600;

export interface Signals {
  session_id: string | null;
  work_id?: string | null;
  shutter_at: string;
  fix: { lat: number; lng: number; accuracy_m: number; at?: string; mocked?: boolean };
  motion?: { samples: number; accel_std: number; gyro_rms: number } | null;
  flash_fired?: boolean;
  image_sha256?: string;
  app_attest?: { key_id: string; assertion: string } | null;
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
  /** 'unavailable' when the key is not registered or verification is not built yet (task C6). */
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
  if (Number.isNaN(Date.parse(s.shutter_at))) return 'shutter_at invalid';
  return s;
}

export async function handleVerify(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST') return json(405, { error: 'method' });
  const user = await deps.userFromRequest(req);
  if (!user) return json(401, { error: 'unauthorized' });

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
  const signals = parseSignals(form.get('signals'));
  if (typeof signals === 'string') return json(400, { error: signals });

  let jpeg: Uint8Array<ArrayBuffer>;
  try {
    jpeg = stripJpegMetadata(original);
  } catch {
    return json(400, { error: 'photo unreadable' });
  }
  const imageSha = await sha256Hex(original);
  const now = deps.now();
  const shutterAt = new Date(signals.shutter_at);
  const delayS = (now.getTime() - shutterAt.getTime()) / 1000;
  if (delayS > MAX_QUEUE_AGE_S) return json(422, { error: 'capture too old' });
  if (delayS < -120) return json(422, { error: 'shutter_at in the future' });

  // Camera session: live captures carry one; offline queued captures do not.
  let session: SessionState = 'offline';
  let nonce: string | null = null;
  if (signals.session_id) {
    nonce = await deps.rpc<string | null>('session_nonce', { p_session_id: signals.session_id, p_user_id: user.id });
    session = (await deps.rpc<string>('consume_capture_session', {
      p_session_id: signals.session_id,
      p_user_id: user.id,
    })) as SessionState;
  }

  let attest: AttestState = 'unavailable';
  if (signals.app_attest && nonce) {
    attest = await deps.verifyAttest({
      userId: user.id,
      keyId: signals.app_attest.key_id,
      assertion: signals.app_attest.assertion,
      clientData: `${nonce}${imageSha}`,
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
  let candidates: Candidate[] = rows.map((r) => ({
    workId: r.work_id,
    distanceM: r.distance_m,
    radiusM: r.radius_m,
    similarity: null,
  }));
  let globalBest: { workId: string; similarity: number; inGeofence: boolean } | null = null;
  let embedderDown = false;
  const preFail = signals.fix.mocked || ['missing', 'used', 'expired'].includes(session) || behavior?.image_seen ||
    venueProhibited;
  if (!preFail) {
    const emb = await deps.embed(jpeg).catch(() => null);
    if (!emb) {
      embedderDown = true;
    } else {
      model = emb.model;
      const vector = `[${emb.embedding.join(',')}]`;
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
  });
  if (embedderDown) {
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

  const [rec] = await deps.rpc<Array<{ capture_id: string; captured_on: string; points: number; repeat: boolean }>>(
    'record_capture',
    {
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
    },
  );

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
    repeat: rec.repeat,
    sensitive: work ? work.sensitivity !== 'none' : false,
  });
}
