import CookieManager from '@preeternal/react-native-cookie-manager';

/**
 * Clears every cookie jar the app writes to, the HMIS session included.
 *
 * There are two on iOS: `HTTPCookieStorage`, which the native requests use, and
 * the WKWebView store, where the Clarity sign-in lives. `clearAll()` defaults to
 * the foundation store only, so a sign-out would leave the WebView's Clarity
 * session intact — and the next person on a shared device would be signed in as
 * the previous worker simply by opening the HMIS sign-in page.
 *
 * The platforms differ only here: a browser has no JS cookie jar, so the `.web`
 * counterpart is a no-op and the rest of the teardown lives once in
 * `useClearLocalSession`.
 *
 * Never throws: in both callers the session is already gone, so a failing native
 * cleanup must not leave the user "signed in" locally.
 */
export async function clearSessionCookies(): Promise<void> {
  try {
    // Both stores: foundation (native requests) and WebKit (the HMIS sign-in).
    await CookieManager.clearAllStores();
  } catch (err) {
    console.error(err);
  }
}
