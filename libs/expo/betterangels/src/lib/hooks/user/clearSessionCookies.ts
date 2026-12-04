import CookieManager from '@preeternal/react-native-cookie-manager';

/**
 * Auth0's device-trust cookies. They are what "Remember this device for 30
 * days" sets, and they only skip the second factor — the next sign-in still
 * needs the password.
 */
export const DEVICE_TRUST_COOKIE_NAMES = ['did', 'did_compat'];

type ClearOptions = {
  /**
   * Keep the device-trust cookies, dropping everything else.
   *
   * Used by the `/auth` screen, which runs on every cold start: wiping the
   * device cookie there made Clarity ask for an MFA code on every launch, so
   * the checkbox never worked. An explicit sign-out still clears it — "sign
   * out" means forget this device.
   */
  keepDeviceTrust?: boolean;
};

type StoredDeviceCookie = {
  cookie: { name: string; value: string; domain?: string };
  useWebKit: boolean;
};

const isDeviceTrustCookie = (name: string): boolean =>
  DEVICE_TRUST_COOKIE_NAMES.includes(name);

/**
 * Reads the device-trust cookies out of both stores.
 *
 * `clearByName` is not reliable against the WKWebView store — the Clarity
 * session survived it — so the wipe below is a full `clearAllStores` and these
 * are put back afterwards.
 */
const readDeviceTrustCookies = async (): Promise<StoredDeviceCookie[]> => {
  const found: StoredDeviceCookie[] = [];

  for (const useWebKit of [false, true]) {
    const cookies = await CookieManager.getAllAsArray(useWebKit);

    for (const cookie of cookies) {
      if (isDeviceTrustCookie(cookie.name)) {
        found.push({ cookie, useWebKit });
      }
    }
  }

  return found;
};

const restoreDeviceTrustCookies = async (
  cookies: StoredDeviceCookie[]
): Promise<void> => {
  for (const { cookie, useWebKit } of cookies) {
    const domain = cookie.domain ?? 'localhost';
    const url = domain.includes('://') ? domain : `https://${domain}`;

    await CookieManager.set(url, cookie, useWebKit);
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
    const deviceCookies = keepDeviceTrust
      ? await readDeviceTrustCookies()
      : [];

    // Both stores: foundation (native requests) and WebKit (the HMIS sign-in).
    await CookieManager.clearAllStores();

    if (deviceCookies.length > 0) {
      await restoreDeviceTrustCookies(deviceCookies);
    }
  } catch (err) {
    console.error(err);
  }
}
