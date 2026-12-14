import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { getSupabase } from '@/lib/supabase';

import { countQueued, flushCaptureQueue, subscribeCaptureQueue } from './queue';

/**
 * Sends queued captures when they have a chance to go through: on app start,
 * when the app returns to the foreground, and when someone signs in. Mount once,
 * at the root.
 */
export function useCaptureQueueFlush(): void {
  useEffect(() => {
    void flushCaptureQueue();
    const app = AppState.addEventListener('change', (state) => {
      if (state === 'active') void flushCaptureQueue();
    });
    const auth = getSupabase()?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') void flushCaptureQueue();
    });
    return () => {
      app.remove();
      auth?.data.subscription.unsubscribe();
    };
  }, []);
}

/** Captures this user has waiting to upload. Zero when signed out. */
export function useQueuedCaptureCount(userId: string | null | undefined): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const refresh = () => {
      countQueued(userId).then((n) => alive && setCount(n));
    };
    refresh();
    const unsubscribe = subscribeCaptureQueue(refresh);
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [userId]);
  return userId ? count : 0;
}
