import { Link } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { workHref } from '@/lib/navigation';
import {
  PREVIEW_EXHIBITS,
  PREVIEW_MEMBER_SINCE,
  PREVIEW_TASTE,
  PREVIEW_USERNAME,
  previewCaptures,
} from '@/lib/preview/data';
import { streakWeeks } from '@/lib/streak/weekly';
import { yourEye } from '@/lib/taste/your-eye';
import { capturesByVenue } from '@/lib/works/venues';

const SAMPLE = 'Sample until sign-in arrives';

/**
 * Profile (spec section 8): header, Your eye, where you have been (by venue,
 * never a point, only you see it), exhibits, captures, artist mode later.
 */
export default function ProfileScreen() {
  const now = useMemo(() => new Date(), []);
  const captures = useMemo(() => previewCaptures(now), [now]);
  const weeks = streakWeeks(captures.map((c) => c.capturedAt), now);
  const points = captures.reduce((n, c) => n + c.points, 0);
  const eye = yourEye(PREVIEW_TASTE);
  const venues = capturesByVenue(captures.map((c) => c.work));

  return (
    <Screen
      testID="profile-screen"
      right={
        <Pressable accessibilityRole="button" accessibilityLabel="Settings" hitSlop={12} style={styles.gear}>
          <Icon name="gearshape" size={20} />
        </Pressable>
      }>
      <ThemedText type="title" accessibilityRole="header" style={styles.name}>
        {PREVIEW_USERNAME}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        fuit hic since {PREVIEW_MEMBER_SINCE}
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.stats}>
        {weeks}-week streak · {captures.length} captures · {points.toLocaleString('en-US')} points
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary">
        {SAMPLE}
      </ThemedText>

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

      <Section title="Exhibits" testID="profile-exhibits">
        <View style={styles.exhibits}>
          {PREVIEW_EXHIBITS.map((e) => (
            <View key={e.id} style={styles.exhibit}>
              <Thumb uri={e.cover.imageUrl} size="100%" />
              <ThemedText type="default" style={{ marginTop: Spacing.two }}>
                {e.title}
              </ThemedText>
              <ThemedText type="caption" themeColor="textSecondary">
                {e.count} works
              </ThemedText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Captures" testID="profile-captures">
        <View style={styles.grid}>
          {captures.map((c) => (
            <Link key={c.work.id} href={workHref(c.work.id)} asChild>
              <Pressable style={styles.cell} accessibilityRole="link" accessibilityLabel={c.work.title}>
                <Thumb uri={c.work.imageUrl} size="100%" />
              </Pressable>
            </Link>
          ))}
        </View>
      </Section>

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
  venue: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  exhibits: { flexDirection: 'row', gap: 12 },
  exhibit: { flex: 1 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 3 },
  cell: { width: '32.6%' },
  artist: { marginTop: 52, flexDirection: 'row', alignItems: 'center' },
});
