import { isApiDebug } from '@monorepo/expo/shared/clients';

/**
 * Dev-console logging for `ApiClientHmisDirect`.
 *
 * Request and response *bodies* are never logged: they carry client names,
 * dates of birth and free-text notes. A log line says what was called and how
 * it went, nothing about who it was about.
 */

/**
 * Percent-decoded URL for logs — keeps the encoded `fields` list readable
 * (e.g. `?fields=*,id,screenValues.*`); falls back to the raw URL if
 * decoding fails.
 */
const formatLogUrl = (url: string): string => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

export const logHmisDirectRequest = (method: string, url: string): void => {
  if (!isApiDebug) {
    return;
  }

  console.log(`[HMIS prod req] ${method} ${formatLogUrl(url)}`);
};

export const logHmisDirectResponse = (
  url: string,
  status: number,
  durationMs: number,
): void => {
  if (!isApiDebug) {
    return;
  }

  console.log(
    `[HMIS prod resp] ${status} ${formatLogUrl(url)} (${durationMs}ms)`
  );
};

export const logHmisDirectError = (url: string, status: number): void => {
  if (!isApiDebug) return;

  console.error(`[HMIS prod error] ${status} ${formatLogUrl(url)}`);
};
