import { PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import { IconButton, TextRegular } from '@monorepo/expo/shared/ui-components';
import { router } from 'expo-router';
import { noteCreateRouteHmis } from '../../../ClientsAddNoteHmis/noteCreateRouteHmis';
import { useCallback } from 'react';
import { View } from 'react-native';
import { HmisClientProfileType, HmisNoteType } from '../../../../apollo';
import {
  InteractionListHmis,
  MainScrollContainer,
  NoteCardHmis,
} from '../../../../ui-components';

type TProps = { client?: HmisClientProfileType };

export function ClientInteractionsViewHmis(props: TProps) {
  const { client } = props;

  const clientId = client?.id;
  const clientHmisId = client?.hmisId;

  const renderItemFn = useCallback(
    (item: HmisNoteType) => (
      <NoteCardHmis
        onPress={() => {
          router.navigate({
            pathname: `/notes-hmis/${item.id}`,
            params: { clientId },
          });
        }}
        variant="clientProfile"
        hmisNote={item}
      />
    ),
    [clientId],
  );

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
              if (!clientId) {
                return;
              }

              const route = noteCreateRouteHmis(clientId, clientHmisId);

              if (route) {
                router.navigate(route);
              }
            }}
          >
            <PlusIcon />
          </IconButton>
        </View>
      );
    },
    [clientId, clientHmisId],
  );

  if (!client) {
    return null;
  }

  return (
    <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
      <InteractionListHmis
        filters={{ hmisClientProfile: client.id }}
        renderItem={renderItemFn}
        renderHeader={renderHeader}
      />
    </MainScrollContainer>
  );
}
