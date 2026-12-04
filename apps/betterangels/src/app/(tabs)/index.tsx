import {
  Clients,
  ClientsAddInteraction,
  ClientsAddNoteHmis,
  ClientsScreenHmis,
  FeatureFlags,
  InteractionOriginScreen,
  isFlowId,
  isInteractionOriginScreen,
  useUser,
} from '@monorepo/expo/betterangels';
import { useFeatureFlagActive } from '@monorepo/react/shared';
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

  // The demo talks to Clarity directly with the user's HMIS token, so it
  // needs an HMIS-authenticated session — the flag alone can be active for
  // a BA-credential login, which must keep the regular clients flow.
  const hmisDirectDemoEnabled =
    useFeatureFlagActive(FeatureFlags.HMIS_DIRECT_DEMO) &&
    user?.isHmisUser === true;

  // Before the HMIS short-circuit: "Add note" arrives as this same route with
  // `createInteraction`, and the client picker it opens is Clarity-backed.
  if (createInteraction) {
    if (user?.isHmisUser) {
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

  // HMIS Prod demo test: short-circuit all else
  if (hmisDirectDemoEnabled) {
    return <ClientsScreenHmis Logo={Logo} />;
  }

  return <Clients Logo={Logo} />;
}
