import {
  TMapDeltaLatLng,
  coordsToRegion,
  defaultRegionDelta,
} from '@monorepo/expo/shared/ui-components';
import { useMemo } from 'react';
import { useClientInteractionsMapStateHmis } from '../../../../../../state';

type TProps = {
  /** Only the coordinates are read, so any note shape with a location works. */
  interaction?: {
    id?: string;
    location?: { point?: [number, number] | null } | null;
  } | null;
  delta?: TMapDeltaLatLng;
};

export function useInteractionsMapRegion({ interaction, delta }: TProps) {
  const [mapState] = useClientInteractionsMapStateHmis();

  const region = mapState?.region;

  const { latitude, longitude, latitudeDelta, longitudeDelta } = region || {};

  const regionKey = region
    ? `${latitude},${longitude},${latitudeDelta},${longitudeDelta}`
    : null;

  const deltaKey = delta
    ? `${delta.latitudeDelta},${delta.longitudeDelta}`
    : null;

  return useMemo(() => {
    if (!interaction) {
      return null;
    }

    if (region) {
      return region;
    }

    const point = interaction.location?.point;

    if (!point) {
      return null;
    }

    const latLngDeltas = delta || defaultRegionDelta;

    const [longitude, latitude] = point;

    return coordsToRegion({
      latitude,
      longitude,
      ...latLngDeltas,
    });
    // regionKey, interaction?.id, and deltaKey are stable keys that avoid
    // recomputation on reference-only changes of the raw objects.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionKey, interaction?.id, deltaKey]);
}
