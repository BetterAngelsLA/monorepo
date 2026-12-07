import { useMutation } from '@apollo/client/react';
import { getOperationInfoAsString } from '@monorepo/ba-platform';
import { useRouter } from 'expo-router';
import { Dispatch, SetStateAction } from 'react';
import { useSnackbar } from '../../../../../hooks';
import {
  ClientProfileSectionEnum,
  getViewClientProfileRoute,
} from '../../../../../screenRouting';
import { ClientProfileDocument } from '../../../../Client/__generated__/Client.generated';
import { DeleteButton } from '../DeleteButton';
import { DeleteHmisProfileDocument } from './__generated__/deleteHmisProfile.generated';
import { deleteHmisProfileMeta } from './__generated__/deleteHmisProfile_meta.generated';

const deleteableItemName = 'HMIS ID';

type TProps = {
  relationId: string;
  clientProfileId: string;
  disabled?: boolean;
  setIsLoading?: Dispatch<SetStateAction<boolean>>;
};

export function HmisProfileDeleteBtn(props: TProps) {
  const { clientProfileId, disabled, relationId, setIsLoading } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();

  const [deleteHmisProfile, { loading }] = useMutation(
    DeleteHmisProfileDocument,
  );

  const onDelete = async () => {
    try {
      setIsLoading && setIsLoading(true);

      const response = await deleteHmisProfile({
        variables: {
          id: relationId,
        },
        refetchQueries: [
          {
            query: ClientProfileDocument,
            variables: {
              id: clientProfileId,
            },
          },
        ],
      });

      const result = response.data?.deleteHmisProfile;

      // A refusal is returned as `OperationInfo` in `data`, not thrown, so
      // without this the failed delete navigated away as if it had succeeded.
      if (result?.__typename !== deleteHmisProfileMeta.successTypename) {
        const opInfo = getOperationInfoAsString(
          response,
          deleteHmisProfileMeta.operationKey,
        );

        throw new Error(opInfo ?? 'Unexpected response from the server.');
      }

      const returnRoute = getViewClientProfileRoute({
        id: clientProfileId,
        openCard: ClientProfileSectionEnum.HmisIds,
      });

      router.replace(returnRoute);
    } catch (e) {
      console.error('Error deleting HMIS ID:', e);

      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });
    } finally {
      setIsLoading && setIsLoading(false);
    }
  };

  return (
    <DeleteButton
      disabled={loading || disabled}
      deleteableItemName={deleteableItemName}
      onDelete={onDelete}
    />
  );
}
