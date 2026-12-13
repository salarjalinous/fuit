import { FlatList, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { formatDistance } from '@/components/place-sheet';
import { WorkRow } from '@/components/work-row';
import { Spacing } from '@/constants/theme';
import type { Place } from '@/lib/works/places';

/** Shown instead of the map when no Mapbox token is configured. */
export function WorksList({ places }: { places: readonly Place[] }) {
  return (
    <FlatList
      contentContainerStyle={styles.content}
      data={places}
      keyExtractor={(p) => p.key}
      ListHeaderComponent={
        <ThemedText type="small" themeColor="textSecondary">
          Map unavailable: set EXPO_PUBLIC_MAPBOX_TOKEN and use a development build.
        </ThemedText>
      }
      renderItem={({ item }) => (
        <ThemedView style={styles.place}>
          <ThemedText type="smallBold">
            {item.name} · {formatDistance(item.distanceM)}
          </ThemedText>
          {item.works.map((w) => (
            <WorkRow key={w.id} work={w} />
          ))}
        </ThemedView>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three },
  place: { gap: Spacing.one },
});
