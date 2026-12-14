import { File } from 'expo-file-system';

import { getSupabase } from '@/lib/supabase';

import type { AppAttestField, RegisterOutcome } from './attest';
import type { CaptureSession, CaptureSignals, VerifyResponse } from './types';

export class CaptureError extends Error {
  constructor(
    message: string,
    readonly offline = false,
  ) {
    super(message);
  }
}

function functionsUrl(name: string): string {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL;
  if (!base) throw new CaptureError('Capture is not configured in this build.');
  return `${base.replace(/\/$/, '')}/functions/v1/${name}`;
}

async function authHeaders(): Promise<Record<string, string>> {
  const supabase = getSupabase();
  const token = supabase ? (await supabase.auth.getSession()).data.session?.access_token : null;
  if (!token) throw new CaptureError('Sign in to capture.');
  return { authorization: `Bearer ${token}`, apikey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '' };
}

async function post(name: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(functionsUrl(name), { method: 'POST', ...init });
  } catch {
    throw new CaptureError('No connection.', true);
  }
}

export async function startCaptureSession(): Promise<CaptureSession> {
  const res = await post('capture-session', { headers: await authHeaders() });
  if (!res.ok) throw new CaptureError(`Could not open the camera session (${res.status}).`);
  return res.json();
}

/** The signed-in user's id, or null. */
export async function currentUserId(): Promise<string | null> {
  const supabase = getSupabase();
  return supabase ? ((await supabase.auth.getSession()).data.session?.user.id ?? null) : null;
}

/** Registers an attested App Attest key (register-attest). 'rejected' means start over with a new key. */
export async function registerAttestKey(body: {
  key_id: string;
  attestation: string;
  session_id: string;
}): Promise<RegisterOutcome> {
  const res = await post('register-attest', {
    headers: { ...(await authHeaders()), 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (res.ok) return 'ok';
  const error = ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
  return res.status === 400 || error === 'key_registered_to_another_account' ? 'rejected' : 'retry';
}

/**
 * Uploads the re-encoded JPEG and signals; the server scores and records the capture.
 * `attest` signs the exact signals string being sent (iOS App Attest); it may return null.
 */
export async function submitCapture(
  photoUri: string,
  signals: CaptureSignals,
  attest?: (rawSignals: string) => Promise<AppAttestField | null>,
): Promise<VerifyResponse> {
  const rawSignals = JSON.stringify(signals);
  const appAttest = attest ? await attest(rawSignals).catch(() => null) : null;
  const form = new FormData();
  // An expo-file-system File, not React Native's { uri, name, type } descriptor: since SDK 58
  // the global fetch is expo/fetch, which throws on descriptors ("Unsupported FormDataPart"),
  // and that error looked like no connection, so every capture was queued.
  form.append('photo', new File(photoUri) as unknown as Blob);
  form.append('signals', rawSignals);
  // Its own field: the assertion covers a hash of `signals`, so it cannot sit inside it.
  if (appAttest) form.append('app_attest', JSON.stringify(appAttest));
  const res = await post('verify-capture', { headers: await authHeaders(), body: form });
  if (!res.ok) throw new CaptureError(`Verification failed (${res.status}).`);
  return res.json();
}
