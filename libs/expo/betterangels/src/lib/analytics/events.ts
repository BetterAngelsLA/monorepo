import { ShelterSearchEvent } from '@monorepo/shared/shelter-handoff';
import type { TaskStatusEnum } from '../apollo';
import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import type { ClientHmisTabEnum } from '../screens/ClientHmis/clientHmisTab';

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
   * choose. `*_viewed` is the family for a surface or a record being
   * displayed; `*_form_opened` is for opening an editing surface.
   */
  ClientSummaryViewed: 'client_summary_viewed',

  /* Creating an interaction ------------------------------------------------ */

  /**
   * The "Add Interaction" control was pressed, before a client is chosen.
   *
   * A press, not a view: the picker it opens is the clients route, so it has
   * no screen of its own. `flow_id` starts here.
   */
  InteractionAddPressed: 'interaction_add_pressed',
  /**
   * The form was opened, at the press — after the pick, or straight from
   * `source`. Recorded before the navigation, so it proves the open, not that
   * the form rendered.
   */
  InteractionFormOpened: 'interaction_form_opened',
  /** The interaction was created on the server. Draft saves count too. */
  InteractionCreated: 'interaction_created',
  /**
   * The interaction was updated on the server.
   *
   * The edit counterpart of `interaction_created`; an edit has no creation
   * journey, so there is no `flow_id` to join.
   */
  InteractionUpdated: 'interaction_updated',
  /**
   * The worker confirmed discarding the form.
   *
   * The intentional exit: without it, an abandoned journey is indistinguishable
   * from one still open. `create` means the interaction was never persisted;
   * `edit` means the changes were dropped.
   */
  InteractionFormDiscarded: 'interaction_form_discarded',

  /* Viewing an existing record -------------------------------------------- */

  /** An existing interaction was viewed from `source`. */
  InteractionViewed: 'interaction_viewed',
  /** An existing task was viewed from `source`. */
  TaskViewed: 'task_viewed',

  /* The task form and its outcome ------------------------------------------ */

  /**
   * The task form was opened from `source`.
   *
   * `mode` separates adding from editing: the same component serves both. A
   * create start carries the `source` and `flow_id` that pair it with
   * `task_created`; an edit start carries the form that opened it and joins
   * nothing.
   */
  TaskFormOpened: 'task_form_opened',
  /** The task was successfully persisted. */
  TaskCreated: 'task_created',
  /**
   * An existing task was updated through a form.
   *
   * The completion for `task_form_opened { mode: edit }` from either form. It
   * reports only a change to something other than the status: a save that moves
   * nothing but the status is `task_status_updated`, so the two are disjoint
   * and a save that changes both reports both.
   */
  TaskUpdated: 'task_updated',
  /**
   * A task's status changed through one of the controls that set it.
   *
   * `from` is the status the change started from and `to` the status it wrote.
   * An inline move reads `from` off the control the worker saw and `to` off the
   * server's echo. A form save reads `from` off the row's last persisted status
   * (the form may have moved it more than once before saving) and `to` off the
   * server's echo where the mutation returns the task, or off the submitted
   * value where it returns only the note.
   */
  TaskStatusUpdated: 'task_status_updated',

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

/**
 * A client-profile tab as it appears on an event — see `toAnalyticsValue`.
 *
 * Includes the Clarity-backed screen's own tabs, which are not in
 * `ClientViewTabEnum`.
 */
export type ClientProfileTabValue =
  Lowercase<ClientViewTabEnum> | Lowercase<ClientHmisTabEnum>;

/**
 * Where an interaction can be started.
 *
 * The blue-plus journey is one source, not two: the second event
 * (`interaction_form_opened`) is a step inside it.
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

/** Whether a form is creating a record or editing one. */
export const FormMode = {
  Create: 'create',
  Edit: 'edit',
} as const;

export type FormMode = (typeof FormMode)[keyof typeof FormMode];

/** Which tab the global blue plus was pressed from. */
export const InteractionOriginScreen = {
  Clients: 'clients',
  Interactions: 'interactions',
} as const;

export type InteractionOriginScreen =
  (typeof InteractionOriginScreen)[keyof typeof InteractionOriginScreen];

/** Where a task can be started. */
export const TaskCreationSource = {
  InteractionForm: 'interaction_form',
  ClientProfileTasksTab: 'client_profile_tasks_tab',
} as const;

export type TaskCreationSource =
  (typeof TaskCreationSource)[keyof typeof TaskCreationSource];

/**
 * When the task became durable.
 *
 * Tasks added inside the interaction form are only persisted when that
 * interaction is saved, so their completion is reported then, not when the task
 * modal closes. "Save for later" persists them too, in a draft interaction.
 */
export const TaskPersistence = {
  Live: 'live',
  InteractionSave: 'interaction_save',
} as const;

export type TaskPersistence =
  (typeof TaskPersistence)[keyof typeof TaskPersistence];

/**
 * The forms that can write a task's fields.
 *
 * A card or the detail's inline control can set a status but cannot edit a
 * task, so `task_updated` accepts only these two. `TaskStatusUpdateSource`
 * spreads them in, so both events spell a form's name the same way.
 */
export const TaskUpdateSource = {
  /** The task's own edit form, opened from the detail. */
  TaskForm: 'task_form',
  /** The task modal inside the interaction form. */
  InteractionForm: 'interaction_form',
} as const;

export type TaskUpdateSource =
  (typeof TaskUpdateSource)[keyof typeof TaskUpdateSource];

/** Which control changed the status. */
export const TaskStatusUpdateSource = {
  TaskCard: 'task_card',
  TaskDetail: 'task_detail',
  ...TaskUpdateSource,
} as const;

export type TaskStatusUpdateSource =
  (typeof TaskStatusUpdateSource)[keyof typeof TaskStatusUpdateSource];

/** `TaskStatusEnum` as it appears on an event — see `toAnalyticsValue`. */
export type TaskStatusValue = Lowercase<TaskStatusEnum>;

/** Where an existing interaction was opened from. */
export const InteractionAccessSource = {
  InteractionsScreen: 'interactions_screen',
  ClientProfileInteractionsTab: 'client_profile_interactions_tab',
  /** The client profile's Locations tab, whose map sheet lists interactions. */
  ClientProfileLocationsTab: 'client_profile_locations_tab',
} as const;

export type InteractionAccessSource =
  (typeof InteractionAccessSource)[keyof typeof InteractionAccessSource];

/** Where an existing task was opened from. */
export const TaskAccessSource = {
  TasksScreen: 'tasks_screen',
  ClientProfileTasksTab: 'client_profile_tasks_tab',
} as const;

export type TaskAccessSource =
  (typeof TaskAccessSource)[keyof typeof TaskAccessSource];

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

  [AnalyticsEvent.InteractionAddPressed]: {
    source: InteractionCreationSource;
    flow_id: string;
    /** Only present for the blue-plus journey. */
    origin_screen?: InteractionOriginScreen;
  };
  [AnalyticsEvent.InteractionFormOpened]: {
    source: InteractionCreationSource;
    flow_id: string;
    mode: FormMode;
    origin_screen?: InteractionOriginScreen;
  };
  [AnalyticsEvent.InteractionFormDiscarded]: {
    mode: FormMode;
    /** Present when the form was reached through a journey. */
    flow_id?: string;
  };
  [AnalyticsEvent.InteractionUpdated]: {
    /** False when the worker chose "Save for later". */
    submitted: boolean;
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

  [AnalyticsEvent.InteractionViewed]: {
    source: InteractionAccessSource;
  };
  [AnalyticsEvent.TaskViewed]: {
    source: TaskAccessSource;
  };

  [AnalyticsEvent.TaskFormOpened]:
    | {
        mode: (typeof FormMode)['Create'];
        /** Where the task was started. */
        source: TaskCreationSource;
        /** Pairs this start with the `task_created` that completes it. */
        flow_id: string;
      }
    | {
        mode: (typeof FormMode)['Edit'];
        /** Which edit form was opened. */
        source: TaskUpdateSource;
      };
  [AnalyticsEvent.TaskCreated]: {
    source: TaskCreationSource;
    flow_id: string;
    persistence: TaskPersistence;
  };
  [AnalyticsEvent.TaskUpdated]: {
    source: TaskUpdateSource;
  };
  [AnalyticsEvent.TaskStatusUpdated]: {
    from: TaskStatusValue;
    to: TaskStatusValue;
    source: TaskStatusUpdateSource;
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
