import { useAtom } from 'jotai';
import { useCallback } from 'react';
import { useActiveOrgId, useUser } from '../../../hooks';
import { userPreferencesAtomFamily } from '../atoms/userPreferencesAtomFamily';

/**
 * The active organization's saved default team.
 *
 * A team belongs to an organization, so the preference is keyed by the active
 * organization rather than stored once per user. Switching organizations reads
 * that organization's default (or none), never a team left behind by the
 * previous one.
 *
 * This is the stored value. A caller that can apply it as a default should use
 * `useValidatedTeamPreference`, which drops an id that is no longer in the
 * organization's team list.
 */
export function useUserTeamPreference() {
  const { user } = useUser();
  const organizationId = useActiveOrgId();

  if (!user) {
    throw new Error('[useUserTeamPreference] user missing.');
  }

  const [preferences, setPreferences] = useAtom(
    userPreferencesAtomFamily(user.id),
  );
  const teamId = organizationId
    ? (preferences.teamIdsByOrganization?.[organizationId] ?? null)
    : null;

  const setTeamId = useCallback(
    (nextTeamId: string | null) => {
      if (!organizationId) return;

      setPreferences((previous) => ({
        ...previous,
        teamIdsByOrganization: {
          ...(previous.teamIdsByOrganization ?? {}),
          [organizationId]: nextTeamId,
        },
      }));
    },
    [organizationId, setPreferences],
  );

  return [teamId, setTeamId] as const;
}
