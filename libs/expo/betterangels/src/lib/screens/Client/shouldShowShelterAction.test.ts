import { ClientViewTabEnum } from './clientViewTab';
import { shouldShowShelterAction } from './shouldShowShelterAction';

/**
 * The header is shared: with the referrals flag on it renders on every tab but
 * Locations, so this rule is the only thing keeping the shelter action off the
 * screens where it does not belong.
 *
 * The rollout flag is part of the rule: `ffClientFindShelterButton` off must
 * hide the pill on every tab, Profile included — that is how it is hidden today.
 */
it.each([
  [ClientViewTabEnum.Profile, true, true],
  [ClientViewTabEnum.Interactions, true, false],
  [ClientViewTabEnum.Tasks, true, false],
  [ClientViewTabEnum.Docs, true, false],
  [ClientViewTabEnum.Locations, true, false],
  [ClientViewTabEnum.Profile, false, false],
  [ClientViewTabEnum.Interactions, false, false],
])('shows on %s with the flag %s: %s', (tab, enabled, expected) => {
  expect(shouldShowShelterAction(tab, enabled)).toBe(expected);
});
