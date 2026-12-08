import { toPointFeature } from '@monorepo/expo/shared/ui-components';
import { parseDateString } from '@monorepo/shared/scalars';
import { useMemo } from 'react';
import { PointFeature } from 'supercluster';
import { TClusterInteraction } from '../types';
import { useClientNoteLocationsHmis } from './useClientNoteLocationsHmis';

export function useInteractionPointFeatures(clientHmisId: string) {
  const { interactions, loading, error, truncated, datesIncomplete } =
    useClientNoteLocationsHmis(clientHmisId);

  const pointFeatures = useMemo<PointFeature<TClusterInteraction>[]>(() => {
    return interactions.map((i, index) =>
      toPointFeature({
        id: String(i.id),
        // The hook drops entries without a point.
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        latitude: i.location!.point[1],
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        longitude: i.location!.point[0],
        interactedAt: parseDateString(i.date),
        // The hook sorts newest first.
        mostRecent: index === 0,
      }),
    );
  }, [interactions]);

  return {
    pointFeatures,
    loading,
    error,
    interactions,
    truncated,
    datesIncomplete,
  };
}
