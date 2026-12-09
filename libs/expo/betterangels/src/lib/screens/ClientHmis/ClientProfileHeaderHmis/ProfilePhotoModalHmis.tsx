import { ViewIcon, WFEdit } from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { BaseModal, ImageViewer } from '@monorepo/expo/shared/ui-components';
import { useEffect, useState } from 'react';
import { InteractionManager, StyleSheet, View } from 'react-native';
import {
  MainModal,
  MainModalActionBtn,
} from '../../../ui-components/MainModal';

interface ProfilePhotoModalHmisProps {
  closeModal: () => void;
  isModalVisible: boolean;
  imageUrl: string | null;
  headers?: Record<string, string> | null;
  onAddOrChangePhoto?: () => void;
}

export function ProfilePhotoModalHmis({
  isModalVisible,
  closeModal,
  imageUrl,
  headers,
  onAddOrChangePhoto,
}: ProfilePhotoModalHmisProps) {
  const [isViewerOpen, setIsViewerOpen] = useState(false);

  useEffect(() => {
    if (!isModalVisible) {
      setIsViewerOpen(false);
    }
  }, [isModalVisible]);

  const handleViewImagePress = () => {
    setIsViewerOpen(true);
  };

  const handleAddOrChangePhoto = () => {
    closeModal();
    // Wait for the modal dismissal animation instead of guessing a delay.
    InteractionManager.runAfterInteractions(() => onAddOrChangePhoto?.());
  };

  const viewActionNode = imageUrl ? (
    <MainModalActionBtn
      key="view-action"
      title="View image"
      Icon={ViewIcon}
      onPress={handleViewImagePress}
    />
  ) : null;

  const addOrChangeActionNode = onAddOrChangePhoto ? (
    <MainModalActionBtn
      key="add-change-action"
      title="Add / Change photo"
      Icon={WFEdit}
      onPress={handleAddOrChangePhoto}
    />
  ) : null;

  const ACTIONS = [viewActionNode, addOrChangeActionNode].filter(Boolean);

  return (
    <>
      {!isViewerOpen && (
        <MainModal
          closeButton
          vertical
          actions={ACTIONS}
          isModalVisible={isModalVisible}
          closeModal={() => {
            setIsViewerOpen(false);
            closeModal();
          }}
          opacity={0.5}
        />
      )}

      <BaseModal
        title="Profile Photo"
        isOpen={isViewerOpen}
        onClose={() => {
          setIsViewerOpen(false);
          closeModal();
        }}
        variant="fullscreen"
      >
        <View style={styles.viewerContainer}>
          {imageUrl ? (
            <ImageViewer url={imageUrl} headers={headers ?? undefined} />
          ) : null}
        </View>
      </BaseModal>
    </>
  );
}

const styles = StyleSheet.create({
  viewerContainer: {
    flex: 1,
  },
  headerStyle: {
    backgroundColor: Colors.BRAND_DARK_BLUE,
  },
});
