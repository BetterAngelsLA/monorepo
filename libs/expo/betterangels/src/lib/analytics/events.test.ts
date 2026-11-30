import { AnalyticsEvent, ScreenName } from './events';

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

it('drops every attribute value to snake_case', () => {
  const values = [...Object.values(ScreenName)];

  for (const value of values) {
    expect(value).toMatch(/^[a-z][a-z0-9]*(_[a-z0-9]+)*$/);
  }
});

it('has a stable screen name for the main surfaces', () => {
  expect(ScreenName).toMatchObject({
    Clients: 'clients',
    Interactions: 'interactions',
    Tasks: 'tasks',
    ClientProfile: 'client_profile',
  });
});
