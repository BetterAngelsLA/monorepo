import type { Locator, Page } from '@playwright/test';

/** Only reachable with a session: the tabs layout redirects guests to `/auth`. */
export function getClientsScreen(page: Page): Locator {
  return page.getByTestId('clients-screen');
}

export function getClientsSearchInput(page: Page): Locator {
  return page.getByTestId('clients-search-input');
}

/**
 * Client cards in the list; any match means the account has clients. A client
 * with no `firstName` renders the bare `client-card` ID (toTestId drops empty
 * segments), so match both forms.
 */
export function getClientsCards(page: Page): Locator {
  return page.locator(
    '[data-testid="client-card"], [data-testid^="client-card-"]',
  );
}

/** `ClientProfileList`'s empty view, shown when the search matches nothing. */
export function getClientsEmptyState(page: Page): Locator {
  return page.getByText('No results', { exact: true });
}
