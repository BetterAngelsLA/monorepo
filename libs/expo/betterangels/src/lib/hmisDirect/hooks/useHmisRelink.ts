import { useMutation } from '@apollo/client/react';
import { useCallback, useRef } from 'react';
import { useUser } from '../../providers/user/UserProvider';
import { HmisSessionLinkDocument } from '../api/__generated__/HmisSessionLink.generated';
import { markHmisDeviceSessionHmis } from '../api/hmisDeviceMarkerHmis';
import { readClarityCookieHeaderHmis } from '../api/readClarityCookieHeaderHmis';

/**
 * Re-establishes the Django session from the Clarity session already on the
 * device.
 *
 * The two sessions expire independently — the Django one is a rolling 2-day
 * session, the Clarity one is 24h and can be refreshed by using the app — so a
 * device can end up with a live Clarity session and no (or no longer
 * HMIS-flagged) Django session. When that happens the user should not be asked
 * for their password again: the identical `hmisSessionLink` exchange used at
 * sign-in restores it.
 *
 * Resolves `true` when a Django session was re-established.
 */
/** Minimum gap between relink attempts, in milliseconds. */
export const RELINK_COOLDOWN_MS = 5 * 60 * 1000;

export function useHmisRelink(
  baseUrl: string,
): () => Promise<boolean> {
  const [linkHmisSession] = useMutation(HmisSessionLinkDocument);
  const { refetchUser } = useUser();

  // Foregrounding is frequent; a relink that just failed should not be retried
  // on the next swipe home. Five minutes is far shorter than either session's
  // lifetime, so a genuinely expired Django session is still restored promptly.
  const lastAttemptAt = useRef(0);

  return useCallback(async (): Promise<boolean> => {
    if (Date.now() - lastAttemptAt.current < RELINK_COOLDOWN_MS) {
      return false;
    }

    lastAttemptAt.current = Date.now();

    try {
      const cookies = await readClarityCookieHeaderHmis(baseUrl);

      // Nothing to trade — no Clarity session on this device.
      if (!cookies) return false;

      const { data } = await linkHmisSession({
        variables: { cookies },
        errorPolicy: 'all',
      });

      if (data?.hmisSessionLink.__typename !== 'HmisLoginSuccess') return false;

      await markHmisDeviceSessionHmis();
      await refetchUser();

      return true;
    } catch {
      return false;
    }
  }, [baseUrl, linkHmisSession, refetchUser]);
}
