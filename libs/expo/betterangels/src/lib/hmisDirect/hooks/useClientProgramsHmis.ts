import { useApiConfig } from '@monorepo/ba-platform';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  createApiClientHmis,
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  resolveHmisBaseUrl,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';

export const getClientProgramsHmisQueryKey = (
  baseUrl: string,
  id: string,
) => [HMIS_QUERY_KEY_ROOT, 'clientPrograms', baseUrl, id] as const;

/**
 * Fetch a client's program enrollments directly against Clarity
 * (`GET /api1/clients/{id}/client-programs`).
 *
 * Same conventions as `useClientHistoryHmis`:
 *
 * - Picks the HMIS host from the BA backend the app is actually talking to
 *   (`useApiConfig().apiUrl`); see `resolveHmisBaseUrl`.
 * - No retries — failures here are deterministic (missing/expired HMIS
 *   session, missing client) and retrying only repeats failed requests.
 * - Returns the query result with `data` unwrapped to the parsed response,
 *   plus `debugInfo` (full URL, status, auth context and raw response body)
 *   for the debug copy button.
 */
export function useClientProgramsHmis(id: string) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisBaseUrl(baEnvApiUrl);

  const apiClientHmis = useMemo(() => createApiClientHmis(baseUrl), [baseUrl]);

  const query = useQuery({
    queryKey: getClientProgramsHmisQueryKey(baseUrl, id),
    queryFn: () => apiClientHmis.getClientPrograms(id),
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
