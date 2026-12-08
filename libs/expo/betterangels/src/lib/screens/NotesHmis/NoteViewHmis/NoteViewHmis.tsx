import { useApiConfig } from '@monorepo/ba-platform';
import { useQuery } from '@apollo/client/react';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import {
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  isAuthErrorHmisDirect,
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import {
  useClientHmis,
  useClientNoteHmis,
  useHmisRelink,
} from '../../../hmisDirect/hooks';
import { useSnackbar } from '../../../hooks';
import { HeaderSlot } from '../../../navigation';
import { MainScrollContainer } from '../../../ui-components';
import { NoteHmisLoadState } from '../NoteHmisLoadState';
import { HmisNoteLinkagesDocument } from '../graphql/__generated__/noteLinkages.generated';
import {
  clearPendingAttachHmis,
  getPendingAttachHmis,
  retryPendingAttachStepsHmis,
  storePendingAttachHmis,
  TPendingAttach,
} from '../pendingAttachHmis';
import { useApplyNoteLinksHmis } from '../utils/useApplyNoteLinksHmis';
import {
  ClarityNoteBodyHmis,
  getClarityNoteBodyHmis,
} from './ClarityNoteBodyHmis';
import { PendingAttachBannerHmis } from './PendingAttachBannerHmis';
import { useClientNoteLocationsHmis } from '../../ClientHmis/tabs/ClientLocationsViewHmis/map/hooks/useClientNoteLocationsHmis';
import NoteClient from '../../Note/NoteClient';
import NoteLocation from '../../Note/NoteLocation';
import NoteServices from '../../Note/NoteServices';
import NoteTitle from '../../Note/NoteTitle';

type TProps = {
  /** The client's Clarity id: every Clarity note call is addressed under it. */
  clientHmisId: string;
  /** The note's Clarity id. There is no local note row. */
  noteHmisId: string;
};

export function NoteViewHmis(props: TProps) {
  const { clientHmisId, noteHmisId } = props;
  const scrollRef = useRef<ScrollView>(null);

  const navigation = useNavigation();
  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const hmisBaseUrl = resolveHmisBaseUrl(apiUrl);
  const relink = useHmisRelink(hmisBaseUrl);
  const { showSnackbar } = useSnackbar();
  const { applyLocation, applyServices, applyTasks } =
    useApplyNoteLinksHmis(clientHmisId);
  const [pending, setPending] = useState<TPendingAttach | null>(null);
  const [retrying, setRetrying] = useState(false);

  const {
    data: note,
    isLoading,
    error,
    refetch,
  } = useClientNoteHmis(clientHmisId, noteHmisId);
  const { interactions: noteLocations } =
    useClientNoteLocationsHmis(clientHmisId);
  const { data: client } = useClientHmis(clientHmisId);

  // Our attachments only: the note's own content is Clarity's.
  const { data: linkagesData, refetch: refetchLinkages } = useQuery(
    HmisNoteLinkagesDocument,
    {
      variables: { clientHmisId, noteHmisId },
      skip: !clientHmisId || !noteHmisId,
      fetchPolicy: 'cache-and-network',
    },
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;

      void getPendingAttachHmis(noteHmisId, {
        clientHmisId,
        hmisBaseUrl,
      }).then((value) => {
        if (active) setPending(value);
      });

      return () => {
        active = false;
      };
    }, [noteHmisId, clientHmisId, hmisBaseUrl]),
  );

  const retryPendingAttach = async () => {
    if (!pending || retrying) return;

    setRetrying(true);

    try {
      await retryPendingAttachStepsHmis(
        pending,
        { applyLocation, applyServices, applyTasks },
        async (next) => {
          setPending(next.steps.length ? next : null);

          if (next.steps.length) {
            await storePendingAttachHmis(next);
          }
        },
      );

      await clearPendingAttachHmis(pending.noteHmisId, pending.hmisBaseUrl);
      setPending(null);
      void refetchLinkages();
      showSnackbar({
        message: 'The missing details were added to the note.',
        type: 'success',
      });
    } catch {
      showSnackbar({
        message: 'Some details still could not be added. Try again.',
        type: 'error',
      });
    } finally {
      setRetrying(false);
    }
  };

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <HeaderSlot side="right">
          <TextButton
            color={Colors.WHITE}
            regular
            title="Edit"
            accessibilityHint="edit note form"
            onPress={() =>
              router.navigate({
                pathname: '/notes-hmis/[id]/edit',
                params: { id: noteHmisId, clientHmisId },
              })
            }
          />
        </HeaderSlot>
      ),
    });
  }, [clientHmisId, noteHmisId, navigation, router]);

  // Gate on the states, not on the element: an element is always truthy, so
  // testing it would return the component on every render and the note below
  // would never mount.
  if (isAuthErrorHmisDirect(error) || isLoading || !note) {
    return (
      <NoteHmisLoadState
        error={error}
        isLoading={isLoading}
        hasNote={!!note}
        onRelink={() => {
          void relink();
        }}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  const linkages = linkagesData?.hmisNoteLinkages;
  const noteLocation =
    noteLocations.find(
      (interaction) => String(interaction.id) === String(noteHmisId),
    )?.location ??
    noteLocations.find((interaction) => {
      const linkedStreet =
        linkagesData?.hmisNoteLinkages?.location?.address?.street;
      const mappedStreet = interaction.location?.address?.street;

      return (
        !!linkedStreet &&
        !!mappedStreet &&
        linkedStreet.trim().toLowerCase() === mappedStreet.trim().toLowerCase()
      );
    })?.location;
  const noteBody = getClarityNoteBodyHmis(note?.note ?? '');
  const location = linkages?.location?.point
    ? linkages.location
    : (noteLocation ?? linkages?.location);

  return (
    <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT} ref={scrollRef}>
      <View style={styles.container}>
        {!!pending && (
          <PendingAttachBannerHmis
            steps={pending.steps}
            retrying={retrying}
            onRetry={() => {
              void retryPendingAttach();
            }}
          />
        )}

        <NoteTitle
          note={
            {
              purpose: note.title,
              interactedAt: note.date,
            } as never
          }
          showTime={false}
        />
        {!!client && (
          <NoteClient
            clientProfile={
              {
                firstName: client.first_name,
                lastName: client.last_name,
                profilePhoto: null,
              } as never
            }
          />
        )}

        {!!location?.point && <NoteLocation note={{ location } as never} />}

        {(!!linkages?.providedServices?.length ||
          !!linkages?.requestedServices?.length) && (
          <NoteServices
            note={
              {
                providedServices: linkages?.providedServices ?? [],
                requestedServices: linkages?.requestedServices ?? [],
              } as never
            }
          />
        )}

        {noteBody.hasContent && (
          <View>
            <TextBold mb="xs">Note</TextBold>
            <View style={styles.noteContainer}>
              <ClarityNoteBodyHmis
                safeHtml={noteBody.safeHtml}
                hasContent={noteBody.hasContent}
              />
            </View>
          </View>
        )}

        {!!linkages?.tasks?.length && (
          <View>
            <TextBold mb="xs">Tasks</TextBold>
            {linkages.tasks.map((task) => (
              <TextRegular key={task.id} size="sm">
                {task.summary}
              </TextRegular>
            ))}
          </View>
        )}
      </View>
    </MainScrollContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.WHITE,
    marginBottom: Spacings.xs,
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.md,
    gap: Spacings.sm,
    borderRadius: Radiuses.xs,
    borderColor: Colors.NEUTRAL_LIGHT,
    borderWidth: 1,
  },
  noteContainer: {
    backgroundColor: Colors.NEUTRAL_EXTRA_LIGHT,
    padding: Spacings.sm,
    borderRadius: Radiuses.xxs,
  },
});
