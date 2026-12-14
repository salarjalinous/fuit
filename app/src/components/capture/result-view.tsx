import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FuitHicStamp } from '@/components/capture/stamp';
import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { pointsLine, QUEUED_COPY, rejectCopy, statusLine } from '@/lib/capture/copy';
import type { VerifyResponse } from '@/lib/capture/types';

export type ResultState =
  | { kind: 'verifying' }
  | { kind: 'done'; result: VerifyResponse }
  /** No connection: saved on the phone and sent later (capture spec, Offline). */
  | { kind: 'queued'; id: string }
  | { kind: 'error'; message: string; offline: boolean };

type Props = {
  state: ResultState;
  photoUri: string | null;
  username: string | null;
  onDone(): void;
  onRetry(): void;
  onNote?(): void;
};

/** Verifying, verified, pending, rejected, queued, and error states after the shutter. */
export function ResultView({ state, photoUri, username, onDone, onRetry, onNote }: Props) {
  const theme = useTheme();
  const photo = photoUri ? (
    <Image source={{ uri: photoUri }} style={styles.photo} contentFit="contain" accessibilityLabel="Your photo" />
  ) : null;

  if (state.kind === 'verifying') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {photo}
        <View style={styles.row}>
          <ActivityIndicator color={theme.textSecondary} />
          <ThemedText themeColor="textSecondary">Checking the line</ThemedText>
        </View>
      </View>
    );
  }

  if (state.kind === 'queued') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]} testID="capture-queued">
        {photo}
        <ThemedText type="subtitle">{QUEUED_COPY.title}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {QUEUED_COPY.body}
        </ThemedText>
        <View style={styles.actions}>
          {onNote ? <Button label="Add a field note" onPress={onNote} /> : null}
          <Button label="Done" onPress={onDone} primary />
        </View>
      </View>
    );
  }

  if (state.kind === 'error') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText type="subtitle">{state.offline ? 'No connection' : 'Something went wrong'}</ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {state.offline ? 'Your photo was not sent. Try again when you are back online.' : state.message}
        </ThemedText>
        <View style={styles.actions}>
          <Button label="Try again" onPress={onRetry} primary />
          <Button label="Done" onPress={onDone} />
        </View>
      </View>
    );
  }

  const r = state.result;
  if (r.status === 'rejected') {
    const copy = rejectCopy(r.reasons);
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {photo}
        <ThemedText type="subtitle" style={styles.centerText}>
          {copy.title}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {copy.tip}
        </ThemedText>
        <View style={styles.actions}>
          <Button label="Try again" onPress={onRetry} primary />
          <Button label="Done" onPress={onDone} />
        </View>
      </View>
    );
  }

  const pending = r.status === 'pending';
  const byline = [r.work?.artist_display, r.work?.date_display].filter(Boolean).join(', ');
  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.scroll}>
      {photo}
      {r.work ? (
        <View style={styles.work}>
          <Text style={[styles.title, { color: theme.text }]}>{r.work.title}</Text>
          {byline ? <ThemedText themeColor="textSecondary">{byline}</ThemedText> : null}
        </View>
      ) : null}
      <View style={styles.stamp}>
        <FuitHicStamp username={username} isoDate={r.captured_on} place={r.place?.name ?? ''} pencil={pending} />
      </View>
      {statusLine(r.status, r.repeat) ? (
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {statusLine(r.status, r.repeat)}
        </ThemedText>
      ) : null}
      {r.sensitive ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
          Kept for your record. Works like this earn no points; read its context on the work page.
        </ThemedText>
      ) : pointsLine(r) ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.centerText} testID="capture-points">
          {pointsLine(r)}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        {onNote ? <Button label="Add a field note" onPress={onNote} /> : null}
        <Button label="Done" onPress={onDone} primary />
      </View>
    </ScrollView>
  );
}

function Button({ label, onPress, primary = false }: { label: string; onPress(): void; primary?: boolean }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.button, primary ? { backgroundColor: theme.text } : { borderColor: theme.drawing, borderWidth: 1 }]}>
      <Text style={[styles.buttonText, { color: primary ? theme.background : theme.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  centerText: { textAlign: 'center' },
  scroll: { padding: Spacing.four, paddingTop: Spacing.five, gap: Spacing.three, alignItems: 'stretch' },
  photo: { width: '100%', aspectRatio: 4 / 5, maxHeight: 360, alignSelf: 'center' },
  row: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  work: { gap: Spacing.half },
  title: { fontFamily: BrandFonts.displayItalic, fontSize: 26, lineHeight: 32 },
  stamp: { paddingVertical: Spacing.four },
  actions: { flexDirection: 'row', gap: Spacing.two, justifyContent: 'center', marginTop: Spacing.two },
  button: { paddingHorizontal: Spacing.four, paddingVertical: Spacing.two + 4, borderRadius: 6 },
  buttonText: { fontFamily: BrandFonts.uiSemiBold, fontSize: 15 },
});
