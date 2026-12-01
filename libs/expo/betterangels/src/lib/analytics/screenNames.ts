import type { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { ScreenName, toAnalyticsValue } from './events';

/**
 * Route shapes to screen names.
 *
 * Segments are matched, never sent. A parameter is `*`: whether expo-router
 * reports `[id]` or the resolved value, both land on the same route shape and
 * the id stays out of the event. Anything not listed is `other`, so a route
 * added later is under-counted rather than leaking a path.
 */
const SCREEN_ROUTES: ReadonlyArray<{
  pattern: readonly string[];
  screen: ScreenName;
}> = [
  { pattern: [], screen: ScreenName.Clients },
  { pattern: ['interactions'], screen: ScreenName.Interactions },
  { pattern: ['tasks'], screen: ScreenName.Tasks },

  { pattern: ['client', '*'], screen: ScreenName.ClientProfile },
  { pattern: ['clients', 'create'], screen: ScreenName.ClientCreate },
  { pattern: ['clients', '*', 'edit'], screen: ScreenName.ClientEdit },
  {
    pattern: ['clients', '*', 'relations', 'add'],
    screen: ScreenName.ClientRelationCreate,
  },
  {
    pattern: ['clients', '*', 'relations', '*', 'edit'],
    screen: ScreenName.ClientRelationEdit,
  },
  {
    pattern: ['clients', '*', 'relations'],
    screen: ScreenName.ClientRelations,
  },

  { pattern: ['note', 'create'], screen: ScreenName.InteractionCreate },
  { pattern: ['note', '*', 'edit'], screen: ScreenName.InteractionEdit },
  { pattern: ['note', '*'], screen: ScreenName.InteractionDetail },
  { pattern: ['task', '*'], screen: ScreenName.TaskDetail },
  { pattern: ['file', '*'], screen: ScreenName.ClientDocument },

  { pattern: ['find-shelter'], screen: ScreenName.FindShelter },
  { pattern: ['profile'], screen: ScreenName.Profile },
  { pattern: ['public-note'], screen: ScreenName.PublicNote },
  { pattern: ['settings'], screen: ScreenName.Settings },
  { pattern: ['settings', 'about'], screen: ScreenName.SettingsAbout },
  {
    // `__DEV__`-only in the app (the settings row is gated), but it is a real
    // route: mapping it keeps `other` meaning "a route we do not know".
    pattern: ['settings', 'hmis-rest'],
    screen: ScreenName.SettingsHmisRest,
  },
  { pattern: ['settings', 'location'], screen: ScreenName.SettingsLocation },
  { pattern: ['settings', 'team'], screen: ScreenName.SettingsTeam },
  { pattern: ['user-profile', 'edit'], screen: ScreenName.UserProfileEdit },
  { pattern: ['welcome'], screen: ScreenName.Welcome },
  { pattern: ['sign-in'], screen: ScreenName.SignIn },
  { pattern: ['auth'], screen: ScreenName.Auth },

  { pattern: ['notes-hmis'], screen: ScreenName.HmisNotes },
  { pattern: ['notes-hmis', 'create'], screen: ScreenName.HmisNoteCreate },
  { pattern: ['notes-hmis', '*', 'edit'], screen: ScreenName.HmisNoteEdit },
  { pattern: ['notes-hmis', '*'], screen: ScreenName.HmisNoteDetail },
  { pattern: ['hmis-file', '*'], screen: ScreenName.HmisDocument },
  { pattern: ['hmis-prod-client', '*'], screen: ScreenName.HmisProdClient },

  { pattern: ['modal'], screen: ScreenName.Modal },
  { pattern: ['modal-screen'], screen: ScreenName.Modal },
];

/**
 * The screen for the route segments expo-router reports.
 *
 * Group folders (`(tabs)`, `(private-screens)`) are not part of the URL and are
 * dropped, as is a trailing `index`, so `/`, `(tabs)/index` and `/settings`
 * report as the surfaces a worker sees.
 */
export function screenForSegments(segments: readonly string[]): ScreenName {
  const route = segments.filter(
    (segment) => segment.length > 0 && !segment.startsWith('('),
  );

  if (route[route.length - 1] === 'index') {
    route.pop();
  }

  const match = SCREEN_ROUTES.find(
    ({ pattern }) =>
      pattern.length === route.length &&
      pattern.every((part, index) => part === '*' || part === route[index]),
  );

  return match?.screen ?? ScreenName.Other;
}

/**
 * The screen name for a client-profile tab visit.
 *
 * `$screen_name` is what PostHog's URL / SCREEN column reads, so the tab has to
 * be part of the name rather than only a custom `tab` property. The route itself
 * is still the bare `client_profile` from `screen_viewed`.
 */
export function clientProfileTabScreenName(tab: ClientViewTabEnum): string {
  return `${ScreenName.ClientProfile}/${toAnalyticsValue(tab)}`;
}
