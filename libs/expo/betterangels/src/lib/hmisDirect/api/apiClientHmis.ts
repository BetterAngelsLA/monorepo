import {
  CLIENT_DETAIL_FIELDS_DEFAULT,
  CLIENT_HISTORY_DEFAULT_QUERY,
  CLIENT_NOTES_DEFAULT_QUERY,
  CLIENT_PROGRAMS_DEFAULT_QUERY,
  CLIENT_PROGRAMS_FIELDS_DEFAULT,
  CLIENT_SEARCH_FIELDS_DEFAULT,
  DEFAULT_SEARCH_PAYLOAD,
  HMIS_DIRECT_CLIENTS_LONG_PATH,
  HMIS_DIRECT_CLIENTS_PATH,
  HMIS_DIRECT_CURRENT_USER_PATH,
  HMIS_DIRECT_FILE_CATEGORIES_PATH,
  HMIS_DIRECT_FILE_NAMES_PATH,
} from './constants';
import type {
  ClientFile,
  ClientFileUploadRequest,
  ClientFileUploadResponse,
  FileCategory,
  FileName,
} from '@monorepo/expo/shared/clients';
import { ErrorHmisDirect } from './errors';
import { HmisTransport } from './transportHmis';
import type { THmisUploadOptions } from './transportHmis';
import type {
  GetClientHistoryPayloadHmisDirect,
  GetClientHistoryResponseHmisDirect,
  GetClientPayloadHmisDirect,
  GetClientNotesPayloadHmisDirect,
  GetClientProgramsPayloadHmisDirect,
  GetClientNotesResponseHmisDirect,
  HmisDirectClientNoteItem,
  GetClientProgramsResponseHmisDirect,
  GetAvailableProgramsResponseHmisDirect,
  HmisDirectEmptyEnrolment,
  HmisDirectScreen,
  HmisDirectClientDetail,
  HmisDirectRequestResult,
  HmisDirectFileListParams,
  HmisDirectListResponse,
  SearchClientsPayloadHmisDirect,
  SearchClientsResponseHmisDirect,
  TClientProgramEnrolmentHmisDirect,
  TCreateClientPayloadHmisDirect,
  TUpdateClientPayloadHmisDirect,
} from './types';

/**
 * Direct HMIS ("prod") REST client — experimental, for HMIS sessions. Named
 * `Api…` so the transport class isn't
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

/** File metadata lists are alphabetical and paged the same way. */
const FILE_LIST_DEFAULTS: HmisDirectFileListParams = {
  page: '1',
  per_page: '50',
  sort: 'name',
};

/** Exit-form fields plus the client program values the screen needs. */
const EXIT_FIELDS = [
  'disablingCondition',
  'id',
  'program_date',
  'name',
  'added_date',
  'agency.name',
  'dateCreated',
  'dataCollectionStage',
  'screen_type',
  'screenValues.*',
] as const;

/** Programs a client can be enrolled in; `expand=template` carries the screen. */
const AVAILABLE_PROGRAMS_FIELDS = [
  'id',
  'name',
  'alias',
  'description',
  'template.enroll_screen',
  'template.livingScreen.id',
] as const;

/** The screen metadata the enrollment form renderer needs. */
const SCREEN_FIELDS = [
  'id',
  'name',
  'type',
  'status',
  'screenFields.id',
  'screenFields.type',
  'screenFields.display_name',
  'screenFields.default_value',
  'screenFields.readonly',
  'screenFields.maxlength',
  'screenFields.protected',
  'screenFields.check',
  'screenFields.hidden',
  'screenFields.sort',
  'screenFields.field.name',
  'screenFields.field.ref_field_type',
  'screenFields.field.ref_picklist_type',
  'screenFields.field.tooltip',
  'screenFields.constraintConditions',
  'screenFields.options.*',
] as const;

class ApiClient {
  private readonly transport: HmisTransport;

  constructor(baseUrl: string) {
    this.transport = new HmisTransport(baseUrl);
  }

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
    const {
      fields = CLIENT_SEARCH_FIELDS_DEFAULT,
      recentlySearched = false,
      search,
      ...rest
    } = payload;
    const basePayload = recentlySearched
      ? {
          page: 1,
          per_page: DEFAULT_SEARCH_PAYLOAD.per_page,
          recently_searched: 1,
          total_count_limit: 1000,
        }
      : DEFAULT_SEARCH_PAYLOAD;

    return this.transport.mutate<SearchClientsResponseHmisDirect>(
      recentlySearched
        ? `${HMIS_DIRECT_CLIENTS_LONG_PATH}?with_links=0`
        : HMIS_DIRECT_CLIENTS_LONG_PATH,
      {
        ...basePayload,
        ...rest,
        ...(recentlySearched ? {} : { search }),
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

    const { data, debugInfo } = await this.transport.get<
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
   * Used by `useHmisSessionWatch` when the app returns to the foreground: it
   * resolves while the Clarity cookie session still works, and throws
   * `ErrorHmisDirect` when Clarity answers 401 or its CSRF guard, which
   * `isAuthErrorHmisDirect` classifies as a dead session. The response is
   * intentionally discarded — this is simply the cheapest authenticated call;
   * a dedicated session endpoint would only change this method.
   *
   * Accepts an optional `AbortSignal` so callers can bound how long the check
   * may take — a request that never settles must not wedge its caller.
   */
  async checkSession(options?: { signal?: AbortSignal }): Promise<void> {
    await this.transport.get<unknown>(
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

    return this.transport.get<GetClientHistoryResponseHmisDirect>(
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

    return this.transport.get<GetClientProgramsResponseHmisDirect>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(id)}/client-programs`,
      {
        ...CLIENT_PROGRAMS_DEFAULT_QUERY,
        ...definedOverrides,
        fields: fields.join(','),
      },
    );
  }

  /**
   * The programs this client can be enrolled in.
   *
   * GET /api1/clients/{id}/available-programs?expand=template
   *
   * Clarity filters this list to the caller's agency and the program's
   * availability window, so the app does not have to know program ids.
   */
  getAvailablePrograms(
    clientId: string,
    page = 1,
  ): Promise<HmisDirectRequestResult<GetAvailableProgramsResponseHmisDirect>> {
    return this.transport.get<GetAvailableProgramsResponseHmisDirect>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/available-programs`,
      {
        expand: 'template',
        page: String(page),
        per_page: '50',
        fields: AVAILABLE_PROGRAMS_FIELDS.join(','),
      },
    );
  }

  /**
   * The saved enrollment screen values for a client program.
   *
   * GET /api1/clients/{id}/client-programs/{clientProgramId}/{screenName}/{screenId}
   */
  getClientProgramScreen(
    clientId: string,
    clientProgramId: number | string,
    screenName: string,
    screenId: number | string,
  ): Promise<
    HmisDirectRequestResult<{
      id: number | string;
      screenValues?: Record<string, unknown> | null;
    }>
  > {
    return this.transport.get(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-programs/${encodeURIComponent(
        String(clientProgramId),
      )}/${encodeURIComponent(screenName)}/${encodeURIComponent(
        String(screenId),
      )}?fields=id,screenValues.*`,
      {},
    );
  }

  /**
   * One Clarity screen, including its fields, options and constraints.
   *
   * GET /api1/screens/{screenId}
   */
  getScreen(
    screenId: number,
  ): Promise<HmisDirectRequestResult<HmisDirectScreen>> {
    return this.transport.get<HmisDirectScreen>(
      `/api1/screens/${encodeURIComponent(String(screenId))}`,
      {
        expand: 'screenFields',
        fields: SCREEN_FIELDS.join(','),
      },
    );
  }

  /**
   * The empty enrollment record Clarity seeds a program's form with.
   *
   * GET /api1/clients/{id}/programs/{programId}/enroll/empty
   *
   * It carries the computed markers (`program_type_marker`,
   * `program_hh_marker`, hidden defaults) the POST expects and the started
   * `program_date`.
   */
  getEmptyEnrolment(
    clientId: string,
    programId: number,
  ): Promise<HmisDirectRequestResult<HmisDirectEmptyEnrolment>> {
    return this.transport.get<HmisDirectEmptyEnrolment>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/programs/${encodeURIComponent(String(programId))}/enroll/empty`,
      {
        fields: '*,screenValues.*',
      },
    );
  }

  /**
   * The empty exit screen Clarity seeds for one enrollment.
   *
   * GET /api1/clients/{id}/client-programs/{clientProgramId}/end/empty
   */
  getEmptyExit(
    clientId: string,
    clientProgramId: number | string,
  ): Promise<HmisDirectRequestResult<HmisDirectEmptyEnrolment>> {
    return this.transport.get<HmisDirectEmptyEnrolment>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-programs/${encodeURIComponent(
        String(clientProgramId),
      )}/end/empty?fields=${EXIT_FIELDS.join(',')}&onlyPrint=1`,
      {},
    );
  }

  /**
   * End a client program enrollment.
   *
   * POST /api1/clients/{id}/client-programs/{clientProgramId}/end
   */
  endClientProgram(
    clientId: string,
    clientProgramId: number | string,
    screenValues: Record<string, unknown>,
  ): Promise<HmisDirectRequestResult<unknown>> {
    return this.transport.mutate(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-programs/${encodeURIComponent(
        String(clientProgramId),
      )}/end?fields=clientProgram.end_date,clientProgram.exit.id,enrollment.clientOccupancies.futureDatesOccupanciesDeleted&with_links=0`,
      { screenValues },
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
    payload: TCreateClientPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<HmisDirectClientDetail>> {
    return this.transport.mutate<HmisDirectClientDetail>(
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
    payload: TClientProgramEnrolmentHmisDirect,
  ): Promise<HmisDirectRequestResult<unknown>> {
    return this.transport.mutate(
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

    return this.transport.mutate(path, payload);
  }

  /**
   * Fetch a client's notes via Clarity's client-notes endpoint.
   *
   * GET /api1/clients/{id}/client-notes
   *
   * Bodies come back as HTML and authors as a ``ref_user`` id — see
   * ``HmisDirectClientNoteItem``.
   */
  getClientNotes(
    id: string,
    payload?: Pick<GetClientNotesPayloadHmisDirect, 'fields' | 'page'>,
  ): Promise<HmisDirectRequestResult<GetClientNotesResponseHmisDirect>> {
    const { fields, page } = payload ?? {};

    return this.transport.get<GetClientNotesResponseHmisDirect>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(id)}/client-notes`,
      {
        ...CLIENT_NOTES_DEFAULT_QUERY,
        ...(page === undefined ? {} : { page: String(page) }),
        ...(fields ? { fields: fields.join(',') } : {}),
      },
    );
  }

  /**
   * Fetch one client note.
   *
   * GET /api1/clients/{id}/client-notes/{noteId}
   *
   * The edit screen needs the note's real content, which our table no longer
   * holds.
   */
  async getClientNote(
    clientId: string,
    noteId: string,
  ): Promise<HmisDirectRequestResult<HmisDirectClientNoteItem>> {
    return this.transport.get<HmisDirectClientNoteItem>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-notes/${encodeURIComponent(noteId)}`,
      {
        expand: 'user,agency,client',
        fields:
          '*,user.id,user.first_name,user.last_name,agency.id,agency.name,client.id,client.first_name,client.last_name,client.unique_identifier',
      },
    );
  }

  /**
   * Update a client note.
   *
   * PUT /api1/clients/{id}/client-notes/{noteId}
   */
  updateNote(
    clientId: string,
    noteId: string,
    payload: Record<string, unknown>,
  ): Promise<HmisDirectRequestResult<unknown>> {
    return this.transport.mutate(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-notes/${encodeURIComponent(noteId)}`,
      payload,
      'PUT',
    );
  }

  /**
   * Delete a client note.
   *
   * DELETE /api1/clients/{id}/client-notes/{noteId}
   */
  async deleteNote(clientId: string, noteId: string): Promise<void> {
    await this.transport.mutate(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-notes/${encodeURIComponent(noteId)}`,
      {},
      'DELETE',
    );
  }

  /**
   * Update a client.
   *
   * PUT /api1/clients/{id}
   */
  updateClient(
    clientId: string,
    payload: TUpdateClientPayloadHmisDirect,
  ): Promise<HmisDirectRequestResult<HmisDirectClientDetail>> {
    return this.transport.mutate<HmisDirectClientDetail>(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(clientId)}`,
      payload,
      'PUT',
    );
  }

  /** GET /api1/client-file-categories — categories available for uploads. */
  getFileCategories(
    params: HmisDirectFileListParams = {},
  ): Promise<HmisDirectRequestResult<HmisDirectListResponse<FileCategory>>> {
    return this.transport.get(HMIS_DIRECT_FILE_CATEGORIES_PATH, {
      ...FILE_LIST_DEFAULTS,
      ...params,
    });
  }

  /** GET /api1/client-file-names — file names within the categories. */
  getFileNames(
    params: HmisDirectFileListParams = {},
  ): Promise<HmisDirectRequestResult<HmisDirectListResponse<FileName>>> {
    return this.transport.get(HMIS_DIRECT_FILE_NAMES_PATH, {
      ...FILE_LIST_DEFAULTS,
      ...params,
    });
  }

  /** GET /api1/clients/{id}/client-files — one client's documents. */
  getClientFiles(
    clientId: string,
    params: HmisDirectFileListParams,
  ): Promise<HmisDirectRequestResult<HmisDirectListResponse<ClientFile>>> {
    return this.transport.get(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-files`,
      { ...params },
    );
  }

  /** DELETE /api1/clients/{id}/client-files/{fileId}. */
  deleteClientFile(
    clientId: string,
    fileId: number,
  ): Promise<HmisDirectRequestResult<unknown>> {
    return this.transport.mutate(
      `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
        clientId,
      )}/client-files/${encodeURIComponent(String(fileId))}`,
      undefined,
      'DELETE',
    );
  }

  /** POST /api1/clients/{id}/photo/upload — multipart profile photo. */
  uploadClientPhoto(
    clientId: string,
    formData: FormData,
    options?: THmisUploadOptions,
  ): Promise<HmisDirectRequestResult<unknown>> {
    const path = `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
      clientId,
    )}/photo/upload`;

    return this.transport.upload(path, formData, options);
  }

  /** POST /api1/clients/{id}/client-files — the base64 upload body. */
  uploadClientFile(
    clientId: string,
    payload: ClientFileUploadRequest,
    options?: THmisUploadOptions,
  ): Promise<HmisDirectRequestResult<ClientFileUploadResponse>> {
    const path = `${HMIS_DIRECT_CLIENTS_PATH}/${encodeURIComponent(
      clientId,
    )}/client-files`;

    return options
      ? this.transport.upload(path, payload, options)
      : this.transport.mutate(path, payload);
  }
}

// Factory function to create ApiClient
export const createApiClientHmis = (baseUrl: string) => new ApiClient(baseUrl);

export { ApiClient };
