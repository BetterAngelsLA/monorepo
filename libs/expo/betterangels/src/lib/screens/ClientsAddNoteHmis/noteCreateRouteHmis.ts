/**
 * Route to the note create screen, or `null` when the client has no Clarity id.
 *
 * The Clarity id is the only identifier the route needs: the note, its
 * location, its services and its tasks all name the client that way, and the
 * local row is a link the backend can find or create from it. Ids are encoded
 * because Clarity identifiers are opaque strings.
 */
export function noteCreateRouteHmis(hmisId?: string | null): string | null {
  if (!hmisId) {
    return null;
  }

  return `/notes-hmis/create?clientHmisId=${encodeURIComponent(hmisId)}`;
}
