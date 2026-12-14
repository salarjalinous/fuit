import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { PrimaryButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { addItems, loadExhibit, nextPosition, type Exhibit } from '@/lib/data/exhibits';
import { useMyCaptures } from '@/lib/data/my-captures';

/** Pick works for an exhibit from the user's own verified captures. */
export default function AddWorksScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const { captures } = useMyCaptures();
  const [exhibit, setExhibit] = useState<Exhibit | null | undefined>(undefined);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadExhibit(id).then(setExhibit, () => setExhibit(null));
  }, [id]);

  const hung = new Set(exhibit?.items.map((i) => i.captureId) ?? []);
  const choices = (captures ?? []).filter((c) => !hung.has(c.id));

  const toggle = (captureId: string) =>
    setPicked((p) => (p.includes(captureId) ? p.filter((x) => x !== captureId) : [...p, captureId]));

  async function add() {
    if (!exhibit || !picked.length || busy) return;
    setBusy(true);
    try {
      await addItems(exhibit.id, picked, nextPosition(exhibit.items));
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add those works. Try again.');
      setBusy(false);
    }
  }

  return (
    <Screen underHeader testID="exhibit-add-screen">
      {captures === undefined || exhibit === undefined ? (
        <ThemedText type="caption" themeColor="textSecondary">
          Opening your captures
        </ThemedText>
      ) : !choices.length ? (
        <ThemedText type="default">
          {captures.length
            ? 'Every work you have captured is already in this exhibit.'
            : 'Exhibits are built from works you have captured in person. Capture one and it will show up here.'}
        </ThemedText>
      ) : (
        <View style={styles.rows}>
          {choices.map((c) => {
            const on = picked.includes(c.id);
            return (
              <Pressable
                key={c.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={c.work.title}
                testID={`pick-${c.id}`}
                onPress={() => toggle(c.id)}
                style={styles.row}>
                <Thumb uri={c.work.imageUrl} size={56} />
                <View style={{ flex: 1 }}>
                  <ThemedText type="default">{c.work.title}</ThemedText>
                  <ThemedText type="caption" themeColor="textSecondary">
                    {c.work.venueName}
                  </ThemedText>
                </View>
                <View style={[styles.check, { borderColor: on ? theme.accent : theme.drawing }]}>
                  {on ? <Icon name="checkmark" size={14} color={theme.accent} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      {error ? (
        <ThemedText type="small" style={{ color: theme.accent, marginTop: Spacing.two }}>
          {error}
        </ThemedText>
      ) : null}
      {picked.length ? (
        <View style={styles.action}>
          <PrimaryButton
            label={busy ? 'Adding' : picked.length === 1 ? 'Add 1 work' : `Add ${picked.length} works`}
            onPress={add}
            testID="exhibit-add-confirm"
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  action: { marginTop: Spacing.four },
});
