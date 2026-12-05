import { useMutation } from '@apollo/client/react';
import { useCallback } from 'react';
import { CreateClientProfileHmisDocument } from '../../screens/CreateClientProfileHmis/__generated__/createClientHmis.generated';

export type THmisClientLink = { id: string };

/**
 * Link a Clarity client to a local row, returning that row.
 *
 * The backend keeps the link only — the client's values stay in Clarity — and
 * the mutation is idempotent on `hmisId`, so a retry reuses the row. Returns
 * `null` when the backend answered with `OperationInfo` instead of a profile.
 */
export function useLinkHmisClientHmis() {
  const [createHmisClientProfile] = useMutation(
    CreateClientProfileHmisDocument,
    { errorPolicy: 'all' }
  );

  return useCallback(
    async (
      hmisId: string,
      uniqueIdentifier: string
    ): Promise<THmisClientLink | null> => {
      const { data } = await createHmisClientProfile({
        variables: { data: { hmisId, uniqueIdentifier } },
      });

      const profile = data?.createHmisClientProfile;

      if (!profile || !('id' in profile)) {
        return null;
      }

      return { id: profile.id };
    },
    [createHmisClientProfile]
  );
}
