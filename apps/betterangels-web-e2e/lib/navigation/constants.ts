/**
 * The nav menu's destinations, in render order. `Log Out` is not one of them:
 * it ends the session instead of navigating, so specs address it separately.
 *
 * `path` is relative to the base URL, like every other navigation in these
 * specs, so it holds under a preview's `/branches/<branch>/` prefix.
 * `targetTestId` is the destination screen's own ID — `testId` alone would read
 * as this row's ID, and the URL alone would only prove that the router ran.
 */
export const NAV_MENU_LINKS = [
  { label: 'Profile', path: 'profile', targetTestId: 'profile-screen' },
  { label: 'Tasks', path: 'tasks', targetTestId: 'tasks-screen' },
  { label: 'Settings', path: 'settings', targetTestId: 'settings-screen' },
] as const;
