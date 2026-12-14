import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

/**
 * The artwork, whole and at its real aspect ratio (design rule 1). Never
 * cropped, tinted or overlaid. While loading, or if the image fails, a plain
 * paper-colored block holds the space.
 */
export function ArtImage({ uri, alt, initialAspect = 4 / 3 }: { uri: string | null; alt: string; initialAspect?: number }) {
  const theme = useTheme();
  const [aspect, setAspect] = useState(initialAspect);
  return (
    <View style={[styles.frame, { aspectRatio: aspect, backgroundColor: theme.backgroundElement }]}>
      {uri ? (
        <Image
          source={{ uri }}
          accessibilityLabel={alt}
          style={StyleSheet.absoluteFill}
          contentFit="contain"
          transition={150}
          onLoad={(e) => {
            const { width, height } = e.source;
            if (width > 0 && height > 0) setAspect(width / height);
          }}
        />
      ) : null}
    </View>
  );
}

/** Square thumbnail for grids and rows. The only place artwork is cropped. */
export function Thumb({ uri, size, alt }: { uri: string | null; size: number | `${number}%`; alt?: string }) {
  const theme = useTheme();
  return (
    <View style={{ width: size, aspectRatio: 1, backgroundColor: theme.backgroundElement }}>
      {uri ? (
        <Image source={{ uri }} accessibilityLabel={alt} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { width: '100%' },
});
