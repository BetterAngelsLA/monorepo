import { FilePlusIcon, UploadIcon } from '@monorepo/expo/shared/icons';
import { useMemo } from 'react';
import { InteractionCreationSource } from '../analytics';
import { ClientProfilesQuery } from './ClientProfileList/__generated__/ClientProfiles.generated';
import { CreateClientInteractionBtn } from './CreateClientInteraction';
import { MainModal, MainModalActionBtnBody } from './MainModal';

interface IMainPlusModalProps {
  closeModal: () => void;
  isModalVisible: boolean;
  clientProfile: ClientProfilesQuery['clientProfiles']['results'][number];
}

export default function ClientCardModal(props: IMainPlusModalProps) {
  const { isModalVisible, closeModal, clientProfile } = props;

  const actions = useMemo(() => {
    function renderCreateInteractionBtn() {
      return (
        <CreateClientInteractionBtn
          clientProfileId={clientProfile.id}
          source={InteractionCreationSource.ClientCardMenu}
          style={{ width: '100%' }}
        >
          <MainModalActionBtnBody title="Add Interaction" Icon={FilePlusIcon} />
        </CreateClientInteractionBtn>
      );
    }

    return [
      renderCreateInteractionBtn(),
      {
        title: 'Upload Documents',
        Icon: UploadIcon,
        route: `/client/${clientProfile.id}?newTab=Docs`,
      },
    ];
  }, [clientProfile.id]);

  return (
    <MainModal
      closeButton
      vertical
      actions={actions}
      isModalVisible={isModalVisible}
      closeModal={closeModal}
      opacity={0.5}
    />
  );
}
