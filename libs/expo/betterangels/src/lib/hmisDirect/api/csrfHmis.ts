import CookieManager from '@preeternal/react-native-cookie-manager';

/**
 * Clarity 2.0 CSRF handling.
 *
 * Yii guards every mutating `/api1` request: `GET /api1/csrf-cookie` sets a
 * `YII-XSRF-TOKEN` cookie, and the same value must come back in the
 * `X-YII-XSRF-TOKEN` header. Without it every POST answers
 * `403 {"message":"CSRF token mismatch."}`.
 *
 * The value is not decoded — unlike the Laravel `XSRF-TOKEN` flow.
 */
export const CSRF_COOKIE_PATH = '/api1/csrf-cookie';
export const CSRF_COOKIE_NAME = 'YII-XSRF-TOKEN';
export const CSRF_HEADER_NAME = 'X-YII-XSRF-TOKEN';

/**
 * Seeds the CSRF cookie if needed and returns its value.
 *
 * `CookieManager.get` only reads the native store, so the cookie has to exist
 * before it can be read. Reading first means a live token costs nothing; only a
 * missing one pays for `csrf-cookie`, which is what every write used to do.
 */
const readStoredToken = async (baseUrl: string): Promise<string | null> => {
  const cookies = await CookieManager.get(baseUrl);

  return cookies[CSRF_COOKIE_NAME]?.value ?? null;
};

export const readCsrfToken = async (
  baseUrl: string,
  options: { refresh?: boolean } = {}
): Promise<string | null> => {
  try {
    if (!options.refresh) {
      const stored = await readStoredToken(baseUrl);

      if (stored) {
        return stored;
      }
    }

    await fetch(`${baseUrl}${CSRF_COOKIE_PATH}`, {
      headers: { Accept: 'application/json, text/plain, */*' },
      credentials: 'include',
    });

    return await readStoredToken(baseUrl);
  } catch {
    return null;
  }
};
