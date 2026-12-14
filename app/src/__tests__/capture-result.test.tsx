import { act, fireEvent, render, screen } from '@testing-library/react-native';

import CaptureResultScreen, { STAMP_BEAT_MS } from '@/app/capture-result';
import { CaptureError, submitCapture } from '@/lib/capture/client';
import { enqueueCapture, flushCaptureQueue, setQueuedNote } from '@/lib/capture/queue';

jest.mock('expo-router', () => ({
  router: { dismissAll: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
// The stamp animates with Reanimated, which has no native runtime in Jest.
jest.mock('@/components/capture/stamp', () => ({
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  FuitHicStamp: () => require('react').createElement(require('react-native').View, { testID: 'fuit-hic-stamp' }),
}));
jest.mock('@/lib/supabase', () => ({ getSupabase: () => null }));
jest.mock('@/lib/analytics', () => ({ getAnalytics: () => null, track: jest.fn() }));
jest.mock('@/lib/auth/profile', () => ({
  useProfile: () => ({ profile: { id: 'u1', username: 'salar', memberSince: '2026-12-13T20:00:00Z' }, reload: () => {} }),
}));
const mockCapture = {
  uri: 'file:///cache/ImageManipulator/1.jpg',
  signals: {
    session_id: null,
    work_id: null,
    shutter_at: '2027-01-14T15:00:00Z',
    fix: { lat: 40.7794, lng: -73.9632, accuracy_m: 12, at: '2027-01-14T15:00:00Z', mocked: false },
    motion: null,
    flash_fired: false,
  },
};
jest.mock('react-native-safe-area-context', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('@/lib/capture/handoff', () => ({ takePendingCapture: () => mockCapture }));
jest.mock('@/lib/capture/client', () => ({ ...jest.requireActual('@/lib/capture/client'), submitCapture: jest.fn() }));
jest.mock('@/lib/capture/queue', () => ({
  enqueueCapture: jest.fn(),
  flushCaptureQueue: jest.fn(),
  sessionUserId: jest.fn(async () => null),
  setQueuedNote: jest.fn(),
}));

const submit = submitCapture as jest.Mock;
const enqueue = enqueueCapture as jest.Mock;

beforeEach(() => jest.clearAllMocks());

async function open() {
  await render(<CaptureResultScreen />);
  await act(async () => {});
}

it('queues the camera photo when there is no connection and says so calmly', async () => {
  submit.mockRejectedValueOnce(new CaptureError('No connection.', true));
  enqueue.mockResolvedValueOnce({ id: 'q1' });
  await open();
  expect(enqueue).toHaveBeenCalledWith(mockCapture, 'u1');
  expect(screen.getByTestId('capture-queued')).toBeTruthy();
  expect(screen.getByText('Saved')).toBeTruthy();
  const body = screen.getByText(/back online/);
  expect(body.props.children).not.toMatch(/[!\u2014]/);
  // The field note sheet opens and saves into the queued item.
  expect(screen.getByTestId('field-note-sheet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Moved me'));
  await fireEvent.press(screen.getByText('Save note'));
  expect(setQueuedNote).toHaveBeenCalledWith('q1', { reaction: 'moved', feelings: [], body: '' });
});

it('falls back to the offline message when the photo cannot be queued', async () => {
  submit.mockRejectedValueOnce(new CaptureError('No connection.', true));
  enqueue.mockRejectedValueOnce(new Error('disk full'));
  await open();
  expect(screen.getByText('No connection')).toBeTruthy();
});

it('does not queue after a server error', async () => {
  submit.mockRejectedValueOnce(new CaptureError('Verification failed (500).'));
  await open();
  expect(enqueue).not.toHaveBeenCalled();
  expect(screen.getByText('Something went wrong')).toBeTruthy();
});

it('sends waiting captures after one goes through', async () => {
  submit.mockResolvedValueOnce({
    capture_id: 'c1',
    status: 'verified',
    score: 0.9,
    reasons: [],
    work: null,
    place: { venue_id: 'v1', name: 'The Met Fifth Avenue' },
    captured_on: '2027-01-14',
    points: 10,
    repeat: false,
    sensitive: false,
  });
  await open();
  expect(flushCaptureQueue).toHaveBeenCalledTimes(1);
  expect(enqueue).not.toHaveBeenCalled();
});

it('lets the stamp land before the field note slides over it', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
  try {
    submit.mockResolvedValueOnce({
      capture_id: 'c2',
      status: 'pending',
      score: 0.6,
      reasons: ['image_partial'],
      work: null,
      place: { venue_id: 'v1', name: 'The Met Fifth Avenue' },
      captured_on: '2027-01-14',
      points: 0,
      repeat: false,
      sensitive: false,
    });
    await open();
    expect(screen.getByTestId('fuit-hic-stamp')).toBeTruthy();
    expect(screen.queryByTestId('field-note-sheet')).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(STAMP_BEAT_MS);
    });
    expect(screen.getByTestId('field-note-sheet')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});
