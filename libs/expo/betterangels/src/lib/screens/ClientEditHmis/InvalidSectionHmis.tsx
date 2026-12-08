import { LoadingView } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { useSnackbar } from '../../hooks';
import { clientDetailRouteHmis } from '../../hmisDirect/clientDetailRouteHmis';

type TProps = {
  clientId: string;
};

/**
 * A section URL that no longer maps to a form.
 *
 * The enum still accepts sections that only BetterAngels stores, so a link
 * written before the HMIS edit screen stopped rendering them can arrive here.
 * Say so and go back to the client instead of throwing on mount.
 */
export function InvalidSectionHmis({ clientId }: TProps) {
  const router = useRouter();
  const { showSnackbar } = useSnackbar();

  useEffect(() => {
    showSnackbar({
      message: 'This section is no longer available.',
      type: 'error',
    });

    router.dismissTo(clientDetailRouteHmis(clientId));
  }, [clientId, router, showSnackbar]);

  return <LoadingView />;
}
