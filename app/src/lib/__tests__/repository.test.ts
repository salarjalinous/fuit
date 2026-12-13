// EXPO_PUBLIC_* env vars are inlined at build time, so tests swap the client itself.
const mockRpc = jest.fn();
let mockConfigured = false;
jest.mock('@/lib/supabase', () => ({
  getSupabase: () => (mockConfigured ? { rpc: mockRpc } : null),
}));

// eslint-disable-next-line import/first -- must follow jest.mock
import { getNearbyWorks, type NearbyWorkRow } from '@/lib/works/repository';

const MET = { latitude: 40.779412, longitude: -73.963187 };

const row = (over: Partial<NearbyWorkRow>): NearbyWorkRow => ({
  id: 'a',
  title: 'A',
  artist_display: null,
  date_display: null,
  object_kind: 'painting',
  venue_name: 'The Met Fifth Avenue',
  latitude: 40.7794,
  longitude: -73.9632,
  display_status: 'on_view',
  copyright_status: 'public_domain',
  sensitivity: 'none',
  image_url: null,
  image_license: null,
  source_name: 'met',
  source_url: null,
  distance_m: 12,
  ...over,
});

afterEach(() => {
  mockConfigured = false;
  mockRpc.mockReset();
});

it('uses the sample catalog when Supabase is not configured', async () => {
  const r = await getNearbyWorks(MET, 500);
  expect(r.source).toBe('sample');
  expect(r.works.length).toBeGreaterThan(0);
  expect(mockRpc).not.toHaveBeenCalled();
});

describe('with Supabase configured', () => {
  beforeEach(() => {
    mockConfigured = true;
  });

  it('sends a coarsened center and a capped radius', async () => {
    mockRpc.mockResolvedValue({ data: [], error: null });
    await getNearbyWorks(MET, 50_000);
    expect(mockRpc).toHaveBeenCalledWith('nearby_works', { lat: 40.779, lng: -73.963, radius_m: 5_000 });
  });

  it('drops any non-public row the server returns', async () => {
    mockRpc.mockResolvedValue({
      data: [row({ id: 'ok' }), row({ id: 'leak', display_status: 'private' })],
      error: null,
    });
    const r = await getNearbyWorks(MET, 500);
    expect(r.works.map((w) => w.id)).toEqual(['ok']);
    expect(r.works[0].location).toEqual({ latitude: 40.7794, longitude: -73.9632 });
  });

  it('surfaces RPC errors', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await expect(getNearbyWorks(MET, 500)).rejects.toThrow('nearby_works failed: boom');
  });
});
