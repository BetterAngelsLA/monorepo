import CookieManager from '@preeternal/react-native-cookie-manager';

/**
 * The Clarity session cookie header, read from the store the WebView writes to.
 *
 * On iOS a WKWebView keeps its own cookies and `CookieManager` defaults to
 * `HTTPCookieStorage`, which never sees the session that the sign-in WebView
 * established. The second argument selects the WebKit store; Android ignores it
 * and always reads the WebView store. Every caller goes through here so the
 * flag cannot be forgotten — reading the wrong store yields an empty header and
 * a login that silently fails.
 */
export const readClarityCookieHeaderHmis = (baseUrl: string): Promise<string> =>
  CookieManager.getCookieHeader(baseUrl, true);
