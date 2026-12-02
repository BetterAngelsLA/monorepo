import { MODERN_BROWSER_USER_AGENT } from '@monorepo/expo/shared/clients';
import { ErrorHmisDirect } from './errors';
import type { HmisDirectRequestDebugInfo } from './types';

/**
 * Native sign-in for Clarity 2.0 (Horizon).
 *
 * Clarity's login is a server-rendered form, so there is no token endpoint to
 * call — the flow is what a browser does:
 *
 *   1. GET  /login                      -> HTML carrying a CSRF param + token
 *   2. POST /login (form-encoded)       -> 302, Set-Cookie: the web session
 *   3. GET  /api1/current-user?fields=id -> 200 {id} only if the session works
 *
 * Step 3 is the success test. Clarity answers a *failed* login with `200` and
 * the login page again, so the POST's status tells us nothing about whether
 * the credentials were accepted.
 *
 * The session lands in the native cookie jar: React Native stores response
 * cookies for the requesting host by itself, so nothing here copies
 * `Set-Cookie` by hand. The password only ever travels from the device to
 * Clarity — it is never sent to the BetterAngels backend.
 *
 * Keep every call on the same host (the Clarity web host, where `/api1` is
 * served). Cookies do not cross hosts, and re-homing them is the only reason
 * `interceptorHmis` writes cookies manually at all.
 */

/** Clarity serves `/outdated-browser-warning` to non-browser user agents. */
const HTML_ACCEPT =
  'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8';
const JSON_ACCEPT = 'application/json, text/plain, */*';

/** The login page exposes its CSRF param name and value as meta tags. */
const CSRF_PARAM_PATTERN = /<meta name="csrf-param" content="([^"]+)"/;
const CSRF_TOKEN_PATTERN = /<meta name="csrf-token" content="([^"]+)"/;

const LOGIN_PATH = '/login';

/** A re-rendered login page means Clarity rejected the credentials. */
const LOGIN_FORM_PATTERN = /name="LoginForm\[password\]"/i;
const CURRENT_USER_PATH = '/api1/current-user';

export interface LoginHmisDirectParams {
  /** Clarity web host — resolve with `resolveHmisDirectBaseUrl()`. */
  baseUrl: string;
  email: string;
  password: string;
  signal?: AbortSignal;
}

export interface LoginHmisDirectResult {
  /** Clarity's stable user id — the key to link against a BetterAngels user. */
  hmisUserId: number;
}

const debugInfoFor = (
  url: string,
  extra: Partial<HmisDirectRequestDebugInfo> = {},
): HmisDirectRequestDebugInfo => ({
  url,
  hasAuthToken: false,
  authDomain: null,
  response: null,
  ...extra,
});

/**
 * Builds the urlencoded form body by hand rather than with `URLSearchParams`:
 * React Native's polyfill does not implement `toString()`, and the field names
 * contain brackets that must stay percent-encoded.
 */
const buildLoginBody = (
  csrfParam: string,
  csrfToken: string,
  email: string,
  password: string,
): string =>
  [
    [csrfParam, csrfToken],
    ['LoginForm[username]', email],
    ['LoginForm[password]', password],
    ['LoginForm[external_idp_id]', ''],
    ['LoginForm[fingerPrint]', ''],
  ]
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

const parseUserId = (body: string): number | null => {
  try {
    const parsed = JSON.parse(body) as { id?: unknown };

    return typeof parsed.id === 'number' ? parsed.id : null;
  } catch {
    return null;
  }
};

/** Reads the CSRF param name and token off Clarity's login page. */
const readCsrfPair = async (
  baseUrl: string,
  signal?: AbortSignal,
): Promise<{ csrfParam: string; csrfToken: string; html: string }> => {
  const url = `${baseUrl}${LOGIN_PATH}`;
  const page = await fetch(url, {
    method: 'GET',
    headers: { Accept: HTML_ACCEPT, 'User-Agent': MODERN_BROWSER_USER_AGENT },
    signal,
  }).catch((error: unknown) => {
    throw new ErrorHmisDirect(
      `Could not reach the HMIS login page: ${String(error)}`,
      0,
      debugInfoFor(url, { requestError: String(error) }),
    );
  });

  const html = await page.text();

  if (!page.ok) {
    throw new ErrorHmisDirect(
      `HMIS login page unavailable (HTTP ${page.status})`,
      page.status,
      debugInfoFor(url, { status: page.status, response: html.slice(0, 500) }),
    );
  }

  const csrfParam = html.match(CSRF_PARAM_PATTERN)?.[1];
  const csrfToken = html.match(CSRF_TOKEN_PATTERN)?.[1];

  if (!csrfParam || !csrfToken) {
    throw new ErrorHmisDirect(
      'Could not read the CSRF token from the HMIS login page',
      500,
      debugInfoFor(url, {
        status: page.status,
        response: html.slice(0, 500),
      }),
    );
  }

  return { csrfParam, csrfToken, html };
};

/** Confirms the stored session against Clarity and returns its user id. */
const verifySession = async (
  baseUrl: string,
  signal?: AbortSignal,
): Promise<LoginHmisDirectResult> => {
  const url = `${baseUrl}${CURRENT_USER_PATH}?fields=id`;
  const response = await fetch(url, {
    headers: { Accept: JSON_ACCEPT, 'User-Agent': MODERN_BROWSER_USER_AGENT },
    signal,
  });
  const body = await response.text();

  // Clarity rejects either a bad password or a missing session with 401; the
  // CSRF guard answers 403. From the caller's perspective both mean the same
  // thing: no usable session was established.
  if (response.status === 401 || response.status === 403) {
    throw new ErrorHmisDirect(
      'Invalid HMIS email or password',
      401,
      debugInfoFor(url, { status: response.status, response: body }),
    );
  }

  if (!response.ok) {
    throw new ErrorHmisDirect(
      `HMIS session check failed (HTTP ${response.status})`,
      response.status,
      debugInfoFor(url, { status: response.status, response: body }),
    );
  }

  const hmisUserId = parseUserId(body);

  if (hmisUserId === null) {
    throw new ErrorHmisDirect(
      'HMIS session check returned no user id',
      500,
      debugInfoFor(url, { status: response.status, response: body }),
    );
  }

  return { hmisUserId };
};

/**
 * Signs in to HMIS directly from the device.
 *
 * Resolves with Clarity's user id once the session is proven live; throws
 * `ErrorHmisDirect` (status `401`) when the credentials are refused.
 */
export async function loginHmisDirect({
  baseUrl,
  email,
  password,
  signal,
}: LoginHmisDirectParams): Promise<LoginHmisDirectResult> {
  const loginUrl = `${baseUrl}${LOGIN_PATH}`;
  const { csrfParam, csrfToken } = await readCsrfPair(baseUrl, signal);

  const response = await fetch(loginUrl, {
    method: 'POST',
    headers: {
      Accept: HTML_ACCEPT,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': MODERN_BROWSER_USER_AGENT,
    },
    body: buildLoginBody(csrfParam, csrfToken, email, password),
    signal,
  }).catch((error: unknown) => {
    throw new ErrorHmisDirect(
      `Could not submit the HMIS login form: ${String(error)}`,
      0,
      debugInfoFor(loginUrl, { requestError: String(error) }),
    );
  });

  const body = await response.text();

  // Clarity answers a rejected login with 200 and the login page again. Without
  // this check `verifySession` would happily validate a Clarity session that
  // was already on the device, signing the user in as the *previous* account.
  if (!response.ok || LOGIN_FORM_PATTERN.test(body)) {
    throw new ErrorHmisDirect(
      'Invalid HMIS email or password',
      401,
      debugInfoFor(loginUrl, { status: response.status }),
    );
  }

  return verifySession(baseUrl, signal);
}
