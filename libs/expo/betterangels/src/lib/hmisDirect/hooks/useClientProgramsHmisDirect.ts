import { useApiConfig } from '@monorepo/ba-platform';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  createApiClientHmisDirect,
  ErrorHmisDirect,
  HMIS_DIRECT_QUERY_KEY_ROOT,
  resolveHmisDirectBaseUrl,
  type HmisDirectRequestDebugInfo,
} from '../api';

export const getClientProgramsHmisDirectQueryKey = (
  baseUrl: string,
  id: string,
) => [HMIS_DIRECT_QUERY_KEY_ROOT, 'clientPrograms', baseUrl, id] as const;

/**
 * Fetch a client's program enrollments directly against Clarity
 * (`GET /api1/clients/{id}/client-programs`).
 *
 * Same conventions as `useClientHistoryHmisDirect`:
 *
 * - Picks the HMIS host from the BA backend the app is actually talking to
 *   (`useApiConfig().apiUrl`); see `resolveHmisDirectBaseUrl`.
 * - No retries — failures here are deterministic (missing/expired HMIS
 *   session, missing client) and retrying only repeats failed requests.
 * - Returns the query result with `data` unwrapped to the parsed response,
 *   plus `debugInfo` (full URL, status, auth context and raw response body)
 *   for the debug copy button.
 */
export function useClientProgramsHmisDirect(id: string) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisDirectBaseUrl(baEnvApiUrl);

  const apiClient = useMemo(() => createApiClientHmisDirect(baseUrl), [baseUrl]);

  const query = useQuery({
    queryKey: getClientProgramsHmisDirectQueryKey(baseUrl, id),
    queryFn: () => apiClient.getClientPrograms(id),
    enabled: !!id,
    retry: false,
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
