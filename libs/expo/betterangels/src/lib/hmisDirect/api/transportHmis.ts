import {
  getAuthHeadersHmis,
  HEADER_NAMES,
  HEADER_VALUES,
  MODERN_BROWSER_USER_AGENT,
} from '@monorepo/expo/shared/clients';

import { CSRF_MISMATCH_PATTERN } from './constants';
import { CSRF_HEADER_NAME, readCsrfToken, refreshCsrfToken } from './csrfHmis';
import { ErrorHmisDirect } from './errors';
import type {
  HmisDirectRequestContext,
  HmisDirectRequestDebugInfo,
  HmisDirectRequestResult,
} from './types';
import { getHmisAuthDomainHost } from './utils/getHmisAuthDomainHost';
import { parseHmisBody } from './utils/parseHmisBody';

/**
 * HTTP transport for Clarity's `/api1`.
 *
 * Owns the things that are the same for every call — the auth headers, the
 * browser User-Agent Clarity insists on, the debug payload, the CSRF retry and
 * the error mapping — so the client above it is only endpoint shapes and field
 * lists.
 *
 * Every request captures a debug payload (full URL, status, auth context and
 * the raw response body) on success and failure alike — see
 * `HmisDirectRequestDebugInfo`.
 */
export type THmisUploadOptions = {
  signal?: AbortSignal;
  onProgress?: (progress: { bytesSent: number; totalBytes: number }) => void;
  onBodySent?: () => void;
};

export class HmisTransport {
  constructor(private readonly baseUrl: string) {}

  get<T>(
    path: string,
    params: Record<string, string | undefined>,
    options?: { signal?: AbortSignal },
  ): Promise<HmisDirectRequestResult<T>> {
    const definedEntries = Object.entries(params).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    );
    const query = new URLSearchParams(definedEntries).toString();

    return this.request<T>(`${path}?${query}`, options);
  }

  /**
   * Write carrying the Yii CSRF header, retrying once with a freshly seeded
   * token when Clarity reports a mismatch (stale cookie, or a token seeded
   * before the session existed).
   */
  async mutate<T>(
    path: string,
    body: unknown,
    method: 'POST' | 'PUT' | 'DELETE' = 'POST',
  ): Promise<HmisDirectRequestResult<T>> {
    return this.withCsrfRetry((token) =>
      this.request<T>(path, {
        method,
        headers: {
          [HEADER_NAMES.CONTENT_TYPE]: HEADER_VALUES.CONTENT_TYPE_JSON,
          ...(token ? { [CSRF_HEADER_NAME]: token } : {}),
        },
        body: JSON.stringify(body),
      }),
    );
  }

  /**
   * The same write contract as `mutate`, but over XHR so the caller can show
   * byte progress. `fetch` has no upload-progress event on React Native.
   */
  async upload<T>(
    path: string,
    body: unknown,
    options: THmisUploadOptions = {},
  ): Promise<HmisDirectRequestResult<T>> {
    return this.withCsrfRetry((token) =>
      this.requestWithXhr<T>(path, body, token, options),
    );
  }

  /**
   * Run a write with the Yii CSRF header, retrying once with a freshly seeded
   * token when Clarity reports a mismatch. Both fetch and XHR writes share the
   * same retry contract.
   */
  private async withCsrfRetry<T>(
    send: (token: string | null) => Promise<T>,
  ): Promise<T> {
    const token = await readCsrfToken(this.baseUrl);

    try {
      return await send(token);
    } catch (error) {
      const isCsrfMismatch =
        error instanceof ErrorHmisDirect &&
        error.status === 403 &&
        CSRF_MISMATCH_PATTERN.test(error.debugInfo.response ?? '');

      if (!isCsrfMismatch) throw error;

      // Retrying with the same token would just replay the write.
      const refreshed = await refreshCsrfToken(this.baseUrl);
      if (!refreshed || refreshed === token) throw error;

      try {
        return await send(refreshed);
      } catch (retryError) {
        if (retryError instanceof ErrorHmisDirect) {
          retryError.csrfRetried = true;
        }

        throw retryError;
      }
    }
  }

  private async getAuthContext(url: string): Promise<{
    authHeaders: Record<string, string>;
    requestContext: HmisDirectRequestContext;
  }> {
    const authHeaders = await getAuthHeadersHmis();

    return {
      authHeaders,
      requestContext: {
        url,
        hasAuthToken: !!authHeaders['Authorization'],
        authDomain: await getHmisAuthDomainHost(),
      },
    };
  }

  private async requestWithXhr<T>(
    path: string,
    body: unknown,
    csrfToken: string | null,
    options: THmisUploadOptions,
  ): Promise<HmisDirectRequestResult<T>> {
    const url = `${this.baseUrl}${path}`;
    const { authHeaders, requestContext } = await this.getAuthContext(url);

    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;

      const fail = (error: unknown) => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener('abort', onAbort);
        reject(error);
      };

      const finish = (result: HmisDirectRequestResult<T>) => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener('abort', onAbort);
        resolve(result);
      };

      const onAbort = () => xhr.abort();

      xhr.open('POST', url);
      xhr.withCredentials = true;

      Object.entries({
        ...authHeaders,
        [HEADER_NAMES.USER_AGENT]: MODERN_BROWSER_USER_AGENT,
      }).forEach(([key, value]) => xhr.setRequestHeader(key, value));
      const isMultipart =
        typeof FormData !== 'undefined' && body instanceof FormData;

      if (!isMultipart) {
        xhr.setRequestHeader(
          HEADER_NAMES.CONTENT_TYPE,
          HEADER_VALUES.CONTENT_TYPE_JSON,
        );
      }
      if (csrfToken) xhr.setRequestHeader(CSRF_HEADER_NAME, csrfToken);

      let bodySent = false;

      xhr.upload.onprogress = (event) => {
        if (settled || !event.lengthComputable) return;

        options.onProgress?.({
          bytesSent: event.loaded,
          totalBytes: event.total,
        });

        if (!bodySent && event.total > 0 && event.loaded >= event.total) {
          bodySent = true;
          options.onBodySent?.();
        }
      };

      xhr.onload = () => {
        const responseText = xhr.responseText;
        const debugInfo: HmisDirectRequestDebugInfo = {
          ...requestContext,
          status: xhr.status,
          response: responseText,
        };

        if (xhr.status < 200 || xhr.status >= 300) {
          fail(
            this.buildApiError(
              { status: xhr.status, statusText: xhr.statusText },
              responseText,
              debugInfo,
            ),
          );
          return;
        }

        try {
          finish({
            data: parseHmisBody(responseText) as T,
            debugInfo,
          });
        } catch (error) {
          fail(error);
        }
      };

      xhr.onerror = () => {
        fail(
          new ErrorHmisDirect('Network request failed', 0, {
            ...requestContext,
            response: null,
            requestError: 'Network request failed',
          }),
        );
      };

      xhr.onabort = () => {
        fail(
          new ErrorHmisDirect('Upload cancelled', 0, {
            ...requestContext,
            response: null,
            requestError: 'Upload cancelled',
          }),
        );
      };

      if (options.signal) {
        if (options.signal.aborted) {
          // Some native XHR implementations do not call onabort for a request
          // that was never sent, which would leave this promise pending.
          fail(
            new ErrorHmisDirect('Upload cancelled', 0, {
              ...requestContext,
              response: null,
              requestError: 'Upload cancelled',
            }),
          );
          return;
        }

        options.signal.addEventListener('abort', onAbort);
      }

      xhr.send(
        typeof FormData !== 'undefined' && body instanceof FormData
          ? body
          : JSON.stringify(body),
      );
    });
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<HmisDirectRequestResult<T>> {
    const url = `${this.baseUrl}${path}`;
    const headers = new Headers(init.headers);
    const { authHeaders, requestContext } = await this.getAuthContext(url);

    Object.entries(authHeaders).forEach(([key, value]) => {
      headers.set(key, value);
    });
    headers.set(HEADER_NAMES.USER_AGENT, MODERN_BROWSER_USER_AGENT);

    const { response, responseText } = await this.fetchWithBody(
      url,
      init,
      headers,
      requestContext,
    );

    const debugInfo: HmisDirectRequestDebugInfo = {
      ...requestContext,
      status: response.status,
      response: responseText,
    };

    if (!response.ok) {
      throw this.buildApiError(response, responseText, debugInfo);
    }

    const data = parseHmisBody(responseText) as T;

    return { data, debugInfo };
  }

  /**
   * Fetches `url` and always reads the raw body — success or error — so it can
   * be included in the debug payload. Throws `ErrorHmisDirect` (with the url,
   * but no response) when the request never receives an HTTP response.
   */
  private async fetchWithBody(
    url: string,
    init: RequestInit,
    headers: Headers,
    requestContext: HmisDirectRequestContext,
  ) {
    try {
      const response = await fetch(url, {
        ...init,
        headers,
        credentials: 'include',
      });

      return { response, responseText: await response.text() };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      throw new ErrorHmisDirect(message, 0, {
        ...requestContext,
        response: null,
        requestError: message,
      });
    }
  }

  private buildApiError(
    response: Pick<Response, 'status' | 'statusText'>,
    responseText: string | null,
    debugInfo: HmisDirectRequestDebugInfo,
  ): ErrorHmisDirect {
    const data = responseText ? parseHmisBody(responseText) : null;

    switch (response.status) {
      case 401:
        return new ErrorHmisDirect(
          'Unauthorized - please log in again.',
          401,
          debugInfo,
          data,
        );
      case 403:
        // Clarity's CSRF guard rejects unauthenticated web-style POSTs with
        // this message — in practice it means the HMIS session is missing,
        // expired, or doesn't match the target host.
        if (CSRF_MISMATCH_PATTERN.test(responseText ?? '')) {
          return new ErrorHmisDirect(
            'HMIS session expired or invalid - please log in again',
            403,
            debugInfo,
            data,
          );
        }

        return new ErrorHmisDirect(
          'Forbidden - insufficient permissions',
          403,
          debugInfo,
          data,
        );
      case 404:
        return new ErrorHmisDirect('Resource not found', 404, debugInfo, data);
      default:
        return new ErrorHmisDirect(
          `HTTP ${response.status}: ${response.statusText}`,
          response.status,
          debugInfo,
          data,
        );
    }
  }
}
