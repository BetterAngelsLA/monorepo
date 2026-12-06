import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import { useHmisApiClient } from './useHmisApiClient';

export const getClientQueryKey = (baseUrl: string, id: string) =>
  [HMIS_QUERY_KEY_ROOT, 'client', baseUrl, id] as const;

/**
 * Fetch a single HMIS client directly against Clarity
 * (`GET /api1/clients/{id}`).
 *
 * Same conventions as `useSearchClientsHmis`:
 *
 * - Picks the HMIS host from the BA backend the app is actually talking to
 *   (`useApiConfig().apiUrl`); see `resolveHmisBaseUrl`.
 * - No retries — failures here are deterministic (missing/expired HMIS
 *   session, missing client) and retrying only repeats failed requests.
 * - Returns the query result with `data` unwrapped to the parsed client, plus
 *   `debugInfo` (full URL, status, auth context and raw response body) for
 *   the debug copy button.
 */
export function useClientHmis(id: string) {
  const { apiClient: apiClientHmis, baseUrl } = useHmisApiClient();

  const query = useQuery({
    queryKey: getClientQueryKey(baseUrl, id),
    queryFn: () => apiClientHmis.getClient(id),
    enabled: !!id,
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  const errorDebugInfo =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  const debugInfo: HmisDirectRequestDebugInfo | null =
    errorDebugInfo ?? query.data?.debugInfo ?? null;

  return {
    ...query,
    data: query.data?.data,
    debugInfo,
  };
}
