import { Link, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DailyBriefCard } from '@/components/home/daily-brief';
import { WeekMarks } from '@/components/home/week-marks';
import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { TextButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { LinkRow } from '@/components/ui/work-link-row';
import { Spacing } from '@/constants/theme';
import { useMapCenter } from '@/hooks/use-map-center';
import { useNearbyWorks } from '@/hooks/use-nearby-works';
import { FALLBACK_BRIEF } from '@/lib/brief/fallback';
import { pickBrief } from '@/lib/brief/eligibility';
import { useTodaysBrief } from '@/lib/brief/todays-brief';
import { communityLine } from '@/lib/community/totals';
import { readSocialTabVisible } from '@/lib/flags/social';
import { distanceMeters } from '@/lib/geo/distance';
import { formatDistance } from '@/lib/geo/format';
import { capturesHref, workHref } from '@/lib/navigation';
import { useLogbook } from '@/lib/data/logbook';
import { PREVIEW_COMMUNITY } from '@/lib/preview/data';
import { useSocialData, useSocialGate } from '@/lib/social/api';
import { activityDay, visibleActivity } from '@/lib/social/activity';
import { localDate, todayTitle } from '@/lib/dates';
import { streakLine, weekMarks } from '@/lib/streak/weekly';

const SAMPLE = 'Sample data for now';

/**
 * Home (spec section 3): today's brief, then streak, near you, community, and
 * recent captures. Location is never requested here unless the user taps
 * "Use my location".
 */
export default function HomeScreen() {
  const now = useMemo(() => new Date(), []);
  const today = localDate(now);
  const curated = useTodaysBrief(today);
  const brief = pickBrief(curated ? [curated, FALLBACK_BRIEF] : [FALLBACK_BRIEF], today) ?? FALLBACK_BRIEF;
  const location = useMapCenter({ ask: false });
  const { works } = useNearbyWorks(location.center);
  const located = location.origin === 'device';

  const logbook = useLogbook(now);
  const sampleNote = logbook.mode === 'sample' ? SAMPLE : undefined;
  const captures = logbook.captures;
  const dates = captures.map((c) => c.capturedAt);
  const { gate } = useSocialGate();
  const social = useSocialData(gate === 'ready');
  const friends = useMemo(
    () =>
      visibleActivity(social.activity ?? [], now)
        .filter((a) => a.kind === 'capture')
        .slice(0, 3),
    [now, social.activity],
  );
  const community = communityLine(PREVIEW_COMMUNITY);
  const socialVisible = readSocialTabVisible();

  const briefDistance = located ? formatDistance(distanceMeters(location.center, brief.work.location)) : null;
  const near = works.filter((w) => w.id !== brief.work.id).slice(0, 3);

  return (
    <Screen title={todayTitle(now)} testID="home-screen">
      <DailyBriefCard brief={brief} distance={briefDistance} />

      <Section title="Streak" note={sampleNote} testID="home-streak">
        <ThemedText type="default" style={styles.streakLine}>
          {streakLine(dates, now)}
        </ThemedText>
        <WeekMarks marks={weekMarks(dates, now)} />
      </Section>

      <Section title="Near you" seeAll="/explore" testID="home-near">
        {!located ? (
          <View style={styles.locate}>
            <ThemedText type="caption" themeColor="textSecondary">
              {location.permission === 'denied'
                ? 'Location is off, so these are in Manhattan. You can turn it on in Settings.'
                : 'Showing Manhattan. Share your location to see what is closest.'}
            </ThemedText>
            {location.permission !== 'denied' ? (
              <TextButton label="Use my location" onPress={location.request} testID="home-use-location" />
            ) : null}
          </View>
        ) : null}
        <View style={styles.rows}>
          {near.map((w) => (
            <LinkRow
              key={w.id}
              href={workHref(w.id)}
              imageUrl={w.imageUrl}
              title={w.title}
              subtitle={`${w.displayStatus === 'outdoor' ? 'Outdoors' : 'Reported on view'} · ${w.venueName}${located ? ` · ${formatDistance(w.distanceM)}` : ''}`}
            />
          ))}
        </View>
      </Section>

      {community || friends.length ? (
        <Section
          title="From the community"
          seeAll={socialVisible ? '/social' : undefined}
          note="Totals are sample data for now"
          testID="home-community">
          {community ? <ThemedText type="default">{community}</ThemedText> : null}
          {socialVisible && friends.length ? (
            <View style={[styles.rows, { marginTop: Spacing.three }]}>
              {friends.map((a) => (
                <LinkRow
                  key={a.id}
                  href={workHref(a.workId!)}
                  imageUrl={a.workImageUrl}
                  title={a.workTitle ?? ''}
                  subtitle={`${a.username} · ${a.venueName} · ${activityDay(a.happenedAt, now)}`}
                />
              ))}
            </View>
          ) : null}
        </Section>
      ) : null}

      <Section
        title="Your recent captures"
        seeAll={captures.length ? '/profile' : undefined}
        note={sampleNote}
        testID="home-recent">
        {logbook.mode === 'mine' && !captures.length ? (
          <View style={styles.locate} testID="home-recent-empty">
            <ThemedText type="default">
              Your captures will collect here, each one stamped with the day and place.
            </ThemedText>
            <TextButton label="Find something to capture" onPress={() => router.navigate('/capture')} />
          </View>
        ) : (
          <View style={styles.thumbs}>
            {captures.slice(0, 3).map((c) => (
              <Link key={c.id} href={capturesHref(c.id)} asChild>
                <Pressable style={styles.thumb} accessibilityRole="link" accessibilityLabel={c.work.title}>
                  <Thumb uri={c.work.imageUrl} size="100%" />
                </Pressable>
              </Link>
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  streakLine: { marginBottom: Spacing.three },
  locate: { marginBottom: Spacing.two },
  rows: { gap: Spacing.three },
  thumbs: { flexDirection: 'row', gap: 9 },
  thumb: { flex: 1 },
});
