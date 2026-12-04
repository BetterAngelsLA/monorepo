import { useApiConfig } from '@monorepo/ba-platform';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
  createApiClientHmis,
  ErrorHmisDirect,
  HMIS_DIRECT_QUERY_KEY_ROOT,
  resolveHmisBaseUrl,
  type HmisDirectRequestDebugInfo,
} from '../api';

export const getClientHistoryHmisDirectQueryKey = (baseUrl: string, id: string) =>
  [HMIS_DIRECT_QUERY_KEY_ROOT, 'clientHistory', baseUrl, id] as const;

/**
 * Fetch a client's history directly against Clarity
 * (`GET /api1/clients/{id}/history`).
 *
 * Same conventions as `useClientHmis`:
 *
 * - Picks the HMIS host from the BA backend the app is actually talking to
 *   (`useApiConfig().apiUrl`); see `resolveHmisBaseUrl`.
 * - No retries — failures here are deterministic (missing/expired HMIS
 *   session, missing client) and retrying only repeats failed requests.
 * - Returns the query result with `data` unwrapped to the parsed response,
 *   plus `debugInfo` (full URL, status, auth context and raw response body)
 *   for the debug copy button.
 */
export function useClientHistoryHmis(id: string) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisBaseUrl(baEnvApiUrl);

  const apiClientHmis = useMemo(() => createApiClientHmis(baseUrl), [baseUrl]);

  const query = useQuery({
    queryKey: getClientHistoryHmisDirectQueryKey(baseUrl, id),
    queryFn: () => apiClientHmis.getClientHistory(id),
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
