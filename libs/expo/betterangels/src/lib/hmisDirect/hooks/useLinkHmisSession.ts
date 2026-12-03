import { useMutation } from '@apollo/client/react';
import { useApiConfig } from '@monorepo/ba-platform';
import CookieManager from '@preeternal/react-native-cookie-manager';
import { useCallback } from 'react';
import { useUser } from '../../providers/user/UserProvider';
import { HmisSessionLinkDocument } from '../api/__generated__/HmisSessionLink.generated';
import { resolveHmisDirectBaseUrl } from '../api/resolveHmisDirectBaseUrl';

/**
 * Trades the Clarity session on the device for a BetterAngels session.
 *
 * Call this after Clarity has authenticated — with the WebView that means once
 * `HmisWebViewLogin` reports the `/horizon` transition. The backend replays the
 * cookie against Clarity to confirm the identity before logging anyone in, so a
 * stale or forged cookie signs nobody in.
 */
export function useLinkHmisSession(): () => Promise<void> {
  const { apiUrl } = useApiConfig();
  const [linkHmisSession] = useMutation(HmisSessionLinkDocument);
  const { refetchUser } = useUser();

  return useCallback(async () => {
    const baseUrl = resolveHmisDirectBaseUrl(apiUrl);
    // `true` selects WKWebView's cookie store. Clarity's session cookie is set
    // inside the WebView and lives only there; the default (foundation) store
    // never sees it, so reading that one hands the backend a jar containing the
    // CSRF cookie and none of the login. Android ignores the flag and always
    // reads the WebView store.
    const cookies = await CookieManager.getCookieHeader(baseUrl, true);

    const { data, error } = await linkHmisSession({ variables: { cookies } });

    const res = data?.hmisSessionLink;

    if (error || res?.__typename !== 'HmisLoginSuccess') {
      // Never surface server text: a bad password and an unlinked account must
      // look the same to the person trying to sign in. Log the shape only —
      // the response can carry the caller's identity.
      console.error('[hmisSessionLink]', res?.__typename ?? 'request failed');
      throw new Error('Sorry, login failed.');
    }

    await refetchUser();
  }, [apiUrl, linkHmisSession, refetchUser]);
}
