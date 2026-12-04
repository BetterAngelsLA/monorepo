import { useMemo } from 'react';
import { clientSearchItemToHmisClientProfileType } from '../adapters';
import { useSearchClientsHmis } from './useSearchClientsHmis';

/**
 * Clarity client search, mapped to the card type the list renders.
 *
 * Both the clients screen and the note client picker show the same list, so the
 * mapping and the "has the user searched yet" rule live here rather than in
 * each screen. The search is disabled under two characters, so an empty result
 * before then is not an answer — say nothing rather than "no clients found".
 */
export function useClientSearchResultsHmis(search: string) {
  const query = useSearchClientsHmis(search);

  const clients = useMemo(
    () => (query.data?.items ?? []).map(clientSearchItemToHmisClientProfileType),
    [query.data]
  );

  return {
    ...query,
    clients,
    hasSearched: query.isFetching || query.isSuccess || query.isError,
    isEmpty:
      query.isSuccess && !query.isFetching && query.isError === false
        ? clients.length === 0
        : false,
  };
}
