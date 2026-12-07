import { TaskStatusEnum } from '../apollo';
import { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { ClientHmisTabEnum } from '../screens/ClientHmis/clientHmisTab';
import {
  AnalyticsEvent,
  InteractionAccessSource,
  InteractionCreationSource,
  InteractionOriginScreen,
  TaskAccessSource,
  TaskCreationSource,
  TaskPersistence,
  TaskStatusUpdateSource,
  TaskUpdateSource,
  isInteractionCreationSource,
  isInteractionOriginScreen,
  toAnalyticsValue,
} from './events';

const eventNames = Object.values(AnalyticsEvent);

/**
 * The catalogue's own rules.
 *
 * A duplicate value silently merges two actions into one funnel, and a name
 * outside the house style breaks the naming that makes a funnel readable — both
 * are invisible in the app and only surface as a wrong number weeks later.
 */
it('names every event uniquely', () => {
  expect(new Set(eventNames).size).toBe(eventNames.length);
});

it('names every event in snake_case', () => {
  for (const name of eventNames) {
    expect(name).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
  }
});

/**
 * The sweep covers the domain enums that reach a property. Those are not
 * snake_case in the domain (`Interactions`), so they are dropped through
 * `toAnalyticsValue` first — the same function the capture site uses, so the
 * test cannot disagree with the app.
 */
it('drops every attribute value to snake_case', () => {
  const values = [
    ...Object.values(InteractionAccessSource),
    ...Object.values(InteractionCreationSource),
    ...Object.values(InteractionOriginScreen),
    ...Object.values(ClientViewTabEnum).map((tab) => toAnalyticsValue(tab)),
    ...Object.values(ClientHmisTabEnum).map((tab) => toAnalyticsValue(tab)),
    ...Object.values(TaskAccessSource),
    ...Object.values(TaskCreationSource),
    ...Object.values(TaskPersistence),
    ...Object.values(TaskStatusUpdateSource),
    ...Object.values(TaskStatusEnum).map((status) => toAnalyticsValue(status)),
  ];

  for (const value of values) {
    expect(value).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
  }
});

it('covers every interaction-creation entry point', () => {
  expect(Object.values(InteractionCreationSource).sort()).toEqual([
    'blue_plus',
    'client_card_menu',
    'client_profile_interactions_tab',
    'client_summary',
  ]);
});

it('covers both task-creation entry points', () => {
  expect(Object.values(TaskCreationSource).sort()).toEqual([
    'client_profile_tasks_tab',
    'interaction_form',
  ]);
});

it('distinguishes the surfaces a record can be opened from', () => {
  expect(Object.values(InteractionAccessSource).sort()).toEqual([
    'client_profile_interactions_tab',
    'client_profile_locations_tab',
    'interactions_screen',
  ]);
  expect(Object.values(TaskAccessSource).sort()).toEqual([
    'client_profile_tasks_tab',
    'tasks_screen',
  ]);
});

it('records both task persistence outcomes', () => {
  expect(Object.values(TaskPersistence).sort()).toEqual([
    'interaction_save',
    'live',
  ]);
});

it('attributes task status updates to the control that changed them', () => {
  expect(Object.values(TaskStatusUpdateSource).sort()).toEqual([
    'interaction_form',
    'task_card',
    'task_detail',
    'task_form',
  ]);
});

it('limits task edits to the forms that can write them', () => {
  expect(Object.values(TaskUpdateSource).sort()).toEqual([
    'interaction_form',
    'task_form',
  ]);
});

describe('route-param guards', () => {
  it('accepts only known interaction sources', () => {
    expect(
      isInteractionCreationSource(InteractionCreationSource.BluePlus),
    ).toBe(true);
    // A hand-edited URL must not become an event property.
    expect(isInteractionCreationSource('some-client-name')).toBe(false);
    expect(isInteractionCreationSource(undefined)).toBe(false);
  });

  it('accepts only known origin screens', () => {
    expect(
      isInteractionOriginScreen(InteractionOriginScreen.Interactions),
    ).toBe(true);
    expect(isInteractionOriginScreen('note_form')).toBe(false);
    expect(isInteractionOriginScreen(null)).toBe(false);
  });
});
