import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { IconButton, TextRegular } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { View } from 'react-native';
import { HmisClientProfileType } from '../../../../apollo';
import { useClientNotesHmis } from '../../../../hmisDirect/hooks';
import { stripHtml } from '../../../../hmisDirect/utils';
import { MainScrollContainer, NoteCardHmis } from '../../../../ui-components';

type TProps = { client?: HmisClientProfileType };

/**
 * A client's notes, read from Clarity.
 *
 * They used to come from `hmisNotes`, our own table, which after the link-only
 * change holds no note content — every card rendered blank. Clarity returns the
 * body as HTML and only a `ref_user` id for the author, so the body is stripped
 * to text and the byline is omitted for now.
 *
 * Cards open the note's own screen, which reads and writes Clarity directly.
 */
/**
 * The list fetches one page, so a client with more notes must not be told the
 * page is all of them.
 */
function countLabel(isFetching: boolean, shown: number, total: number): string {
  if (isFetching) {
    return 'Loading notes';
  }

  if (shown < total) {
    return `Showing the ${shown} most recent of ${total} notes`;
  }

  return `Displaying ${shown} of ${total} notes`;
}

export function ClientInteractionsViewHmis(props: TProps) {
  const { client } = props;

  const clientHmisId = client?.hmisId;

  const { data, isFetching, isError, error } = useClientNotesHmis(
    clientHmisId ?? '',
  );

  const notes = useMemo(
    () =>
      (data?.items ?? []).map((note) => ({
        id: String(note.id),
        title: note.title ?? null,
        date: note.date ?? null,
        bodyText: stripHtml(note.note),
      })),
    [data],
  );

  const total = data?._meta?.total_count ?? notes.length;

  const handleAddNote = useCallback(() => {
    if (!clientHmisId) {
      return;
    }

    const params = new URLSearchParams({ clientHmisId });

    router.navigate(`/notes-hmis/create?${params.toString()}`);
  }, [clientHmisId]);

  if (!client) {
    return null;
  }

  return (
    <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: Spacings.xs,
        }}
      >
        <TextRegular size="sm">
          {countLabel(
            isFetching,
            notes.length,
            total,
          )}
        </TextRegular>

        <IconButton
          variant="secondary"
          borderColor={Colors.WHITE}
          accessibilityLabel="create an interaction"
          accessibilityHint="create new interaction"
          onPress={handleAddNote}
        >
          <PlusIcon />
        </IconButton>
      </View>

      {isError && (
        <TextRegular size="sm">
          Sorry, something went wrong loading this client&apos;s notes.
        </TextRegular>
      )}

      {!clientHmisId && (
        <TextRegular size="sm">
          This client is not linked to Clarity, so its notes cannot be shown.
        </TextRegular>
      )}

      {!!clientHmisId && !isFetching && !isError && notes.length === 0 && (
        <TextRegular size="sm">This client has no notes yet.</TextRegular>
      )}

      {notes.map((note) => (
        <NoteCardHmis
          key={note.id}
          hmisNote={note}
          onPress={() => {
            if (!clientHmisId) {
              return;
            }

            router.navigate({
              pathname: '/notes-hmis/[id]',
              params: { id: note.id, clientHmisId },
            });
          }}
        />
      ))}
    </MainScrollContainer>
  );
}
