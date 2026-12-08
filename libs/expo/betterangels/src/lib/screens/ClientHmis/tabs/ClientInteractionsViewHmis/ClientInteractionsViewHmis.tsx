import { NoteIcon, PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { IconButton } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { noteCreateRouteHmis } from '../../../ClientsAddNoteHmis/noteCreateRouteHmis';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { THmisClientProfile } from '../../../../apollo';
import { useClientNotesHmis } from '../../../../hmisDirect/hooks';
import { stripHtml } from '../../../../hmisDirect/utils';
import { pagePaddingHorizontal } from '../../../../static';
import { FocusedInfiniteList } from '../../../../ui-components/InfiniteList/FocusedInfiniteList';
import { NoteCardHmis } from '../../../../ui-components';
import { HmisEmptyState } from '../../HmisEmptyState';
import {
  type THmisNoteLinkage,
  useHmisNoteLinkagesBulkHmis,
} from '../../../NotesHmis/useHmisNoteLinkagesBulkHmis';
import { getHmisEmptyInteractionsCopy } from '../../hmisEmptyCopy';

const NOTES_ERROR_TITLE = 'HMIS notes failed';

type TProps = { client?: THmisClientProfile };

/**
 * A client's notes, read from Clarity a page at a time.
 *
 * They used to come from `hmisNotes`, our own table, which after the link-only
 * change holds no note content — every card rendered blank. Clarity returns the
 * body as HTML and only a `ref_user` id for the author, so the body is stripped
 * to text and the byline is omitted for now.
 *
 * Cards open the note's own screen, which reads and writes Clarity directly.
 */
export function ClientInteractionsViewHmis(props: TProps) {
  const { client } = props;

  const clientHmisId = client?.hmisId;

  const {
    notes,
    hasMore,
    loadMore,
    isFetching,
    isFetchingNextPage,
    isRefetching,
    isError,
    error,
    refetch,
  } = useClientNotesHmis(clientHmisId ?? '');

  const items = useMemo(
    () =>
      notes.map((note) => ({
        id: String(note.id),
        title: note.title ?? null,
        date: note.date ?? null,
        bodyText: stripHtml(note.note),
      })),
    [notes],
  );

  const noteIds = useMemo(() => items.map((item) => item.id), [items]);

  // Load linkages for each page once and keep them: re-sending every loaded id
  // re-keys the Apollo query and refetches the whole batch on every scroll.
  const fetchedIds = useRef(new Set<string>());
  const [linkagesById, setLinkagesById] = useState(
    () => new Map<string, THmisNoteLinkage>(),
  );
  const missingIds = useMemo(
    () => noteIds.filter((id) => !fetchedIds.current.has(id)),
    [noteIds],
  );
  const { byNoteId } = useHmisNoteLinkagesBulkHmis(clientHmisId, missingIds);

  useEffect(() => {
    if (!clientHmisId) {
      fetchedIds.current.clear();
      setLinkagesById(new Map());
      return;
    }

    if (!byNoteId.size) return;

    byNoteId.forEach((_value, id) => fetchedIds.current.add(id));
    setLinkagesById((previous) => new Map([...previous, ...byNoteId]));
  }, [byNoteId, clientHmisId]);

  const handleAddNote = useCallback(() => {
    const route = noteCreateRouteHmis(clientHmisId);

    if (route) {
      router.navigate(route);
    }
  }, [clientHmisId]);

  if (!client) {
    return null;
  }

  return (
    <FocusedInfiniteList
      data={items}
      keyExtractor={(item) => item.id}
      renderResultsHeader={null}
      renderItem={(item) => {
        const linkage = linkagesById.get(item.id);

        return (
          <NoteCardHmis
            hmisNote={{
              ...item,
              providedServices: linkage?.providedServices,
              requestedServices: linkage?.requestedServices,
            }}
            onPress={() => {
              if (!clientHmisId) {
                return;
              }

              router.navigate({
                pathname: '/notes-hmis/[id]',
                params: { id: item.id, clientHmisId },
              });
            }}
          />
        );
      }}
      // The first page's spinner belongs to the list, not to the footer: a
      // footer spinner during the initial load would render an empty list first.
      loading={isFetching && !isFetchingNextPage}
      loadingMore={isFetchingNextPage}
      error={isError}
      errorTitle={NOTES_ERROR_TITLE}
      errorMessage={error instanceof Error ? error.message : undefined}
      refreshing={isRefetching}
      onRefresh={() => {
        void refetch();
      }}
      hasMore={hasMore}
      loadMore={loadMore}
      ListHeaderComponent={
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            alignItems: 'center',
            marginBottom: Spacings.xs,
          }}
        >
          {!!clientHmisId && (
            <IconButton
              variant="secondary"
              borderColor={Colors.WHITE}
              accessibilityLabel="create an interaction"
              accessibilityHint="create new interaction"
              onPress={handleAddNote}
            >
              <PlusIcon />
            </IconButton>
          )}
        </View>
      }
      ListEmptyComponent={
        <HmisEmptyState
          icon={<NoteIcon size="2xl" color={Colors.PRIMARY} />}
          {...getHmisEmptyInteractionsCopy(!!clientHmisId)}
        />
      }
      contentContainerStyle={{ paddingTop: Spacings.md }}
      style={{ paddingHorizontal: pagePaddingHorizontal }}
    />
  );
}
