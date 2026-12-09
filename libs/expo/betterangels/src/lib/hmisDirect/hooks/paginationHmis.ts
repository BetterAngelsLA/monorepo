import type { HmisDirectPaginationMeta, HmisDirectRequestResult } from '../api';

/**
 * The page after `page`, or `undefined` when Clarity says this is the last one.
 *
 * Clarity reports the total alongside each page (`_meta.total_count` and
 * `_meta.page_count`), so the client never guesses a page count by asking for
 * a page that turns out to be empty. A response without `_meta` is treated as
 * the only page rather than paged speculatively.
 */
export function nextPageHmis<
  T extends { items?: unknown[]; _meta?: HmisDirectPaginationMeta },
>(page: HmisDirectRequestResult<T>, lastPage: number): number | undefined {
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
 * Merge Clarity's pages into one list, keeping the first occurrence of an id.
 *
 * A write while the reader is paging can shift a row onto the next page, so
 * the same client/note can arrive twice. The id is stable and Clarity-wide.
 */
export function mergeHmisPagesHmis<T>(
  pages: readonly { data: { items?: T[] } }[] | undefined,
  getId: (item: T) => string,
): T[] {
  const seen = new Set<string>();

  return (pages ?? []).flatMap((page) =>
    (page.data.items ?? []).filter((item) => {
      const id = getId(item);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    }),
  );
}

/** Guarded `fetchNextPage` for the feature's infinite lists. */
export function loadMoreHmis(query: {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => Promise<unknown>;
}): void {
  if (query.hasNextPage && !query.isFetchingNextPage) {
    void query.fetchNextPage();
  }
}
