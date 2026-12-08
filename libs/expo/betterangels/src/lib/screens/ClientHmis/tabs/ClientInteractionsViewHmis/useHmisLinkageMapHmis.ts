import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type THmisNoteLinkage,
  useHmisNoteLinkagesBulkHmis,
} from '../../../NotesHmis/useHmisNoteLinkagesBulkHmis';

/**
 * Linkages for an infinite note list, fetched once per page.
 *
 * The list accumulates notes, so passing every loaded id would re-key the
 * Apollo query and refetch the whole batch on each scroll. This keeps the ids
 * already fetched, merges each page's result, and exposes a refresh that
 * starts the mapping over.
 */
export function useHmisLinkageMapHmis(
  clientHmisId: string | undefined,
  noteIds: string[],
) {
  const [linkagesById, setLinkagesById] = useState(
    () => new Map<string, THmisNoteLinkage>(),
  );
  const [epoch, setEpoch] = useState(0);
  const fetchedIds = useRef(new Set<string>());
  const fetchedClient = useRef(clientHmisId);

  if (fetchedClient.current !== clientHmisId) {
    fetchedClient.current = clientHmisId;
    fetchedIds.current.clear();
  }

  const missingIds = useMemo(
    () => noteIds.filter((id) => !fetchedIds.current.has(id)),
    // `epoch` forces the filter to re-run after a refresh clears the set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [noteIds, epoch, clientHmisId],
  );

  const { byNoteId, ...query } = useHmisNoteLinkagesBulkHmis(
    clientHmisId,
    missingIds,
  );

  useEffect(() => {
    if (!clientHmisId) {
      setLinkagesById(new Map());
      return;
    }

    if (!byNoteId.size) return;

    byNoteId.forEach((_value, id) => fetchedIds.current.add(id));
    setLinkagesById((previous) => new Map([...previous, ...byNoteId]));
  }, [byNoteId, clientHmisId]);

  const refresh = useCallback(() => {
    fetchedIds.current.clear();
    setLinkagesById(new Map());
    setEpoch((value) => value + 1);
  }, []);

  return { linkagesById, missingIds, refresh, ...query };
}
