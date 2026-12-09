import { ClientViewTabEnum } from './clientViewTab';

/**
 * Whether the shelter action belongs on this tab, given the rollout flag.
 *
 * Profile only: with the referrals flag on, the client header also renders on
 * Interactions, Tasks and Docs, where a shelter action is noise rather than a
 * client-level fact.
 *
 * The flag (`ffClientFindShelterButton`) defaults off, so the pill is hidden
 * until the shelter handoff is turned on for an account. Pulled out of the
 * screen so the rule can be asserted without mounting it.
 */
export function shouldShowShelterAction(
  tab: ClientViewTabEnum,
  enabled: boolean,
): boolean {
  return enabled && tab === ClientViewTabEnum.Profile;
}
