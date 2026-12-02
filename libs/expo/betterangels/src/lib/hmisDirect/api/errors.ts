import { ErrorHmis } from '@monorepo/expo/shared/clients';
import type { HmisDirectRequestDebugInfo } from './types';

/**
 * Error thrown by `ApiClientHmisDirect` — same shape as the shared `ErrorHmis`,
 * plus the raw debug payload (full URL + response body) so the debug UI can
 * offer it for copy/paste.
 */
export class ErrorHmisDirect extends ErrorHmis {
  readonly debugInfo: HmisDirectRequestDebugInfo;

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
 * fast-fail, and Clarity's CSRF-guard rejections (403).
 */
export const isAuthErrorHmisDirect = (error: unknown): boolean =>
  error instanceof ErrorHmisDirect &&
  (error.status === 401 ||
    error.status === 403 ||
    error.debugInfo.hasAuthToken === false);
