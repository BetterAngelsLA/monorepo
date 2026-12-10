import type { Locator, Page } from '@playwright/test';

/** Only reachable with a session: the tabs layout redirects guests to `/auth`. */
export function getClientsScreen(page: Page): Locator {
  return page.getByTestId('clients-screen');
}

export function getClientsSearchInput(page: Page): Locator {
  return page.getByTestId('clients-search-input');
}

/** `ClientProfileList`'s empty view, shown when the search matches nothing. */
export function getClientsEmptyState(page: Page): Locator {
  return page.getByText('No results', { exact: true });
}
