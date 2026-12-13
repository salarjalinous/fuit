import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { PostHogProvider } from 'posthog-react-native';
import { useEffect, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

import AppTabs from '@/components/app-tabs';
import { getAnalytics, POSTHOG_AUTOCAPTURE } from '@/lib/analytics';
import { useScreenTracking } from '@/lib/analytics/use-screen-tracking';

SplashScreen.preventAutoHideAsync();

function Analytics({ children }: { children: ReactNode }) {
  useScreenTracking();
  const client = getAnalytics();
  if (!client) return children;
  return (
    <PostHogProvider client={client} autocapture={POSTHOG_AUTOCAPTURE}>
      {children}
    </PostHogProvider>
  );
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);
  return (
    <Analytics>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AppTabs />
      </ThemeProvider>
    </Analytics>
  );
}
