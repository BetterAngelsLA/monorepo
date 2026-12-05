/**
 * Where to go after a client exists in Clarity.
 *
 * `/client/{id}` switches on `isHmisUser`: an HMIS session gets the
 * Clarity-backed client screen (`ClientHmis`, with the profile, docs,
 * interactions, locations and tasks tabs), a BA session gets the local client.
 * The id is the Clarity id — the local row's pk means nothing to the other
 * environment.
 */
export function clientDetailRouteHmis(clarityClientId: string): string {
  return `/client/${encodeURIComponent(clarityClientId)}`;
}
