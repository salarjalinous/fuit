import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteAccount, useProfile } from '@/lib/auth/profile';
import { signOut } from '@/lib/auth/session';

/** Account: sign out and in-app deletion (App Store 5.1.1(v)). Linked from Profile settings. */
export default function AccountScreen() {
  const theme = useTheme();
  const { profile } = useProfile();
  const [busy, setBusy] = useState(false);

  function confirmDelete() {
    Alert.alert(
      'Delete your account?',
      'This deletes your captures, photos, field notes, and points. It cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await deleteAccount();
              router.dismissAll();
            } catch {
              Alert.alert('Could not delete', 'Check your connection and try again.');
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.background }]}>
      <ThemedText type="subtitle">{profile?.username ?? 'Account'}</ThemedText>
      <Pressable accessibilityRole="button" onPress={() => signOut().then(() => router.dismissAll())} style={styles.row}>
        <ThemedText>Sign out</ThemedText>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={confirmDelete} style={styles.row}>
        <ThemedText style={{ color: theme.accent }}>{busy ? 'Deleting' : 'Delete account'}</ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, padding: Spacing.four, gap: Spacing.three },
  row: { paddingVertical: Spacing.two },
});
