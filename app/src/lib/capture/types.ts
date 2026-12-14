/** Contract with the verify-capture Edge Function (docs/specs/capture.md section 4). */

export type CaptureStatus = 'verified' | 'pending' | 'rejected';

export type CaptureSignals = {
  session_id: string | null;
  work_id: string | null;
  shutter_at: string;
  fix: { lat: number; lng: number; accuracy_m: number; at: string; mocked: boolean };
  motion: MotionSummary | null;
  flash_fired: boolean;
};

export type MotionSummary = { samples: number; accel_std: number; gyro_rms: number };

export type VerifyResponse = {
  capture_id: string;
  status: CaptureStatus;
  score: number;
  reasons: string[];
  work: { id: string; title: string; artist_display: string | null; date_display: string | null } | null;
  place: { venue_id: string | null; name: string } | null;
  captured_on: string;
  points: number;
  /** Captures that have scored at this place today, this one included (at most 5). Missing from older servers. */
  place_scored?: number;
  repeat: boolean;
  sensitive: boolean;
};

export type CaptureSession = { session_id: string; nonce: string; expires_at: string };
