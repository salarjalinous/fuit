import type { CaptureSignals } from './types';

/**
 * Hands the photo from the camera to the result screen in memory, never
 * through route params, so a deep link cannot make the app upload some other
 * file as a capture (in-app camera only).
 */
type Pending = { uri: string; signals: CaptureSignals };
let pending: Pending | null = null;

export function setPendingCapture(p: Pending): void {
  pending = p;
}

/** Returns the capture once; later calls get null. */
export function takePendingCapture(): Pending | null {
  const p = pending;
  pending = null;
  return p;
}
