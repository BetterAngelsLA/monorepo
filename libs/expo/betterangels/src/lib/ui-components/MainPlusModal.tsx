import {
  FilePlusIcon,
  HouseLineIcon,
  PlusIcon,
  UserAddIcon,
} from '@monorepo/expo/shared/icons';
import { Colors, Radiuses, Spacings } from '@monorepo/expo/shared/static';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AnalyticsEvent,
  InteractionCreationSource,
  InteractionOriginScreen,
  captureAnalytics,
} from '../analytics';
import { createFlowId } from '../analytics/flowId';
import { useUser } from '../hooks';
import { useShelterHomeUrl } from '../shelter/useOpenShelterSearch';
import { MainModal, TMainModalAction } from './MainModal';

interface IMainPlusModalProps {
  closeModal: () => void;
  isModalVisible: boolean;
  /** Which tab the global button was pressed from. */
  originScreen: InteractionOriginScreen;
}

export default function MainPlusModal(props: IMainPlusModalProps) {
  const { isModalVisible, closeModal, originScreen } = props;

  const { user } = useUser();
  const shelterUrl = useShelterHomeUrl();

  // One interaction journey per sheet opening. A new id is generated after the
  // previous sheet closes, so reopening cannot reuse the first flow.
  const [interactionFlowId, setInteractionFlowId] = useState(createFlowId);

  useEffect(() => {
    if (!isModalVisible) {
      setInteractionFlowId(createFlowId());
    }
  }, [isModalVisible]);

  // HMIS sessions see HMIS clients, whose profile has no shelter button of its
  // own, so this entry would lead to a list they are not shown anywhere else.
  const showFindShelter = Boolean(shelterUrl) && user?.isHmisUser !== true;

  const isHmis = user?.isHmisUser === true;

  const ACTIONS: TMainModalAction[] = [
    {
      title: 'Add client',
      testId: 'add-client-btn',
      Icon: UserAddIcon,
      route: '/clients/create',
    },
    {
      title: `Add ${isHmis ? 'note' : 'interaction'}`,
      testId: 'add-interaction-btn',
      Icon: FilePlusIcon,
      route: '/',
      /**
       * Resolved at press time so the flow id recorded in `onSelect` is the
       * same one that reaches the client picker.
       *
       * HMIS sessions create a note, not a BetterAngels interaction, so they
       * get only the existing route param and no event or flow plumbing.
       */
      getParams: isHmis
        ? () => ({ createInteraction: 'true' })
        : () => ({
            createInteraction: 'true',
            interactionFlowId,
            interactionOriginScreen: originScreen,
          }),
      /**
       * Recorded at the row, not on the destination screen: the destination is
       * also reachable by deep link, so it cannot tell this choice from one
       * that never passed through the add sheet.
       */
      onSelect: isHmis
        ? undefined
        : () => {
            captureAnalytics(AnalyticsEvent.InteractionCreationStarted, {
              source: InteractionCreationSource.BluePlus,
              flow_id: interactionFlowId,
              origin_screen: originScreen,
            });
          },
    },
  ];

  if (showFindShelter) {
    ACTIONS.push({
      title: 'Find shelter',
      testId: 'find-shelter-btn',
      Icon: HouseLineIcon,
      route: '/find-shelter',
    });
  }

  return (
    <MainModal
      vertical={true}
      actions={ACTIONS}
      isModalVisible={isModalVisible}
      closeModal={closeModal}
      opacity={0.5}
      bottomSection={
        <View style={styles.wrapper}>
          <Pressable
            onPress={closeModal}
            testID="main-plus-modal-btn"
            accessibilityRole="button"
            accessibilityHint="Closing homepage main modal"
            style={({ pressed }) => [
              styles.middleButton,
              {
                backgroundColor: pressed ? Colors.PRIMARY_DARK : Colors.PRIMARY,
                height: pressed ? 64 : 66,
                width: pressed ? 64 : 66,
              },
            ]}
          >
            <PlusIcon color={Colors.WHITE} rotate="45deg" />
          </Pressable>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 66,
    height: 66,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  middleButton: {
    marginTop: Spacings.sm,
    borderRadius: Radiuses.xxxl,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
    marginRight: 'auto',
  },
});
