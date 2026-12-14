import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cleanTitle, createExhibit, EXHIBIT_TITLE_MAX } from '@/lib/data/exhibits';
import { exhibitHref } from '@/lib/navigation';

/** Name a new exhibit, then go straight to hanging works in it. */
export default function NewExhibitScreen() {
  const theme = useTheme();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    if (busy || !cleanTitle(title)) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createExhibit(title);
      router.replace(exhibitHref(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the exhibit. Try again.');
      setBusy(false);
    }
  }

  return (
    <Screen underHeader testID="exhibit-new-screen">
      <ThemedText type="default">Every exhibit starts with a title. You can change it later.</ThemedText>
      <TextInput
        value={title}
        onChangeText={setTitle}
        onSubmitEditing={create}
        placeholder="Water and light"
        placeholderTextColor={theme.textSecondary}
        maxLength={EXHIBIT_TITLE_MAX}
        autoFocus
        returnKeyType="done"
        accessibilityLabel="Exhibit title"
        testID="exhibit-title-input"
        style={[styles.input, { color: theme.text, borderColor: theme.drawing }]}
      />
      {error ? (
        <ThemedText type="small" style={{ color: theme.accent }}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.action}>
        <PrimaryButton label={busy ? 'Creating' : 'Create exhibit'} onPress={create} testID="exhibit-create" />
      </View>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.note}>
        Exhibits are private until you choose to share one by link.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  input: {
    fontFamily: BrandFonts.display,
    fontSize: 28,
    lineHeight: 36,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    marginTop: Spacing.four,
  },
  action: { marginTop: Spacing.four, alignSelf: 'flex-start' },
  note: { marginTop: Spacing.three },
});
