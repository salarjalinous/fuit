import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemePicker } from '@/components/exhibits/theme-picker';
import { ThemedText } from '@/components/themed-text';
import { Thumb } from '@/components/ui/art-image';
import { PrimaryButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cleanTitle, createExhibit, EXHIBIT_INTRO_MAX, EXHIBIT_TITLE_MAX } from '@/lib/data/exhibits';
import { useMyCaptures } from '@/lib/data/my-captures';
import type { ExhibitTheme } from '@/lib/exhibits/themes';
import { roomHref } from '@/lib/navigation';

/** A new exhibit in one go: title, a description, the room, and which captured works to hang. */
export default function NewExhibitScreen() {
  const theme = useTheme();
  const { captures } = useMyCaptures();
  const [title, setTitle] = useState('');
  const [intro, setIntro] = useState('');
  const [room, setRoom] = useState<ExhibitTheme>('logbook');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function create() {
    if (busy) return;
    if (!cleanTitle(title)) {
      setError('Give the exhibit a title first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const id = await createExhibit(title, { intro, theme: room, captureIds: picked });
      router.replace(roomHref(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the exhibit. Try again.');
      setBusy(false);
    }
  }

  return (
    <Screen underHeader testID="exhibit-new-screen">
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="Title"
        placeholderTextColor={theme.textSecondary}
        maxLength={EXHIBIT_TITLE_MAX}
        returnKeyType="next"
        accessibilityLabel="Exhibit title"
        testID="exhibit-title-input"
        style={[styles.title, { color: theme.text, borderColor: theme.drawing }]}
      />
      <TextInput
        value={intro}
        onChangeText={setIntro}
        placeholder="What ties these works together? A line or two."
        placeholderTextColor={theme.textSecondary}
        maxLength={EXHIBIT_INTRO_MAX}
        multiline
        accessibilityLabel="Exhibit description"
        testID="exhibit-intro-input"
        style={[styles.intro, { color: theme.text, borderColor: theme.drawing }]}
      />

      <Section title="Room" testID="exhibit-new-room">
        <ThemePicker value={room} onChange={setRoom} />
      </Section>

      <Section
        title={picked.length ? `Works · ${picked.length} chosen` : 'Works'}
        note="Hung in the order you choose them"
        testID="exhibit-new-works">
        {captures === undefined ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Opening your captures
          </ThemedText>
        ) : !captures.length ? (
          <ThemedText type="default">
            Exhibits are built from works you have seen in person. Capture one and it shows up here. You can create the
            exhibit now and add works later.
          </ThemedText>
        ) : (
          <View style={styles.rows}>
            {captures.map((c) => {
              const n = picked.indexOf(c.id);
              const on = n >= 0;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={c.work.title}
                  testID={`new-pick-${c.id}`}
                  onPress={() => toggle(c.id)}
                  style={styles.row}>
                  <Thumb uri={c.work.imageUrl} size={56} />
                  <View style={{ flex: 1 }}>
                    <ThemedText type="artTitleSmall">{c.work.title}</ThemedText>
                    <ThemedText type="caption" themeColor="textSecondary">
                      {c.work.venueName}
                    </ThemedText>
                  </View>
                  <View style={[styles.check, { borderColor: on ? theme.accent : theme.drawing }]}>
                    {on ? (
                      <ThemedText type="caption" style={{ color: theme.accent }}>
                        {n + 1}
                      </ThemedText>
                    ) : (
                      <Icon name="plus" size={12} />
                    )}
                  </View>
                </Pressable>
              );
            })}
          </View>
        )}
      </Section>

      {error ? (
        <ThemedText type="small" style={{ color: theme.accent, marginTop: Spacing.three }}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.action}>
        <PrimaryButton label={busy ? 'Creating' : 'Create exhibit'} onPress={create} testID="exhibit-create" />
      </View>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.note}>
        Exhibits are private until you choose to share one by link. You can change everything later.
      </ThemedText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontFamily: BrandFonts.display,
    fontSize: 28,
    lineHeight: 36,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
  },
  intro: {
    fontFamily: BrandFonts.displayRegular,
    fontSize: 18,
    lineHeight: 26,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two,
    marginTop: Spacing.three,
    minHeight: 60,
  },
  rows: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56 },
  check: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  action: { marginTop: Spacing.four, alignSelf: 'flex-start' },
  note: { marginTop: Spacing.three },
});
