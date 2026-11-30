/**
 * The client screen's tabs.
 *
 * A leaf module on purpose: helpers and tests need the names without pulling in
 * `ClientTabs.tsx`, whose tab bar drags expo-router and the referral gates into
 * anything that only wanted the enum.
 */
export enum ClientViewTabEnum {
  Profile = 'Profile',
  Docs = 'Docs',
  Interactions = 'Interactions',
  Locations = 'Locations',
  Tasks = 'Tasks',
  Referrals = 'Referrals',
}

/**
 * Runtime guard for a tab arriving from a route param.
 *
 * `useLocalSearchParams` only enforces its generic at compile time; a repeated
 * or hand-edited query parameter can be an arbitrary string or an array.
 */
export function isClientViewTabEnum(
  value: unknown,
): value is ClientViewTabEnum {
  return (
    typeof value === 'string' &&
    (Object.values(ClientViewTabEnum) as string[]).includes(value)
  );
}
