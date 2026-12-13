import type PostHog from 'posthog-react-native';

import { identifyUser, setAnalyticsClientForTests, setAnalyticsOptOut, track } from '@/lib/analytics';
import { POSTHOG_AUTOCAPTURE, POSTHOG_OPTIONS } from '@/lib/analytics/config';
import { isLocationKey, scrubEvent } from '@/lib/analytics/scrub';

describe('isLocationKey', () => {
  it.each(['lat', 'lng', 'user_lat', 'deviceLocation', 'coords', 'Latitude', '$geoip_city_name', 'home-address', 'gps'])(
    'drops %s',
    (key) => expect(isLocationKey(key)).toBe(true),
  );
  it.each(['venue_id', 'borough', 'translate', 'related', 'status', 'score_bucket', 'plateau', 'longest_streak'])(
    'keeps %s',
    (key) => expect(isLocationKey(key)).toBe(false),
  );
});

describe('scrubEvent', () => {
  it('removes location keys at any depth and in person properties', () => {
    const out = scrubEvent({
      event: 'capture_result',
      properties: {
        status: 'verified',
        venue_id: 'v1',
        lat: 40.7,
        nested: { coords: [1, 2], ok: true },
        list: [{ longitude: -73.9, keep: 1 }],
      },
      $set: { last_location: 'x', plan: 'free' },
      $set_once: { first_address: 'y' },
    });
    expect(out.properties).toEqual({
      status: 'verified',
      venue_id: 'v1',
      nested: { ok: true },
      list: [{ keep: 1 }],
    });
    expect(out.$set).toEqual({ plan: 'free' });
    expect(out.$set_once).toEqual({});
  });

  it('keeps events without properties intact', () => {
    expect(scrubEvent({ event: 'exhibit_created' })).toEqual({ event: 'exhibit_created' });
  });
});

describe('PostHog options (PRD section 8)', () => {
  it('uses the privacy-safe configuration', () => {
    expect(POSTHOG_OPTIONS).toMatchObject({
      host: 'https://us.i.posthog.com',
      disableGeoip: true,
      enableSessionReplay: false,
      personProfiles: 'identified_only',
    });
    expect(POSTHOG_OPTIONS.before_send).toBe(scrubEvent);
    expect(POSTHOG_AUTOCAPTURE).toEqual({ captureTouches: false, captureScreens: false });
  });
});

describe('analytics wrapper', () => {
  const fake = { capture: jest.fn(), identify: jest.fn(), optOut: jest.fn(), optIn: jest.fn(), screen: jest.fn() };
  afterEach(() => {
    jest.clearAllMocks();
    setAnalyticsClientForTests(undefined);
  });

  it('is a no-op without a client', async () => {
    setAnalyticsClientForTests(null);
    track('exhibit_created', {});
    await setAnalyticsOptOut(true);
    expect(fake.capture).not.toHaveBeenCalled();
  });

  it('forwards events, identifies by id only, and opts out', async () => {
    setAnalyticsClientForTests(fake as unknown as PostHog);
    track('work_opened', { work_id: 'w1', venue_id: 'v1' });
    identifyUser('user-uuid');
    await setAnalyticsOptOut(true);
    await setAnalyticsOptOut(false);
    expect(fake.capture).toHaveBeenCalledWith('work_opened', { work_id: 'w1', venue_id: 'v1' });
    expect(fake.identify).toHaveBeenCalledWith('user-uuid');
    expect(fake.optOut).toHaveBeenCalledTimes(1);
    expect(fake.optIn).toHaveBeenCalledTimes(1);
  });
});
