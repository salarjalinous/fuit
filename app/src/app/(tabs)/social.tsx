import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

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
import { previewActivity } from '@/lib/preview/data';
import { activityDay, activityLine, visibleActivity, type ActivityItem } from '@/lib/social/activity';

/**
 * Social (spec section 7, approved 2026-12-13): friends only. Approved
 * followers see a capture a day later, by venue and day, never the time or a
 * point. Every item and profile can be reported or blocked.
 */
export default function SocialScreen() {
  const now = useMemo(() => new Date(), []);
  const session = useSession();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const feed = useMemo(
    () => visibleActivity(previewActivity(now), now).filter((a) => !hidden.has(a.username)),
    [now, hidden],
  );

  const onMore = (item: ActivityItem) => {
    const report = () => Alert.alert('Report sent', 'Thanks. A moderator reviews every report within a day.');
    const block = () => setHidden((s) => new Set(s).add(item.username));
    const options = ['Report', `Block ${item.username}`, 'Cancel'];
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options, destructiveButtonIndex: 1, cancelButtonIndex: 2 },
        (i) => (i === 0 ? report() : i === 1 ? block() : undefined),
      );
    } else {
      Alert.alert(item.username, undefined, [
        { text: 'Report', onPress: report },
        { text: `Block ${item.username}`, style: 'destructive', onPress: block },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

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

  return (
    <Screen title="Social" testID="social-screen">
      <ThemedText type="caption" themeColor="textSecondary" style={styles.rule}>
        Only people you approve see your captures, a day later, by venue and day.
      </ThemedText>

      <View style={styles.actions}>
        <ActionRow label="Find friends by username" />
        <ActionRow label="Follow requests" detail="None" />
      </View>

      <Section title="Friends" note="Sample data for now" testID="social-feed">
        {feed.length === 0 ? (
          <ThemedText type="default">Find friends by username to see what they capture.</ThemedText>
        ) : (
          <View style={styles.feed}>
            {feed.map((item) => (
              <FeedItem key={item.id} item={item} now={now} onMore={() => onMore(item)} />
            ))}
          </View>
        )}
      </Section>
    </Screen>
  );
}

function ActionRow({ label, detail }: { label: string; detail?: string }) {
  return (
    <Pressable style={styles.actionRow} accessibilityRole="button">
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
        <Pressable onPress={onMore} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Report or block ${item.username}`}>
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
