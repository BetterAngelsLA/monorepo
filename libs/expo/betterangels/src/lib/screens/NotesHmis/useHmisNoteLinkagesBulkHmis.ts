import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import {
  HmisNoteLinkagesBulkDocument,
  type HmisNoteLinkagesBulkQuery,
  type HmisNoteLinkagesBulkQueryVariables,
} from './__generated__/useHmisNoteLinkagesBulkHmis.generated';

export type THmisNoteLinkage =
  HmisNoteLinkagesBulkQuery['hmisNoteLinkagesBulk'][number];

export function useHmisNoteLinkagesBulkHmis(
  clientHmisId: string | undefined,
  noteHmisIds: string[],
) {
  const sortedIds = useMemo(
    () => [...new Set(noteHmisIds)].sort(),
    [noteHmisIds],
  );

  const query = useQuery<
    HmisNoteLinkagesBulkQuery,
    HmisNoteLinkagesBulkQueryVariables
  >(HmisNoteLinkagesBulkDocument, {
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
