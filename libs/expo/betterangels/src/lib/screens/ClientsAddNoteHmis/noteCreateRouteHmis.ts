/**
 * Route to the note create screen, or `null` when the client has no Clarity id.
 *
<<<<<<< HEAD
 * The Clarity id is the only identifier the route needs: the note, its
 * location, its services and its tasks all name the client that way, and the
 * local row is a link the backend can find or create from it. Ids are encoded
 * because Clarity identifiers are opaque strings.
 */
export function noteCreateRouteHmis(hmisId?: string | null): string | null {
=======
 * Without an HMIS id there is no Clarity client to write the note against, so
 * the press must do nothing rather than open a screen that would throw. The id
 * is encoded because Clarity identifiers are opaque strings.
 */
export function noteCreateRouteHmis(
  clientId: string,
  hmisId?: string | null
): string | null {
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
  if (!hmisId) {
    return null;
  }

<<<<<<< HEAD
  return `/notes-hmis/create?clientHmisId=${encodeURIComponent(hmisId)}`;
=======
  return `/notes-hmis/create?clientId=${clientId}&clientHmisId=${encodeURIComponent(
    hmisId
  )}`;
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
}
