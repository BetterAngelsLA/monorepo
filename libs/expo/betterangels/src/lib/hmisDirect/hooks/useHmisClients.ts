import { useQueries } from '@tanstack/react-query';
import { useMemo } from 'react';
import { HMIS_QUERY_STALE_TIME_MS } from '../api';
import { getClientQueryKey } from './useClientHmis';
import { useHmisApiClient } from './useHmisApiClient';

/**
 * Resolve several Clarity clients in one hook, one query per distinct id.
 *
 * A tasks page needs a client per card; mounting `useClientHmis` in every card
 * issues one request per card even when they share a client. React Query keys
 * by client id, so this collapses the shared ones and lets the list batch the
 * rest in parallel.
 */
export function useHmisClients(ids: string[]) {
  const { apiClient, baseUrl } = useHmisApiClient();

  const uniqueIds = useMemo(() => [...new Set(ids.filter(Boolean))], [ids]);

  const results = useQueries({
    queries: uniqueIds.map((id) => ({
      queryKey: getClientQueryKey(baseUrl, id),
      queryFn: () => apiClient.getClient(id),
      staleTime: HMIS_QUERY_STALE_TIME_MS,
      retry: false,
    })),
  });

  return useMemo(() => {
    const byId = new Map<
      string,
      NonNullable<(typeof results)[number]['data']>['data']
    >();

    results.forEach((result, index) => {
      if (result.data?.data) {
        byId.set(uniqueIds[index], result.data.data);
      }
    });

    return byId;
  }, [results, uniqueIds]);
}
