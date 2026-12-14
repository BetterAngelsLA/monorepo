import { atom } from 'jotai';
import { atomFamily } from 'jotai-family';
import { userPreferencesAtomFamily } from './userPreferencesAtomFamily';

type TTeamPreferenceScope = {
  userId: string;
  organizationId: string | null;
};

const sameScope = (a: TTeamPreferenceScope, b: TTeamPreferenceScope) =>
  a.userId === b.userId && a.organizationId === b.organizationId;

export const userPreferencesTeamAtomFamily = atomFamily(
  ({ userId, organizationId }: TTeamPreferenceScope) => {
    const preferencesAtom = userPreferencesAtomFamily(userId);

    return atom(
      (get) => {
        if (!organizationId) return null;

        return (
          get(preferencesAtom).teamIdsByOrganization?.[organizationId] ?? null
        );
      },
      (_get, set, nextTeamId: string | null) => {
        if (!organizationId) return;

        set(preferencesAtom, (prev) => ({
          ...prev,
          teamIdsByOrganization: {
            ...(prev.teamIdsByOrganization ?? {}),
            [organizationId]: nextTeamId,
          },
        }));
      },
    );
  },
  sameScope,
);
