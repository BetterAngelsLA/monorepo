import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import type { HmisDirectClientProgramItem } from '../api/types';
import { useHmisApiClient } from './useHmisApiClient';

export const getProgramExitFormHmisQueryKey = (
  baseUrl: string,
  clientHmisId: string,
  clientProgramId: number | string,
  exitScreenId: number,
) =>
  [
    HMIS_QUERY_KEY_ROOT,
    'programExitForm',
    baseUrl,
    clientHmisId,
    clientProgramId,
    exitScreenId,
  ] as const;

export function useProgramExitFormHmis(
  clientHmisId: string,
  clientProgram: HmisDirectClientProgramItem,
  exitScreenId: number,
) {
  const { apiClient, baseUrl } = useHmisApiClient();

  const query = useQuery({
    queryKey: getProgramExitFormHmisQueryKey(
      baseUrl,
      clientHmisId,
      clientProgram.id,
      exitScreenId,
    ),
    queryFn: async () => {
      const [screen, empty] = await Promise.all([
        apiClient.getScreen(exitScreenId),
        apiClient.getEmptyExit(clientHmisId, clientProgram.id),
      ]);

      const emptyScreenValues = empty.data?.screenValues;

      if (
        !empty.data ||
        !emptyScreenValues ||
        typeof emptyScreenValues !== 'object' ||
        Array.isArray(emptyScreenValues)
      ) {
        throw new ErrorHmisDirect(
          'Invalid empty exit response',
          empty.debugInfo.status ?? 500,
          empty.debugInfo,
        );
      }

      return {
        screen: screen.data,
        emptyScreenValues,
      };
    },
    enabled: !!clientHmisId && !!exitScreenId,
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  const errorDebugInfo =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  const debugInfo: HmisDirectRequestDebugInfo | null = errorDebugInfo ?? null;

  return { ...query, debugInfo };
}
