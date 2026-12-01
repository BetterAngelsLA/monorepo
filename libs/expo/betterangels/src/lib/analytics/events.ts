import { ShelterSearchEvent } from '@monorepo/shared/shelter-handoff';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';

/**
 * This app's event names and properties.
 *
 * Screen views are not tracked. A worker's path is reconstructed from the
 * actions they took — a press says which surface it came from — so a screen
 * added later is measured by the controls on it, not by a route table.
 *
 * Nothing here may carry client data — no names, notes, dates of birth, file
 * names, URLs or client ids. Events describe what a worker did, never who they
 * did it for. Every property below is therefore an enum, a boolean, a number,
 * or a name composed from two enums (`client_profile/<tab>`): a free-form
 * string is how a client's name ends up in a funnel.
 *
 * PostHog attaches `$session_id` and the distinct id to every event on its own.
 */
export const AnalyticsEvent = {
  /* Client profile --------------------------------------------------------- */

  /**
   * A tab inside a client profile was selected, including the tab the screen
   * lands on by default.
   *
   * The profile is a destination workers read rather than a control they
   * press, so its tab is the one screen-level signal kept: it says someone was
   * on the profile and which part they opened. It is not a `screen_viewed` —
   * there is no such event.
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
