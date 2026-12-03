import { useMutation } from '@apollo/client/react';
import { getOperationInfoAsString } from '@monorepo/ba-platform';
import { useRouter } from 'expo-router';
import { Dispatch, SetStateAction } from 'react';
import {
  ClientProfileSectionEnum,
  getViewClientProfileRoute,
} from '../../../../../../lib/screenRouting';
import { useSnackbar } from '../../../../../hooks';
import { ClientProfileDocument } from '../../../../Client/__generated__/Client.generated';
import { DeleteButton } from '../DeleteButton';
import { DeleteClientHouseholdMemberDocument } from './__generated__/deleteHouseholdMember.generated';
import { deleteClientHouseholdMemberMeta } from './__generated__/deleteHouseholdMember_meta.generated';

const deleteableItemName = 'Household Member';

type TProps = {
  relationId: string;
  clientProfileId: string;
  disabled?: boolean;
  setIsLoading?: Dispatch<SetStateAction<boolean>>;
};

export function HouseholdMemeberDeleteBtn(props: TProps) {
  const { clientProfileId, disabled, relationId, setIsLoading } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();

  const [deleteHouseholdMember, { loading }] = useMutation(
    DeleteClientHouseholdMemberDocument,
  );

  const onDelete = async () => {
    try {
      setIsLoading && setIsLoading(true);

      const response = await deleteHouseholdMember({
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

      const result = response.data?.deleteClientHouseholdMember;

      // A refusal is returned as `OperationInfo` in `data`, not thrown, so
      // without this the failed delete navigated away as if it had succeeded.
      if (
        result?.__typename !== deleteClientHouseholdMemberMeta.successTypename
      ) {
        const opInfo = getOperationInfoAsString(
          response,
          deleteClientHouseholdMemberMeta.operationKey,
        );

        throw new Error(opInfo ?? 'Unexpected response from the server.');
      }

      const returnRoute = getViewClientProfileRoute({
        id: clientProfileId,
        openCard: ClientProfileSectionEnum.Household,
      });

      router.replace(returnRoute);
    } catch (e) {
      console.error('Error deleting Household Member:', e);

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
      deleteableItemNameBody={deleteableItemName.toLowerCase()}
      onDelete={onDelete}
    />
  );
}
