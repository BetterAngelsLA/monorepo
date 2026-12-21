import { expect, test } from '@playwright/test';

import {
  assertSignedIn,
  getNavMenuButton,
  getNavMenuLink,
  hasE2eUserCredentials,
  signIn,
} from '../../lib';

/**
 * The session lifecycle end to end: a real sign-in through the form, then the
 * nav menu's sign-out. One test, because sign-out necessarily starts from a
 * signed-in user.
 *
 * `session/`: this spec creates the session it spends, rather than starting
 * from the `authorized/` fixture. Signing out is a server-side event — the
 * mutation (`accounts/schema.py` → `logout`) calls Django's `auth.logout`,
 * which flushes the session — so spending the shared fixture here would sign
 * every other authorized spec out mid-run.
 *
 * The account is a named, TOS-accepted, outreach-authorized caseworker in an
 * organization — see `lib/framework/auth/signIn.ts`.
 */
// A skip, not a failure: fork PRs receive no secrets, and a local run without
// `.env.local` has no account to sign in with.
// eslint-disable-next-line playwright/no-skipped-test
test.skip(!hasE2eUserCredentials, 'set user credentials to run this spec');

test('signs in and then signs out', async ({ page }) => {
  // Exactly one, asserted below: signing in collapses the stack
  // (`router.dismissAll()` in `SignInContainer`), so a second landing screen
  // would mean the stale one is back and the spec should fail, not filter it.
  const landingScreen = page.getByTestId('landing-screen');

  // First: confirm we're signed-out to start
  await page.goto('');

  await expect(page).toHaveURL(/\/auth\/?$/);
  await expect(landingScreen).toBeVisible();

  // Then sign-in
  await signIn(page);

  // A round trip to the API — a cold one on the first request after a deploy —
  // that also fails loudly if the account still triggers the consent sheet.
  await assertSignedIn(page);

  // Signing in collapses the stack, so the signed-out landing screen should be
  // gone rather than left stale behind the signed-in UI.
  await expect(landingScreen).toHaveCount(0);

  // Then sign-out
  await getNavMenuButton(page).click();
  await getNavMenuLink(page, 'Log Out').click();

  // Confirm we're on landing page, with no stale copy still mounted behind it
  await expect(landingScreen).toHaveCount(1);
  await expect(landingScreen).toBeVisible();

  // Confirm we can't navigate to a private page
  await page.goto('tasks');

  await expect(page).toHaveURL(/\/auth\/?$/);
  await expect(landingScreen).toBeVisible();
});
