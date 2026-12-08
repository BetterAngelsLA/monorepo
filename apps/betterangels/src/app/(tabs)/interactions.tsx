import { Interactions, useUser } from '@monorepo/expo/betterangels';
import Logo from '../assets/images/logo.svg';

export default function InteractionsScreen() {
  const { user } = useUser();

  // HMIS sessions have no cross-client note list — see the tab bar entry, which
  // is hidden for them. Their notes live on each client's Interactions tab,
  // which reads Clarity. This is only reachable by a deep link.
  if (user?.isHmisUser) {
    return null;
  }

  return <Interactions Logo={Logo} />;
}
