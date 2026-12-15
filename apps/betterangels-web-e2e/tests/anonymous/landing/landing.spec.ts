import { expect, test } from '@playwright/test';

/**
 * The landing screen an unauthenticated visitor gets: the tabs layout redirects
 * `/` to it while there is no session.
 */
test('an unauthenticated visitor lands on the auth screen', async ({
  page,
}) => {
  await page.goto('');

  await expect(page.getByTestId('landing-screen')).toBeVisible();
});
