import { ClientViewTabEnum } from '../screens/Client/clientViewTab';
import { ScreenName } from './events';
import { clientProfileTabScreenName, screenForSegments } from './screenNames';

describe('screenForSegments', () => {
  it('treats the tabs index as the clients screen', () => {
    expect(screenForSegments([])).toBe(ScreenName.Clients);
    expect(screenForSegments(['(tabs)', 'index'])).toBe(ScreenName.Clients);
  });

  it('maps the tab screens', () => {
    expect(screenForSegments(['interactions'])).toBe(ScreenName.Interactions);
    expect(screenForSegments(['(tabs)', 'interactions'])).toBe(
      ScreenName.Interactions,
    );
    expect(screenForSegments(['tasks'])).toBe(ScreenName.Tasks);
  });

  it('matches a route parameter without reading its value', () => {
    // Both shapes are accepted because expo-router may report `[id]` or the
    // resolved value; neither is sent, and both land on the route shape.
    expect(screenForSegments(['client', '[id]'])).toBe(
      ScreenName.ClientProfile,
    );
    expect(screenForSegments(['client', 'a-real-client-id'])).toBe(
      ScreenName.ClientProfile,
    );

    expect(screenForSegments(['note', 'a-real-note-id', 'edit'])).toBe(
      ScreenName.InteractionEdit,
    );
    expect(screenForSegments(['file', 'a-real-file-id'])).toBe(
      ScreenName.ClientDocument,
    );
  });

  it('does not confuse a create route with a detail route', () => {
    expect(screenForSegments(['note', 'create'])).toBe(
      ScreenName.InteractionCreate,
    );
    expect(screenForSegments(['clients', 'create'])).toBe(
      ScreenName.ClientCreate,
    );
    expect(screenForSegments(['notes-hmis', 'create'])).toBe(
      ScreenName.HmisNoteCreate,
    );
  });

  it('drops the group folder and a trailing index', () => {
    expect(screenForSegments(['(private-screens)', 'settings'])).toBe(
      ScreenName.Settings,
    );
    expect(screenForSegments(['(private-screens)', 'settings', 'index'])).toBe(
      ScreenName.Settings,
    );
    expect(
      screenForSegments(['(private-screens)', 'clients', '[id]', 'relations']),
    ).toBe(ScreenName.ClientRelations);
  });

  it('names the settings sub-screens, including the dev-only one', () => {
    expect(screenForSegments(['(private-screens)', 'settings', 'about'])).toBe(
      ScreenName.SettingsAbout,
    );
    // `__DEV__`-only in the app, but it is a route: without an entry it would
    // be counted as an unknown screen rather than as itself.
    expect(
      screenForSegments(['(private-screens)', 'settings', 'hmis-rest']),
    ).toBe(ScreenName.SettingsHmisRest);
  });

  it('fails closed for a route this list does not know', () => {
    expect(screenForSegments(['some', 'new', 'route'])).toBe(ScreenName.Other);
    // An identifier must never become the screen name.
    expect(screenForSegments(['some', 'a-real-client-id'])).not.toContain(
      'a-real-client-id',
    );
  });

  it('reports the not-found route as other, not as a screen of its own', () => {
    // expo-router reports the not-found route as `+not-found` segments but
    // leaves the pathname as the URL that was tried, so the tracker's lookup
    // never sees the `+not-found` pattern. An unmatched URL is `other` — the
    // documented fail-closed answer — which is why the screen name was removed
    // rather than mapped.
    expect(screenForSegments(['+not-found'])).toBe(ScreenName.Other);
  });
});

describe('clientProfileTabScreenName', () => {
  it('puts the tab in the screen name shown by PostHog', () => {
    expect(clientProfileTabScreenName(ClientViewTabEnum.Interactions)).toBe(
      'client_profile/interactions',
    );
    expect(clientProfileTabScreenName(ClientViewTabEnum.Tasks)).toBe(
      'client_profile/tasks',
    );
    expect(clientProfileTabScreenName(ClientViewTabEnum.Profile)).toBe(
      'client_profile/profile',
    );
  });
});
