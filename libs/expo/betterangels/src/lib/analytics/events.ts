import { ShelterSearchEvent } from '@monorepo/shared/shelter-handoff';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';

/**
 * This app's event names and properties.
 *
 * Nothing here may carry client data — no names, notes, dates of birth, file
 * names, URLs or client ids. Events describe what a worker did, never who they
 * did it for. Every property below is therefore an enum, a boolean, a number, or
 * a name composed from two enums (`modal/<name>`, `client_profile/<tab>`): a
 * free-form string is how a client's name ends up in a funnel.
 *
 * PostHog attaches `$session_id` and the distinct id to every event on its own.
 */
export const AnalyticsEvent = {
  /* Screens ---------------------------------------------------------------- */

  /** A route became the active screen. One event per visit, no ids. */
  ScreenViewed: 'screen_viewed',
  /**
   * A tab inside a client profile was selected.
   *
   * Separate from `screen_viewed` because changing tabs does not change the
   * route: folding it in would count one client visit as several screens.
   */
  ClientProfileTabViewed: 'client_profile_tab_viewed',

  /* Shelter search (shared with shelter-web) ------------------------------- */

  ShelterSearchOpened: ShelterSearchEvent.Opened,
  ShelterSearchFailed: ShelterSearchEvent.Failed,
} as const;

export type AnalyticsEventName =
  (typeof AnalyticsEvent)[keyof typeof AnalyticsEvent];

export const ShelterSearchSource = {
  ClientProfile: 'client_profile',
  ClientPicker: 'client_picker',
} as const;

export type ShelterSearchSource =
  (typeof ShelterSearchSource)[keyof typeof ShelterSearchSource];

/**
 * The route a visit landed on.
 *
 * Route parameters are deliberately absent: `/client/<uuid>` reports
 * `client_profile`, never the id. `Other` is the fail-closed answer for a route
 * this list does not know, so a screen added later is under-counted rather than
 * shipping whatever happened to be in the path.
 */
export const ScreenName = {
  Clients: 'clients',
  Interactions: 'interactions',
  Tasks: 'tasks',
  ClientProfile: 'client_profile',
  ClientCreate: 'client_create',
  ClientEdit: 'client_edit',
  ClientRelations: 'client_relations',
  ClientRelationCreate: 'client_relation_create',
  ClientRelationEdit: 'client_relation_edit',
  InteractionCreate: 'interaction_create',
  InteractionDetail: 'interaction_detail',
  InteractionEdit: 'interaction_edit',
  TaskDetail: 'task_detail',
  ClientDocument: 'client_document',
  FindShelter: 'find_shelter',
  Profile: 'profile',
  PublicNote: 'public_note',
  Settings: 'settings',
  SettingsAbout: 'settings_about',
  /** Dev-only screen; mapped so it is not counted as an unknown route. */
  SettingsHmisRest: 'settings_hmis_rest',
  SettingsLocation: 'settings_location',
  SettingsTeam: 'settings_team',
  UserProfileEdit: 'user_profile_edit',
  Welcome: 'welcome',
  SignIn: 'sign_in',
  Auth: 'auth',
  HmisNotes: 'hmis_notes',
  HmisNoteCreate: 'hmis_note_create',
  HmisNoteDetail: 'hmis_note_detail',
  HmisNoteEdit: 'hmis_note_edit',
  HmisDocument: 'hmis_document',
  HmisProdClient: 'hmis_prod_client',
  Modal: 'modal',
  Other: 'other',
} as const;

export type ScreenName = (typeof ScreenName)[keyof typeof ScreenName];

/**
 * The in-app sheets.
 *
 * Every sheet is the same route, so the screen name alone cannot tell them
 * apart — one opaque `modal` bucket. This is the property that does, and it is
 * an enum so no free-form title can reach an event: the titles are display
 * strings the copy can change.
 */
export const ModalName = {
  FiltersAssignees: 'filters_assignees',
  FiltersAuthors: 'filters_authors',
  FiltersClients: 'filters_clients',
  FiltersHmisClients: 'filters_hmis_clients',
  FiltersOrganizations: 'filters_organizations',
  FiltersTaskStatus: 'filters_task_status',
  FiltersTeams: 'filters_teams',
  HmisNote: 'hmis_note',
  Location: 'location',
  ProfileSummary: 'profile_summary',
  PublicNote: 'public_note',
  Referral: 'referral',
  Services: 'services',
  TaskForm: 'task_form',
  UploadFiles: 'upload_files',
  Uploads: 'uploads',
} as const;

export type ModalName = (typeof ModalName)[keyof typeof ModalName];

/** Route params are untrusted, so a sheet name is validated like any other. */
export function isModalName(value: unknown): value is ModalName {
  return (
    typeof value === 'string' &&
    (Object.values(ModalName) as string[]).includes(value)
  );
}

/**
 * The spelling a domain enum takes on an event.
 *
 * The analytics-owned enums above are snake_case already, but the domain enums
 * this catalogue reuses are not: `ClientViewTabEnum` is PascalCase and
 * `TaskStatusEnum` is SCREAMING_SNAKE. Lowering them here, rather than at each
 * capture site, keeps `tab` spelled the same way as the tab part of
 * `$screen_name`, so a dashboard filters on one convention instead of two.
 *
 * The sweep test drops every enum through this function, which is what makes
 * "every attribute value is snake_case" true rather than aspirational.
 */
export function toAnalyticsValue<T extends string>(value: T): Lowercase<T> {
  // `toLowerCase` is typed `string`; the cast is the mapping this function
  // exists to state in exactly one place.
  return value.toLowerCase() as Lowercase<T>;
}

/** `ClientViewTabEnum` as it appears on an event — see `toAnalyticsValue`. */
export type ClientProfileTabValue = Lowercase<ClientViewTabEnum>;

export type AnalyticsEventProperties = {
  [AnalyticsEvent.ScreenViewed]: {
    screen: ScreenName;
    /**
     * PostHog's reserved property for the URL / SCREEN column. A named sheet
     * carries it as `modal/<name>`, like a client-profile tab carries its tab.
     */
    $screen_name: ScreenName | `modal/${ModalName}`;
    /** Which sheet, when `screen` is `modal`. */
    modal_name?: ModalName;
  };
  [AnalyticsEvent.ClientProfileTabViewed]: {
    tab: ClientProfileTabValue;
    /** Populates PostHog's URL / SCREEN column, including the tab. */
    $screen_name: string;
  };

  [AnalyticsEvent.ShelterSearchOpened]: {
    source: ShelterSearchSource;
    handoff: boolean;
  };
  /** The browser refused to open, so no landing event should be expected. */
  [AnalyticsEvent.ShelterSearchFailed]: {
    source: ShelterSearchSource;
  };
};
