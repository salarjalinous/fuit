import { Link, router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, Switch, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemePicker } from '@/components/exhibits/theme-picker';
import { Thumb } from '@/components/ui/art-image';
import { TextButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Screen } from '@/components/ui/screen';
import { Section } from '@/components/ui/section';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  deleteExhibit,
  EXHIBIT_INTRO_MAX,
  EXHIBIT_NOTE_MAX,
  EXHIBIT_TITLE_MAX,
  exhibitShareUrl,
  loadExhibit,
  moveItem,
  removeItem,
  setNote,
  setPositions,
  updateExhibit,
  type Exhibit,
  type ExhibitItem,
} from '@/lib/data/exhibits';
import { addWorksHref, roomHref, workHref } from '@/lib/navigation';

/**
 * Theatrum editor: title, intro, works in order with a note each, and the
 * share-by-link switch. Edits save when a field loses focus.
 */
export default function ExhibitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [exhibit, setExhibit] = useState<Exhibit | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setExhibit(await loadExhibit(id));
    } catch {
      setError('Could not load this exhibit. Check your connection.');
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  async function run(step: () => Promise<void>) {
    setError(null);
    try {
      await step();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That did not save. Try again.');
    }
    await reload();
  }

  if (exhibit === undefined) {
    return (
      <Screen underHeader testID="exhibit-screen">
        <ThemedText type="caption" themeColor="textSecondary">
          {error ?? 'Opening'}
        </ThemedText>
      </Screen>
    );
  }
  if (exhibit === null) {
    return (
      <Screen underHeader testID="exhibit-screen">
        <ThemedText type="default">This exhibit is gone.</ThemedText>
      </Screen>
    );
  }

  const shared = exhibit.visibility === 'link' && exhibit.shareToken;

  return (
    <Screen underHeader testID="exhibit-screen">
      <Stack.Screen options={{ title: '' }} />
      <TitleField
        key={`t-${exhibit.title}`}
        initial={exhibit.title}
        onSave={(title) => run(() => updateExhibit(exhibit.id, { title }))}
      />
      <IntroField
        key={`i-${exhibit.intro ?? ''}`}
        initial={exhibit.intro ?? ''}
        onSave={(intro) => run(() => updateExhibit(exhibit.id, { intro }))}
      />
      {error ? (
        <ThemedText type="small" style={{ color: theme.accent, marginTop: Spacing.two }}>
          {error}
        </ThemedText>
      ) : null}

      <TextButton label="View in the room" onPress={() => router.push(roomHref(exhibit.id))} testID="exhibit-view" />

      <Section title="Room" testID="exhibit-room-picker">
        <ThemePicker value={exhibit.theme} onChange={(theme) => run(() => updateExhibit(exhibit.id, { theme }))} />
      </Section>

      <Section title={exhibit.items.length ? `Works · ${exhibit.items.length}` : 'Works'} testID="exhibit-works">
        {exhibit.items.length ? (
          <View style={styles.items}>
            {exhibit.items.map((item, index) => (
              <ItemRow
                key={item.captureId}
                item={item}
                first={index === 0}
                last={index === exhibit.items.length - 1}
                onMove={(dir) => run(() => setPositions(exhibit.id, moveItem(exhibit.items, index, dir)))}
                onRemove={() => run(() => removeItem(exhibit.id, item.captureId))}
                onNote={(note) => run(() => setNote(exhibit.id, item.captureId, note))}
              />
            ))}
          </View>
        ) : (
          <ThemedText type="default">Nothing hung yet. Add works from your captures.</ThemedText>
        )}
        <TextButton label="Add works" onPress={() => router.push(addWorksHref(exhibit.id))} testID="exhibit-add" />
      </Section>

      <Section title="Sharing" testID="exhibit-sharing">
        <View style={styles.shareRow}>
          <View style={{ flex: 1 }}>
            <ThemedText type="default">Share by link</ThemedText>
            <ThemedText type="caption" themeColor="textSecondary">
              Anyone with the link sees the catalog images, titles, venues and your notes. Never your photos or the days
              you went. Sensitive works stay out of the shared view.
            </ThemedText>
          </View>
          <Switch
            value={exhibit.visibility === 'link'}
            onValueChange={(on) => run(() => updateExhibit(exhibit.id, { visibility: on ? 'link' : 'private' }))}
            trackColor={{ true: theme.accent, false: theme.drawing }}
            thumbColor={theme.background}
            ios_backgroundColor={theme.drawing}
            accessibilityLabel="Share by link"
            testID="exhibit-share-switch"
          />
        </View>
        {shared ? (
          <TextButton
            label="Send the link"
            testID="exhibit-share-send"
            onPress={() =>
              Share.share({ message: `${exhibit.title}, an exhibit on Fuit: ${exhibitShareUrl(exhibit.shareToken!)}` })
            }
          />
        ) : null}
        {shared ? (
          <ThemedText type="caption" themeColor="textSecondary">
            Turning sharing off retires this link for good.
          </ThemedText>
        ) : null}
      </Section>

      <View style={styles.danger}>
        <TextButton
          label="Delete exhibit"
          testID="exhibit-delete"
          onPress={() =>
            Alert.alert('Delete this exhibit?', 'Your captures stay in your logbook.', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  await deleteExhibit(exhibit.id).catch(() => undefined);
                  router.back();
                },
              },
            ])
          }
        />
      </View>
    </Screen>
  );
}

function TitleField({ initial, onSave }: { initial: string; onSave: (title: string) => void }) {
  const theme = useTheme();
  const [value, setValue] = useState(initial);
  return (
    <TextInput
      value={value}
      onChangeText={setValue}
      onEndEditing={() => value.trim() !== initial && onSave(value)}
      maxLength={EXHIBIT_TITLE_MAX}
      accessibilityLabel="Exhibit title"
      testID="exhibit-title"
      style={[styles.title, { color: theme.text }]}
    />
  );
}

function IntroField({ initial, onSave }: { initial: string; onSave: (intro: string) => void }) {
  const theme = useTheme();
  const [value, setValue] = useState(initial);
  return (
    <TextInput
      value={value}
      onChangeText={setValue}
      onEndEditing={() => value.trim() !== initial && onSave(value)}
      placeholder="A line or two on what ties these works together"
      placeholderTextColor={theme.textSecondary}
      maxLength={EXHIBIT_INTRO_MAX}
      multiline
      accessibilityLabel="Exhibit introduction"
      testID="exhibit-intro"
      style={[styles.intro, { color: theme.text }]}
    />
  );
}

function ItemRow({
  item,
  first,
  last,
  onMove,
  onRemove,
  onNote,
}: {
  item: ExhibitItem;
  first: boolean;
  last: boolean;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
  onNote: (note: string) => void;
}) {
  const theme = useTheme();
  const [note, setNoteText] = useState(item.note ?? '');
  const sensitive = item.work.sensitivity !== 'none';
  return (
    <View style={styles.item} testID={`exhibit-item-${item.captureId}`}>
      <View style={styles.itemTop}>
        <Link href={workHref(item.work.id)} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={item.work.title}>
            <Thumb uri={item.work.imageUrl} size={64} />
          </Pressable>
        </Link>
        <View style={{ flex: 1 }}>
          <ThemedText type="artTitleSmall">{item.work.title}</ThemedText>
          <ThemedText type="caption" themeColor="textSecondary">
            {[item.work.artist, item.work.venueName].filter(Boolean).join(' · ')}
          </ThemedText>
          {sensitive ? (
            <ThemedText type="caption" themeColor="textSecondary">
              Left out of the shared view
            </ThemedText>
          ) : null}
        </View>
        <View style={styles.controls}>
          <IconButton name="chevron.up" label="Move up" disabled={first} onPress={() => onMove(-1)} />
          <IconButton name="chevron.down" label="Move down" disabled={last} onPress={() => onMove(1)} />
          <IconButton name="xmark" label="Remove from exhibit" onPress={onRemove} />
        </View>
      </View>
      <TextInput
        value={note}
        onChangeText={setNoteText}
        onEndEditing={() => note.trim() !== (item.note ?? '') && onNote(note)}
        placeholder="Your note on this work"
        placeholderTextColor={theme.textSecondary}
        maxLength={EXHIBIT_NOTE_MAX}
        multiline
        accessibilityLabel={`Note on ${item.work.title}`}
        style={[styles.note, { color: theme.text, borderColor: theme.drawing }]}
      />
    </View>
  );
}

function IconButton({
  name,
  label,
  disabled,
  onPress,
}: {
  name: 'chevron.up' | 'chevron.down' | 'xmark';
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      style={[styles.iconButton, { opacity: disabled ? 0.3 : 1 }]}>
      <Icon name={name} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  title: { fontFamily: BrandFonts.display, fontSize: 32, lineHeight: 40, paddingVertical: Spacing.one },
  intro: { fontFamily: BrandFonts.displayRegular, fontSize: 18, lineHeight: 26, marginTop: Spacing.two, minHeight: 52 },
  items: { gap: Spacing.four, marginBottom: Spacing.two },
  item: { gap: Spacing.two },
  itemTop: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  controls: { flexDirection: 'row', gap: 2 },
  iconButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  note: {
    fontFamily: BrandFonts.ui,
    fontSize: 15,
    lineHeight: 21,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.one,
  },
  shareRow: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  danger: { marginTop: 52 },
});
