/**
 * Route to the note create screen, or `null` when the client has no Clarity id.
 *
 * Without an HMIS id there is no Clarity client to write the note against, so
 * the press must do nothing rather than open a screen that would throw. The id
 * is encoded because Clarity identifiers are opaque strings.
 */
export function noteCreateRouteHmis(
  clientId: string,
  hmisId?: string | null,
  uniqueIdentifier?: string | null
): string | null {
  if (!hmisId) {
    return null;
  }

  const params = new URLSearchParams({ clientId, clientHmisId: hmisId });

  if (uniqueIdentifier) {
    params.set('clientUniqueIdentifier', uniqueIdentifier);
  }

  return `/notes-hmis/create?${params.toString()}`;
}
