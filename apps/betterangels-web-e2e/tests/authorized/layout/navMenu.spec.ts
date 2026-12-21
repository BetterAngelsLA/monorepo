import { expect, test } from '@playwright/test';

import {
  getNavMenu,
  getNavMenuButton,
  getNavMenuCloseButton,
  getNavMenuLink,
  NAV_MENU_LINKS,
} from '../../../lib';

/**
 * The nav menu — the signed-in shell's only navigation surface. Rendered by the
 * header on every authorized screen, so it is covered once here rather than per
 * page, the way `shelter-e2e` treats its shell in `tests/layout/`.
 *
 * Under `authorized/`: the menu only exists for a signed-in user, and this spec
 * never mutates auth. Signing out lives in `tests/session/session.spec.ts`,
 * which owns the session it spends.
 */
test.describe('nav menu', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('');
    await getNavMenuButton(page).click();

    await expect(getNavMenu(page)).toBeVisible();
  });

  test('opens with the navigation links', async ({ page }) => {
    for (const { label } of NAV_MENU_LINKS) {
      await expect(getNavMenuLink(page, label)).toBeVisible();
    }

    await expect(getNavMenuLink(page, 'Log Out')).toBeVisible();
  });

  test('the close button dismisses it', async ({ page }) => {
    await getNavMenuCloseButton(page).click();

    await expect(getNavMenu(page)).toBeHidden();
  });

  for (const { label, path, targetTestId } of NAV_MENU_LINKS) {
    test(`${label} opens its page`, async ({ page }) => {
      await getNavMenuLink(page, label).click();

      // The destination's own screen ID is the real assertion — the URL only
      // proves the router ran. Both, because a screen that rendered under the
      // wrong route would pass the first alone.
      await expect(page.getByTestId(targetTestId)).toBeVisible();
      await expect(page).toHaveURL(new RegExp(`/${path}/?$`));
    });
  }
});
