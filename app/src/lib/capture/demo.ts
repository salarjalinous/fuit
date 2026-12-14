import type { VerifyResponse } from './types';

/**
 * Fixed results for design review in development builds only
 * (`/capture-result?demo=verified`). Never used in production.
 */
const base: VerifyResponse = {
  capture_id: 'demo',
  status: 'verified',
  score: 0.91,
  reasons: ['image_strong', 'inside_geofence'],
  work: { id: 'demo', title: 'Wheat Field with Cypresses', artist_display: 'Vincent van Gogh', date_display: '1889' },
  place: { venue_id: 'demo', name: 'The Met Fifth Avenue' },
  captured_on: '2027-01-14',
  points: 20,
  place_scored: 1,
  repeat: false,
  sensitive: false,
};

export const DEMO_RESULTS: Record<string, VerifyResponse> = {
  verified: base,
  note: base,
  pending: { ...base, status: 'pending', score: 0.66, points: 0, reasons: ['image_partial', 'indoor_mode'] },
  rejected: { ...base, status: 'rejected', score: 0, points: 0, reasons: ['unrecognized'], work: null },
  sensitive: {
    ...base,
    points: 0,
    sensitive: true,
    work: { id: 'demo2', title: 'Coffin of Khnumhotep', artist_display: null, date_display: 'ca. 1950-1900 B.C.' },
  },
};
