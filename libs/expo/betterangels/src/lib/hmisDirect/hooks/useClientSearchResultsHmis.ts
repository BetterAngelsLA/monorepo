import { useMemo } from 'react';
import { clientSearchItemToHmisClientProfile } from '../adapters';
import { useSearchClientsHmis } from './useSearchClientsHmis';

/**
 * Clarity client search, mapped to the card type the list renders.
 *
 * Both the clients screen and the note client picker show the same list, so the
 * mapping lives here rather than in each screen. An empty search is Clarity's
 * default client list, so loading is now an answer state rather than a
 * "wait until the user searches" state.
 */
export function useClientSearchResultsHmis(search: string) {
  const query = useSearchClientsHmis(search);

  const clients = useMemo(() => {
    const seen = new Set<string>();

    return (query.data?.pages ?? []).flatMap((page) =>
      (page.data.items ?? [])
        .filter((item) => {
          const id = String(item.id);
          if (seen.has(id)) return false;
          seen.add(id);
          return true;
        })
        .map(clientSearchItemToHmisClientProfile),
    );
  }, [query.data]);

  const total = Number(
    query.data?.pages[0]?.data._meta?.total_count ?? clients.length,
  );

  return {
    ...query,
    clients,
    total,
    hasMore: query.hasNextPage,
    loadMore: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) {
        void query.fetchNextPage();
      }
    },
    hasSearched: query.isFetching || query.isSuccess || query.isError,
    isEmpty:
      query.isSuccess && !query.isFetching && query.isError === false
        ? clients.length === 0
        : false,
  };
}
