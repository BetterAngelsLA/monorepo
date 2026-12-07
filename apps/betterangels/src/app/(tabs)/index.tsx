import {
  Clients,
  ClientsAddInteraction,
  ClientsAddNoteHmis,
  ClientsScreenHmis,
  InteractionOriginScreen,
  resolveHomeScreenHmis,
  isFlowId,
  isInteractionOriginScreen,
  useUser,
} from '@monorepo/expo/betterangels';
import { useLocalSearchParams } from 'expo-router';
import Logo from '../assets/images/logo.svg';

export default function HomeScreen() {
  const { createInteraction, interactionFlowId, interactionOriginScreen } =
    useLocalSearchParams<{
      createInteraction?: string;
      interactionFlowId?: string;
      interactionOriginScreen?: InteractionOriginScreen;
    }>();
  const { user } = useUser();

  // The direct screens talk to Clarity with the user's HMIS token, so they
  // need an HMIS-authenticated session — a BA-credential login keeps the
  // regular clients flow.
  const screen = resolveHomeScreenHmis({
    hasCreateInteraction: !!createInteraction,
    isHmisUser: user?.isHmisUser === true,
  });

  if (screen === 'hmisNoteClientPicker') {
    return <ClientsAddNoteHmis Logo={Logo} />;
  }

  if (screen === 'interactionFlow') {
    return (
      <ClientsAddInteraction
        Logo={Logo}
        interactionFlowId={
          isFlowId(interactionFlowId) ? interactionFlowId : undefined
        }
        interactionOriginScreen={
          isInteractionOriginScreen(interactionOriginScreen)
            ? interactionOriginScreen
            : undefined
        }
      />
    );
  }

  if (screen === 'hmisClients') {
    return <ClientsScreenHmis Logo={Logo} />;
  }

  return <Clients Logo={Logo} />;
}
