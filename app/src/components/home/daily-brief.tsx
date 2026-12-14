import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ArtImage } from '@/components/ui/art-image';
import { Icon } from '@/components/ui/icon';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { DailyBrief } from '@/lib/brief/types';
import { workHref } from '@/lib/navigation';

/**
 * The brief: the whole work, its credit line, one sourced line of art history,
 * and an evidence-worded link to go see it (spec section 3).
 */
export function DailyBriefCard({ brief, distance }: { brief: DailyBrief; distance: string | null }) {
  const theme = useTheme();
  const w = brief.work;
  const byline = [w.artist, w.dateText].filter(Boolean).join(', ');
  const credit = [w.holder, w.creditLine, `Image: ${w.imageLicense}`].filter(Boolean).join('. ');
  return (
    <View testID="daily-brief">
      <View style={styles.image}>
        <ArtImage uri={w.imageUrl} alt={`${w.title}${w.artist ? ` by ${w.artist}` : ''}`} initialAspect={1.26} />
      </View>
      <View style={styles.caption}>
        <ThemedText type="artTitle">{w.title}</ThemedText>
        {byline ? (
          <ThemedText type="small" themeColor="textSecondary">
            {byline}
          </ThemedText>
        ) : null}
        <ThemedText type="caption" themeColor="textSecondary" style={styles.credit} testID="brief-credit">
          {credit}
        </ThemedText>
      </View>
      <View style={styles.quote}>
        <ThemedText type="quote">
          {brief.kind === 'quote' ? `“${brief.body}”` : brief.body}
        </ThemedText>
        <ThemedText type="caption" themeColor="textSecondary" style={styles.attribution}>
          {brief.attribution}
        </ThemedText>
      </View>
      <Link href={workHref(w.id)} asChild>
        <Pressable style={styles.link} accessibilityRole="link" testID="brief-see-it">
          <ThemedText type="smallBold" style={{ color: theme.accent, fontSize: 15 }}>
            Reported on view at {w.venueName}
            {distance ? `, ${distance}` : ''}
          </ThemedText>
          <Icon name="chevron.right" size={13} color={theme.accent} />
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  image: { marginTop: 28 },
  caption: { marginTop: Spacing.three, gap: 2 },
  credit: { marginTop: Spacing.one },
  quote: { marginTop: 22 },
  attribution: { marginTop: 10 },
  link: { marginTop: 18, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
});
