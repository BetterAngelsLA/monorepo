import { useQuery } from '@apollo/client/react';
import { HmisNoteOrdering, Ordering } from '../../apollo';
import {
  InteractionMapPointsHmisDocument,
  InteractionMapPointsHmisQuery,
} from './__generated__/interactionMapPointsHmis.generated';

const defaultSortOrder: HmisNoteOrdering = {
  date: Ordering.Desc,
  id: Ordering.Desc,
};

type TProps = {
  id: string;
  ordering?: Array<HmisNoteOrdering>;
};

export function useGetClientInteractionsWithLocationHmis(props: TProps) {
  const { id, ordering } = props;
  const { data, error, loading } = useQuery(InteractionMapPointsHmisDocument, {
    variables: {
      pagination: { limit: 1000, offset: 0 },
      ordering: ordering || defaultSortOrder,
      filters: {
        // The Clarity client id: the notes are keyed on it, not on a local row.
        clientHmisId: id,
      },
    },
    fetchPolicy: 'cache-and-network',
    nextFetchPolicy: 'cache-first',
  });

  let interactions:
    | InteractionMapPointsHmisQuery['hmisNotes']['results']
    | undefined = undefined;

  if (data) {
    interactions =
      data.hmisNotes.results.filter((n) => Boolean(n.location?.point)) ?? [];
  }

  if (error) {
    console.error('useGetClientInteractionsWithLocationHmis:', error);
  }

  return { interactions, loading, error };
}
