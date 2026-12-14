import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { RoomSwatch } from '@/components/exhibits/room';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { EXHIBIT_THEMES, ROOMS, roomFor, type ExhibitTheme } from '@/lib/exhibits/themes';

/** A row of small rooms to choose from, with the chosen room's description underneath. */
export function ThemePicker({ value, onChange }: { value: ExhibitTheme; onChange: (t: ExhibitTheme) => void }) {
  const theme = useTheme();
  return (
    <View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {EXHIBIT_THEMES.map((t) => {
          const on = t === value;
          return (
            <Pressable
              key={t}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={ROOMS[t].name}
              testID={`theme-${t}`}
              onPress={() => onChange(t)}
              style={styles.option}>
              <View style={[styles.ring, { borderColor: on ? theme.accent : 'transparent' }]}>
                <RoomSwatch room={ROOMS[t]} />
              </View>
              <ThemedText type="caption" themeColor={on ? 'text' : 'textSecondary'} style={styles.name}>
                {ROOMS[t].name}
              </ThemedText>
            </Pressable>
          );
        })}
      </ScrollView>
      <ThemedText type="caption" themeColor="textSecondary" testID="theme-line">
        {roomFor(value).line}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: Spacing.three, paddingBottom: Spacing.two },
  option: { width: 84, alignItems: 'center' },
  ring: { borderWidth: 2, padding: 2 },
  name: { marginTop: Spacing.one, textAlign: 'center' },
});
