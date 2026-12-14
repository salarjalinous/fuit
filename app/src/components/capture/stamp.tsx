import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';

import { BrandFonts } from '@/constants/theme';
import { formatStampDate } from '@/lib/capture/stamp';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  username: string | null;
  isoDate: string;
  place: string;
  /** Pending captures are drawn in pencil until confirmed. */
  pencil?: boolean;
  animate?: boolean;
};

/**
 * The "fuit hic" stamp, after Van Eyck's 1434 inscription. The one place in
 * the app with flourish: ruled border, inked color, set slightly askew, and
 * pressed onto the page with a short settle.
 */
export function FuitHicStamp({ username, isoDate, place, pencil = false, animate = true }: Props) {
  const theme = useTheme();
  const ink = pencil ? theme.drawing : theme.accent;
  const scale = useSharedValue(animate ? 1.18 : 1);
  const opacity = useSharedValue(animate ? 0 : 1);

  useEffect(() => {
    if (!animate) return;
    opacity.value = withTiming(1, { duration: 140 });
    scale.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.back(1.6)) });
  }, [animate, opacity, scale]);

  const pressed = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ rotate: '-2.5deg' }, { scale: scale.value }],
  }));

  const line = [username, formatStampDate(isoDate)].filter(Boolean).join(', ');
  return (
    <Animated.View
      style={[styles.outer, { borderColor: ink, borderStyle: pencil ? 'dashed' : 'solid' }, pressed]}
      accessible
      accessibilityLabel={`${username ? `${username} ` : ''}fuit hic, ${formatStampDate(isoDate)}, ${place}`}
      testID="fuit-hic-stamp">
      <View style={[styles.inner, { borderColor: ink, borderStyle: pencil ? 'dashed' : 'solid' }]}>
        <Text style={[styles.motto, { color: ink }]}>fuit hic</Text>
        <Text style={[styles.line, { color: ink }]}>{line}</Text>
        <Text style={[styles.place, { color: ink }]} numberOfLines={2}>
          {place}
        </Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: { alignSelf: 'center', borderWidth: 2, padding: 3, borderRadius: 3 },
  inner: {
    borderWidth: 1,
    borderRadius: 2,
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: 'center',
    minWidth: 220,
    maxWidth: 300,
  },
  motto: { fontFamily: BrandFonts.displayItalic, fontSize: 34, lineHeight: 40 },
  line: { fontFamily: BrandFonts.displayRegular, fontSize: 17, lineHeight: 22, marginTop: 2 },
  place: { fontFamily: BrandFonts.displayRegular, fontSize: 17, lineHeight: 22, textAlign: 'center' },
});
