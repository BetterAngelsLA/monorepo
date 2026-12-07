import { getAuthHeadersHmis } from '@monorepo/expo/shared/clients';
import { useQuery } from '@tanstack/react-query';
import { HMIS_QUERY_KEY_ROOT } from '../api';
import { readClarityCookieHeaderHmis } from '../api/readClarityCookieHeaderHmis';
import { useHmisApiClient } from './useHmisApiClient';

/**
 * Base URL and headers for the file thumbs/content endpoints.
 *
 * The file routes live on the web host under `/api1`; the direct client already
 * owns that host, so the older storage-based base URL is not needed.
 */
export function useHmisFileHeadersHmis(): {
  baseUrl: string;
  headers: Record<string, string> | null;
} {
  const { baseUrl } = useHmisApiClient();

  const { data } = useQuery({
    queryKey: [HMIS_QUERY_KEY_ROOT, 'fileHeaders', baseUrl],
    // Images and file content cannot opt into `credentials: include`; carry
    // the same session as a Cookie header. The query cache is cleared on
    // sign-out, so caching the header for the session is safe.
    staleTime: Infinity,
    queryFn: async () => {
      const authHeaders = await getAuthHeadersHmis();
      const cookieHeader = await readClarityCookieHeaderHmis(baseUrl);

      return cookieHeader
        ? { ...authHeaders, Cookie: cookieHeader }
        : authHeaders;
    },
  });

  return { baseUrl: `${baseUrl}/api1`, headers: data ?? null };
}
