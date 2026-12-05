import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { IconButton, TextRegular } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
<<<<<<< HEAD
import { useCallback, useMemo } from 'react';
=======
<<<<<<< HEAD
<<<<<<< HEAD
import { useCallback, useMemo } from 'react';
=======
=======
import { noteCreateRouteHmis } from '../../../ClientsAddNoteHmis/noteCreateRouteHmis';
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
import { useCallback } from 'react';
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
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
 * Cards are not pressable yet: the note detail/edit screen still reads and
 * writes through the backend, which no longer has an HMIS session, so opening
 * one would fail. They become tappable when that screen moves to Clarity.
 */
export function ClientInteractionsViewHmis(props: TProps) {
  const { client } = props;

<<<<<<< HEAD
  const clientHmisId = client?.hmisId;
<<<<<<< HEAD
=======
  const clientUniqueIdentifier = client?.uniqueIdentifier;
=======
  const clientId = client?.id;
  const clientHmisId = client?.hmisId;
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))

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
<<<<<<< HEAD
=======
=======
  const renderHeader = useCallback(
    (visible: number, total: number | undefined) => {
      const text =
        typeof total === 'number'
          ? `Displaying ${visible} of ${total} notes`
          : `Displaying ${visible} notes`;

      return (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: Spacings.xs,
          }}
        >
          <TextRegular size="sm">{text}</TextRegular>
          <IconButton
            variant="secondary"
            borderColor={Colors.WHITE}
            accessibilityLabel="create an interaction"
            accessibilityHint="create new interaction"
            onPress={() => {
<<<<<<< HEAD
              if (!clientHmisId) {
                return;
              }

              const params = new URLSearchParams({
                clientId: clientId as string,
                clientHmisId,
              });

              if (clientUniqueIdentifier) {
                params.set('clientUniqueIdentifier', clientUniqueIdentifier);
              }

              router.navigate(`/notes-hmis/create?${params.toString()}`);
=======
              if (!clientId) {
                return;
              }

              const route = noteCreateRouteHmis(clientId, clientHmisId);

              if (route) {
                router.navigate(route);
              }
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
            }}
          >
            <PlusIcon />
          </IconButton>
        </View>
      );
    },
<<<<<<< HEAD
    [clientId, clientHmisId, clientUniqueIdentifier],
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
=======
    [clientId, clientHmisId],
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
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
          {isFetching
            ? 'Loading notes'
            : `Displaying ${notes.length} of ${total} notes`}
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
          {error instanceof Error
            ? error.message
            : 'Sorry, something went wrong loading this client’s notes.'}
        </TextRegular>
      )}

      {!isFetching && !isError && notes.length === 0 && (
        <TextRegular size="sm">This client has no notes yet.</TextRegular>
      )}

      {notes.map((note) => (
        <NoteCardHmis key={note.id} hmisNote={note} />
      ))}
    </MainScrollContainer>
  );
}
