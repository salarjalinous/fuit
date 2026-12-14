import Mapbox, { Camera, CircleLayer, LocationPuck, MapView, ShapeSource, SymbolLayer } from '@rnmapbox/maps';
import { useMemo } from 'react';
import { StyleSheet } from 'react-native';

import { placesToGeoJSON, type Place } from '@/lib/works/places';
import type { LatLng } from '@/lib/works/types';

const token = process.env.EXPO_PUBLIC_MAPBOX_TOKEN;
if (token) Mapbox.setAccessToken(token);
// Mapbox telemetry sends device location to Mapbox; Fuit never shares precise
// location with analytics vendors (AGENTS.md privacy defaults), so it stays off.
Mapbox.setTelemetryEnabled(false);

export const hasMapboxToken = Boolean(token);

type Props = {
  center: LatLng;
  zoom?: number;
  showUser: boolean;
  places: readonly Place[];
  onSelectPlace: (key: string) => void;
};

export function WorksMap({ center, zoom = 14, showUser, places, onSelectPlace }: Props) {
  const shape = useMemo(() => placesToGeoJSON(places), [places]);

  return (
    <MapView style={StyleSheet.absoluteFill} scaleBarEnabled={false} logoEnabled attributionEnabled>
      <Camera
        defaultSettings={{ centerCoordinate: [center.longitude, center.latitude], zoomLevel: zoom }}
        centerCoordinate={[center.longitude, center.latitude]}
        zoomLevel={zoom}
        animationDuration={600}
      />
      {showUser && <LocationPuck puckBearingEnabled={false} />}
      <ShapeSource
        id="places"
        shape={shape}
        onPress={(e) => {
          const key = e.features[0]?.properties?.key;
          if (typeof key === 'string') onSelectPlace(key);
        }}>
        <CircleLayer
          id="places-circle"
          style={{
            circleRadius: ['interpolate', ['linear'], ['get', 'count'], 1, 9, 20, 16],
            circleColor: '#7A1F1F',
            circleStrokeColor: '#FFFFFF',
            circleStrokeWidth: 2,
          }}
        />
        <SymbolLayer
          id="places-count"
          filter={['>', ['get', 'count'], 1]}
          style={{ textField: ['to-string', ['get', 'count']], textColor: '#FFFFFF', textSize: 11 }}
        />
      </ShapeSource>
    </MapView>
  );
}
