import type { HmisDirectListResponse, HmisDirectRequestResult } from './types';

/**
 * Every page of a Clarity list, following its `_links.next`.
 *
 * The file metadata endpoints paginate like the client lists; the UI wants the
 * whole set (categories, names, one client's files), not one page.
 */
const MAX_PAGES = 100;

export async function fetchAllPagesHmisDirect<T>(
  fetchPage: (
    page: number,
  ) => Promise<HmisDirectRequestResult<HmisDirectListResponse<T>>>,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;

  while (true) {
    const { data } = await fetchPage(page);

    items.push(...data.items);

    if (!data._links?.next) {
      return items;
    }

    if (page >= MAX_PAGES) {
      // A broken `next` chain should degrade to the pages already collected,
      // not hide them behind an error screen.
      return items;
    }

    page += 1;
  }
}
