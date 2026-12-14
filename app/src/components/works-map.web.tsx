import type { Place } from '@/lib/works/places';
import type { LatLng } from '@/lib/works/types';

/** Web has no Mapbox build; Explore shows its list instead. */
export const hasMapboxToken = false;

export function WorksMap(_props: {
  center: LatLng;
  zoom?: number;
  showUser: boolean;
  places: readonly Place[];
  onSelectPlace: (key: string) => void;
}) {
  return null;
}
