import { HMIS_DIRECT_BASE_URLS } from './constants';

export type HmisDirectBaseUrlKey = keyof typeof HMIS_DIRECT_BASE_URLS;

export interface SearchClientsPayloadHmisDirect {
  search: string;
  /** Clarity's landing list: recently searched clients, no search term. */
  recentlySearched?: boolean;
  expand?: string;
  page?: number;
  per_page?: number | string;
  sort?: string;
  /** Overrides `CLIENT_SEARCH_FIELDS_DEFAULT`*/
  fields?: string[];
}

export interface GetClientPayloadHmisDirect {
  /** Overrides `CLIENT_DETAIL_FIELDS_DEFAULT` */
  fields?: string[];
}

/**
 * Query values for the client history call — strings, since they go straight
 * into the query string. Defaults live in `CLIENT_HISTORY_DEFAULT_QUERY`.
 */
export interface GetClientHistoryPayloadHmisDirect {
  /** Include deleted entries (`'0'` = exclude, the default). */
  deleted?: string;
  /** Page number (default `'1'`). */
  page?: string;
  /** Items per page. */
  per_page?: string;
}

/**
 * Query values for the client programs call — strings, since they go straight
 * into the query string. Defaults live in `CLIENT_PROGRAMS_DEFAULT_QUERY`.
 */
export interface GetClientProgramsPayloadHmisDirect {
  /** Include deleted entries (`'0'` = exclude, the default). */
  deleted?: string;
  /** Sort expression (default `'-start_date'` — newest first). */
  sort?: string;
  /** Page number (default `'1'`). */
  page?: string;
  /** Items per page. */
  per_page?: string;
  /** Overrides `CLIENT_PROGRAMS_FIELDS_DEFAULT`. */
  fields?: string[];
}

/**
 * Client search result item — keys mirror the requested `fields` (snake_case).
 */
export interface HmisDirectClientSearchItem {
  id: number | string;
  first_name?: string | null;
  last_name?: string | null;
  fullName?: string | null;
  alias?: string | null;
  image?: number | null;
  birth_date?: string | null;
  /** Clarity's older name for the same column; their app checks both. */
  dob?: string | null;
  age?: number | null;
  /** Clarity's name-suffix ordinal; some hosts return the label instead. */
  name_suffix?: number | string | null;
  unique_identifier?: string | null;
}

/** Pagination envelope Clarity sends with list responses (`_meta`). */
export interface HmisDirectPaginationMeta {
  current_page?: number;
  per_page?: number;
  total_count?: number;
  page_count?: number;
}

export interface SearchClientsResponseHmisDirect {
  items: HmisDirectClientSearchItem[];
  _meta?: HmisDirectPaginationMeta;
  _links?: Record<string, unknown>;
}

/** Fields the History tab renders from a history entry's `data` object. */
export interface HmisDirectHistoryItemData {
  name?: string | null;
  agency?: string | null;
  agency_message?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  added_date?: string | null;
}

/**
 * Single client history entry — `type` is the entry kind (`demographic`,
 * `service`, `program`, …); `data` carries the fields the History tab needs
 * (Clarity includes more per type, which we ignore for now).
 */
export interface HmisDirectClientHistoryItem {
  id: number | string;
  type: string;
  data: HmisDirectHistoryItemData;
}

/**
 * Response from `GET /api1/clients/{id}/history` — `items` is the flat list
 * across all entry types (`source` repeats it grouped by type; unused).
 */
export interface GetClientHistoryResponseHmisDirect {
  items: HmisDirectClientHistoryItem[];
  _meta?: HmisDirectPaginationMeta;
  _links?: Record<string, unknown>;
}

/** Name-only reference Clarity nests for dot-path fields (`agency.name`). */
export interface HmisDirectNameRef {
  name?: string | null;
}

/**
 * `program.category` — Clarity exposes the program category as its
 * `value_name`.
 */
export interface HmisDirectClientProgramCategory {
  value_name?: string | null;
}

/** `program` block of a client program entry. */
export interface HmisDirectClientProgramInfo {
  name?: string | null;
  template?: {
    enroll_screen?: number | null;
    exit_screen?: number | null;
  } | null;
  /** 1 when the program accepts notes; 0 or absent when it does not. */
  enable_notes?: number | boolean | null;
  agency?: HmisDirectNameRef | null;
  category?: HmisDirectClientProgramCategory | null;
}

/** Person name fields (`first_name` / `last_name`). */
export interface HmisDirectPersonName {
  first_name?: string | null;
  last_name?: string | null;
}

/** `user` block — the staff member the enrollment is attributed to. */
export interface HmisDirectClientProgramUser extends HmisDirectPersonName {
  agency?: HmisDirectNameRef | null;
}

/** `referralNotDeleted.activeOccupancy` (unit/bed names only for now). */
export interface HmisDirectReferralActiveOccupancy {
  bed?: HmisDirectNameRef | null;
  unit?: HmisDirectNameRef | null;
}

/**
 * `referralNotDeleted` — the enrollment's (non-deleted) referral; `null` when
 * the enrollment has none (e.g. walk-ins).
 */
export interface HmisDirectClientProgramReferral {
  id?: number | string | null;
  date?: string | null;
  endDate?: string | null;
  is_upcoming?: number | boolean | null;
  status?: number | string | null;
  agency?: HmisDirectNameRef | null;
  activeOccupancy?: HmisDirectReferralActiveOccupancy | null;
  user?: HmisDirectPersonName | null;
}

/**
 * Single client program entry from `GET /api1/clients/{id}/client-programs`
 * — keys mirror the requested `fields` (snake_case).
 */
export interface HmisDirectClientProgramItem {
  id: number | string;
  start_date?: string | null;
  end_date?: string | null;
  type?: number | null;
  private?: number | null;
  program?: HmisDirectClientProgramInfo | null;
  enrollment?: {
    id?: number | string | null;
    screenId?: number | null;
    screenValues?: Record<string, unknown> | null;
  } | null;
  user?: HmisDirectClientProgramUser | null;
  agency?: HmisDirectNameRef | null;
  homeAgency?: HmisDirectNameRef | null;
  referralNotDeleted?: HmisDirectClientProgramReferral | null;
}

/**
 * Response from `GET /api1/clients/{id}/client-programs` — `items` is the
 * client's program enrollments.
 */
export interface GetClientProgramsResponseHmisDirect {
  items: HmisDirectClientProgramItem[];
  _meta?: HmisDirectPaginationMeta;
  _links?: Record<string, unknown>;
}

/**
 * Sub-fields requested via `screenValues.*` — Clarity nests them under a
 * `screenValues` object in the detail response.
 *
 * Enum-ish values (`gender`, `race_ethnicity`, `veteran`, `name_suffix`) come
 * back as the ordinal codes from the HMIS data model, not labels — see
 * `enumOrdinalMapsHmis` in the adapters.
 */
export interface HmisDirectClientScreenValues {
  age?: number | null;
  gender?: number[] | null;
  gender_identity_text?: string | null;
  name_middle?: string | null;
  name_suffix?: number | null;
  race_ethnicity?: number[] | null;
  additional_race_ethnicity_detail?: string | null;
  veteran?: number | null;
}

/**
 * Single client payload from Clarity's client endpoint
 * (`GET /api1/clients/{id}`) — keys mirror the requested `fields`
 * (snake_case).
 *
 * Sub-fields are read from `screenValues` first, but a few can also land
 * top-level (e.g. `gender`), so both are typed here; the adapter checks both.
 */
export interface HmisDirectClientDetail {
  id: number | string;
  image?: number | null;
  personal_id?: string | null;
  unique_identifier?: string | null;
  alias?: string | null;
  first_name?: string | null;
  last_name?: string | null;
  birth_date?: string | null;
  dob_quality?: number | null;
  name_quality?: number | null;
  age?: number | null;
  gender?: number[] | null;
  gender_identity_text?: string | null;
  name_middle?: string | null;
  name_suffix?: number | null;
  race_ethnicity?: number[] | null;
  additional_race_ethnicity_detail?: string | null;
  veteran?: number | null;
  screenValues?: HmisDirectClientScreenValues | null;
}

/**
 * Request context captured before the request — the debug payload fields
 * known up front; request-level failures (no HTTP response) also carry it.
 */
export interface HmisDirectRequestContext {
  /** Full URL the request was sent to. */
  url: string;
  /** Whether an HMIS `Authorization` token was attached to the request. */
  hasAuthToken: boolean;
  /**
   * Host the HMIS token was read from (`hmis_auth_domain`); `null` if unknown.
   */
  authDomain: string | null;
}

/**
 * Debug payload captured for every request — full URL, status, auth context
 * and the raw response body (success or error alike, unparsed). Copied from
 * the debug UI (`FeatureFlags.HMIS_DIRECT_DEMO_DEBUG_MODE`) and untangled
 * manually.
 */
export interface HmisDirectRequestDebugInfo extends HmisDirectRequestContext {
  /** HTTP status of the response; absent when no response was received. */
  status?: number;
  /** Raw response body text; `null` when no response was received. */
  response: string | null;
  /** Failure message when the request never received an HTTP response. */
  requestError?: string;
}

/** Client method result — parsed `data` plus its raw debug payload. */
export interface HmisDirectRequestResult<T> {
  data: T;
  debugInfo: HmisDirectRequestDebugInfo;
}

/**
 * A client note as Clarity returns it.
 *
 * ``note`` is HTML (``<p>...</p>``), not plain text, and the author is only a
 * ``ref_user`` id — the response carries no name. Verified against the
 * sandbox.
 */
export interface HmisDirectClientNoteItem {
  id: number | string;
  title?: string | null;
  date?: string | null;
  note?: string | null;
  ref_user?: number | string | null;
  /** Present when the read expands `user` (see CLIENT_NOTES_DEFAULT_QUERY). */
  user?: {
    id?: number | string;
    first_name?: string | null;
    last_name?: string | null;
  } | null;
  agency?: {
    id?: number | string;
    name?: string | null;
  } | null;
  client?: {
    id?: number | string;
    first_name?: string | null;
    last_name?: string | null;
    unique_identifier?: string | null;
  } | null;
  ref_client_program?: number | string | null;
  added_date?: string | null;
  last_updated?: string | null;
}

/** Narrowing for the client-notes call: which page, and which fields. */
export interface GetClientNotesPayloadHmisDirect {
  fields?: string[];
  /** 1-based page number, as Clarity's `_meta.current_page` reports it. */
  page?: number;
}

export interface GetClientNotesResponseHmisDirect {
  items: HmisDirectClientNoteItem[];
  _meta?: HmisDirectPaginationMeta;
  _links?: Record<string, unknown>;
}

/** Query parameters for Clarity's file metadata lists. */
export interface HmisDirectFileListParams {
  page?: string;
  per_page?: string;
  fields?: string;
  sort?: string;
}

export interface HmisDirectListResponse<T> {
  items: T[];
  _links?: Record<string, unknown> | null;
  _meta?: HmisDirectPaginationMeta;
}

/** A program the client can be enrolled in (Clarity `available-programs`). */
export interface HmisDirectAvailableProgram {
  id: number;
  name: string;
  alias?: string | null;
  description?: string | null;
  template?: {
    enroll_screen?: number | null;
    exit_screen?: number | null;
    livingScreen?: { id?: number | null } | null;
  } | null;
}

export interface GetAvailableProgramsResponseHmisDirect {
  items: HmisDirectAvailableProgram[];
  _meta?: HmisDirectPaginationMeta;
  _links?: Record<string, unknown>;
}

/** One option on a Clarity screen picklist. */
export interface HmisDirectScreenOption {
  id: number;
  field_name?: string | null;
  value_name: string;
  code: string;
  sort?: number | null;
  hidden?: number | null;
  status?: number | null;
}

/** One field (or section/message) on a Clarity screen. */
export interface HmisDirectScreenField {
  id: number;
  type: number;
  display_name: string;
  check?: number | null;
  hidden?: number | null;
  sort?: number | null;
  protected?: number | null;
  readonly?: number | null;
  default_value?: string | null;
  constraintConditions?: string | null;
  field?: {
    name?: string | null;
    ref_field_type?: number | null;
    ref_picklist_type?: number | null;
    tooltip?: string | null;
  } | null;
  options?: HmisDirectScreenOption[] | null;
}

/** The screen that defines a program's enrollment form. */
export interface HmisDirectScreen {
  id: number;
  name: string;
  type?: number | null;
  status?: number | null;
  screenFields: HmisDirectScreenField[];
}

/** The empty enrollment record Clarity seeds a form with. */
export interface HmisDirectEmptyEnrolment {
  screenValues: Record<string, unknown>;
  [key: string]: unknown;
}

/** The `{ client, screenValues }` envelope Clarity's write endpoints take. */
export type TClientWritePayloadHmisDirect = {
  client: Record<string, unknown>;
  screenValues: Record<string, unknown>;
};

/** A create also names the response fields it wants back. */
export type TCreateClientPayloadHmisDirect = TClientWritePayloadHmisDirect & {
  fields: string;
};

export type TUpdateClientPayloadHmisDirect = TClientWritePayloadHmisDirect;

export type TClientProgramEnrolmentHmisDirect = {
  programId: number;
  bed_assignment_id?: string | null;
  familyMembersBeds?: Record<string, unknown>;
  screenValues: Record<string, unknown>;
  InitialOccupancyForm?: { startDate?: string | null };
  /** Retained for older callers; current forms carry sex in `screenValues`. */
  sex?: number;
};
