/** Which screen the clients tab shows. */
export type THomeScreenHmis =
  | 'hmisNoteClientPicker'
  | 'interactionFlow'
  | 'hmisClients'
  | 'clients';

/**
 * The clients tab's routing decision.
 *
 * "Add note" arrives as this same route with `createInteraction`, so that
 * branch wins — for an HMIS user it opens the Clarity-backed picker, for a
 * BetterAngels user the regular interaction flow.
 *
 * An HMIS session always lands on the Clarity client search: there is no
 * feature flag in front of it, because the local client table holds links only
 * and cannot answer a search.
 */
export function resolveHomeScreenHmis({
  hasCreateInteraction,
  isHmisUser,
}: {
  hasCreateInteraction: boolean;
  isHmisUser: boolean;
}): THomeScreenHmis {
  if (hasCreateInteraction) {
    return isHmisUser ? 'hmisNoteClientPicker' : 'interactionFlow';
  }

  return isHmisUser ? 'hmisClients' : 'clients';
}
