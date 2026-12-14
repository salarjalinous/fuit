import { Platform } from 'react-native';

import type { AgeBand } from '@/lib/social/api';

/**
 * Apple's Declared Age Range (iOS 26+) through expo-age-range. The user shares
 * an age range, never a birth date. On older iOS the module reports an adult
 * for everyone, so we never call it there and fall back to the plain question.
 */
export type RangeResponse = { lowerBound: number | null; upperBound: number | null };

/** Maps a declared range to our age band. Null when the range does not settle 18+. */
export function bandFromRange(r: RangeResponse): AgeBand | null {
  if (r.lowerBound != null && r.lowerBound >= 18) return '18_plus';
  if (r.upperBound != null && r.upperBound < 13) return 'under_13';
  if (r.upperBound != null && r.upperBound < 18) return '13_17';
  if (r.lowerBound != null && r.lowerBound >= 13) return '13_17';
  return null;
}

export function declaredAgeRangeSupported(os = Platform.OS, version: string | number = Platform.Version): boolean {
  if (os !== 'ios') return false;
  return Number.parseInt(String(version), 10) >= 26;
}

/**
 * Asks iOS for the user's age range. Returns the band, or 'unavailable' when the
 * device cannot answer or the user declines, so the app can ask instead.
 */
export async function askDeviceAgeBand(): Promise<AgeBand | 'unavailable'> {
  if (!declaredAgeRangeSupported()) return 'unavailable';
  try {
    // Loaded lazily: the native module exists only in builds made after it was added.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestAgeRangeAsync } = require('expo-age-range') as typeof import('expo-age-range');
    const r = await requestAgeRangeAsync({ threshold1: 13, threshold2: 18 });
    return bandFromRange(r) ?? 'unavailable';
  } catch {
    return 'unavailable';
  }
}
