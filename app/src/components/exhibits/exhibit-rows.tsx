import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { Icon } from '@/components/ui/icon';
import { Spacing } from '@/constants/theme';
import type { ExhibitSummary } from '@/lib/data/exhibits';
import { exhibitHref } from '@/lib/navigation';

const countLabel = (n: number) => (n === 1 ? '1 work' : `${n} works`);

/** Exhibit rows plus a "New exhibit" row. Sample rows are not tappable. */
export function ExhibitRows({ exhibits, sample }: { exhibits: readonly ExhibitSummary[]; sample: boolean }) {
  return (
    <View style={styles.rows}>
      {exhibits.map((e) => (
        <Pressable
          key={e.id}
          disabled={sample}
          accessibilityRole={sample ? undefined : 'link'}
          testID={`exhibit-row-${e.id}`}
          onPress={() => router.push(exhibitHref(e.id))}
          style={styles.row}>
          <Thumb uri={e.coverUrl} size={56} />
          <View style={{ flex: 1 }}>
            <ThemedText type="default">{e.title}</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              {countLabel(e.count)}
              {e.visibility === 'link' ? ' · Shared by link' : ''}
            </ThemedText>
          </View>
        </Pressable>
      ))}
      <Pressable
        accessibilityRole="button"
        testID="exhibit-new"
        onPress={() => router.push(sample ? { pathname: '/sign-in', params: { next: 'capture' } } : '/exhibit/new')}
        style={styles.row}>
        <View style={styles.plus}>
          <Icon name="plus" size={20} />
        </View>
        <View style={{ flex: 1 }}>
          <ThemedText type="default">New exhibit</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            Hang works you have captured, in your order, with your notes.
          </ThemedText>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  rows: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  plus: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
});
