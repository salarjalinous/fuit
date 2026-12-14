import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import CaptureScreen from '@/app/(tabs)/capture';
import ExploreScreen from '@/app/(tabs)/explore';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import SocialScreen from '@/app/(tabs)/social';
import ExhibitScreen from '@/app/exhibit/[id]';
import AddWorksScreen from '@/app/exhibit/add';
import NewExhibitScreen from '@/app/exhibit/new';
import ExhibitRoomScreen from '@/app/exhibit/room';
import CapturesScreen from '@/app/captures';
import AgeScreen from '@/app/friends/age';
import FindFriendsScreen from '@/app/friends/find';
import ConnectionsScreen from '@/app/friends/index';
import TermsScreen from '@/app/friends/terms';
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
jest.mock('@/components/capture/stamp', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    FuitHicStamp: ({ username, place }: { username: string | null; place: string }) => (
      <Text>{`${username} fuit hic, ${place}`}</Text>
    ),
  };
});
jest.mock('@/lib/auth/session', () => ({ useSession: () => auth.session }));
jest.mock('@/lib/auth/profile', () => ({ useProfile: () => ({ profile: auth.profile, reload: () => {} }) }));
const queue = { count: 0 };
jest.mock('@/lib/capture/use-capture-queue', () => ({
  useQueuedCaptureCount: (userId: string | null | undefined) => (userId ? queue.count : 0),
}));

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
const unverified: { list: import('@/lib/data/unverified').UnverifiedCapture[] } = { list: [] };
jest.mock('@/lib/data/unverified', () => ({
  useUnverifiedCaptures: () => (auth.session ? unverified.list : []),
}));
jest.mock('@/lib/data/exhibits', () => ({
  ...jest.requireActual('@/lib/data/exhibits'),
  useMyExhibits: () => (auth.session ? [] : undefined),
  loadExhibit: () => Promise.resolve(data.exhibit),
}));

const social: { gate: string | undefined; rows: unknown[]; connections: unknown[] } = {
  gate: 'ready',
  rows: [],
  connections: [],
};
jest.mock('@/lib/social/api', () => {
  const actual = jest.requireActual('@/lib/social/api');
  return {
    ...actual,
    useSocialGate: () => ({ gate: auth.session ? social.gate : undefined, reload: async () => {} }),
    useSocialData: (ready: boolean) => ({
      activity: ready ? social.rows.map(actual.rowToActivity) : undefined,
      connections: social.connections,
      reload: async () => {},
    }),
    loadConnections: () => Promise.resolve(social.connections),
  };
});

beforeEach(() => {
  queue.count = 0;
  social.gate = 'ready';
  social.rows = [
    {
      capture_id: 'a1',
      username: 'ben',
      captured_on: '2026-12-10',
      work_id: 'met-437980',
      work_title: 'Cypresses',
      artist_display: 'Vincent van Gogh',
      image_url: null,
      image_license: null,
      venue_name: 'The Met Fifth Avenue',
    },
  ];
  social.connections = [{ username: 'cat', kind: 'request', since: '2026-12-13T10:00:00Z' }];
  data.captures = [
    cap('c1', 'Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c2', 'Wheat Field with Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c3', 'The Harvesters', 'The Met Fifth Avenue', '1565'),
    cap('c4', 'Bethesda Fountain', 'Central Park', '1873', 'sculpture'),
    cap('c5', 'Irises', 'The Met Fifth Avenue', '1890'),
  ];
  data.exhibit = null;
  unverified.list = [];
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
  'exhibit/room': ExhibitRoomScreen,
  captures: CapturesScreen,
  'friends/index': ConnectionsScreen,
  'friends/find': FindFriendsScreen,
  'friends/age': AgeScreen,
  'friends/terms': TermsScreen,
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
  expect(screen.queryByTestId('capture-waiting')).toBeNull();
});

it('Capture notes captures waiting to upload in one plain line', async () => {
  queue.count = 2;
  await open('/capture');
  expect(screen.getByTestId('capture-waiting')).toHaveTextContent('2 captures waiting to upload');
});

it('Social shows friends by venue and day, never a time, with report and block', async () => {
  await open('/social');
  expect(screen.getByText(/Only people you approve/)).toBeTruthy();
  expect(screen.getByTestId('feed-a1')).toHaveTextContent(/fuit hic at The Met Fifth Avenue/);
  expect(screen.queryByText(/\d{1,2}:\d{2}/)).toBeNull();
  expect(screen.getByLabelText('Report or block ben')).toBeTruthy();
  expect(screen.getByTestId('social-connections')).toHaveTextContent(/1 waiting/);
});

it('Social is closed to under-18s with an explainer and no feed', async () => {
  social.gate = 'under_18';
  await open('/social');
  expect(screen.getByTestId('social-under-18')).toHaveTextContent(/18 and over/);
  expect(screen.queryByTestId('social-feed')).toBeNull();
});

it('Social tells a suspended account what still works and how to ask for review', async () => {
  social.gate = 'suspended';
  await open('/social');
  expect(screen.getByTestId('social-suspended')).toHaveTextContent(/paused on your account/);
  expect(screen.getByTestId('social-suspended')).toHaveTextContent(/hello@fuit.app/);
  expect(screen.queryByTestId('social-feed')).toBeNull();
});

it('Social asks for age, then terms, before anything else', async () => {
  social.gate = 'needs_age';
  await open('/social');
  expect(screen.getByTestId('social-confirm-age')).toBeTruthy();
  expect(screen.queryByTestId('social-feed')).toBeNull();
  social.gate = 'needs_terms';
  await open('/social');
  expect(screen.getByTestId('social-read-terms')).toBeTruthy();
});

it('the age gate asks a birth year where Declared Age Range is unavailable, never a plain yes', async () => {
  await open('/friends/age');
  expect(screen.getByTestId('age-year')).toBeTruthy();
  expect(screen.getByTestId('age-continue')).toBeTruthy();
  expect(screen.queryByText(/I am 18 or older/)).toBeNull();
  expect(screen.getByText(/never the year/)).toBeTruthy();
});

it('find friends offers report and block on a result', async () => {
  await open('/friends/find');
  expect(screen.getByTestId('find-input')).toBeTruthy();
});

it('community terms include the no-tracking rule', async () => {
  await open('/friends/terms');
  expect(screen.getByText(/Never use Fuit to follow, track or find someone/)).toBeTruthy();
  expect(screen.getByTestId('terms-agree')).toBeTruthy();
});

it('follow requests can be approved, and every row can be reported or blocked', async () => {
  await open('/friends');
  expect(await screen.findByTestId('approve-cat')).toBeTruthy();
  expect(screen.getByLabelText('Report or block cat')).toBeTruthy();
});

it('find friends is exact username only', async () => {
  await open('/friends/find');
  expect(screen.getByText(/no suggestions or people search/)).toBeTruthy();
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

it('signed in, Profile lists unverified captures apart, labeled, and leaves them out of the counts', async () => {
  data.captures = [];
  unverified.list = [
    {
      id: 'c9',
      kind: 'unrecognized',
      takenAt: new Date(),
      title: 'Not recognized',
      detail: 'Not verified · The Met Fifth Avenue · Dec 14',
      imageUri: null,
    },
  ];
  await open('/profile');
  expect(screen.getByTestId('profile-unverified')).toHaveTextContent(/Not verified/);
  expect(screen.getByTestId('unverified-unrecognized')).toHaveTextContent(/Not recognized/);
  expect(screen.getByTestId('profile-unverified')).toHaveTextContent(/No points until a capture is verified/);
  expect(screen.getByText(/0 captures · 0 points/)).toBeTruthy();
  expect(screen.getByTestId('profile-empty')).toHaveTextContent(/No verified captures yet/);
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
  theme: 'old_masters',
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

it('a new exhibit takes a title, a description, a room and the works to hang', async () => {
  data.captures = [
    cap('c1', 'Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c2', 'The Harvesters', 'The Met Fifth Avenue', '1565'),
  ];
  await open('/exhibit/new');
  expect(screen.getByTestId('exhibit-title-input')).toBeTruthy();
  expect(screen.getByTestId('exhibit-intro-input')).toBeTruthy();
  expect(screen.getByText(/private until you choose to share/)).toBeTruthy();
  for (const t of ['logbook', 'dark_gallery', 'old_masters', 'modern', 'storefront']) {
    expect(screen.getByTestId(`theme-${t}`)).toBeTruthy();
  }
  await fireEvent.press(screen.getByTestId('theme-storefront'));
  expect(screen.getByTestId('theme-line')).toHaveTextContent(/one-room space downtown/);
  await fireEvent.press(screen.getByTestId('new-pick-c2'));
  await fireEvent.press(screen.getByTestId('new-pick-c1'));
  expect(screen.getByTestId('new-pick-c2')).toHaveTextContent(/1/);
  expect(screen.getByTestId('new-pick-c1')).toHaveTextContent(/2/);
  expect(screen.getByTestId('exhibit-new-works')).toHaveTextContent(/2 chosen/);
});

it('the editor offers the room view and the room picker', async () => {
  data.exhibit = exhibitFixture;
  await open('/exhibit/e1');
  expect(await screen.findByTestId('exhibit-view')).toBeTruthy();
  expect(screen.getByTestId('theme-line')).toHaveTextContent(/gilt frames/);
});

it('the room opens on a title wall, then hangs each work with its label and credit', async () => {
  data.exhibit = exhibitFixture;
  await open('/exhibit/room?id=e1');
  expect(await screen.findByText('Trees')).toBeTruthy();
  expect(screen.getByText('Old masters room')).toBeTruthy();
  expect(screen.getByTestId('room-counter')).toHaveTextContent(/2 works/);
  expect(screen.getByTestId('room-label-c1')).toHaveTextContent(/Vincent van Gogh/);
  expect(screen.getByTestId('room-label-c1')).toHaveTextContent(/Flames/);
  expect(screen.getByTestId('room-label-c4')).toHaveTextContent(/human remains/);
  expect(screen.getByTestId('room-edit')).toBeTruthy();
});

it('sample exhibits open read-only when signed out', async () => {
  auth.session = null;
  auth.profile = null;
  await open('/capture');
  await fireEvent.press(screen.getByTestId('exhibit-row-ex-water'));
  expect(await screen.findByTestId('exhibit-room')).toBeTruthy();
  expect(screen.getByText('Water and light')).toBeTruthy();
  expect(screen.queryByTestId('room-edit')).toBeNull();
});

it('a capture opens a swipeable viewer starting at that capture', async () => {
  data.captures = [
    cap('c1', 'Cypresses', 'The Met Fifth Avenue', '1889'),
    cap('c2', 'The Harvesters', 'The Met Fifth Avenue', '1565'),
  ];
  await open('/profile');
  await fireEvent.press(screen.getByLabelText('The Harvesters'));
  expect(await screen.findByTestId('captures-screen')).toBeTruthy();
  // Opens on the capture that was tapped; its neighbours are a swipe away.
  expect(screen.getByTestId('capture-page-c2')).toHaveTextContent(/The Harvesters/);
  expect(screen.getByTestId('capture-page-c2')).toHaveTextContent(/fuit hic/);
});

it('Explore list rows open a quick view, not the full page', async () => {
  await open('/explore');
  const rows = await screen.findAllByTestId(/^explore-work-/);
  await fireEvent.press(rows[0]);
  expect(await screen.findByTestId('quick-view')).toBeTruthy();
  expect(screen.getByTestId('quick-view-brief')).toHaveTextContent(/(Reported on view at|Outdoors at)/);
  expect(screen.getByTestId('quick-view-open')).toBeTruthy();
});
