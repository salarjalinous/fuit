import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HungWork, RoomWall } from '@/components/exhibits/room';
import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import { loadExhibit, type Exhibit } from '@/lib/data/exhibits';
import { roomFor, type Room } from '@/lib/exhibits/themes';
import { exhibitHref } from '@/lib/navigation';
import { PREVIEW_EXHIBIT_DETAIL } from '@/lib/preview/data';

/**
 * Theatrum, as a visitor sees it: a title wall, then one work per wall in the
 * exhibit's room. Swipe to walk through. Sample exhibits open read-only.
 */
export default function ExhibitRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const sample = PREVIEW_EXHIBIT_DETAIL.find((e) => e.id === id) ?? null;
  const [exhibit, setExhibit] = useState<Exhibit | null | undefined>(sample ?? undefined);
  const [page, setPage] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (sample) return;
      loadExhibit(id).then(setExhibit, () => setExhibit(null));
    }, [id, sample]),
  );

  const room = roomFor(exhibit?.theme);
  const pages = exhibit ? exhibit.items.length + 1 : 1;

  return (
    <View style={[styles.fill, { backgroundColor: room.wall }]} testID="exhibit-room">
      {exhibit === undefined ? null : exhibit === null ? (
        <RoomWall room={room} width={width} height={height}>
          <ThemedText style={{ color: room.ink }}>This exhibit is gone.</ThemedText>
        </RoomWall>
      ) : (
        <FlatList
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={[null, ...exhibit.items]}
          keyExtractor={(item) => item?.captureId ?? 'title'}
          getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
          scrollEventThrottle={64}
          onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) =>
            item ? (
              <HungWork room={room} item={item} width={width} height={height} />
            ) : (
              <TitleWall room={room} exhibit={exhibit} width={width} height={height} />
            )
          }
        />
      )}

      <View style={[styles.bar, { top: insets.top + Spacing.two }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12} testID="room-close">
          <ThemedText style={[styles.barText, { color: room.ink }]}>Close</ThemedText>
        </Pressable>
        {exhibit && !sample ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(exhibitHref(exhibit.id))}
            hitSlop={12}
            testID="room-edit">
            <ThemedText style={[styles.barText, { color: room.ink }]}>Edit</ThemedText>
          </Pressable>
        ) : null}
      </View>
      {exhibit && pages > 1 ? (
        <ThemedText
          style={[styles.counter, { bottom: insets.bottom + Spacing.three, color: room.inkSecondary }]}
          testID="room-counter">
          {page === 0
            ? `${exhibit.items.length} ${exhibit.items.length === 1 ? 'work' : 'works'}. Swipe to walk through`
            : `${page} of ${pages - 1}`}
        </ThemedText>
      ) : null}
    </View>
  );
}

function TitleWall({ room, exhibit, width, height }: { room: Room; exhibit: Exhibit; width: number; height: number }) {
  const serif = room.labelFace === 'serif';
  return (
    <RoomWall room={room} width={width} height={height}>
      <View style={[styles.titleBlock, { width: width * 0.78 }]}>
        <ThemedText
          style={{
            color: room.ink,
            fontFamily: serif ? BrandFonts.display : BrandFonts.uiSemiBold,
            fontSize: serif ? 36 : 30,
            lineHeight: serif ? 42 : 36,
          }}>
          {exhibit.title}
        </ThemedText>
        {exhibit.intro ? (
          <ThemedText
            style={{
              color: room.ink,
              fontFamily: serif ? BrandFonts.displayRegular : BrandFonts.ui,
              fontSize: 17,
              lineHeight: 25,
            }}>
            {exhibit.intro}
          </ThemedText>
        ) : null}
        {!exhibit.items.length ? (
          <ThemedText style={{ color: room.inkSecondary, fontFamily: BrandFonts.ui, fontSize: 14 }}>
            Nothing hung yet. Tap Edit to add works you have captured.
          </ThemedText>
        ) : null}
        <ThemedText
          style={{ color: room.inkSecondary, fontFamily: BrandFonts.ui, fontSize: 13, marginTop: Spacing.two }}>
          {room.name} room
        </ThemedText>
      </View>
    </RoomWall>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bar: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  barText: { fontFamily: BrandFonts.uiMedium, fontSize: 16 },
  counter: { position: 'absolute', alignSelf: 'center', fontFamily: BrandFonts.ui, fontSize: 13 },
  titleBlock: { gap: Spacing.three },
});
