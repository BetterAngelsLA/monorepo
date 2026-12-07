/**
 * The User-Agent native requests present to Clarity.
 *
 * React Native has no browser UA, and Clarity serves natively-shaped agents an
 * `/outdated-browser-warning` page instead of the app. That failure is quiet:
 * the credential POST still answers `302`, but the session it establishes is
 * not authenticated and the next `/api1` call answers `401` — so a bad value
 * surfaces as a sign-out, nowhere near the change that caused it.
 *
 * The version is not a support window. Clarity reads the agent as a browser or
 * it does not; verified against the sandbox, Chrome 90 (2021) is accepted while
 * `Mozilla/5.0`, an iOS `CFNetwork` agent and no agent at all are all rejected.
 * There is therefore nothing to keep current here — the value stays as it is,
 * and `constants.spec.ts` guards the shape, which is the only requirement.
 *
 * Not used on web: `fetchClient.web.ts` sends no override, so the browser
 * reports itself, always accurately.
 */
export const MODERN_BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// HTTP Header Names
export const HEADER_NAMES = {
  CONTENT_TYPE: 'Content-Type',
  COOKIE: 'Cookie',
  REFERER: 'Referer',
  USER_AGENT: 'User-Agent',
  ACCEPT: 'Accept',
  X_REQUESTED_WITH: 'X-Requested-With',
} as const;

// HTTP Header Values
export const HEADER_VALUES = {
  CONTENT_TYPE_JSON: 'application/json',
  ACCEPT_HTML: 'text/html',
  ACCEPT_JSON_ALL: 'application/json, text/plain, */*',
  X_REQUESTED_WITH_AJAX: 'XMLHttpRequest',
} as const;

export const API_ERROR_CODES = {
  UNKNOWN: 'UNKNOWN',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  NOT_FOUND: 'NOT_FOUND',
} as const;

export type ApiErrorCode =
  (typeof API_ERROR_CODES)[keyof typeof API_ERROR_CODES];
