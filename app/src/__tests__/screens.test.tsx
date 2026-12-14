import { act, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import CaptureScreen from '@/app/(tabs)/capture';
import ExploreScreen from '@/app/(tabs)/explore';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import SocialScreen from '@/app/(tabs)/social';
import ExhibitScreen from '@/app/exhibit/[id]';
import AddWorksScreen from '@/app/exhibit/add';
import NewExhibitScreen from '@/app/exhibit/new';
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

const auth: { session: unknown; profile: unknown } = { session: null, profile: null };
jest.mock('@/lib/auth/session', () => ({ useSession: () => auth.session }));
jest.mock('@/lib/auth/profile', () => ({ useProfile: () => ({ profile: auth.profile, reload: () => {} }) }));

// The signed-in user's own rows, as the data hooks return them.
type Cap = import('@/lib/data/my-captures').MyCapture;
const cap = (
  id: string,
  title: string,
  venueName: string,
  dateText: string,
  kind: Cap['work']['kind'] = 'painting',
): Cap => ({
  id,
  capturedOn: new Date(),
  points: 40,
  reaction: 'moved',
  work: {
    id: `w-${id}`,
    title,
    artist: null,
    dateText,
    kind,
    imageUrl: null,
    imageLicense: null,
    sensitivity: 'none',
    venueName,
  },
});
const data: { captures: Cap[] | undefined; exhibit: unknown } = { captures: [], exhibit: null };
jest.mock('@/lib/data/my-captures', () => ({
  ...jest.requireActual('@/lib/data/my-captures'),
  useMyCaptures: () => ({ captures: auth.session ? data.captures : undefined, signedIn: !!auth.session }),
}));
jest.mock('@/lib/data/exhibits', () => ({
  ...jest.requireActual('@/lib/data/exhibits'),
  useMyExhibits: () => (auth.session ? [] : undefined),
  loadExhibit: () => Promise.resolve(data.exhibit),
}));

beforeEach(() => {
  data.captures = [
    cap('c1', 'Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c2', 'Wheat Field with Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c3', 'The Harvesters', 'The Met Fifth Avenue', '1565'),
    cap('c4', 'Bethesda Fountain', 'Central Park', '1873', 'sculpture'),
    cap('c5', 'Irises', 'The Met Fifth Avenue', '1890'),
  ];
  data.exhibit = null;
  auth.session = { user: { id: 'u1' } };
  auth.profile = { id: 'u1', username: 'salar', memberSince: '2026-12-13T20:00:00Z' };
});

const routes = {
  index: HomeScreen,
  explore: ExploreScreen,
  capture: CaptureScreen,
  social: SocialScreen,
  profile: ProfileScreen,
  'work/[id]': WorkScreen,
  'exhibit/new': NewExhibitScreen,
  'exhibit/[id]': ExhibitScreen,
  'exhibit/add': AddWorksScreen,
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

it('Capture explains location first and offers the in-app camera', async () => {
  await open('/capture');
  expect(screen.getByTestId('capture-use-location')).toBeTruthy();
  expect(screen.getByTestId('open-camera')).toBeTruthy();
  expect(screen.queryByTestId('camera-soon')).toBeNull();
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

it('Profile shows the signed-in username and member since', async () => {
  await open('/profile');
  expect(screen.getByTestId('profile-header')).toHaveTextContent(/salar/);
  expect(screen.getByTestId('profile-header')).toHaveTextContent(/fuit hic since December 2026/);
});

it('signed out, Profile and Social offer sign-in and Social shows no feed', async () => {
  auth.session = null;
  auth.profile = null;
  await open('/profile');
  expect(screen.getByTestId('profile-sign-in')).toBeTruthy();
  await open('/social');
  expect(screen.getByTestId('social-sign-in')).toBeTruthy();
  expect(screen.queryByTestId('social-feed')).toBeNull();
});

it('signed in with no captures, Home and Profile show empty states, not samples', async () => {
  data.captures = [];
  await open('/profile');
  expect(screen.getByTestId('profile-empty')).toBeTruthy();
  expect(screen.queryByTestId('profile-captures')).toBeNull();
  expect(screen.queryByText(/Sample/)).toBeNull();
  await open('/');
  expect(screen.getByTestId('home-recent-empty')).toBeTruthy();
  expect(screen.getByText('Your first capture starts a streak.')).toBeTruthy();
});

it("signed in, Profile counts the user's own captures and points", async () => {
  await open('/profile');
  expect(screen.getByText(/5 captures · 200 points/)).toBeTruthy();
  expect(screen.getByTestId('profile-venues')).toHaveTextContent(/Central Park/);
});

it('signed out, Home and Profile label the sample logbook', async () => {
  auth.session = null;
  auth.profile = null;
  await open('/profile');
  expect(screen.getByText(/Sample logbook/)).toBeTruthy();
  await open('/');
  expect(screen.getByTestId('home-recent')).toHaveTextContent(/Sample data for now/);
});

const exhibitFixture = {
  id: 'e1',
  title: 'Trees',
  intro: 'Cypresses and wheat.',
  visibility: 'link',
  shareToken: 'a'.repeat(24),
  items: [
    {
      captureId: 'c1',
      position: 0,
      note: 'Flames',
      work: { ...cap('c1', 'Cypresses', 'The Met Fifth Avenue', '1889').work, artist: 'Vincent van Gogh' },
    },
    {
      captureId: 'c4',
      position: 1,
      note: null,
      work: { ...cap('c4', 'Mummy mask', 'The Met Fifth Avenue', '100').work, sensitivity: 'human_remains' },
    },
  ],
};

it('the exhibit editor lists works in order with notes and the share switch', async () => {
  data.exhibit = exhibitFixture;
  await open('/exhibit/e1');
  expect(await screen.findByTestId('exhibit-item-c1')).toHaveTextContent(/Cypresses/);
  expect(screen.getByTestId('exhibit-item-c4')).toHaveTextContent(/Left out of the shared view/);
  expect(screen.getByTestId('exhibit-share-switch').props.value).toBe(true);
  expect(screen.getByTestId('exhibit-share-send')).toBeTruthy();
  expect(screen.getByText(/Never your photos or the days/)).toBeTruthy();
});

it('adding works offers only verified captures not already hung', async () => {
  data.exhibit = exhibitFixture;
  await open('/exhibit/add?id=e1');
  expect(await screen.findByTestId('pick-c2')).toBeTruthy();
  expect(screen.queryByTestId('pick-c1')).toBeNull();
  expect(screen.queryByTestId('pick-c4')).toBeNull();
});

it('a new exhibit starts with a title', async () => {
  await open('/exhibit/new');
  expect(screen.getByTestId('exhibit-title-input')).toBeTruthy();
  expect(screen.getByText(/private until you choose to share/)).toBeTruthy();
});
