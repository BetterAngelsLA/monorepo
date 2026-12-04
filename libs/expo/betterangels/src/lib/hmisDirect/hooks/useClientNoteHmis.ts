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

export const getClientNoteHmisQueryKey = (
  baseUrl: string,
  clientHmisId: string,
  noteHmisId: string,
) =>
  [
    HMIS_QUERY_KEY_ROOT,
    'clientNote',
    baseUrl,
    clientHmisId,
    noteHmisId,
  ] as const;

/**
 * Fetch one note directly against Clarity
 * (`GET /api1/clients/{id}/client-notes/{noteId}`).
 *
 * The note is Clarity's, so this is the only place its title, body and date
 * come from. Our own attachments to it are a separate query.
 */
export function useClientNoteHmis(
  clientHmisId: string,
  noteHmisId: string,
) {
  const { apiUrl: baEnvApiUrl } = useApiConfig();
  const baseUrl = resolveHmisBaseUrl(baEnvApiUrl);

  const apiClient = useMemo(() => createApiClientHmis(baseUrl), [baseUrl]);

  const query = useQuery({
    queryKey: getClientNoteHmisQueryKey(
      baseUrl,
      clientHmisId,
      noteHmisId,
    ),
    queryFn: () => apiClient.getClientNote(clientHmisId, noteHmisId),
    enabled: !!clientHmisId && !!noteHmisId,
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
