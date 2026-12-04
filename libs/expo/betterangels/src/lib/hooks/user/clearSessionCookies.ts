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

const clearStoreExceptDeviceTrust = async (useWebKit: boolean): Promise<void> => {
  const cookies = await CookieManager.getAllAsArray(useWebKit);

  for (const cookie of cookies) {
    if (DEVICE_TRUST_COOKIE_NAMES.includes(cookie.name)) {
      continue;
    }

    const domain = cookie.domain ?? 'localhost';
    const url = domain.includes('://') ? domain : `https://${domain}`;

    await CookieManager.clearByName(url, cookie.name, useWebKit);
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
    if (!keepDeviceTrust) {
      // Both stores: foundation (native requests) and WebKit (the HMIS sign-in).
      await CookieManager.clearAllStores();

      return;
    }

    await clearStoreExceptDeviceTrust(false);
    await clearStoreExceptDeviceTrust(true);
  } catch (err) {
    console.error(err);
  }
}
