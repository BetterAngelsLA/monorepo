import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  BottomSheetPanel,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@apollo/client/react';
import {
  useClientNoteHmis,
  useClientNotesHmis,
} from '../../../../hmisDirect/hooks';
import type { HmisDirectClientNoteItem } from '../../../../hmisDirect/api';
import { stripHtml } from '../../../../hmisDirect/utils';
import { useClientInteractionsMapStateHmis } from '../../../../state';
import type { THmisMapInteraction } from '../../../../state/clientInteractionsMapStateHmis/clientInteractionsMapStateHmis';
import { HmisNoteLinkagesDocument } from '../../../NotesHmis/graphql/__generated__/noteLinkages.generated';
import { NoteCardHmis } from '../../../../ui-components';
import { useHmisNoteLinkagesBulkHmis } from '../../../NotesHmis/useHmisNoteLinkagesBulkHmis';
import { areLinkagesReady } from './linkagesReady';

type TMapNoteCardProps = {
  clientHmisId: string;
  interaction: THmisMapInteraction;
  linkage: ReturnType<
    typeof useHmisNoteLinkagesBulkHmis
  >['byNoteId'] extends Map<string, infer T>
    ? T | undefined
    : never;
  /** False while the bulk read is still in flight; do not race it. */
  linkagesReady: boolean;
  onPress: () => void;
};

function MapNoteCardHmis(
  props: TMapNoteCardProps & { note?: HmisDirectClientNoteItem },
) {
  const { clientHmisId, interaction, linkage, linkagesReady, note, onPress } =
    props;
  // The bulk endpoint is new; fall back to the existing single-note query so
  // the preview still shows its pills while older backends are deployed.
  const { data: singleLinkage } = useQuery(HmisNoteLinkagesDocument, {
    variables: { clientHmisId, noteHmisId: interaction.id },
    skip: !!linkage || !linkagesReady,
  });
  const resolved = linkage ?? singleLinkage?.hmisNoteLinkages;

  return (
    <NoteCardHmis
      onPress={onPress}
      hmisNote={{
        id: interaction.id,
        title: note?.title,
        date: note?.date ?? interaction.date,
        bodyText: note?.note ? stripHtml(note.note) : undefined,
        createdBy: note?.user
          ? {
              firstName: note.user.first_name,
              lastName: note.user.last_name,
            }
          : undefined,
        organization: note?.agency ? { name: note.agency.name } : undefined,
        providedServices: resolved?.providedServices,
        requestedServices: resolved?.requestedServices,
      }}
      hasBorder
    />
  );
}

/** Only notes missing from the loaded client-notes page pay for a read. */
function MapNoteCardFetchHmis(props: TMapNoteCardProps) {
  const { clientHmisId, interaction } = props;
  const { data: note } = useClientNoteHmis(clientHmisId, interaction.id);

  return <MapNoteCardHmis {...props} note={note} />;
}

type TPreviewProps = {
  clientHmisId: string;
  interactions: THmisMapInteraction[];
  byNoteId: ReturnType<typeof useHmisNoteLinkagesBulkHmis>['byNoteId'];
  linkagesReady: boolean;
  onPress: (interactionId: string) => void;
};

/** A cluster reuses the notes page the notes tab already has. */
function ClusterPreviewHmis(props: TPreviewProps) {
  const { clientHmisId, interactions, byNoteId, linkagesReady, onPress } =
    props;
  const { notes } = useClientNotesHmis(clientHmisId);

  const notesById = useMemo(
    () => new Map(notes.map((note) => [String(note.id), note])),
    [notes],
  );

  return (
    <>
      {interactions.map((interaction) => {
        const cardProps = {
          clientHmisId,
          interaction,
          linkage: byNoteId.get(interaction.id),
          linkagesReady,
          onPress: () => onPress(interaction.id),
        };
        const note = notesById.get(interaction.id);

        return note ? (
          <MapNoteCardHmis key={interaction.id} {...cardProps} note={note} />
        ) : (
          <MapNoteCardFetchHmis key={interaction.id} {...cardProps} />
        );
      })}
    </>
  );
}

function PreviewCardsHmis(props: TPreviewProps) {
  if (props.interactions.length === 1) {
    const [interaction] = props.interactions;

    return (
      <MapNoteCardFetchHmis
        clientHmisId={props.clientHmisId}
        interaction={interaction}
        linkage={props.byNoteId.get(interaction.id)}
        linkagesReady={props.linkagesReady}
        onPress={() => props.onPress(interaction.id)}
      />
    );
  }

  return <ClusterPreviewHmis {...props} />;
}

export function ClientLocationsViewModalHmis(props: { clientHmisId: string }) {
  const { clientHmisId } = props;
  const [titleHeight, setTitleHeight] = useState<number>(1);
  const router = useRouter();

  const [mapState] = useClientInteractionsMapStateHmis();
  const { selectedInteractions } = mapState;

  const selectedIds = useMemo(
    () => selectedInteractions.map((interaction) => interaction.id),
    [selectedInteractions],
  );
  const {
    byNoteId,
    loading: linkagesLoading,
    error: linkagesError,
  } = useHmisNoteLinkagesBulkHmis(clientHmisId, selectedIds);
  const linkagesReady = areLinkagesReady({
    hasData: byNoteId.size > 0,
    hasError: !!linkagesError,
    loading: linkagesLoading,
  });

  const snapPoints = useMemo(() => [titleHeight], [titleHeight]);

  if (!selectedInteractions.length) {
    return null;
  }

  // Assumes we display multiple interactions only if they are
  // in same location (cannot be broken up by clustering)
  const primaryInteraction = selectedInteractions[0];

  const sheetTitle = primaryInteraction.location?.address?.street;
  const sheetSubTitle =
    selectedInteractions.length > 1 &&
    `Total ${selectedInteractions.length} interactions`;

  return (
    <BottomSheetPanel
      index={0}
      enableDynamicSizing
      enablePanDownToClose={false}
      snapPoints={snapPoints}
      maxDynamicContentSize={600}
    >
      <View
        onLayout={(e) => {
          const height = e.nativeEvent.layout.height;
          setTitleHeight(height + 40);
        }}
        style={styles.header}
      >
        {!!sheetTitle && <TextBold>{sheetTitle}</TextBold>}

        {!!sheetSubTitle && (
          <TextRegular size="xs" mt="xxs">
            {sheetSubTitle}
          </TextRegular>
        )}
      </View>
      <View
        style={{
          paddingHorizontal: Spacings.sm,
          gap: Spacings.sm,
        }}
      >
        <PreviewCardsHmis
          clientHmisId={clientHmisId}
          interactions={selectedInteractions}
          byNoteId={byNoteId}
          linkagesReady={linkagesReady}
          onPress={(interactionId) => {
            router.navigate({
              pathname: '/notes-hmis/[id]',
              params: { id: interactionId, clientHmisId },
            });
          }}
        />
      </View>
    </BottomSheetPanel>
  );
}

const styles = StyleSheet.create({
  header: {
    borderBottomWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
    marginBottom: Spacings.sm,
    paddingBottom: Spacings.md,
    paddingHorizontal: Spacings.sm,
  },
});
