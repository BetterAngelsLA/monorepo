import { ErrorHmis } from '@monorepo/expo/shared/clients';
import { CSRF_MISMATCH_PATTERN } from './constants';
import type { HmisDirectRequestDebugInfo } from './types';

/**
 * Error thrown by `ApiClient` — same shape as the shared `ErrorHmis`,
 * plus the raw debug payload (full URL + response body) so the debug UI can
 * offer it for copy/paste.
 */
export class ErrorHmisDirect extends ErrorHmis {
  readonly debugInfo: HmisDirectRequestDebugInfo;

  /**
   * Set when Clarity answered a write with a CSRF mismatch and the retry with
   * a freshly seeded token failed too.
   *
   * Control flow, not diagnostics — which is why it lives here and not in
   * `debugInfo`: such a 403 is not proof the session is dead, so it must not
   * sign the user out.
   */
  csrfRetried = false;

  constructor(
    message: string,
    status: number,
    debugInfo: HmisDirectRequestDebugInfo,
    data?: unknown,
  ) {
    super(message, status, data);
    this.name = 'ErrorHmisDirect';
    this.debugInfo = debugInfo;
  }
}

/**
 * Whether the error means the HMIS session is missing or invalid — i.e. the
 * remedy is logging in to HMIS again. Covers server 401s, our no-token
 * and Clarity's CSRF-guard rejections (403).
 */
export const isAuthErrorHmisDirect = (error: unknown): boolean => {
  if (!(error instanceof ErrorHmisDirect)) return false;

  // 401 always means the session is gone. 403 is only a session failure when
  // it is Clarity's CSRF guard — an ordinary permission error, or a CSRF
  // mismatch that survived one retry, must not sign the user out.
  if (error.status === 401) return true;

  if (error.status !== 403) return false;

  // A mismatch that already survived a retry with a freshly seeded token says
  // nothing about the session — treat it as an ordinary failure so a transient
  // CSRF problem cannot sign the user out.
  if (error.csrfRetried) return false;

  return CSRF_MISMATCH_PATTERN.test(error.debugInfo.response ?? '');
};
