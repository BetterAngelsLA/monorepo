import type { THmisClientProfile } from '@monorepo/ba-platform/types';
import { useMemo } from 'react';
import { clientDetailToHmisClientProfile } from '../adapters';
import { useClientHmis } from './useClientHmis';

/**
 * The client detail as the screens render it.
 *
 * The raw hook returns Clarity's payload; every screen that shows a client
 * also adapts it. Doing that here keeps the two screens from drifting and
 * leaves one place that knows which Clarity fields the view model holds.
 */
export function useClientProfileHmis(id: string) {
  const query = useClientHmis(id);

  const client = useMemo(
    () =>
      query.data ? clientDetailToHmisClientProfile(query.data) : undefined,
    [query.data],
  );

  return { ...query, client };
}

export type { THmisClientProfile };
