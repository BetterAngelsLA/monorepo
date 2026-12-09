/**
 * Clarity's client list has a default "no search" state. One character is not
 * a useful search yet, so it stays on that default list rather than issuing a
 * separate request and flashing a different result set.
 */
export function clientSearchTermHmis(search: string): string {
  const trimmed = search.trim();

  return trimmed.length > 1 ? trimmed : '';
}
