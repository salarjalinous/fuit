import { Link, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { Icon } from '@/components/ui/icon';
import { Spacing } from '@/constants/theme';

/** One tappable row: square thumbnail, title, one quiet line, chevron. */
export function LinkRow({
  href,
  imageUrl,
  title,
  italic = true,
  subtitle,
  testID,
}: {
  href: Href;
  imageUrl: string | null;
  title: string;
  /** Artwork titles are italic; venues, people and events are not. */
  italic?: boolean;
  subtitle?: string | null;
  testID?: string;
}) {
  return (
    <Link href={href} asChild>
      <Pressable style={styles.row} testID={testID} accessibilityRole="link">
        <Thumb uri={imageUrl} size={56} />
        <View style={styles.text}>
          <ThemedText type={italic ? 'artTitleSmall' : 'default'} numberOfLines={2}>
            {title}
          </ThemedText>
          {subtitle ? (
            <ThemedText type="caption" themeColor="textSecondary" numberOfLines={1}>
              {subtitle}
            </ThemedText>
          ) : null}
        </View>
        <Icon name="chevron.right" size={14} />
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  text: { flex: 1, gap: Spacing.half },
});
