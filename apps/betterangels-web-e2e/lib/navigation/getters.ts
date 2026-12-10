import type { Locator, Page } from '@playwright/test';

/** The header's menu trigger; every authorized screen renders it. */
export function getNavMenuButton(page: Page): Locator {
  return page.getByTestId('nav-menu-btn');
}

export function getNavMenu(page: Page): Locator {
  return page.getByTestId('nav-menu');
}

/**
 * The menu's own close button. Matched by testID, not by its `close` label: the
 * feedback button in the same panel carries `aria-label="close"` too, so a name
 * lookup resolves to two elements.
 */
export function getNavMenuCloseButton(page: Page): Locator {
  return page.getByTestId('nav-menu-close-btn');
}

/**
 * A destination row, matched by its label inside the menu.
 *
 * Not `getByRole('button', { name })`: the row embeds an icon slot and, for
 * Profile, an avatar with its own label, so the computed name is not the label.
 * Clicking the text still fires the row's `onPress` — the pressable wraps it.
 */
export function getNavMenuLink(page: Page, label: string): Locator {
  return getNavMenu(page).getByText(label, { exact: true });
}
