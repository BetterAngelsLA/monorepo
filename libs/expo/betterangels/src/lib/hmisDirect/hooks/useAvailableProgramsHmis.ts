import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import { fetchAllPagesHmisDirect } from '../api/fetchAllPagesHmisDirect';
import { useHmisApiClient } from './useHmisApiClient';

export const getAvailableProgramsHmisQueryKey = (
  baseUrl: string,
  clientHmisId: string,
) => [HMIS_QUERY_KEY_ROOT, 'availablePrograms', baseUrl, clientHmisId] as const;

/**
 * Programs this client can be enrolled in, read directly from Clarity.
 *
 * `expand=template` also returns the enrollment screen id, so the form is
 * discovered with the program instead of mapped in code.
 */
export function useAvailableProgramsHmis(clientHmisId: string) {
  const { apiClient, baseUrl } = useHmisApiClient();

  const query = useQuery({
    queryKey: getAvailableProgramsHmisQueryKey(baseUrl, clientHmisId),
    queryFn: async () => {
      const first = await apiClient.getAvailablePrograms(clientHmisId, 1);
      const items = await fetchAllPagesHmisDirect((page) =>
        page === 1
          ? Promise.resolve(first)
          : apiClient.getAvailablePrograms(clientHmisId, page),
      );

      return {
        ...first,
        data: { ...first.data, items },
      };
    },
    enabled: !!clientHmisId,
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
