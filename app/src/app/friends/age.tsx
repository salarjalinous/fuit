import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { PrimaryButton, TextButton } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Spacing } from '@/constants/theme';
import { setAgeBand, type AgeBand } from '@/lib/social/api';

/**
 * Age gate for Social (18+, decided 2026-12-13). The answer can only be lowered
 * later, never raised from the app. Apple's Declared Age Range replaces this
 * self-declaration once the native module ships in a build.
 */
export default function AgeScreen() {
  const [busy, setBusy] = useState(false);

  async function choose(band: AgeBand) {
    if (busy) return;
    setBusy(true);
    try {
      await setAgeBand(band);
      router.back();
    } catch (e) {
      Alert.alert('That did not save', e instanceof Error ? e.message : undefined);
      setBusy(false);
    }
  }

  return (
    <Screen underHeader testID="age-screen">
      <ThemedText type="title" accessibilityRole="header">
        Are you 18 or older?
      </ThemedText>
      <ThemedText type="default" style={styles.body}>
        Social is for adults for now, because it shares where friends have been. If you are under 18 you keep everything
        else: capturing, your logbook, streaks and exhibits.
      </ThemedText>
      <ThemedText type="caption" themeColor="textSecondary" style={styles.body}>
        You cannot change this to 18 or older later from the app.
      </ThemedText>
      <View style={styles.actions}>
        <PrimaryButton label="I am 18 or older" testID="age-adult" onPress={() => choose('18_plus')} />
        <TextButton label="I am under 18" testID="age-minor" onPress={() => choose('13_17')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: Spacing.three },
  actions: { marginTop: Spacing.five, gap: Spacing.two, alignItems: 'flex-start' },
});
