import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
<<<<<<< HEAD
import { useClientNotesHmis } from '../../../../../../hmisDirect/hooks';
=======
import { useClientNotes } from '../../../../../../hmisDirect/hooks';
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
import { HmisNoteLocationsDocument } from '../__generated__/locations.generated';

/**
 * A client's located notes: our location rows, Clarity's note dates.
 *
 * There is no note row here to read a date from, and the date is Clarity's, so
 * the two are joined by note id. Locations we hold always come back; a note
 * whose date is not in the fetched page simply has none.
 *
 * `truncated` is set when Clarity reports more notes than were fetched, so the
 * map can say so instead of silently dropping pins.
 */
export function useClientNoteLocationsHmis(clientHmisId: string) {
  const { data, loading, error } = useQuery(HmisNoteLocationsDocument, {
    variables: { clientHmisId },
    skip: !clientHmisId,
    fetchPolicy: 'cache-and-network',
  });

<<<<<<< HEAD
  const { data: notesResponse } = useClientNotesHmis(clientHmisId);
=======
  const { data: notesResponse } = useClientNotes(clientHmisId);
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)

  const datesByNoteId = useMemo(() => {
    const dates = new Map<string, string | null>();
    for (const note of notesResponse?.items ?? []) {
      dates.set(String(note.id), note.date ?? null);
    }
    return dates;
  }, [notesResponse]);

  const interactions = useMemo(() => {
    return (data?.hmisNoteLocations ?? [])
      .filter((entry) => Boolean(entry.location?.point))
      .map((entry) => ({
        id: entry.noteHmisId,
        date: datesByNoteId.get(entry.noteHmisId) ?? null,
        location: entry.location ?? null,
      }))
      .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''))
      .reverse();
  }, [data, datesByNoteId]);

  const fetchedNotes = notesResponse?.items?.length ?? 0;
  const totalNotes = notesResponse?._meta?.total_count ?? fetchedNotes;

  return { interactions, loading, error, truncated: totalNotes > fetchedNotes };
}
