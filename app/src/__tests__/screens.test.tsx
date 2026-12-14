import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import CaptureScreen from '@/app/(tabs)/capture';
import ExploreScreen from '@/app/(tabs)/explore';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import SocialScreen from '@/app/(tabs)/social';
import WorkScreen from '@/app/work/[id]';
import { TAB_ORDER } from '@/components/app-tabs';
import { FALLBACK_BRIEF } from '@/lib/brief/fallback';

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'undetermined' }),
  requestForegroundPermissionsAsync: jest.fn().mockResolvedValue({ status: 'denied' }),
  getCurrentPositionAsync: jest.fn(),
  Accuracy: { Balanced: 3 },
}));
jest.mock('@/components/works-map', () => ({ hasMapboxToken: false, WorksMap: () => null }));
jest.mock('@/lib/supabase', () => ({ getSupabase: () => null }));

const routes = {
  index: HomeScreen,
  explore: ExploreScreen,
  capture: CaptureScreen,
  social: SocialScreen,
  profile: ProfileScreen,
  'work/[id]': WorkScreen,
};

async function open(path: string) {
  await renderRouter(routes, { initialUrl: path });
  await act(async () => {});
}

it('tab order matches the spec', () => {
  expect(TAB_ORDER).toEqual(['index', 'explore', 'capture', 'social', 'profile']);
});

it('Home opens on the daily brief with credit line and evidence wording', async () => {
  await open('/');
  expect(screen.getByTestId('daily-brief')).toBeTruthy();
  expect(screen.getByTestId('brief-credit')).toHaveTextContent(/CC0, Met Open Access/);
  expect(screen.getByText(/Reported on view at The Met Fifth Avenue/)).toBeTruthy();
  expect(screen.getByText(`“${FALLBACK_BRIEF.body}”`)).toBeTruthy();
  expect(screen.getByTestId('home-use-location')).toBeTruthy();
});

it('Home never asks for location on open', async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Location = require('expo-location');
  Location.requestForegroundPermissionsAsync.mockClear();
  await open('/');
  expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
});

it('Explore lists works with a Map / List switch', async () => {
  await open('/explore');
  expect(screen.getByTestId('explore-list')).toBeTruthy();
  expect((await screen.findAllByTestId(/^explore-work-/)).length).toBeGreaterThan(0);
});

it('Capture explains location before anything else and hides the camera until it ships', async () => {
  await open('/capture');
  expect(screen.getByTestId('capture-use-location')).toBeTruthy();
  expect(screen.getByTestId('camera-soon')).toBeTruthy();
  expect(screen.queryByTestId('open-camera')).toBeNull();
});

it('Social shows only activity older than 24 hours, by venue and day', async () => {
  await open('/social');
  expect(screen.getByText(/Only people you approve/)).toBeTruthy();
  expect(screen.queryByText(/\d{1,2}:\d{2}/)).toBeNull();
  // The preview's 7-hour-old capture of The Harvesters is held back.
  expect(screen.queryByText('The Harvesters')).toBeNull();
});

it('Profile shows Your eye without time claims, and venues not points', async () => {
  await open('/profile');
  expect(screen.getByTestId('your-eye')).toHaveTextContent(/You keep returning to/);
  expect(screen.getByTestId('profile-venues')).toHaveTextContent(/never your exact spot/);
});

it('work detail uses evidence wording and shows the license', async () => {
  await open('/work/met-437980');
  expect(screen.getByText('Reported on view at The Met Fifth Avenue')).toBeTruthy();
  expect(screen.getByText(/Image: CC0, Met Open Access/)).toBeTruthy();
  expect(screen.queryByText(/verified|authentic/i)).toBeNull();
});

it('work detail refuses works that are not public', async () => {
  await open('/work/does-not-exist');
  expect(screen.getByText(/not on public view/)).toBeTruthy();
});
