import { StyleSheet, View } from 'react-native';

import { ExhibitRows } from '@/components/exhibits/exhibit-rows';
import { ThemedText } from '@/components/themed-text';
import { PrimaryButton, TextButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { LinkRow } from '@/components/ui/work-link-row';
import { Spacing } from '@/constants/theme';
import { useMapCenter } from '@/hooks/use-map-center';
import { useNearbyWorks } from '@/hooks/use-nearby-works';
import { useSession } from '@/lib/auth/session';
import { queuedLine } from '@/lib/capture/copy';
import { useQueuedCaptureCount } from '@/lib/capture/use-capture-queue';
import { formatDistance } from '@/lib/geo/format';
import { CAMERA_READY, openCamera, workHref } from '@/lib/navigation';
import { useExhibitList } from '@/lib/data/exhibit-list';
import { worksInRange } from '@/lib/works/in-range';

/**
 * Capture tab (spec section 5): works in range of the coarse fix and the camera
 * button, then the user's Theatrum exhibits. Everything from the shutter on
 * (camera, The Line, stamp, field note) belongs to the capture flow.
 */
export default function CaptureScreen() {
  const location = useMapCenter({ ask: false });
  const exhibits = useExhibitList();
  const { works } = useNearbyWorks(location.center);
  const located = location.origin === 'device';
  const inRange = located ? worksInRange(works) : [];
  const nearest = works.slice(0, 3);
  const session = useSession();
  const waiting = useQueuedCaptureCount(session?.user.id);

  return (
    <Screen title="Capture" testID="capture-screen">
      {!located ? (
        <View style={styles.block}>
          <ThemedText type="default">
            Capture works by standing in front of them. Fuit checks you are there with your location, only while the app
            is open.
          </ThemedText>
          {location.permission === 'denied' ? (
            <ThemedText type="caption" themeColor="textSecondary">
              Location is off for Fuit. Turn it on in Settings to capture. Explore still works without it.
            </ThemedText>
          ) : (
            <TextButton label="Use my location" onPress={location.request} testID="capture-use-location" />
          )}
        </View>
      ) : inRange.length ? (
        <Section title="In range" testID="capture-in-range">
          <View style={styles.rows}>
            {inRange.map((w) => (
              <LinkRow key={w.id} href={workHref(w.id)} imageUrl={w.imageUrl} title={w.title} subtitle={w.venueName} />
            ))}
          </View>
        </Section>
      ) : (
        <View style={styles.block} testID="capture-out-of-range">
          <ThemedText type="default">Nothing in range here. The nearest works:</ThemedText>
          <View style={styles.rows}>
            {nearest.map((w) => (
              <LinkRow
                key={w.id}
                href={workHref(w.id)}
                imageUrl={w.imageUrl}
                title={w.title}
                subtitle={`${w.venueName} · ${formatDistance(w.distanceM)}`}
              />
            ))}
          </View>
        </View>
      )}

      <View style={styles.camera}>
        {CAMERA_READY ? (
          <PrimaryButton label="Open camera" onPress={() => openCamera(inRange[0]?.id)} testID="open-camera" />
        ) : (
          <ThemedText type="caption" themeColor="textSecondary" testID="camera-soon">
            The camera arrives in the next build.
          </ThemedText>
        )}
        {waiting > 0 ? (
          <ThemedText type="caption" themeColor="textSecondary" testID="capture-waiting">
            {queuedLine(waiting)}
          </ThemedText>
        ) : null}
      </View>

      <Section
        title="Your exhibits"
        note={exhibits.mode === 'sample' ? 'Sample data for now' : undefined}
        testID="capture-exhibits">
        <ExhibitRows exhibits={exhibits.exhibits} sample={exhibits.mode === 'sample'} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { marginTop: 28, gap: Spacing.three },
  rows: { gap: Spacing.three },
  camera: { marginTop: Spacing.five, gap: Spacing.two },
});
