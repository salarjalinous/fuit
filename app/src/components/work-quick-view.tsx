import { router } from 'expo-router';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ArtImage } from '@/components/ui/art-image';
import { PrimaryButton, TextButton } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDistance } from '@/lib/geo/format';
import { CAMERA_READY, openCamera, workHref } from '@/lib/navigation';
import { creditLine, SENSITIVITY_CONTEXT, workBrief } from '@/lib/works/describe';
import type { PublicWork } from '@/lib/works/types';

/**
 * A sheet over the map or list: the whole image, a short brief, and the way on to
 * the full page or the camera. Swipe down or tap outside to close.
 */
export function WorkQuickView({
  work,
  onClose,
}: {
  work: (PublicWork & { distanceM?: number }) | null;
  onClose: () => void;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={work !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} accessibilityLabel="Close" onPress={onClose} testID="quick-view-scrim" />
      {work ? (
        <View
          style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.four }]}
          testID="quick-view">
          <View style={[styles.grabber, { backgroundColor: theme.drawing }]} />
          <ScrollView contentContainerStyle={styles.body} bounces={false}>
            {work.imageUrl ? (
              <ArtImage uri={work.imageUrl} alt={work.title} />
            ) : (
              <ThemedText type="caption" themeColor="textSecondary">
                No open-access image of this work yet.
              </ThemedText>
            )}
            {creditLine(work) ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {creditLine(work)}
              </ThemedText>
            ) : null}
            <ThemedText type="artTitle" style={styles.title}>
              {work.title}
            </ThemedText>
            <ThemedText type="default" testID="quick-view-brief">
              {workBrief(work)}
              {work.distanceM !== undefined ? ` About ${formatDistance(work.distanceM)} away.` : ''}
            </ThemedText>
            {SENSITIVITY_CONTEXT[work.sensitivity] ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {SENSITIVITY_CONTEXT[work.sensitivity]}
              </ThemedText>
            ) : null}
            {work.copyrightStatus === 'copyrighted' ? (
              <ThemedText type="caption" themeColor="textSecondary">
                In copyright. Your photos of it stay private to you.
              </ThemedText>
            ) : null}
            <View style={styles.actions}>
              {CAMERA_READY && work.sensitivity !== 'human_remains' ? (
                <PrimaryButton
                  label="Capture this work"
                  testID="quick-view-capture"
                  onPress={() => {
                    onClose();
                    openCamera(work.id);
                  }}
                />
              ) : null}
              <TextButton
                label="Open the full page"
                testID="quick-view-open"
                onPress={() => {
                  onClose();
                  router.push(workHref(work.id));
                }}
              />
            </View>
          </ScrollView>
        </View>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '82%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    paddingTop: Spacing.two,
  },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, marginBottom: Spacing.two },
  body: { paddingHorizontal: Spacing.four, gap: Spacing.two },
  title: { marginTop: Spacing.two },
  actions: { marginTop: Spacing.three, gap: Spacing.two, alignItems: 'flex-start' },
});
