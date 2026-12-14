import { Link, router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { TextButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { capturesHref, roomHref } from '@/lib/navigation';
import { useProfile } from '@/lib/auth/profile';
import { memberSinceLabel } from '@/lib/dates';
import { totalPoints, useLogbook, venueCounts } from '@/lib/data/logbook';
import { useExhibitList } from '@/lib/data/exhibit-list';
import { useUnverifiedCaptures } from '@/lib/data/unverified';
import { streakWeeks } from '@/lib/streak/weekly';
import { yourEye } from '@/lib/taste/your-eye';

/**
 * Profile (spec section 8): header, Your eye, where you have been (by venue,
 * never a point, only you see it), exhibits, captures, artist mode later.
 */
export default function ProfileScreen() {
  const now = useMemo(() => new Date(), []);
  const logbook = useLogbook(now);
  const sample = logbook.mode === 'sample';
  const captures = logbook.captures;
  const weeks = streakWeeks(
    captures.map((c) => c.capturedAt),
    now,
  );
  const points = totalPoints(captures);
  const eye = yourEye(logbook.taste);
  const venues = venueCounts(captures);
  const exhibitList = useExhibitList();
  const unverified = useUnverifiedCaptures(now);
  const { profile } = useProfile();
  const signedIn = !!profile;

  return (
    <Screen
      testID="profile-screen"
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Account and settings"
          hitSlop={12}
          style={styles.gear}
          testID="profile-settings"
          onPress={() => router.push(signedIn ? '/account' : { pathname: '/sign-in', params: { next: 'profile' } })}>
          <Icon name="gearshape" size={20} />
        </Pressable>
      }>
      {profile ? (
        <View testID="profile-header">
          <ThemedText type="title" accessibilityRole="header" style={styles.name}>
            {profile.username ?? 'Choose a username'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            fuit hic since {memberSinceLabel(profile.memberSince)}
          </ThemedText>
        </View>
      ) : (
        <View testID="profile-signed-out">
          <ThemedText type="title" accessibilityRole="header" style={styles.name}>
            Your logbook
          </ThemedText>
          <ThemedText type="default">Sign in to keep your captures, streak and exhibits.</ThemedText>
          <TextButton
            label="Sign in"
            testID="profile-sign-in"
            onPress={() => router.push({ pathname: '/sign-in', params: { next: 'profile' } })}
          />
        </View>
      )}
      <ThemedText type="caption" themeColor="textSecondary" style={styles.stats}>
        {weeks}-week streak · {captures.length} captures · {points.toLocaleString('en-US')} points
      </ThemedText>
      {sample ? (
        <ThemedText type="caption" themeColor="textSecondary">
          Sample logbook. Sign in and your own captures replace it.
        </ThemedText>
      ) : null}
      {logbook.mode === 'mine' && !captures.length ? (
        <ThemedText type="default" style={styles.stats} testID="profile-empty">
          {unverified.length
            ? 'No verified captures yet. Your first one starts the streak and the map of where you have been.'
            : 'Nothing captured yet. Your first capture starts the logbook, the streak and the map of where you have been.'}
        </ThemedText>
      ) : null}

      {eye ? (
        <Section title="Your eye" testID="your-eye">
          <ThemedText type="quote" style={styles.eye}>
            {eye.lines.join(' ')}
          </ThemedText>
          <ThemedText type="caption" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
            Based on {eye.basedOn} captures. Only you see this.
          </ThemedText>
        </Section>
      ) : null}

      {venues.length ? (
        <Section title="Where you have been" testID="profile-venues">
          <View style={styles.venues}>
            {venues.map((v) => (
              <View key={v.venueName} style={styles.venue}>
                <ThemedText type="default">{v.venueName}</ThemedText>
                <ThemedText type="caption" themeColor="textSecondary">
                  {v.count}
                </ThemedText>
              </View>
            ))}
          </View>
          <ThemedText type="caption" themeColor="textSecondary" style={{ marginTop: Spacing.two }}>
            Shown by venue, never your exact spot. Only you see this. The map view comes with the next build.
          </ThemedText>
        </Section>
      ) : null}

      {exhibitList.exhibits.length ? (
        <Section title="Exhibits" seeAll={sample ? undefined : '/capture'} testID="profile-exhibits">
          <View style={styles.exhibits}>
            {exhibitList.exhibits.slice(0, 2).map((e) => (
              <Pressable
                key={e.id}
                accessibilityRole="link"
                testID={`profile-exhibit-${e.id}`}
                onPress={() => router.push(roomHref(e.id))}
                style={styles.exhibit}>
                <Thumb uri={e.coverUrl} size="100%" />
                <ThemedText type="default" style={{ marginTop: Spacing.two }}>
                  {e.title}
                </ThemedText>
                <ThemedText type="caption" themeColor="textSecondary">
                  {e.count === 1 ? '1 work' : `${e.count} works`}
                </ThemedText>
              </Pressable>
            ))}
          </View>
        </Section>
      ) : null}

      {captures.length ? (
        <Section title="Captures" testID="profile-captures">
          <View style={styles.grid}>
            {captures.map((c) => (
              <Link key={c.id} href={capturesHref(c.id)} asChild>
                <Pressable style={styles.cell} accessibilityRole="link" accessibilityLabel={c.work.title}>
                  <Thumb uri={c.work.imageUrl} size="100%" />
                </Pressable>
              </Link>
            ))}
          </View>
        </Section>
      ) : null}

      {unverified.length ? (
        <Section
          title="Not verified"
          note="No points until verified, and they stay out of your streak. A capture we didn't recognize at a known venue can still verify if we add the work. Only you see these."
          testID="profile-unverified">
          <View style={styles.rows}>
            {unverified.map((c) => (
              <View key={c.id} style={styles.row} testID={`unverified-${c.kind}`}>
                <Thumb uri={c.imageUri} size={56} alt={c.title} />
                <View style={styles.rowText}>
                  <ThemedText type="default" numberOfLines={1}>
                    {c.title}
                  </ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
                    {c.detail}
                  </ThemedText>
                </View>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      <View style={styles.artist}>
        <View style={{ flex: 1 }}>
          <ThemedText type="default">Artist mode</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            Show your own work, kept apart from your captures. Coming after launch.
          </ThemedText>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  gear: { padding: Spacing.one },
  name: { fontSize: 32, lineHeight: 38 },
  stats: { marginTop: Spacing.two },
  eye: { lineHeight: 30 },
  venues: { gap: Spacing.two },
  venue: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  exhibits: { flexDirection: 'row', gap: 12 },
  exhibit: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  cell: { width: '32.6%' },
  rows: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  rowText: { flex: 1 },
  artist: { marginTop: 52, flexDirection: 'row', alignItems: 'center' },
});
