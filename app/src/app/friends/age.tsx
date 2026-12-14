import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton, TextButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { askDeviceAgeBand, declaredAgeRangeSupported } from '@/lib/age/declared-range';
import { setAgeBand, type AgeBand } from '@/lib/social/api';

/**
 * Age gate for Social (18+, decided 2026-12-13). On iOS 26+ it asks Apple's
 * Declared Age Range first; elsewhere, or if the user declines, it asks the
 * plain question. The answer can only be lowered later, never raised in the app.
 */
export default function AgeScreen() {
  const [busy, setBusy] = useState(false);
  const [askPlainly, setAskPlainly] = useState(!declaredAgeRangeSupported());

  async function save(band: AgeBand) {
    try {
      await setAgeBand(band);
      router.back();
    } catch (e) {
      Alert.alert('That did not save', e instanceof Error ? e.message : undefined);
      setBusy(false);
    }
  }

  async function choose(band: AgeBand) {
    if (busy) return;
    setBusy(true);
    await save(band);
  }

  async function askApple() {
    if (busy) return;
    setBusy(true);
    const band = await askDeviceAgeBand();
    if (band === 'unavailable') {
      setBusy(false);
      setAskPlainly(true);
      return;
    }
    await save(band);
  }

  return (
    <Screen underHeader testID="age-screen">
      <ThemedText type="title" accessibilityRole="header">
        Are you 18 or older?
      </ThemedText>
      <ThemedText type="default" style={styles.body}>
        Social is for adults for now, because it shares where friends have been. If you are under 18 you keep
        everything else: capturing, your logbook, streaks and exhibits.
      </ThemedText>
      {askPlainly ? (
        <>
          <ThemedText type="caption" themeColor="textSecondary" style={styles.body}>
            You cannot change this to 18 or older later from the app.
          </ThemedText>
          <View style={styles.actions}>
            <PrimaryButton label="I am 18 or older" testID="age-adult" onPress={() => choose('18_plus')} />
            <TextButton label="I am under 18" testID="age-minor" onPress={() => choose('13_17')} />
          </View>
        </>
      ) : (
        <>
          <ThemedText type="caption" themeColor="textSecondary" style={styles.body}>
            Your iPhone shares an age range only, never your birthday.
          </ThemedText>
          <View style={styles.actions}>
            <PrimaryButton label={busy ? 'Asking' : 'Share my age range'} testID="age-apple" onPress={askApple} />
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: Spacing.three },
  actions: { marginTop: Spacing.five, gap: Spacing.two, alignItems: 'flex-start' },
});
