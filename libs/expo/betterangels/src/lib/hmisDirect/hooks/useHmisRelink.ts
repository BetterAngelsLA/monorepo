import { useMutation } from '@apollo/client/react';
import { useCallback } from 'react';
import { useUser } from '../../providers/user/UserProvider';
import { HmisSessionLinkDocument } from '../api/__generated__/HmisSessionLink.generated';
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
export function useHmisRelink(
  baseUrl: string,
): () => Promise<boolean> {
  const [linkHmisSession] = useMutation(HmisSessionLinkDocument);
  const { refetchUser } = useUser();

  return useCallback(async (): Promise<boolean> => {
    try {
      const cookies = await readClarityCookieHeaderHmis(baseUrl);

      // Nothing to trade — no Clarity session on this device.
      if (!cookies) return false;

      const { data } = await linkHmisSession({
        variables: { cookies },
        errorPolicy: 'all',
      });

      if (data?.hmisSessionLink.__typename !== 'HmisLoginSuccess') return false;

      await refetchUser();

      return true;
    } catch {
      return false;
    }
  }, [baseUrl, linkHmisSession, refetchUser]);
}
