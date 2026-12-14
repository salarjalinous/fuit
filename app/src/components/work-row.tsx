import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import type { NearbyWork } from '@/lib/works/nearby';
import { earnsPoints } from '@/lib/works/types';

const SENSITIVITY_NOTE: Record<NearbyWork['sensitivity'], string | null> = {
  none: null,
  human_remains: 'Contains human remains. Shown for context; no points.',
  sacred: 'Sacred or ceremonial object. Shown for context; no points.',
  contested: 'Ownership or repatriation is contested. Shown for context; no points.',
  needs_review: 'Under review. No points until reviewed.',
};

export function WorkRow({ work, onPress }: { work: NearbyWork; onPress?: () => void }) {
  const byline = [work.artist, work.dateText].filter(Boolean).join(', ');
  const note = SENSITIVITY_NOTE[work.sensitivity];
  return (
    <Pressable
      style={styles.row}
      testID={`work-${work.id}`}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}>
      <ThemedText type="smallBold">{work.title}</ThemedText>
      {byline ? <ThemedText type="small">{byline}</ThemedText> : null}
      <ThemedText type="small" themeColor="textSecondary">
        Source: {work.sourceName}
        {work.imageLicense ? ` · Image: ${work.imageLicense}` : ''}
      </ThemedText>
      {work.copyrightStatus === 'copyrighted' ? (
        <ThemedText type="small" themeColor="textSecondary">
          In copyright. Photos stay private to you.
        </ThemedText>
      ) : null}
      {note && !earnsPoints(work) ? (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.half, paddingVertical: Spacing.two },
});
