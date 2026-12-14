import * as AppleAuthentication from 'expo-apple-authentication';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { BrandFonts, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithApple } from '@/lib/auth/apple';
import { getSupabase } from '@/lib/supabase';

/**
 * Sign in. Apple first; Google joins next (decided 2026-12-13: Apple and Google
 * only at launch). After sign-in, a new user picks a username for the stamp.
 */
export default function SignInScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const theme = useTheme();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function apple() {
    setError(null);
    setBusy(true);
    try {
      if ((await signInWithApple()) === 'canceled') return;
      const user = (await getSupabase()!.auth.getUser()).data.user;
      const { data } = await getSupabase()!.from('profiles').select('username').eq('id', user!.id).maybeSingle();
      if (!data?.username) router.replace({ pathname: '/choose-username', params: next ? { next } : {} });
      else if (next === 'camera') router.replace('/camera');
      else router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.fill, { backgroundColor: theme.background, paddingTop: insets.top + Spacing.six, paddingBottom: insets.bottom + Spacing.four }]}>
      <View style={styles.top}>
        <Text style={[styles.word, { color: theme.text }]}>Fuit</Text>
        <ThemedText themeColor="textSecondary" style={styles.lede}>
          Sign in to keep your captures. Your username is the only thing other people ever see.
        </ThemedText>
      </View>
      <View style={styles.bottom}>
        {Platform.OS === 'ios' ? (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
            buttonStyle={
              scheme === 'dark'
                ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
            }
            cornerRadius={6}
            style={[styles.apple, busy && { opacity: 0.5 }]}
            onPress={busy ? () => {} : apple}
          />
        ) : (
          <ThemedText themeColor="textSecondary">Sign-in on this device arrives with Google sign-in.</ThemedText>
        )}
        {error ? <ThemedText style={{ color: theme.accent }}>{error}</ThemedText> : null}
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={styles.later}>
          <ThemedText type="link" themeColor="textSecondary">
            Not now
          </ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, paddingHorizontal: Spacing.four, justifyContent: 'space-between' },
  top: { gap: Spacing.three },
  word: { fontFamily: BrandFonts.displayItalic, fontSize: 64, lineHeight: 72 },
  lede: { fontSize: 17, lineHeight: 25, maxWidth: 320 },
  bottom: { gap: Spacing.three, alignItems: 'stretch' },
  apple: { height: 50, width: '100%' },
  later: { alignSelf: 'center' },
});
