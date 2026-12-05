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

<<<<<<< HEAD
  // Before the HMIS short-circuit: "Add note" arrives as this same route with
  // `createInteraction`, and the client picker it opens is Clarity-backed.
  if (createInteraction) {
    if (user?.isHmisUser) {
      return <ClientsAddNoteHmis Logo={Logo} />;
    }

=======
  if (screen === 'hmisNoteClientPicker') {
    return <ClientsAddNoteHmis Logo={Logo} />;
  }

  if (screen === 'interactionFlow') {
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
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

<<<<<<< HEAD
  // HMIS Prod demo test: short-circuit all else
  if (hmisDirectDemoEnabled) {
<<<<<<< HEAD
    return <ClientsScreenHmis Logo={Logo} />;
=======
    return <ClientsScreen Logo={Logo} />;
=======
  if (screen === 'hmisClients') {
    return <ClientsScreenHmis Logo={Logo} />;
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  }

  return <Clients Logo={Logo} />;
}
