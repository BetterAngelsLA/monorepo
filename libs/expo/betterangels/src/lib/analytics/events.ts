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
 * A creation journey is joined by `flow_id`: it is generated when the worker
 * starts one (`interaction_add_pressed`) and carried through the form to
 * `interaction_created`.
 *
 * PostHog attaches `$session_id` and the distinct id to every event on its own.
 * `flow_id` is narrower: one session can contain many creation journeys.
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
   * Named after the view rather than the control. It carries no `source`
   * while the Clients list is the only place a card opens it; a second entry
   * point adds one, and the required property then forces every call site to
   * choose. `*_viewed` is the family for a surface being displayed.
   */
  ClientSummaryViewed: 'client_summary_viewed',

  /* Creation entry points and completion ----------------------------------- */

  /** The worker began an interaction from `source`. */
  InteractionCreationStarted: 'interaction_creation_started',
  /** The blue-plus picker: the worker chose the client for that flow. */
  InteractionClientSelected: 'interaction_client_selected',
  /** The interaction was created on the server. Draft saves count too. */
  InteractionCreated: 'interaction_created',

  /* Opening an existing record -------------------------------------------- */

  /** An existing interaction was opened from `source`. */
  InteractionOpened: 'interaction_opened',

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

/**
 * Where an interaction can be started.
 *
 * The blue-plus journey is one source, not two: the second event
 * (`interaction_client_selected`) is a step inside it.
 */
export const InteractionCreationSource = {
  ClientSummary: 'client_summary',
  ClientProfileInteractionsTab: 'client_profile_interactions_tab',
  /** The client card's overflow menu, on the Clients list. */
  ClientCardMenu: 'client_card_menu',
  BluePlus: 'blue_plus',
} as const;

export type InteractionCreationSource =
  (typeof InteractionCreationSource)[keyof typeof InteractionCreationSource];

/** Which tab the global blue plus was pressed from. */
export const InteractionOriginScreen = {
  Clients: 'clients',
  Interactions: 'interactions',
} as const;

export type InteractionOriginScreen =
  (typeof InteractionOriginScreen)[keyof typeof InteractionOriginScreen];

/** Where an existing interaction was opened from. */
export const InteractionAccessSource = {
  InteractionsScreen: 'interactions_screen',
  ClientProfileInteractionsTab: 'client_profile_interactions_tab',
  /** The client profile's Locations tab, whose map sheet lists interactions. */
  ClientProfileLocationsTab: 'client_profile_locations_tab',
} as const;

export type InteractionAccessSource =
  (typeof InteractionAccessSource)[keyof typeof InteractionAccessSource];

/**
 * Route params are untrusted: a hand-edited URL could otherwise put an
 * arbitrary string on an event. These guards make the boundary fail closed.
 */
export function isInteractionCreationSource(
  value: unknown,
): value is InteractionCreationSource {
  return (
    typeof value === 'string' &&
    (Object.values(InteractionCreationSource) as string[]).includes(value)
  );
}

export function isInteractionOriginScreen(
  value: unknown,
): value is InteractionOriginScreen {
  return (
    typeof value === 'string' &&
    (Object.values(InteractionOriginScreen) as string[]).includes(value)
  );
}

export type AnalyticsEventProperties = {
  [AnalyticsEvent.ScreenViewed]: {
    /** The route pattern, e.g. `task/[id]`; never a pathname with an id. */
    to: string;
    /** Populates PostHog's URL / SCREEN column with the same pattern. */
    $screen_name: string;
  };

  [AnalyticsEvent.ClientSummaryViewed]: Record<string, never>;

  [AnalyticsEvent.ClientProfileTabViewed]: {
    tab: ClientProfileTabValue;
    /** Populates PostHog's URL / SCREEN column, including the tab. */
    $screen_name: string;
  };

  [AnalyticsEvent.InteractionCreationStarted]: {
    source: InteractionCreationSource;
    flow_id: string;
    /** Only present for the blue-plus journey. */
    origin_screen?: InteractionOriginScreen;
  };
  [AnalyticsEvent.InteractionClientSelected]: {
    source: InteractionCreationSource;
    flow_id: string;
    origin_screen?: InteractionOriginScreen;
  };
  [AnalyticsEvent.InteractionCreated]: {
    source: InteractionCreationSource;
    flow_id: string;
    /**
     * False when the worker chose "Save for later": the interaction exists, but
     * it is a draft rather than a submitted record.
     */
    submitted: boolean;
  };

  [AnalyticsEvent.InteractionOpened]: {
    source: InteractionAccessSource;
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
