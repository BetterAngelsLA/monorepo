import { isApiDebug } from '@monorepo/expo/shared/clients';

import { formatLogUrl } from './formatLogUrl';

/**
 * Dev-console logging for `ApiClient`.
 *
 * Request and response *bodies* are never logged: they carry client names,
 * dates of birth and free-text notes. A log line says what was called and how
 * it went, nothing about who it was about.
 */

export { formatLogUrl };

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
