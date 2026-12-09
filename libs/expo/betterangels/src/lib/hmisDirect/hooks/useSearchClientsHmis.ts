import { useDebounce } from '@monorepo/react/shared';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectRequestDebugInfo,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import { clientSearchTermHmis } from './clientSearchTermHmis';
import { useHmisApiClient } from './useHmisApiClient';

const SEARCH_DEBOUNCE_MS = 200;

export const getSearchClientsHmisDirectQueryKey = (
  baseUrl: string,
  search: string,
) => [HMIS_QUERY_KEY_ROOT, 'searchClients', baseUrl, search] as const;

/**
 * Search clients directly against HMIS (Clarity `/api1/clients/long`).
 *
 * - Debounces the search term (200 ms).
 * - Loads Clarity's recently-searched client list when the term is empty or
 *   one character, matching the Clarity clients landing page.
 * - Picks the HMIS host from the BA backend the app is actually talking to
 *   (`useApiConfig().apiUrl`) — local and dev backends authenticate against
 *   the sandbox HMIS, only the prod backend uses LA Clarity. This matches the
 *   instance the logged-in user's `auth_token` belongs to; see
 *   `resolveHmisBaseUrl`.
 *
 * Returns the query result with `data` unwrapped to the parsed response, plus
 * `debugInfo` (full URL, status, auth context and raw response body) for the
 * latest result or error — used by the debug copy button; `null` until there
 * is something to report.
 */
export function useSearchClientsHmis(search: string) {
  const { apiClient: apiClientHmis, baseUrl } = useHmisApiClient();
  const debouncedSearch = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);
  const effectiveSearch = clientSearchTermHmis(debouncedSearch);

  const query = useInfiniteQuery({
    queryKey: getSearchClientsHmisDirectQueryKey(baseUrl, effectiveSearch),
    queryFn: ({ pageParam }) =>
      apiClientHmis.searchClients({
        search: effectiveSearch,
        recentlySearched: effectiveSearch === '',
        page: pageParam,
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _pages, lastPageParam) => {
      const meta = lastPage.data?._meta;
      const currentPage = Number(meta?.current_page ?? lastPageParam);
      const pageCount =
        meta?.page_count === undefined ? undefined : Number(meta.page_count);

      if (pageCount !== undefined) {
        return currentPage < pageCount ? currentPage + 1 : undefined;
      }

      if (meta?.total_count === undefined) return undefined;

      const perPage = Number(meta.per_page ?? lastPage.data.items?.length ?? 0);
      if (!perPage) return undefined;

      return currentPage * perPage < Number(meta.total_count)
        ? currentPage + 1
        : undefined;
    },
    enabled: true,
    // Default retry (3x, ~7s backoff) only delays what are deterministic
    // failures here — a missing/expired HMIS session or Clarity's CSRF guard —
    // and sends repeat failed POSTs to Clarity. To retry, pull-to-refresh or
    // change the search term (both create a fresh request).
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  // Prefer the error payload over any stale success data, so a failed
  // request is what the debug button offers to copy.
  const errorDebugInfo =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  const debugInfo: HmisDirectRequestDebugInfo | null =
    errorDebugInfo ?? query.data?.pages.at(-1)?.debugInfo ?? null;

  return {
    ...query,
    debugInfo,
  };
}
