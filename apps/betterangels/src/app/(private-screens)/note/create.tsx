import {
  InteractionCreationSource,
  NoteEditorScreen,
  isFlowId,
  isInteractionCreationSource,
} from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

export default function NoteCreateRoute() {
  const {
    arrivedFrom,
    clientProfileId,
    team,
    interactionFlowId,
    interactionSource,
  } = useLocalSearchParams<{
    arrivedFrom: string;
    clientProfileId: string;
    team: string;
    interactionFlowId?: string;
    interactionSource?: InteractionCreationSource;
  }>();

  return (
    <NoteEditorScreen
      mode="create"
      arrivedFrom={arrivedFrom}
      clientProfileId={clientProfileId}
      teamId={team}
      interactionFlowId={
        isFlowId(interactionFlowId) ? interactionFlowId : undefined
      }
      interactionSource={
        isInteractionCreationSource(interactionSource)
          ? interactionSource
          : undefined
      }
    />
  );
}
