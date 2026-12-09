import {
  getAuthHeadersHmis,
  useClientPhotoVersionHmis,
} from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import { getClientPhotoUrisHmis } from './clientPhotoUrisHmis';
import { useHmisApiClient } from './useHmisApiClient';

const HMIS_PHOTO_HEADERS_QUERY_KEY = ['hmisDirect', 'photoHeaders'] as const;

/**
 * Authenticated Clarity profile-photo URLs for the current HMIS session.
 *
 * Clarity serves the photo from `/api1/clients/{id}/photo/thumb` on the same
 * web host as the rest of the direct HMIS API. The old shared hook read a
 * separate `hmis_api_url` storage entry that HMIS login no longer writes, so
 * both list and profile avatars were built from `null/...`.
 */
export function useClientPhotoHmis(
  clientId: string | number | null | undefined,
  hasPhoto = true,
  sharedHeaders?: Record<string, string> | null,
) {
  const { baseUrl } = useHmisApiClient();
  const version = useClientPhotoVersionHmis(clientId);
  const { data: fetchedHeaders } = useQuery({
    queryKey: [...HMIS_PHOTO_HEADERS_QUERY_KEY, baseUrl],
    queryFn: getAuthHeadersHmis,
    enabled: sharedHeaders === undefined,
    staleTime: 0,
    gcTime: 0,
  });

  const photoHeaders =
    sharedHeaders !== undefined ? sharedHeaders : (fetchedHeaders ?? null);

  return {
    ...getClientPhotoUrisHmis(
      baseUrl,
      clientId,
      version,
      hasPhoto && !!photoHeaders,
    ),
    headers: photoHeaders,
  };
}
