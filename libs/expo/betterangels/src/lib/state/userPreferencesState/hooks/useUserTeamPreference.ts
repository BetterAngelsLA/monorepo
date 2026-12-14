import { useAtom } from 'jotai';
import { useActiveOrgId, useUser } from '../../../hooks';
import { userPreferencesTeamAtomFamily } from '../atoms/userPreferencesTeamAtomFamily';

/**
 * The active organization's saved default team.
 *
 * A team belongs to an organization, so the preference is keyed by the active
 * organization rather than stored once per user. Switching organizations reads
 * that organization's default (or none), never a team left behind by the
 * previous one.
 */
export function useUserTeamPreference() {
  const { user } = useUser();
  const organizationId = useActiveOrgId();

  if (!user) {
    throw new Error('[useUserTeamPreference] user missing.');
  }

  return useAtom(
    userPreferencesTeamAtomFamily({
      userId: user.id,
      organizationId,
    }),
  );
}
