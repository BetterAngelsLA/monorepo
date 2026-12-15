import CookieManager from '@preeternal/react-native-cookie-manager';
import { clearHmisDeviceMarkerHmis } from '../../hmisDirect/api/hmisDeviceMarkerHmis';

/**
 * The identity provider's host — Auth0 in front of Clarity.
 *
 * Its cookies are what "Remember this device for 30 days" needs: `did` /
 * `did_compat` identify the device, and the `auth0*` cookies carry the SSO
 * session that lets Clarity re-issue its own session without a password.
 * Nothing on this host can read client data; the HMIS host holds that, and its
 * cookies are always cleared.
 */
export const IDENTITY_PROVIDER_HOST_PREFIX = 'auth.';

type ClearOptions = {
  /**
   * Keep the identity provider's cookies, dropping everything else.
   *
   * Used by `/auth` and explicit sign-out to keep the remembered device while
   * clearing the Auth0 SSO session. A password may still be required on a cold
   * start; skipping MFA is what "Remember this device" promises.
   *
   * What this does *not* keep is the Clarity session itself: the HMIS host's
   * cookies (`clarity_session` and friends) are cleared either way, so opening
   * the sign-in page cannot relink as the previous worker.
   */
  keepDeviceTrust?: boolean;
};

type StoredDeviceCookie = {
  cookie: { name: string; value: string; domain?: string };
  useWebKit: boolean;
};

const hostWithoutLeadingDot = (domain: string | undefined): string =>
  domain?.replace(/^\./, '') ?? '';

const isIdentityProviderCookie = (domain: string | undefined): boolean =>
  hostWithoutLeadingDot(domain).startsWith(IDENTITY_PROVIDER_HOST_PREFIX);

/**
 * Reads the identity provider's cookies out of both stores.
 *
 * `clearByName` is not reliable against the WKWebView store — the Clarity
 * session survived it — so the wipe below is a full `clearAllStores` and these
 * are put back afterwards.
 */
const isDeviceTrustCookie = (name: string): boolean =>
  name === 'did' || name === 'did_compat' || name.startsWith('auth0-mf');

const readIdentityProviderCookies = async (): Promise<StoredDeviceCookie[]> => {
  const found: StoredDeviceCookie[] = [];

  for (const useWebKit of [false, true]) {
    const cookies = await CookieManager.getAllAsArray(useWebKit);

    for (const cookie of cookies) {
      if (!isIdentityProviderCookie(cookie.domain)) continue;
      if (!isDeviceTrustCookie(cookie.name)) continue;
      found.push({ cookie, useWebKit });
    }
  }

  return found;
};

const restoreIdentityProviderCookies = async (
  cookies: StoredDeviceCookie[],
): Promise<void> => {
  for (const { cookie, useWebKit } of cookies) {
    const domain = hostWithoutLeadingDot(cookie.domain) || 'localhost';
    const url = domain.includes('://') ? domain : `https://${domain}`;
    const restoredCookie = cookie.domain ? { ...cookie, domain } : cookie;

    await CookieManager.set(url, restoredCookie, useWebKit);
  }
};

/**
 * Clears every cookie jar the app writes to, the HMIS session included.
 *
 * There are two on iOS: `HTTPCookieStorage`, which the native requests use, and
 * the WKWebView store, where the Clarity sign-in lives. `clearAll()` defaults to
 * the foundation store only, so a sign-out would leave the WebView's Clarity
 * session intact — and the next person on a shared device would be signed in as
 * the previous worker simply by opening the HMIS sign-in page.
 *
 * `keepDeviceTrust` clears the same sessions but leaves Auth0's device-trust
 * cookies, so a launch that finds no session does not also forget the device.
 *
 * The platforms differ only here: a browser has no JS cookie jar, so the `.web`
 * counterpart is a no-op and the rest of the teardown lives once in
 * `useClearLocalSession`.
 *
 * Never throws: in both callers the session is already gone, so a failing native
 * cleanup must not leave the user "signed in" locally.
 */
export async function clearSessionCookies({
  keepDeviceTrust = false,
}: ClearOptions = {}): Promise<void> {
  try {
    await clearHmisDeviceMarkerHmis();

    const keptCookies = keepDeviceTrust
      ? await readIdentityProviderCookies()
      : [];

    // Both stores: foundation (native requests) and WebKit (the HMIS sign-in).
    await CookieManager.clearAllStores();

    if (keptCookies.length > 0) {
      await restoreIdentityProviderCookies(keptCookies);
    }
  } catch (err) {
    console.error(err);
  }
}
