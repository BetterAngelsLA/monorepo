import { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import {
  AnalyticsEvent,
  ModalName,
  ScreenName,
  isModalName,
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
 * The sweep covers the analytics-owned enums *and* the domain enums that reach
 * a property. Those are not snake_case in the domain (`Interactions`,
 * `TO_DO`), so they are dropped through `toAnalyticsValue` first — the same
 * function the capture sites use, so the test cannot disagree with the app.
 */
it('drops every attribute value to snake_case', () => {
  const values = [
    ...Object.values(ModalName),
    ...Object.values(ScreenName),
    ...Object.values(ClientViewTabEnum).map((tab) => toAnalyticsValue(tab)),
  ];

  for (const value of values) {
    expect(value).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
  }
});

it('names every in-app sheet', () => {
  expect(Object.values(ModalName).sort()).toEqual([
    'filters_assignees',
    'filters_authors',
    'filters_clients',
    'filters_hmis_clients',
    'filters_organizations',
    'filters_task_status',
    'filters_teams',
    'hmis_note',
    'location',
    'profile_summary',
    'public_note',
    'referral',
    'services',
    'task_form',
    'upload_files',
    'uploads',
  ]);
});

it('has a stable screen name for the main surfaces', () => {
  expect(ScreenName).toMatchObject({
    Clients: 'clients',
    Interactions: 'interactions',
    Tasks: 'tasks',
    ClientProfile: 'client_profile',
  });
});

describe('route-param guards', () => {
  it('accepts only known sheet names', () => {
    expect(isModalName(ModalName.FiltersTeams)).toBe(true);
    expect(isModalName('Some Sheet Title')).toBe(false);
    expect(isModalName(undefined)).toBe(false);
  });
});
