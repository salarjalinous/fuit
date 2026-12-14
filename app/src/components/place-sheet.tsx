import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkRow } from '@/components/work-row';
import { Spacing } from '@/constants/theme';
import type { NearbyWork } from '@/lib/works/nearby';
import type { Place } from '@/lib/works/places';

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;
}

export function PlaceSheet({
  place,
  onClose,
  onSelectWork,
}: {
  place: Place;
  onClose: () => void;
  onSelectWork?: (work: NearbyWork) => void;
}) {
  return (
    <ThemedView type="backgroundElement" style={styles.sheet}>
      <ThemedView type="backgroundElement" style={styles.header}>
        <ThemedView type="backgroundElement" style={styles.headerText}>
          <ThemedText type="smallBold">{place.name}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {place.works.length} {place.works.length === 1 ? 'work' : 'works'} · {formatDistance(place.distanceM)} away
          </ThemedText>
        </ThemedView>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={12}>
          <ThemedText type="small">Close</ThemedText>
        </Pressable>
      </ThemedView>
      <ScrollView style={styles.list}>
        {place.works.map((w) => (
          <WorkRow key={w.id} work={w} onPress={onSelectWork ? () => onSelectWork(w) : undefined} />
        ))}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.three,
    maxHeight: '45%',
    borderRadius: Spacing.four,
    padding: Spacing.three,
  },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  headerText: { flex: 1 },
  list: { marginTop: Spacing.two },
});
