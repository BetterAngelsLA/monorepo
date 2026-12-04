import {
  Clients,
  ClientsAddInteraction,
  ClientsAddNoteHmis,
  ClientsScreenHmis,
  InteractionOriginScreen,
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
  const isHmisUser = user?.isHmisUser === true;

  // Before the HMIS short-circuit: "Add note" arrives as this same route with
  // `createInteraction`, and the client picker it opens is Clarity-backed.
  if (createInteraction) {
    if (isHmisUser) {
      return <ClientsAddNoteHmis Logo={Logo} />;
    }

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

  // HMIS users search Clarity directly; the local client table holds links
  // only, so it cannot answer a search.
  if (isHmisUser) {
    return <ClientsScreenHmis Logo={Logo} />;
  }

  return <Clients Logo={Logo} />;
}
