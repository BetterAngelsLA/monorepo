import { getAuthHeadersHmis } from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import { HMIS_PHOTO_HEADERS_QUERY_KEY } from './hmisPhotoQueryKey';
import { useHmisApiClient } from './useHmisApiClient';

/**
 * One authenticated header set per HMIS screen. Profile photos share it so a
 * list of cards does not create one header query per card.
 *
 * `staleTime: 0` means a remount after an HMIS relink reads the current token
 * instead of indefinitely reusing the token captured at first render.
 */
export function useHmisPhotoHeaders() {
  const { baseUrl } = useHmisApiClient();

  const { data } = useQuery({
    queryKey: [...HMIS_PHOTO_HEADERS_QUERY_KEY, baseUrl],
    queryFn: getAuthHeadersHmis,
    staleTime: 0,
    gcTime: 0,
  });

  return data ?? null;
}
