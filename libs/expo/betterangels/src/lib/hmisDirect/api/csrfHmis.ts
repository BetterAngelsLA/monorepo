import CookieManager from '@preeternal/react-native-cookie-manager';

/**
 * Clarity 2.0 CSRF handling.
 *
 * Yii guards every mutating `/api1` request: `GET /api1/csrfHmis-cookie` sets a
 * `YII-XSRF-TOKEN` cookie, and the same value must come back in the
 * `X-YII-XSRF-TOKEN` header. Without it every POST answers
 * `403 {"message":"CSRF token mismatch."}`.
 *
 * The value is not decoded — unlike the Laravel `XSRF-TOKEN` flow.
 */
export const CSRF_COOKIE_PATH = '/api1/csrfHmis-cookie';
export const CSRF_COOKIE_NAME = 'YII-XSRF-TOKEN';
export const CSRF_HEADER_NAME = 'X-YII-XSRF-TOKEN';

/**
 * Seeds the CSRF cookie if needed and returns its value.
 *
 * `CookieManager.get` only reads the native store — the cookie has to be set
 * by a real request first, which is why this hits `csrfHmis-cookie` every time.
 */
export const readCsrfToken = async (baseUrl: string): Promise<string | null> => {
  try {
    await fetch(`${baseUrl}${CSRF_COOKIE_PATH}`, {
      headers: { Accept: 'application/json, text/plain, */*' },
      credentials: 'include',
    });

    const cookies = await CookieManager.get(baseUrl);

    return cookies[CSRF_COOKIE_NAME]?.value ?? null;
  } catch {
    return null;
  }
};
