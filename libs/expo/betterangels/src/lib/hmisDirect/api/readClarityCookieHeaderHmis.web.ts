/**
 * Web counterpart of {@link readClarityCookieHeaderHmis}. HMIS direct access is
 * native-only, so there is never a Clarity cookie header to read here.
 *
 * Same reason as `./csrfHmis.web.ts`: importing the native module would pull in
 * `@preeternal/react-native-cookie-manager`, whose import-time
 * `TurboModuleRegistry.getEnforcing('CookieManager')` throws in a browser
 * before React renders.
 */
export const readClarityCookieHeaderHmis = (
  _baseUrl: string,
): Promise<string> => Promise.resolve('');
