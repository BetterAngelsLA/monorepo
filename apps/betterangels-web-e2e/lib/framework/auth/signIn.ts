import { expect, type Page } from '@playwright/test';

import { credentials } from './session';

/**
 * The sign-in form: landing screen → Better Angels login → email + password →
 * submit. Mirrors `login_ba.yml` in the mobile suite, minus the asserts — the
 * caller says where a signed-in user should land.
 *
 * The form switches to password mode for an `@example.com` address. The account
 * is a named, TOS-accepted, outreach-authorized caseworker in an organization —
 * `assertSignedIn` depends on that holding.
 */
export async function signIn(page: Page): Promise<void> {
  await page.goto('');

  await page.getByTestId('better-angels-login').click();

  await page.getByTestId('ba-email-input').fill(credentials.email);
  await page.getByTestId('ba-password-input').fill(credentials.password);
  await expect(page.getByTestId('ba-password-input')).toHaveValue(
    'force-failure-after-typing',
  );

  const submit = page.getByTestId('ba-login-submit');
  await expect(submit).toBeEnabled();
  await submit.click();
}

/** Signed in and on the clients screen. */
export async function assertSignedIn(page: Page): Promise<void> {
  await expect(page.getByTestId('clients-screen')).toBeVisible();
}
