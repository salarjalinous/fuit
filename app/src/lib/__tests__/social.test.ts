import { HIDE_SOCIAL_FLAG, isSocialTabVisible, readSocialTabVisible } from '@/lib/flags/social';
import { setAnalyticsClientForTests } from '@/lib/analytics';
import { activityDay, activityLine, isVisibleActivity, visibleActivity, type ActivityItem } from '@/lib/social/activity';
import { previewActivity } from '@/lib/preview/data';

const NOW = new Date(2026, 11, 13, 18, 0);
const item = (over: Partial<ActivityItem> = {}): ActivityItem => ({
  id: 'x',
  kind: 'capture',
  username: 'mara.k',
  happenedAt: new Date(NOW.getTime() - 2 * 86_400_000),
  venueName: 'The Met Fifth Avenue',
  workId: 'met-437980',
  workTitle: 'Cypresses',
  workArtist: 'Vincent van Gogh',
  workImageUrl: null,
  workSensitivity: 'none',
  sharedNote: null,
  viewerFollows: true,
  blocked: false,
  ...over,
});

describe('activity rules', () => {
  it('shows an accepted follow’s capture after 24 hours', () => {
    expect(isVisibleActivity(item(), NOW)).toBe(true);
  });
  it('hides anything younger than 24 hours', () => {
    expect(isVisibleActivity(item({ happenedAt: new Date(NOW.getTime() - 23 * 3_600_000) }), NOW)).toBe(false);
  });
  it('hides people the viewer does not follow, and blocked people', () => {
    expect(isVisibleActivity(item({ viewerFollows: false }), NOW)).toBe(false);
    expect(isVisibleActivity(item({ blocked: true }), NOW)).toBe(false);
  });
  it('never shows sensitive works or captures not linked to a catalog work', () => {
    for (const s of ['human_remains', 'sacred', 'contested', 'needs_review'] as const) {
      expect(isVisibleActivity(item({ workSensitivity: s }), NOW)).toBe(false);
    }
    expect(isVisibleActivity(item({ workId: null }), NOW)).toBe(false);
  });
  it('preview feed obeys the same rules', () => {
    const shown = visibleActivity(previewActivity(NOW), NOW);
    expect(shown.length).toBeGreaterThan(0);
    expect(shown.every((i) => NOW.getTime() - i.happenedAt.getTime() >= 86_400_000)).toBe(true);
  });
  it('says the day, never a time', () => {
    expect(activityDay(new Date(2026, 11, 12, 9, 41), NOW)).toBe('Yesterday');
    expect(activityDay(new Date(2026, 11, 10, 9, 41), NOW)).toBe('Thursday');
    expect(activityDay(new Date(2026, 11, 1, 9, 41), NOW)).toBe('1 December');
    expect(activityLine(item())).toBe('fuit hic at The Met Fifth Avenue');
    expect(activityLine(item())).not.toMatch(/\d{1,2}:\d{2}/);
  });
});

describe('social tab kill switch', () => {
  afterEach(() => setAnalyticsClientForTests(undefined));
  it('is shown unless the hide flag is on', () => {
    expect(isSocialTabVisible(undefined)).toBe(true);
    expect(isSocialTabVisible(false)).toBe(true);
    expect(isSocialTabVisible(true)).toBe(false);
    expect(isSocialTabVisible('true')).toBe(false);
  });
  it('reads the PostHog flag', () => {
    const getFeatureFlag = jest.fn().mockReturnValue(true);
    setAnalyticsClientForTests({ getFeatureFlag } as never);
    expect(readSocialTabVisible()).toBe(false);
    expect(getFeatureFlag).toHaveBeenCalledWith(HIDE_SOCIAL_FLAG);
  });
  it('shows the tab when analytics is off', () => {
    setAnalyticsClientForTests(null);
    expect(readSocialTabVisible()).toBe(true);
  });
});
