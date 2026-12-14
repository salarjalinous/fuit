import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { FEELINGS, VISIT_REACTIONS } from '@/lib/capture/copy';
import { cleanNote, type FieldNote, isEmptyNote, MAX_NOTE_LENGTH } from '@/lib/capture/notes';

type Props = {
  /** Sensitive works get a context prompt only: no reaction, no feeling words. */
  sensitive: boolean;
  onSave(note: FieldNote): void;
  onSkip(): void;
  saving?: boolean;
};

/** Private note on the visit, never the art. About ten seconds; Skip is always there. */
export function FieldNoteSheet({ sensitive, onSave, onSkip, saving = false }: Props) {
  const theme = useTheme();
  const [note, setNote] = useState<FieldNote>({ reaction: null, feelings: [], body: '' });
  const toggleFeeling = (f: string) =>
    setNote((n) => {
      if (n.feelings.includes(f)) return { ...n, feelings: n.feelings.filter((x) => x !== f) };
      return n.feelings.length >= 3 ? n : { ...n, feelings: [...n.feelings, f] };
    });

  return (
    <View style={[styles.sheet, { backgroundColor: theme.backgroundElement }]} testID="field-note-sheet">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bounces={false}>
        <View style={styles.header}>
          <ThemedText type="subtitle">{sensitive ? 'A note for yourself' : 'How was the visit?'}</ThemedText>
          <Pressable onPress={onSkip} hitSlop={12} accessibilityRole="button">
            <ThemedText type="link" themeColor="textSecondary">
              Skip
            </ThemedText>
          </Pressable>
        </View>

        {sensitive ? null : (
          <View style={styles.reactions} accessibilityRole="radiogroup">
            {VISIT_REACTIONS.map((r) => {
              const on = note.reaction === r.value;
              return (
                <Pressable
                  key={r.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  onPress={() => setNote((n) => ({ ...n, reaction: on ? null : r.value }))}
                  style={styles.reaction}>
                  <Text style={[styles.reactionText, { color: on ? theme.accent : theme.text }]}>{r.label}</Text>
                  <View style={[styles.mark, { backgroundColor: on ? theme.accent : 'transparent', borderColor: on ? theme.accent : theme.drawing }]} />
                </Pressable>
              );
            })}
          </View>
        )}

        <TextInput
          value={note.body}
          onChangeText={(body) => setNote((n) => ({ ...n, body }))}
          placeholder={sensitive ? 'What did you learn about its context?' : 'The room, the light, what stayed with you'}
          placeholderTextColor={theme.textSecondary}
          multiline
          maxLength={MAX_NOTE_LENGTH}
          style={[styles.input, { color: theme.text, borderColor: theme.drawing }]}
        />

        {sensitive ? null : (
          <Text style={styles.feelings}>
            {FEELINGS.map((f, i) => {
              const on = note.feelings.includes(f);
              return (
                <Text key={f}>
                  <Text
                    onPress={() => toggleFeeling(f)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={{ color: on ? theme.accent : theme.textSecondary, fontFamily: on ? BrandFonts.uiSemiBold : BrandFonts.ui }}>
                    {f}
                  </Text>
                  {i < FEELINGS.length - 1 ? <Text style={{ color: theme.drawing }}>{'   '}</Text> : null}
                </Text>
              );
            })}
          </Text>
        )}

        <View style={styles.footer}>
          <ThemedText type="small" themeColor="textSecondary">
            Private to you. Notes never change points.
          </ThemedText>
          <Pressable
            disabled={saving || isEmptyNote(note)}
            onPress={() => onSave(cleanNote(note))}
            accessibilityRole="button"
            style={[styles.save, { backgroundColor: theme.text, opacity: saving || isEmptyNote(note) ? 0.35 : 1 }]}>
            <Text style={[styles.saveText, { color: theme.background }]}>{saving ? 'Saving' : 'Save note'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { flexShrink: 1, borderTopLeftRadius: 14, borderTopRightRadius: 14, overflow: 'hidden' },
  scroll: { flexGrow: 0 },
  content: { padding: Spacing.four, paddingBottom: Spacing.five, gap: Spacing.three },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  reactions: { gap: Spacing.one },
  reaction: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.two },
  reactionText: { fontFamily: BrandFonts.display, fontSize: 21, lineHeight: 26 },
  mark: { width: 14, height: 14, borderRadius: 7, borderWidth: 1 },
  input: { minHeight: 76, borderBottomWidth: StyleSheet.hairlineWidth, fontFamily: BrandFonts.ui, fontSize: 16, lineHeight: 22, paddingVertical: Spacing.two, textAlignVertical: 'top' },
  feelings: { fontFamily: BrandFonts.ui, fontSize: 15, lineHeight: 26 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.three },
  save: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two + 2, borderRadius: 6 },
  saveText: { fontFamily: BrandFonts.uiSemiBold, fontSize: 15 },
});
