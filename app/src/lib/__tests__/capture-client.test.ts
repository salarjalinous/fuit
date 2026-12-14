import { CaptureError, submitCapture } from '@/lib/capture/client';
import type { CaptureSignals } from '@/lib/capture/types';

jest.mock('expo-file-system', () => ({
  File: class {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    get name() {
      return this.uri.split('/').pop();
    }
    get type() {
      return 'image/jpeg';
    }
    async bytes() {
      return new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    }
  },
}));
jest.mock('@/lib/supabase', () => ({
  getSupabase: () => ({ auth: { getSession: async () => ({ data: { session: { access_token: 't' } } }) } }),
}));

const signals: CaptureSignals = {
  session_id: null,
  work_id: null,
  shutter_at: '2027-01-14T15:00:00Z',
  fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 12, at: '2027-01-14T14:59:59Z', mocked: false },
  motion: null,
  flash_fired: false,
};

type Part = [string, unknown];
const parts = (body: unknown): Part[] => (body as { _parts: Part[] })._parts;

// React Native's FormData (with Expo's patch) keeps each value as given; Node's would stringify it.
class RecordingFormData {
  _parts: Part[] = [];
  append(name: string, value: unknown) {
    this._parts.push([name, value]);
  }
}
const realFormData = global.FormData;
beforeAll(() => {
  global.FormData = RecordingFormData as unknown as typeof FormData;
});
afterAll(() => {
  global.FormData = realFormData;
});

let fetchMock: jest.Mock;
beforeEach(() => {
  process.env.EXPO_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  fetchMock = jest.fn(async () => ({ ok: true, json: async () => ({ status: 'pending' }) }));
  global.fetch = fetchMock as unknown as typeof fetch;
});

it('sends the photo as an expo-file-system File, which expo/fetch can encode', async () => {
  await submitCapture('file:///cache/ImageManipulator/abc.jpg', signals);
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://example.supabase.co/functions/v1/verify-capture');
  const photo = parts(init.body).find(([name]) => name === 'photo')![1] as { uri: string; bytes?: unknown };
  // expo/fetch only encodes parts that are strings, Blobs, or have bytes(); a bare { uri } throws.
  expect(typeof photo.bytes).toBe('function');
  expect(photo.uri).toBe('file:///cache/ImageManipulator/abc.jpg');
  expect(parts(init.body).find(([name]) => name === 'signals')![1]).toBe(JSON.stringify(signals));
});

it('adds the App Attest assertion as its own field over the exact signals string', async () => {
  const attest = jest.fn(async () => ({ key_id: 'k', assertion: 'a' }));
  await submitCapture('file:///cache/ImageManipulator/abc.jpg', signals, attest);
  expect(attest).toHaveBeenCalledWith(JSON.stringify(signals));
  const field = parts(fetchMock.mock.calls[0][1].body).find(([name]) => name === 'app_attest')![1];
  expect(JSON.parse(field as string)).toEqual({ key_id: 'k', assertion: 'a' });
});

it('reports a thrown fetch as offline, and a server error as not offline', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  await expect(submitCapture('file:///cache/a.jpg', signals)).rejects.toMatchObject({ offline: true });
  fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
  const e = await submitCapture('file:///cache/a.jpg', signals).catch((x) => x);
  expect(e).toBeInstanceOf(CaptureError);
  expect(e.offline).toBe(false);
});
