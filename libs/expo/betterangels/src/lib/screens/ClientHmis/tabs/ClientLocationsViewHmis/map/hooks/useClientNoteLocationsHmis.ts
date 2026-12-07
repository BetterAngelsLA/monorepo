import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { useClientNotesHmis } from '../../../../../../hmisDirect/hooks';
import { HmisNoteLocationsCountDocument } from '../__generated__/locationsCount.generated';
import { HmisNoteLocationsDocument } from '../__generated__/locations.generated';

/**
 * A client's located notes: our location rows, Clarity's note dates.
 *
 * There is no note row here to read a date from, and the date is Clarity's, so
 * the two are joined by note id. Locations we hold always come back; a note
 * whose date is not in the fetched page simply has none.
 *
 * `truncated` is set only when the server cap hid location rows. A separate
 * `datesIncomplete` says Clarity had more notes than the one fetched page, so
 * some pins have no date; those pins are still drawn, so it must not use the
 * "older pins may be missing" copy.
 */
export function useClientNoteLocationsHmis(clientHmisId: string) {
  const { data, loading, error } = useQuery(HmisNoteLocationsDocument, {
    variables: { clientHmisId },
    skip: !clientHmisId,
    fetchPolicy: 'cache-and-network',
  });

  const { data: countData, error: countError } = useQuery(
    HmisNoteLocationsCountDocument,
    {
      variables: { clientHmisId },
      skip: !clientHmisId,
      fetchPolicy: 'cache-and-network',
    },
  );

  const { notes, hasMore: hasMoreNotes } = useClientNotesHmis(clientHmisId);

  const datesByNoteId = useMemo(() => {
    const dates = new Map<string, string | null>();
    for (const note of notes) {
      dates.set(String(note.id), note.date ?? null);
    }
    return dates;
  }, [notes]);

  const rows = data?.hmisNoteLocations ?? [];
  const totalLocations = countData?.hmisNoteLocationsCount;

  const interactions = useMemo(() => {
    return (
      rows
        .filter((entry) => Boolean(entry.location?.point))
        .map((entry) => ({
          id: entry.noteHmisId,
          date: datesByNoteId.get(entry.noteHmisId) ?? null,
          location: entry.location ?? null,
        }))
        // Newest first when the date is known — the backend already sends its
        // rows newest first, so missing dates keep that order instead of being
        // reversed into "oldest is most recent".
        .sort((a, b) => {
          if (!a.date && !b.date) return 0;
          if (!a.date) return 1;
          if (!b.date) return -1;

          return b.date.localeCompare(a.date);
        })
    );
  }, [rows, datesByNoteId]);

  // A schema mismatch on the count must not blank the map; only an auth
  // failure is actionable by the existing re-link flow.
  const countGraphQLErrors = (
    countError as
      | { graphQLErrors?: { extensions?: { code?: string } }[] }
      | null
      | undefined
  )?.graphQLErrors;
  const countAuthError = countGraphQLErrors?.some(
    (entry) => entry.extensions?.code === 'UNAUTHENTICATED',
  )
    ? countError
    : null;

  return {
    interactions,
    loading,
    error: error ?? countAuthError,
    truncated:
      totalLocations !== undefined && totalLocations > interactions.length,
    datesIncomplete:
      hasMoreNotes && interactions.some((interaction) => !interaction.date),
  };
}
