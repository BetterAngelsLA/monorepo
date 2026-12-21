/**
 * Entry point for reusable test code — what specs import instead of restating.
 * Never collected: `testDir` scopes the runner to `tests/`, and `testMatch` to
 * `*.spec.ts`.
 *
 * Mirrors `.maestro/lib/` in the mobile suite: concern folders, each with its
 * own `index.ts`, no specs.
 *
 *   - `framework/` — `VIEWPORTS`, and `auth/`: the account's credentials, the
 *     saved session the authenticated project starts from, and `signIn`
 *   - `navigation/` — the nav menu: `NAV_MENU_LINKS` and the locators that open,
 *     close and drive it
 *   - `screens/` — one folder per screen: `clients/` locates what specs assert
 */
export * from './framework';
export * from './navigation';
export * from './screens';
