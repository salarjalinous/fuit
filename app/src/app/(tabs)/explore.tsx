import { useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PlaceSheet } from '@/components/place-sheet';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkQuickView } from '@/components/work-quick-view';
import { LinkRow } from '@/components/ui/work-link-row';
import { hasMapboxToken, WorksMap } from '@/components/works-map';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { useMapCenter } from '@/hooks/use-map-center';
import { useNearbyWorks } from '@/hooks/use-nearby-works';
import { useTheme } from '@/hooks/use-theme';
import { formatDistance } from '@/lib/geo/format';
import type { NearbyWork } from '@/lib/works/nearby';
import { groupByPlace } from '@/lib/works/places';

type View_ = 'map' | 'list';

/**
 * Explore: the finding tool (spec section 4). Map / List switch. The On now
 * toggle for events stays hidden until the events feed passes its Jan 2 gate.
 */
export default function ExploreScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { center, origin, loading } = useMapCenter();
  const { works, source, scope, focus, error } = useNearbyWorks(center);
  const places = useMemo(() => groupByPlace(works), [works]);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = places.find((p) => p.key === selectedKey) ?? null;
  const [view, setView] = useState<View_>(hasMapboxToken ? 'map' : 'list');
  const [quick, setQuick] = useState<NearbyWork | null>(null);

  if (loading) {
    return (
      <ThemedView style={styles.center}>
        <ActivityIndicator />
      </ThemedView>
    );
  }

  const notes = [
    source === 'sample' ? 'Sample catalog' : null,
    scope === 'city' && origin === 'device' ? 'No works near you yet. Showing New York' : null,
    error ? `Could not load works: ${error}` : null,
  ].filter(Boolean);

  return (
    <ThemedView style={styles.container} testID="explore-screen">
      {view === 'map' && hasMapboxToken ? (
        <WorksMap
          center={focus}
          zoom={scope === 'city' ? 12 : 14}
          showUser={origin === 'device'}
          places={places}
          onSelectPlace={setSelectedKey}
        />
      ) : (
        <FlatList
          style={{ backgroundColor: theme.background }}
          contentContainerStyle={[
            styles.list,
            { paddingTop: insets.top + 96, paddingBottom: insets.bottom + BottomTabInset + Spacing.five },
          ]}
          data={works}
          keyExtractor={(w) => w.id}
          ItemSeparatorComponent={() => <View style={{ height: Spacing.three }} />}
          ListEmptyComponent={
            <ThemedText type="caption" themeColor="textSecondary">
              Nothing mapped here yet. Fuit is mapping New York first.
            </ThemedText>
          }
          renderItem={({ item }) => (
            <LinkRow
              onPress={() => setQuick(item)}
              imageUrl={item.imageUrl}
              title={item.title}
              subtitle={origin === 'device' ? `${item.venueName} · ${formatDistance(item.distanceM)}` : item.venueName}
              testID={`explore-work-${item.id}`}
            />
          )}
        />
      )}

      <View style={[styles.top, { paddingTop: insets.top + Spacing.three, backgroundColor: theme.background }]}>
        <View style={styles.switch} accessibilityRole="tablist">
          {(['map', 'list'] as const).map((v) => (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === v }}
              onPress={() => setView(v)}
              hitSlop={10}
              testID={`explore-${v}`}>
              <ThemedText
                type="heading"
                style={{ color: view === v ? theme.text : theme.textSecondary, fontSize: view === v ? 28 : 22 }}>
                {v === 'map' ? 'Map' : 'List'}
              </ThemedText>
            </Pressable>
          ))}
        </View>
        {notes.length ? (
          <ThemedText type="caption" themeColor="textSecondary">
            {notes.join('. ')}
          </ThemedText>
        ) : null}
        {view === 'map' && !hasMapboxToken ? (
          <ThemedText type="caption" themeColor="textSecondary">
            The map needs the development build. Showing the list.
          </ThemedText>
        ) : null}
      </View>

      {selected && view === 'map' ? (
        <PlaceSheet place={selected} onClose={() => setSelectedKey(null)} onSelectWork={setQuick} />
      ) : null}
      <WorkQuickView work={quick} onClose={() => setQuick(null)} />
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { paddingHorizontal: Spacing.four },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
    gap: Spacing.one,
  },
  switch: { flexDirection: 'row', alignItems: 'baseline', gap: Spacing.four },
});
