/**
 * Route to the note create screen, or `null` when the client has no Clarity id.
 *
 * The Clarity id is the only identifier the route needs: the note, its
 * location, its services and its tasks all name the client that way, and the
 * local row is a link the backend can find or create from it. Ids are encoded
 * because Clarity identifiers are opaque strings.
 */
<<<<<<< HEAD
export function noteCreateRouteHmis(hmisId?: string | null): string | null {
=======
export function noteCreateRouteHmis(
  clientId: string,
  hmisId?: string | null,
  uniqueIdentifier?: string | null
): string | null {
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
  if (!hmisId) {
    return null;
  }

<<<<<<< HEAD
  return `/notes-hmis/create?clientHmisId=${encodeURIComponent(hmisId)}`;
=======
  const params = new URLSearchParams({ clientId, clientHmisId: hmisId });

  if (uniqueIdentifier) {
    params.set('clientUniqueIdentifier', uniqueIdentifier);
  }

  return `/notes-hmis/create?${params.toString()}`;
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
}
