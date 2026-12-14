import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { FuitHicStamp } from '@/components/capture/stamp';
import { ThemedText } from '@/components/themed-text';
import { TextButton } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useProfile } from '@/lib/auth/profile';
import { useLogbook, type LogCapture } from '@/lib/data/logbook';
import { workHref } from '@/lib/navigation';
import { PREVIEW_USERNAME } from '@/lib/preview/data';

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Your captures one at a time, newest first, in the same order as Home and Profile. Swipe for the next. */
export default function CapturesScreen() {
  const { start } = useLocalSearchParams<{ start?: string }>();
  const now = useMemo(() => new Date(), []);
  const logbook = useLogbook(now);
  const { profile } = useProfile();
  const { width } = useWindowDimensions();
  const captures = logbook.captures;
  const first = Math.max(
    0,
    captures.findIndex((c) => c.id === start),
  );
  const [page, setPage] = useState(first);
  const username = logbook.mode === 'sample' ? PREVIEW_USERNAME : (profile?.username ?? null);

  if (!captures.length) {
    return (
      <View style={styles.empty} testID="captures-screen">
        <Stack.Screen options={{ title: '' }} />
        <ThemedText type="caption" themeColor="textSecondary">
          {logbook.mode === 'loading' ? 'Opening' : 'No captures yet.'}
        </ThemedText>
      </View>
    );
  }

  return (
    <View style={styles.fill} testID="captures-screen">
      <Stack.Screen options={{ title: `${Math.min(page, captures.length - 1) + 1} of ${captures.length}` }} />
      <FlatList
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        data={captures}
        keyExtractor={(c) => c.id}
        initialScrollIndex={first}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <CapturePage capture={item} width={width} username={username} sample={logbook.mode === 'sample'} />
        )}
      />
    </View>
  );
}

function CapturePage({
  capture,
  width,
  username,
  sample,
}: {
  capture: LogCapture;
  width: number;
  username: string | null;
  sample: boolean;
}) {
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const [aspect, setAspect] = useState(4 / 5);
  const maxW = width - Spacing.four * 2;
  const maxH = height * 0.45;
  const w = Math.min(maxW, maxH * aspect);
  return (
    <View style={[styles.page, { width }]} testID={`capture-page-${capture.id}`}>
      <View style={[styles.imageArea, { height: maxH }]}>
        <View style={{ width: w, height: w / aspect, backgroundColor: theme.backgroundElement }}>
          {capture.work.imageUrl ? (
            <Image
              source={{ uri: capture.work.imageUrl }}
              accessibilityLabel={capture.work.title}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
              transition={150}
              onLoad={(e) => {
                const { width: iw, height: ih } = e.source;
                if (iw > 0 && ih > 0) setAspect(iw / ih);
              }}
            />
          ) : null}
        </View>
      </View>
      <ThemedText type="artTitle" style={styles.title}>
        {capture.work.title}
      </ThemedText>
      <View style={styles.stamp}>
        <FuitHicStamp
          username={username}
          isoDate={isoDay(capture.capturedAt)}
          place={capture.work.venueName}
          animate={false}
        />
      </View>
      <ThemedText type="caption" themeColor="textSecondary">
        {capture.points} points{sample ? '. Sample data' : ''}
      </ThemedText>
      <TextButton label="About this work" onPress={() => router.push(workHref(capture.work.id))} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  page: { paddingHorizontal: Spacing.four, paddingTop: Spacing.three },
  imageArea: { alignItems: 'center', justifyContent: 'center' },
  title: { marginTop: Spacing.four },
  stamp: { marginTop: Spacing.three, marginBottom: Spacing.two, alignSelf: 'flex-start' },
});
