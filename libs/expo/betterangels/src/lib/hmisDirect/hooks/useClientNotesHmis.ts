import { useMemo } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
  ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT,
  type HmisDirectClientNoteItem,
  type HmisDirectPaginationMeta,
  type HmisDirectRequestDebugInfo,
  type HmisDirectRequestResult,
  type GetClientNotesResponseHmisDirect,
  HMIS_QUERY_STALE_TIME_MS,
} from '../api';
import { useHmisApiClient } from './useHmisApiClient';

export const getClientNotesHmisQueryKey = (baseUrl: string, id: string) =>
  [HMIS_QUERY_KEY_ROOT, 'clientNotes', baseUrl, id] as const;

type TPage = HmisDirectRequestResult<GetClientNotesResponseHmisDirect>;

/**
 * The page after `page`, or `undefined` when Clarity says this is the last one.
 *
 * Clarity reports the total alongside each page (`_meta.total_count` and
 * `_meta.page_count`), so the client never guesses a page count by asking for
 * a page that turns out to be empty. A response without `_meta` is treated as
 * the only page rather than paged speculatively.
 */
export function nextPageHmis(
  page: TPage,
  lastPage: number,
): number | undefined {
  const meta: HmisDirectPaginationMeta = page.data?._meta ?? {};
  const currentPage = Number(meta.current_page ?? lastPage);
  const pageCount =
    meta.page_count === undefined ? undefined : Number(meta.page_count);

  if (pageCount !== undefined) {
    return currentPage < pageCount ? currentPage + 1 : undefined;
  }

  if (meta.total_count === undefined) {
    return undefined;
  }

  const perPage = Number(meta.per_page ?? page.data.items?.length ?? 0);
  if (!perPage) {
    return undefined;
  }

  return currentPage * perPage < Number(meta.total_count)
    ? currentPage + 1
    : undefined;
}

/**
 * A client's notes, read from Clarity a page at a time.
 *
 * Notes are ordered newest first, so a note written while the reader is paging
 * shifts every later page by one and the same note can arrive twice. The merged
 * list is keyed by id, which is stable and Clarity-wide.
 *
 * Conventions match the other direct-HMIS hooks: the HMIS host follows the BA
 * backend the app talks to, failures are not retried, and `debugInfo` is
 * exposed for the debug row.
 */
export function useClientNotesHmis(
  id: string,
  options?: { enabled?: boolean },
) {
  const { apiClient: apiClient, baseUrl } = useHmisApiClient();

  const query = useInfiniteQuery({
    queryKey: getClientNotesHmisQueryKey(baseUrl, id),
    queryFn: ({ pageParam }) =>
      apiClient.getClientNotes(id, { page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (lastPage, _pages, lastPageParam) =>
      nextPageHmis(lastPage, lastPageParam),
    enabled: !!id && (options?.enabled ?? true),
    retry: false,
    staleTime: HMIS_QUERY_STALE_TIME_MS,
  });

  const notes = useMemo<HmisDirectClientNoteItem[]>(() => {
    const seen = new Set<string>();

    return (query.data?.pages ?? []).flatMap((page) =>
      (page.data.items ?? []).filter((note) => {
        const noteId = String(note.id);
        if (seen.has(noteId)) {
          return false;
        }
        seen.add(noteId);
        return true;
      }),
    );
  }, [query.data]);

  const errorDebugInfo =
    query.error instanceof ErrorHmisDirect ? query.error.debugInfo : null;

  const debugInfo: HmisDirectRequestDebugInfo | null =
    errorDebugInfo ?? query.data?.pages[0]?.debugInfo ?? null;

  return {
    ...query,
    notes,
    total: Number(
      query.data?.pages[0]?.data._meta?.total_count ?? notes.length,
    ),
    hasMore: query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) {
        void query.fetchNextPage();
      }
    },
    debugInfo,
  };
}
