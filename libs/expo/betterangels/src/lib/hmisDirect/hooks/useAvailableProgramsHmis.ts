import { useQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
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
      const pageCount = first.data._meta?.page_count ?? 1;

      if (pageCount <= 1) return first;

      const rest = await Promise.all(
        Array.from({ length: pageCount - 1 }, (_, index) =>
          apiClient.getAvailablePrograms(clientHmisId, index + 2),
        ),
      );

      return {
        ...first,
        data: {
          ...first.data,
          items: [
            ...first.data.items,
            ...rest.flatMap((result) => result.data.items),
          ],
        },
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
