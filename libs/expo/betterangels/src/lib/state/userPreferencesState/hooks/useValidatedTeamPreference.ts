import { useOrgTeams } from '../../../hooks';
import { useUserTeamPreference } from './useUserTeamPreference';

export type TValidatedTeamPreference = {
  /** The saved team, but only once the org's team list confirms it. */
  teamId: string | null;
  /** Whether the saved id (if any) has been checked against the team list. */
  isResolved: boolean;
};

/**
 * The active organization's saved default team, checked against its roster.
 *
 * The stored preference survives a team being deleted, and a Picker hides an
 * id it cannot find instead of clearing it, so a form would look empty while
 * still sending the stale id. Return the saved team only when the resolved
 * team list contains it; otherwise return null. Inactive teams count as valid
 * because the backend allows them in their own organization.
 *
 * Callers that seed a form default must wait for `isResolved`: a null before
 * then means "not known yet", not "no default".
 */
export function useValidatedTeamPreference(): TValidatedTeamPreference {
  const [savedTeamId] = useUserTeamPreference();
  const hasSavedTeam = savedTeamId !== null;
  const { teams, loading, isIdle, error } = useOrgTeams({
    skip: !hasSavedTeam,
  });
  const isResolved = !hasSavedTeam || (!loading && !isIdle && !error);
  const teamId =
    hasSavedTeam && isResolved && teams.some((team) => team.id === savedTeamId)
      ? savedTeamId
      : null;

  return { teamId, isResolved };
}
