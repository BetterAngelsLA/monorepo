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

export const getClientNotesHmisQueryKey = (
  baseUrl: string,
  id: string,
) => [HMIS_QUERY_KEY_ROOT, 'clientNotes', baseUrl, id] as const;

/**
 * Fetch a client's notes directly against Clarity
 * (`GET /api1/clients/{id}/client-notes`).
 *
 * Same conventions as `useClientProgramsHmis`: picks the HMIS host from
 * the BA backend the app is talking to, no retries (failures here are
 * deterministic), `data` unwrapped and `debugInfo` exposed for the debug row.
 *
 * Note bodies arrive as HTML and authors as a `ref_user` id — see
 * `HmisDirectClientNoteItem`.
 */
export function useClientNotesHmis(id: string) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisBaseUrl(baEnvApiUrl);

  const apiClient = useMemo(
    () => createApiClientHmis(baseUrl),
    [baseUrl],
  );

  const query = useQuery({
    queryKey: getClientNotesHmisQueryKey(baseUrl, id),
    queryFn: () => apiClient.getClientNotes(id),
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
