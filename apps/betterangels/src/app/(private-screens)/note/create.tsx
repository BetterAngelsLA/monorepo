import {
  InteractionCreationSource,
  NoteEditorScreen,
  isFlowId,
  isInteractionCreationSource,
} from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';

export default function NoteCreateRoute() {
  const { arrivedFrom, clientProfileId, interactionFlowId, interactionSource } =
    useLocalSearchParams<{
      arrivedFrom: string;
      clientProfileId: string;
      interactionFlowId?: string;
      interactionSource?: InteractionCreationSource;
    }>();

  return (
    <NoteEditorScreen
      mode="create"
      arrivedFrom={arrivedFrom}
      clientProfileId={clientProfileId}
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
