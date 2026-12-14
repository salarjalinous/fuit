import type { MotionSummary } from './types';

type Vec = { x: number; y: number; z: number };

/**
 * Reduces the motion trace recorded while the camera is open to three numbers.
 * A hand-held phone shows small, constant jitter; a phone on a table or an
 * emulator shows almost none. Raw samples never leave the device.
 */
export function summarizeMotion(accel: Vec[], gyro: Vec[]): MotionSummary | null {
  if (accel.length === 0) return null;
  const mags = accel.map((a) => Math.hypot(a.x, a.y, a.z));
  const mean = mags.reduce((s, v) => s + v, 0) / mags.length;
  const variance = mags.reduce((s, v) => s + (v - mean) ** 2, 0) / mags.length;
  const gyroRms = gyro.length
    ? Math.sqrt(gyro.reduce((s, g) => s + g.x * g.x + g.y * g.y + g.z * g.z, 0) / gyro.length)
    : 0;
  const round = (x: number) => Math.round(x * 10000) / 10000;
  return { samples: accel.length, accel_std: round(Math.sqrt(variance)), gyro_rms: round(gyroRms) };
}

/** Keeps the last `max` samples. */
export function pushBounded<T>(list: T[], item: T, max = 60): void {
  list.push(item);
  if (list.length > max) list.splice(0, list.length - max);
}
