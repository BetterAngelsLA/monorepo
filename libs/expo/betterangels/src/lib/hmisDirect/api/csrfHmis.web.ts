/**
 * Clarity 2.0 CSRF handling — web build. HMIS direct access is native-only, so
 * every export is inert.
 *
 * The module exists so the direct-HMIS client can be imported from code the web
 * entry reaches without pulling in `./csrfHmis`, which imports
 * `@preeternal/react-native-cookie-manager`: that package calls
 * `TurboModuleRegistry.getEnforcing('CookieManager')` at import time, which
 * throws in a browser before React renders and leaves the page blank. The web
 * bundle has no native cookie jar, so there is nothing to read or seed here —
 * the browser sends its own cookies and reads them with `document.cookie`.
 *
 * Keep the export surface identical to `./csrfHmis.ts`.
 */
export {
  CSRF_COOKIE_NAME,
  CSRF_COOKIE_PATH,
  CSRF_HEADER_NAME,
} from './constants';

/** No native cookie store exists on web, so there is never a token to send. */
export const readCsrfToken = async (_baseUrl: string): Promise<string | null> =>
  null;

/** Nothing to refresh on web — there is no seeded token to replace. */
export const refreshCsrfToken = async (
  _baseUrl: string,
): Promise<string | null> => null;
