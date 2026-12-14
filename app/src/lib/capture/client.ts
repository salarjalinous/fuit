import { getSupabase } from '@/lib/supabase';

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

/** Uploads the re-encoded JPEG and signals; the server scores and records the capture. */
export async function submitCapture(photoUri: string, signals: CaptureSignals): Promise<VerifyResponse> {
  const form = new FormData();
  // React Native's FormData accepts a { uri, name, type } file descriptor.
  form.append('photo', { uri: photoUri, name: 'capture.jpg', type: 'image/jpeg' } as unknown as Blob);
  form.append('signals', JSON.stringify(signals));
  const res = await post('verify-capture', { headers: await authHeaders(), body: form });
  if (!res.ok) throw new CaptureError(`Verification failed (${res.status}).`);
  return res.json();
}
