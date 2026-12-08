import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  BottomSheetPanel,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useClientInteractionsMapStateHmis } from '../../../../state';
import { NoteCardHmis } from '../../../../ui-components';
import { useHmisNoteLinkagesBulkHmis } from '../../../NotesHmis/useHmisNoteLinkagesBulkHmis';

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
  const { byNoteId } = useHmisNoteLinkagesBulkHmis(clientHmisId, selectedIds);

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
        {selectedInteractions.map((interaction) => {
          const linkage = byNoteId.get(interaction.id);

          return (
            <NoteCardHmis
              onPress={() => {
                router.navigate({
                  pathname: '/notes-hmis/[id]',
                  params: { id: interaction.id, clientHmisId },
                });
              }}
              key={interaction.id}
              hmisNote={{
                ...interaction,
                location: linkage?.location ?? interaction.location,
                providedServices: linkage?.providedServices,
                requestedServices: linkage?.requestedServices,
              }}
              hasBorder
            />
          );
        })}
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
