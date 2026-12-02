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

export const getClientNotesHmisDirectQueryKey = (
  baseUrl: string,
  id: string,
) => [HMIS_DIRECT_QUERY_KEY_ROOT, 'clientNotes', baseUrl, id] as const;

/**
 * Fetch a client's notes directly against Clarity
 * (`GET /api1/clients/{id}/client-notes`).
 *
 * Same conventions as `useClientProgramsHmisDirect`: picks the HMIS host from
 * the BA backend the app is talking to, no retries (failures here are
 * deterministic), `data` unwrapped and `debugInfo` exposed for the debug row.
 *
 * Note bodies arrive as HTML and authors as a `ref_user` id — see
 * `HmisDirectClientNoteItem`.
 */
export function useClientNotesHmis(id: string) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisDirectBaseUrl(baEnvApiUrl);

  const apiClient = useMemo(
    () => createApiClientHmisDirect(baseUrl),
    [baseUrl],
  );

  const query = useQuery({
    queryKey: getClientNotesHmisDirectQueryKey(baseUrl, id),
    queryFn: () => apiClient.getClientNotes(id),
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
