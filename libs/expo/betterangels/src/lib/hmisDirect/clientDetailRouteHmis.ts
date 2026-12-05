/**
 * Where to go after a client exists in Clarity.
 *
 * The Clarity-backed screen, not `/client/{id}`: that one reads through the
 * backend bridge, which holds no HMIS credentials after a device login, so it
 * opens an error right after a successful create. The id is the Clarity id —
 * the local row's pk means nothing to the other environment.
 */
export function clientDetailRouteHmis(clarityClientId: string): string {
  return `/hmis-direct-client/${encodeURIComponent(clarityClientId)}`;
}
