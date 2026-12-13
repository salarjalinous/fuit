import * as Location from 'expo-location';
import { useEffect, useState } from 'react';

import { NYC_CENTER } from '@/lib/works/discover';
import type { LatLng } from '@/lib/works/types';

/** Midtown Manhattan: used when location is off or denied. */
export const NYC_DEFAULT_CENTER: LatLng = NYC_CENTER;

export type MapCenterState = {
  center: LatLng;
  /** 'device' when the user granted location, otherwise 'default'. */
  origin: 'device' | 'default';
  loading: boolean;
};

/**
 * Asks for foreground ("while using the app") location only, at Balanced
 * accuracy, once. The position stays on the device; callers coarsen it before
 * any network request. Never requests background location.
 */
export function useMapCenter(): MapCenterState {
  const [state, setState] = useState<MapCenterState>({
    center: NYC_DEFAULT_CENTER,
    origin: 'default',
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') {
          if (!cancelled) setState((s) => ({ ...s, loading: false }));
          return;
        }
        const pos = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
        if (!cancelled) {
          setState({
            center: { latitude: pos.coords.latitude, longitude: pos.coords.longitude },
            origin: 'device',
            loading: false,
          });
        }
      } catch {
        if (!cancelled) setState((s) => ({ ...s, loading: false }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
