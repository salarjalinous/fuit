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
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/auth/session';
import { workHref } from '@/lib/navigation';
import { groupConnections, openSafetySheet, useSocialData, useSocialGate, type SocialGate } from '@/lib/social/api';
import { activityDay, activityLine, visibleActivity, type ActivityItem } from '@/lib/social/activity';

/**
 * Social (spec section 7, approved 2026-12-13): friends only. Approved
 * followers see a capture a day later, by venue and day, never the time or a
 * point. Every item and profile can be reported or blocked.
 */
export default function SocialScreen() {
  const now = useMemo(() => new Date(), []);
  const session = useSession();
  const { gate } = useSocialGate();
  const ready = gate === 'ready';
  const { activity, connections, reload } = useSocialData(ready);
  const groups = groupConnections(connections);
  const feed = useMemo(() => visibleActivity(activity ?? [], now), [activity, now]);

  if (session === null) {
    return (
      <Screen title="Social" testID="social-screen">
        <View style={styles.signedOut} testID="social-signed-out">
          <ThemedText type="default">
            Follow friends and see what they capture. Only people you approve see your captures, a day later, by venue
            and day.
          </ThemedText>
          <TextButton
            label="Sign in"
            testID="social-sign-in"
            onPress={() => router.push({ pathname: '/sign-in', params: { next: 'social' } })}
          />
        </View>
      </Screen>
    );
  }

  if (gate && gate !== 'ready') {
    return (
      <Screen title="Social" testID="social-screen">
        <GateNotice gate={gate} />
      </Screen>
    );
  }

  return (
    <Screen title="Social" testID="social-screen">
      <ThemedText type="caption" themeColor="textSecondary" style={styles.rule}>
        Only people you approve see your captures, a day later, by venue and day.
      </ThemedText>

      <View style={styles.actions}>
        <ActionRow label="Find friends by username" testID="social-find" onPress={() => router.push('/friends/find')} />
        <ActionRow
          label="Follow requests and friends"
          detail={groups.requests.length ? `${groups.requests.length} waiting` : undefined}
          testID="social-connections"
          onPress={() => router.push('/friends')}
        />
      </View>

      <Section title="Friends" testID="social-feed">
        {activity === undefined ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Opening
          </ThemedText>
        ) : feed.length === 0 ? (
          <ThemedText type="default" testID="social-empty">
            {groups.following.length
              ? 'Nothing from your friends yet. Captures show up here a day after they happen.'
              : 'Find friends by username to see what they capture.'}
          </ThemedText>
        ) : (
          <View style={styles.feed}>
            {feed.map((item) => (
              <FeedItem
                key={item.id}
                item={item}
                now={now}
                onMore={() => openSafetySheet({ username: item.username, captureId: item.id }, reload)}
              />
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

function GateNotice({ gate }: { gate: Exclude<SocialGate, 'ready'> }) {
  if (gate === 'suspended') {
    return (
      <View style={styles.signedOut} testID="social-suspended">
        <ThemedText type="default">
          Social and shared exhibit links are paused on your account after a report. Capturing, your logbook and private
          exhibits still work. To ask for a review, email hello@fuit.app.
        </ThemedText>
      </View>
    );
  }
  if (gate === 'under_18') {
    return (
      <View style={styles.signedOut} testID="social-under-18">
        <ThemedText type="default">
          Social is for people 18 and over for now. Everything else in Fuit is yours: capturing, your logbook, streaks
          and exhibits.
        </ThemedText>
      </View>
    );
  }
  if (gate === 'needs_username') {
    return (
      <View style={styles.signedOut} testID="social-needs-username">
        <ThemedText type="default">Choose a username first. It is the only name friends see.</ThemedText>
        <TextButton label="Choose a username" onPress={() => router.push('/choose-username')} />
      </View>
    );
  }
  if (gate === 'needs_age') {
    return (
      <View style={styles.signedOut} testID="social-needs-age">
        <ThemedText type="default">Social is for people 18 and over. Confirm your age to continue.</ThemedText>
        <TextButton label="Confirm age" testID="social-confirm-age" onPress={() => router.push('/friends/age')} />
      </View>
    );
  }
  return (
    <View style={styles.signedOut} testID="social-needs-terms">
      <ThemedText type="default">Before you follow anyone, read and accept the community terms.</ThemedText>
      <TextButton label="Read the terms" testID="social-read-terms" onPress={() => router.push('/friends/terms')} />
    </View>
  );
}

function ActionRow({
  label,
  detail,
  onPress,
  testID,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable style={styles.actionRow} accessibilityRole="button" onPress={onPress} testID={testID}>
      <ThemedText type="default">{label}</ThemedText>
      <View style={styles.actionRight}>
        {detail ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {detail}
          </ThemedText>
        ) : null}
        <Icon name="chevron.right" size={13} />
      </View>
    </Pressable>
  );
}

function FeedItem({ item, now, onMore }: { item: ActivityItem; now: Date; onMore: () => void }) {
  const theme = useTheme();
  return (
    <View testID={`feed-${item.id}`}>
      <View style={styles.itemHead}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">{item.username}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {activityLine(item)} · {activityDay(item.happenedAt, now)}
          </ThemedText>
        </View>
        <Pressable
          onPress={onMore}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`Report or block ${item.username}`}>
          <Icon name="ellipsis" size={16} />
        </Pressable>
      </View>
      {item.kind === 'capture' && item.workId ? (
        <Link href={workHref(item.workId)} asChild>
          <Pressable style={styles.work} accessibilityRole="link">
            <Thumb uri={item.workImageUrl} size={88} />
            <View style={{ flex: 1, gap: 2 }}>
              <ThemedText type="artTitleSmall">{item.workTitle}</ThemedText>
              {item.workArtist ? (
                <ThemedText type="caption" themeColor="textSecondary">
                  {item.workArtist}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
        </Link>
      ) : null}
      {item.sharedNote ? (
        <ThemedText type="quote" style={[styles.note, { color: theme.text }]}>
          “{item.sharedNote}”
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  rule: { marginTop: Spacing.two },
  signedOut: { marginTop: Spacing.four, gap: Spacing.two },
  actions: { marginTop: Spacing.four },
  actionRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actionRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  feed: { gap: 36 },
  itemHead: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three },
  work: { flexDirection: 'row', gap: 14, alignItems: 'center', marginTop: Spacing.three },
  note: { marginTop: Spacing.three, fontSize: 18, lineHeight: 25 },
});
