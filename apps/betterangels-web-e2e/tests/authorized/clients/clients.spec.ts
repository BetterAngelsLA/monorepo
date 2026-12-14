import { expect, test } from '@playwright/test';

import {
  getClientsEmptyState,
  getClientsScreen,
  getClientsSearchInput,
} from '../../../lib';

/**
 * The clients screen as the signed-in caseworker sees it. Under `authorized/`,
 * so the `chromium-authenticated` project seeds every test with the session the
 * `setup` project saved — no spec signs in itself.
 */
test('a search nothing matches shows the empty state', async ({ page }) => {
  // The tabs layout redirects to `/auth` without a user, so reaching this
  // screen is itself the authentication assertion.
  await page.goto('');

  await expect(getClientsScreen(page)).toBeVisible();

  // The empty state must not already be showing, otherwise this passes even when
  // the search does nothing (e.g. an environment that has zero clients).
  await expect(getClientsEmptyState(page)).toBeHidden();

  // Deliberately unmatchable, so the expectation does not depend on this
  // environment's client data — unlike the Maestro flow, which searches by name.
  await getClientsSearchInput(page).fill('no-client-by-this-name');

  await expect(getClientsEmptyState(page)).toBeVisible();
});
