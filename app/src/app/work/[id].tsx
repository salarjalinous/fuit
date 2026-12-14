import { Stack, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ArtImage } from '@/components/ui/art-image';
import { PrimaryButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { Spacing } from '@/constants/theme';
import { CAMERA_READY, openCamera } from '@/lib/navigation';
import { findWork } from '@/lib/works/cache';
import { earnsPoints, type PublicWork } from '@/lib/works/types';

const CONTEXT: Record<PublicWork['sensitivity'], string | null> = {
  none: null,
  human_remains:
    'This object contains human remains. It is shown for context only: it earns no points and has no reactions or stats.',
  sacred: 'This is a sacred or ceremonial object. It is shown for context only: no points, reactions or stats.',
  contested:
    'Ownership or repatriation of this object is contested. It is shown for context only: no points, reactions or stats.',
  needs_review: 'This record is waiting for a curator to review it. No points until then.',
};

/**
 * Work detail (spec section 6). The whole image with its credit line, evidence
 * wording ("reported on view"), never "verified" or "authentic": a capture
 * verifies the visit, not the art.
 */
export default function WorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const work = id ? findWork(id) : null;

  if (!work) {
    return (
      <Screen underHeader>
        <ThemedText type="default">This work is not on public view, or it is no longer in the catalog.</ThemedText>
      </Screen>
    );
  }

  const byline = [work.artist, work.dateText].filter(Boolean).join(', ');
  const credit = [work.creditLine, work.imageLicense ? `Image: ${work.imageLicense}` : null].filter(Boolean).join('. ');
  const context = CONTEXT[work.sensitivity];
  const status = work.displayStatus === 'outdoor' ? `Outdoors at ${work.venueName}` : `Reported on view at ${work.venueName}`;

  return (
    <Screen testID="work-screen" underHeader>
      <Stack.Screen options={{ title: '' }} />
      <ArtImage uri={work.imageUrl} alt={work.title} />
      <View style={styles.caption}>
        <ThemedText type="artTitle">{work.title}</ThemedText>
        {byline ? (
          <ThemedText type="small" themeColor="textSecondary">
            {byline}
          </ThemedText>
        ) : null}
        {credit ? (
          <ThemedText type="caption" themeColor="textSecondary" style={{ marginTop: Spacing.one }}>
            {credit}
          </ThemedText>
        ) : null}
      </View>

      <ThemedText type="default" style={styles.status}>
        {status}
      </ThemedText>
      {work.copyrightStatus === 'copyrighted' ? (
        <ThemedText type="caption" themeColor="textSecondary">
          This work is in copyright. Your photos of it stay private to you.
        </ThemedText>
      ) : null}
      {context ? (
        <ThemedText type="default" style={styles.context} testID="work-context">
          {context}
        </ThemedText>
      ) : null}

      {CAMERA_READY && work.sensitivity !== 'human_remains' ? (
        <View style={styles.cta}>
          <PrimaryButton label="Capture this work" onPress={() => openCamera(work.id)} />
        </View>
      ) : null}

      {earnsPoints(work) ? (
        <Section title="Captures" testID="work-stats">
          <ThemedText type="caption" themeColor="textSecondary">
            Capture counts and visit reactions appear here once captures are live. Reactions show only after 10 field
            notes, and never as a ranking.
          </ThemedText>
        </Section>
      ) : null}

      {work.sourceUrl ? (
        <Pressable onPress={() => Linking.openURL(work.sourceUrl!)} accessibilityRole="link" style={styles.source}>
          <ThemedText type="caption" themeColor="textSecondary">
            Source: {work.sourceName}
          </ThemedText>
        </Pressable>
      ) : (
        <ThemedText type="caption" themeColor="textSecondary" style={styles.source}>
          Source: {work.sourceName}
        </ThemedText>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  caption: { marginTop: Spacing.three, gap: 2 },
  status: { marginTop: Spacing.four },
  context: { marginTop: Spacing.three },
  cta: { marginTop: Spacing.four },
  source: { marginTop: 40, minHeight: 44, justifyContent: 'center' },
});
