import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';

const HMIS_NOTE_LINKAGES_BULK = gql`
  query HmisNoteLinkagesBulk($clientHmisId: String!, $noteHmisIds: [String!]!) {
    hmisNoteLinkagesBulk(
      clientHmisId: $clientHmisId
      noteHmisIds: $noteHmisIds
    ) {
      noteHmisId
      location {
        address {
          street
          city
          state
          zipCode
          formattedAddress
        }
      }
      providedServices {
        id
        service {
          label
        }
      }
      requestedServices {
        id
        service {
          label
        }
      }
    }
  }
`;

export type THmisNoteLinkage = {
  noteHmisId: string;
  location?: {
    address?: {
      street?: string | null;
      city?: string | null;
      state?: string | null;
      zipCode?: string | null;
      formattedAddress?: string | null;
    } | null;
  } | null;
  providedServices?: Array<{
    id: string;
    service?: { label: string } | null;
  }> | null;
  requestedServices?: Array<{
    id: string;
    service?: { label: string } | null;
  }> | null;
};

type TData = {
  hmisNoteLinkagesBulk: THmisNoteLinkage[];
};

type TVariables = {
  clientHmisId: string;
  noteHmisIds: string[];
};

export function useHmisNoteLinkagesBulkHmis(
  clientHmisId: string | undefined,
  noteHmisIds: string[],
) {
  const sortedIds = useMemo(
    () => [...new Set(noteHmisIds)].sort(),
    [noteHmisIds],
  );

  const query = useQuery<TData, TVariables>(HMIS_NOTE_LINKAGES_BULK, {
    variables: { clientHmisId: clientHmisId ?? '', noteHmisIds: sortedIds },
    skip: !clientHmisId || sortedIds.length === 0,
    fetchPolicy: 'cache-and-network',
  });

  const byNoteId = useMemo(() => {
    const map = new Map<string, THmisNoteLinkage>();

    for (const linkage of query.data?.hmisNoteLinkagesBulk ?? []) {
      map.set(linkage.noteHmisId, linkage);
    }

    return map;
  }, [query.data]);

  return { ...query, byNoteId };
}
