import { expect, test } from '@playwright/test';

import {
  getClientsCards,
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

  // The empty state can only be attributed to the search if there were clients
  // to begin with — otherwise a zero-client environment passes regardless.
  await expect(
    getClientsCards(page),
    'precondition: this account has no clients to search',
  ).not.toHaveCount(0);

  // Deliberately unmatchable, so the result depends only on the filter
  // working, not on which clients this environment has.
  await getClientsSearchInput(page).fill('no-client-by-this-name');

  await expect(getClientsEmptyState(page)).toBeVisible();
});
