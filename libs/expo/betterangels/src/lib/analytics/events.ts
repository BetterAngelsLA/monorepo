import { ShelterSearchEvent } from '@monorepo/shared/shelter-handoff';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';

/**
 * This app's event names and properties.
 *
 * Two kinds of event: what a worker did (a press, a save) and what they were
 * shown (a screen, a tab). Screens are recorded by the router as route
 * patterns — `task/[id]`, never a pathname with an id — so a screen added
 * later is measured without anyone instrumenting it.
 *
 * Nothing here may carry client data — no names, notes, dates of birth, file
 * names, URLs or client ids. Events describe what a worker did, never who they
 * did it for. Every property below is therefore an enum, a boolean, a number,
 * a route pattern derived from the router, or a name composed from two enums
 * (`client_profile/<tab>`): a free-form string is how a client's name ends up
 * in a funnel.
 *
 * PostHog attaches `$session_id` and the distinct id to every event on its own.
 */
export const AnalyticsEvent = {
  /* Navigation ------------------------------------------------------------- */

  /**
   * A route became the active screen.
   *
   * Keyed on the pathname, so moving from one client to another counts, but
   * the event carries the pattern — no ids. The sheet route is skipped: one
   * route renders every sheet, so it would be a single opaque bucket. A sheet
   * is identified by the event its opener emits — `client_summary_viewed`
   * today, the rest with their own surface events as they are instrumented.
   */
  ScreenViewed: 'screen_viewed',

  /* Client profile --------------------------------------------------------- */

  /**
   * A tab inside a client profile was selected, including the tab the screen
   * lands on by default.
   *
   * The profile is a destination workers read rather than a control they
   * press, so its tab is the screen-level signal that says which part of the
   * profile someone opened. `screen_viewed` says they were there; this says
   * where inside it.
   */
  ClientProfileTabViewed: 'client_profile_tab_viewed',

  /**
   * A client summary was viewed after a press on a card.
   *
   * Named after the view rather than the control: a card is one way into the
   * summary, and a second entry point should extend `source`, not require a
   * new event. `*_viewed` is the family for a surface being displayed, the
   * same as `client_profile_tab_viewed` and `client_document_viewed`;
   * `*_opened` is reserved for opening a record (`task_opened`).
   */
  ClientSummaryViewed: 'client_summary_viewed',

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

/** The surface a client summary was viewed from. */
export const ClientSummarySource = {
  ClientsList: 'clients_list',
} as const;

export type ClientSummarySource =
  (typeof ClientSummarySource)[keyof typeof ClientSummarySource];

/**
 * The spelling a domain enum takes on an event.
 *
 * The analytics-owned enums are snake_case already, but the domain enums this
 * catalogue reuses are not: `ClientViewTabEnum` is PascalCase and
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
    /** The route pattern, e.g. `task/[id]`; never a pathname with an id. */
    to: string;
    /** Populates PostHog's URL / SCREEN column with the same pattern. */
    $screen_name: string;
  };

  [AnalyticsEvent.ClientSummaryViewed]: {
    source: ClientSummarySource;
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
