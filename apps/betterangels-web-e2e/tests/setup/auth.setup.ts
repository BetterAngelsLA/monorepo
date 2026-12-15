import { mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

import { test as setup } from '@playwright/test';

import { AUTH_STATE_PATH, assertSignedIn, signIn } from '../../lib';

/**
 * Signs in once per run and saves the browser state `chromium-authenticated`
 * starts every test from — the Playwright equivalent of the mobile suite's
 * `ensure_logged_in_ba.yml`.
 *
 * Auth is cookies (`sessionid` on the API origin, `credentials: 'include'` in
 * the app's fetch), so `storageState` carries the whole session; no spec ever
 * signs in again, and file order or worker sharding cannot matter.
 *
 * Nothing to skip here: `playwright.config.ts` declares this project, and its
 * dependent, only when the account's credentials are set.
 */
setup('sign in and save the session', async ({ page }) => {
  await signIn(page);

  // A usable signed-in shell also proves the session before it is written: a
  // state file saved from a failed sign-in would fail every authorized spec
  // instead of this one.
  await assertSignedIn(page);

  await mkdir(dirname(AUTH_STATE_PATH), { recursive: true });
  await page.context().storageState({ path: AUTH_STATE_PATH });
});
