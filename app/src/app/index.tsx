import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlaceSheet } from '@/components/place-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { hasMapboxToken, WorksMap } from '@/components/works-map';
import { WorksList } from '@/components/works-list';
import { Spacing } from '@/constants/theme';
import { useMapCenter } from '@/hooks/use-map-center';
import { useNearbyWorks } from '@/hooks/use-nearby-works';
import { groupByPlace } from '@/lib/works/places';

export default function MapScreen() {
  const { center, origin, loading } = useMapCenter();
  const { works, source, scope, focus, error } = useNearbyWorks(center);
  const places = useMemo(() => groupByPlace(works), [works]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = places.find((p) => p.key === selectedKey) ?? null;

  if (loading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      {hasMapboxToken ? (
        <WorksMap
          center={focus}
          zoom={scope === 'city' ? 12 : 14}
          showUser={origin === 'device'}
          places={places}
          onSelectPlace={setSelectedKey}
        />
      ) : (
        <SafeAreaView style={styles.container}>
          <WorksList places={places} />
        </SafeAreaView>
      )}
      <SafeAreaView edges={['top']} style={styles.banner} pointerEvents="none">
        <View>
          {source === 'sample' ? (
            <ThemedText type="small" themeColor="textSecondary">
              Sample catalog (Supabase not connected)
            </ThemedText>
          ) : null}
          {scope === 'city' && origin === 'device' ? (
            <ThemedText type="small" themeColor="textSecondary">
              No works near you yet. Showing New York.
            </ThemedText>
          ) : null}
          {error ? <ThemedText type="small">Could not load works: {error}</ThemedText> : null}
        </View>
      </SafeAreaView>
      {selected ? <PlaceSheet place={selected} onClose={() => setSelectedKey(null)} /> : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { position: 'absolute', top: 0, left: Spacing.three, right: Spacing.three },
});
