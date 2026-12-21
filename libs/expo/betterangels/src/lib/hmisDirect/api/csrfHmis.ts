import CookieManager from '@preeternal/react-native-cookie-manager';
import {
  CSRF_COOKIE_NAME,
  CSRF_COOKIE_PATH,
  CSRF_HEADER_NAME,
} from './constants';

/**
 * Clarity 2.0 CSRF handling — **native build**.
 *
 * Yii guards every mutating `/api1` request: `GET /api1/csrf-cookie` sets a
 * `YII-XSRF-TOKEN` cookie, and the same value must come back in the
 * `X-YII-XSRF-TOKEN` header. Without it every POST answers
 * `403 {"message":"CSRF token mismatch."}`.
 *
 * The value is not decoded — unlike the Laravel `XSRF-TOKEN` flow.
 *
 * Reading the cookie needs `@preeternal/react-native-cookie-manager`, whose
 * import-time `TurboModuleRegistry.getEnforcing('CookieManager')` throws in a
 * browser, so this file has an inert `.web.ts` counterpart: HMIS support on web
 * is deferred. Keep the export surface identical.
 */
export { CSRF_COOKIE_NAME, CSRF_COOKIE_PATH, CSRF_HEADER_NAME };

/**
 * The token already on the device, or `null` when there is none.
 *
 * `CookieManager.get` only reads the native store, so a cookie has to exist
 * before it can be read — this never fetches.
 */
const readStoredToken = async (baseUrl: string): Promise<string | null> => {
  const cookies = await CookieManager.get(baseUrl);

  return cookies[CSRF_COOKIE_NAME]?.value ?? null;
};

/** Fetches `csrf-cookie` and returns whatever it stored. */
const seedCsrfToken = async (baseUrl: string): Promise<string | null> => {
  await fetch(`${baseUrl}${CSRF_COOKIE_PATH}`, {
    headers: { Accept: 'application/json, text/plain, */*' },
    credentials: 'include',
  });

  return readStoredToken(baseUrl);
};

/**
 * The token to send with a write, seeding it only when the device has none.
 *
 * Reading first means a live token costs no round trip; only a missing one
 * pays for `csrf-cookie`, which is what every write used to do.
 */
export const readCsrfToken = async (
  baseUrl: string,
): Promise<string | null> => {
  try {
    return (await readStoredToken(baseUrl)) ?? (await seedCsrfToken(baseUrl));
  } catch {
    return null;
  }
};

/**
 * Forces a fresh seed. The retry after a CSRF mismatch uses this: re-sending
 * the token Clarity just rejected would only replay the write.
 */
export const refreshCsrfToken = async (
  baseUrl: string,
): Promise<string | null> => {
  try {
    return await seedCsrfToken(baseUrl);
  } catch {
    return null;
  }
};
