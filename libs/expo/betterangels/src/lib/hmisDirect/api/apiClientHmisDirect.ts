import {
  getAuthHeadersHmis,
  HEADER_NAMES,
  HEADER_VALUES,
  MODERN_BROWSER_USER_AGENT,
} from '@monorepo/expo/shared/clients';
import {
  CLIENT_DETAIL_FIELDS_DEFAULT,
  CLIENT_HISTORY_DEFAULT_QUERY,
  CLIENT_PROGRAMS_DEFAULT_QUERY,
  CLIENT_PROGRAMS_FIELDS_DEFAULT,
  CLIENT_SEARCH_FIELDS_DEFAULT,
  CSRF_MISMATCH_PATTERN,
  DEFAULT_SEARCH_PAYLOAD,
  HMIS_DIRECT_CLIENTS_LONG_PATH,
  HMIS_DIRECT_CLIENTS_PATH,
  HMIS_DIRECT_CURRENT_USER_PATH,
} from './constants';
import { ErrorHmisDirect } from './errors';
import { CSRF_HEADER_NAME, readCsrfToken } from './csrfHmisDirect';
import type {
  GetClientHistoryPayloadHmisDirect,
  GetClientHistoryResponseHmisDirect,
  GetClientPayloadHmisDirect,
  GetClientProgramsPayloadHmisDirect,
  GetClientProgramsResponseHmisDirect,
  HmisDirectClientDetail,
  HmisDirectRequestContext,
  HmisDirectRequestDebugInfo,
  HmisDirectRequestResult,
  SearchClientsPayloadHmisDirect,
  SearchClientsResponseHmisDirect,
} from './types';
import {
  logHmisDirectError,
  logHmisDirectRequest,
  logHmisDirectResponse,
} from './utils';
import { getHmisAuthDomainHost } from './utils/getHmisAuthDomainHost';
import { parseHmisDirectBody } from './utils/parseHmisDirectBody';

/**
 * Direct HMIS ("prod") REST client — experimental, gated by
 * `FeatureFlags.HMIS_DIRECT_DEMO`. Named `Api…` so the transport class isn't
 * confused with an HMIS client (person) record.
 *
 * Feature-private: not exported from the `lib/hmisDirect` barrel, so it can't
 * leak into other screens and goes away with the feature.
 *
 * Auth reuses the shared HMIS plumbing: `getAuthHeadersHmis` reads the
 * `auth_token` cookie from the native jar captured at HMIS login, so whichever
 * environment the user logged into (sandbox / LA prod) is the one we talk to.
 *
 * Every request captures a debug payload (full URL, status, auth context and
 * the raw response body) on success and failure alike — see
 * `HmisDirectRequestDebugInfo`.
 *
 * TODO: replace once Clarity ships their new REST API.
 */

class ApiClientHmisDirect {
  constructor(private readonly baseUrl: string) {}

  /**
   * Search clients via Clarity's "long" endpoint.
   *
   * POST /api1/clients/long
   *
   * `payload.fields` overrides `CLIENT_SEARCH_FIELDS_DEFAULT`; the client
   * joins it into Clarity's comma-separated `fields` value.
   */
  searchClients(
    payload: SearchClientsPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<SearchClientsResponseHmisDirect>> {
    const { fields = CLIENT_SEARCH_FIELDS_DEFAULT, ...rest } = payload;

    return this.post<SearchClientsResponseHmisDirect>(
      HMIS_DIRECT_CLIENTS_LONG_PATH,
      {
        ...DEFAULT_SEARCH_PAYLOAD,
        ...rest,
        fields: fields.join(','),
        as_array: '1',
      },
    );
  }

  /**
   * Fetch a single client via Clarity's client endpoint.
   *
   * GET /api1/clients/{id}?fields=...
   *
   * Defaults to the fields the Profile tab renders (see
   * `CLIENT_DETAIL_FIELDS_DEFAULT`) — pass `payload.fields` to override;
   * the client joins it into Clarity's comma-separated `fields` value.
   * Sub-fields are requested through `screenValues.*` and read back from the
   * nested `screenValues` object.
   */
  async getClient(
    id: string,
    payload?: GetClientPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<HmisDirectClientDetail>> {
    const fields = payload?.fields ?? CLIENT_DETAIL_FIELDS_DEFAULT;

    const { data, debugInfo } = await this.get<
      HmisDirectClientDetail | HmisDirectClientDetail[]
    >(`${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(id)}`, {
      // Deliberately no `as_array` param
      fields: fields.join(','),
    });

    // Unwrap defensively in case the response comes back as a one-item list.
    const client = Array.isArray(data) ? data[0] : data;

    if (!client) {
      throw new ErrorHmisDirect('Resource not found', 404, debugInfo);
    }

    return { data: client, debugInfo };
  }

  /**
   * Lightweight authenticated session check — `GET /api1/current-user?fields=id`.
   *
   * Used by `useHmisDirectSessionWatch` when the app returns to the foreground:
   * it resolves while the stored HMIS token still works, and throws
   * `ErrorHmisDirect` (our no-token fast-fail, or a 401/403 from Clarity) when
   * the session is gone, so callers can force a clean sign-out. The response
   * is intentionally discarded — this endpoint is simply the cheapest
   * authenticated call; a dedicated session endpoint would only change this
   * method.
   *
   * Accepts an optional `AbortSignal` so callers can bound how long the check
   * may take — a request that never settles must not wedge its caller.
   */
  async checkSession(options?: { signal?: AbortSignal }): Promise<void> {
    await this.get<unknown>(
      HMIS_DIRECT_CURRENT_USER_PATH,
      { fields: 'id' },
      options,
    );
  }

  /**
   * Fetch a client's history entries via Clarity's history endpoint.
   *
   * GET /api1/clients/{id}/history
   *
   * Defaults to the first page the Clarity web app requests (see
   * `CLIENT_HISTORY_DEFAULT_QUERY`) — pass `payload` to move through pages;
   * pagination isn't wired to the UI yet.
   *
   * Entries explicitly set to `undefined` are treated as absent, so the
   * default for that key still applies instead of being clobbered.
   */
  getClientHistory(
    id: string,
    payload?: GetClientHistoryPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<GetClientHistoryResponseHmisDirect>> {
    const overrides = Object.fromEntries(
      Object.entries(payload ?? {}).filter(([, value]) => value !== undefined),
    );

    return this.get<GetClientHistoryResponseHmisDirect>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(id)}/history`,
      { ...CLIENT_HISTORY_DEFAULT_QUERY, ...overrides },
    );
  }

  /**
   * Fetch a client's program enrollments via Clarity's client-programs
   * endpoint.
   *
   * GET /api1/clients/{id}/client-programs
   *
   * Defaults to the query the Clarity web app makes for a client's programs
   * (see `CLIENT_PROGRAMS_DEFAULT_QUERY` + `CLIENT_PROGRAMS_FIELDS_DEFAULT`)
   * — pass `payload` to move through pages; pagination isn't wired to the UI
   * yet.
   *
   * Query entries explicitly set to `undefined` are treated as absent, so the
   * default for that key still applies instead of being clobbered.
   */
  getClientPrograms(
    id: string,
    payload?: GetClientProgramsPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<GetClientProgramsResponseHmisDirect>> {
    const { fields = CLIENT_PROGRAMS_FIELDS_DEFAULT, ...queryOverrides } =
      payload ?? {};

    const definedOverrides = Object.fromEntries(
      Object.entries(queryOverrides).filter(([, value]) => value !== undefined),
    );

    return this.get<GetClientProgramsResponseHmisDirect>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(id)}/client-programs`,
      {
        ...CLIENT_PROGRAMS_DEFAULT_QUERY,
        ...definedOverrides,
        fields: fields.join(','),
      },
    );
  }

  /**
   * Create a client.
   *
   * POST /api1/clients
   *
   * The payload mirrors Clarity's own shape: `{ client: {...}, screenValues: {...} }`.
   */
  createClient(
    payload: Record<string, unknown>,
  ): Promise<HmisDirectRequestResult<HmisDirectClientDetail>> {
    return this.mutate<HmisDirectClientDetail>(
      HMIS_DIRECT_CLIENTS_PATH,
      payload,
    );
  }

  /**
   * Enrol a client in a program.
   *
   * POST /api1/clients/{id}/client-programs/enroll
   */
  createClientProgram(
    clientId: string,
    payload: Record<string, unknown>,
  ): Promise<HmisDirectRequestResult<unknown>> {
    return this.mutate(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-programs/enroll`,
      payload,
    );
  }

  /**
   * Create a client note.
   *
   * POST /api1/clients/{id}/client-notes
   * POST /api1/clients/{id}/client-programs/{programId}/client-notes
   *
   * Clarity exposes the program-scoped variant only for enrolled programs; a
   * note carrying a `refClientProgram` must use it, or the response omits the
   * program the UI then has to render.
   */
  createNote(
    clientId: string,
    payload: Record<string, unknown>,
    clientProgramId?: string,
  ): Promise<HmisDirectRequestResult<unknown>> {
    const clientPath = `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
      clientId,
    )}`;

    const path = clientProgramId
      ? `${clientPath}/client-programs/${encodeURIComponent(
          clientProgramId,
        )}/client-notes`
      : `${clientPath}/client-notes`;

    return this.mutate(path, payload);
  }

  /**
   * POST carrying the Yii CSRF header, retrying once with a freshly seeded
   * token when Clarity reports a mismatch (stale cookie, or a token seeded
   * before the session existed).
   */
  private async mutate<T>(
    path: string,
    body: unknown,
  ): Promise<HmisDirectRequestResult<T>> {
    const send = (token: string | null) =>
      this.request<T>(path, {
        method: 'POST',
        headers: {
          [HEADER_NAMES.CONTENT_TYPE]: HEADER_VALUES.CONTENT_TYPE_JSON,
          ...(token ? { [CSRF_HEADER_NAME]: token } : {}),
        },
        body: JSON.stringify(body),
      });

    const token = await readCsrfToken(this.baseUrl);

    try {
      return await send(token);
    } catch (error) {
      const isCsrfMismatch =
        error instanceof ErrorHmisDirect &&
        error.status === 403 &&
        CSRF_MISMATCH_PATTERN.test(error.debugInfo.response ?? '');

      if (!isCsrfMismatch) {
        throw error;
      }

      // Retrying with the same token would just POST the body twice.
      const refreshed = await readCsrfToken(this.baseUrl);
      if (!refreshed || refreshed === token) {
        throw error;
      }

      return send(refreshed);
    }
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
  ): Promise<HmisDirectRequestResult<T>> {
    const url = `${this.baseUrl}${path}`;
    const headers = new Headers(init.headers);

    const authHeaders = await getAuthHeadersHmis();

    Object.entries(authHeaders).forEach(([key, value]) => {
      headers.set(key, value);
    });
    headers.set(HEADER_NAMES.USER_AGENT, MODERN_BROWSER_USER_AGENT);

    const requestContext: HmisDirectRequestContext = {
      url,
      hasAuthToken: !!authHeaders['Authorization'],
      authDomain: await getHmisAuthDomainHost(),
    };

    logHmisDirectRequest(init.method ?? 'GET', url);

    const startedAt = Date.now();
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
      logHmisDirectError(url, response.status);

      throw this.buildApiError(response, responseText, debugInfo);
    }

    const data = parseHmisDirectBody(responseText) as T;

    logHmisDirectResponse(url, response.status, Date.now() - startedAt);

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

      logHmisDirectError(url, 0);

      throw new ErrorHmisDirect(message, 0, {
        ...requestContext,
        response: null,
        requestError: message,
      });
    }
  }

  /**
   * Builds the query string from `params`, dropping `undefined` values —
   * `URLSearchParams` would otherwise serialize them as the literal string
   * `"undefined"` (`page=undefined`).
   */
  private get<T>(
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

  private post<T>(
    path: string,
    body: unknown,
  ): Promise<HmisDirectRequestResult<T>> {
    // Every Clarity POST is CSRF-guarded — route it through `mutate` so reads
    // like the client search carry the header too.
    return this.mutate<T>(path, body);
  }

  private buildApiError(
    response: Response,
    responseText: string | null,
    debugInfo: HmisDirectRequestDebugInfo,
  ): ErrorHmisDirect {
    const data = responseText ? parseHmisDirectBody(responseText) : null;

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

// Factory function to create ApiClientHmisDirect
export const createApiClientHmisDirect = (baseUrl: string) =>
  new ApiClientHmisDirect(baseUrl);

export { ApiClientHmisDirect };
