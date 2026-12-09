import {
  incrementClientPhotoVersion,
  ReactNativeFile,
} from '@monorepo/expo/shared/clients';
import { WFEdit } from '@monorepo/expo/shared/icons';
import { Spacings } from '@monorepo/expo/shared/static';
import { Avatar, MediaPicker } from '@monorepo/expo/shared/ui-components';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSnackbar } from '../../../hooks';
import { HMIS_QUERY_KEY_ROOT } from '../../../hmisDirect/api/constants';
import { useHmisApiClient } from '../../../hmisDirect/hooks';
import { ProfilePhotoModalHmis } from './ProfilePhotoModalHmis';

interface ProfilePhotoUploaderHmisProps {
  clientId: string;
  imageUrl: string | null;
  headers?: Record<string, string> | null;
}

type ModalType = 'picker' | 'profile' | null;

function buildFormData(file: ReactNativeFile): FormData {
  const formData = new FormData();
  formData.append('FileForm[uploadedFile]', file as unknown as Blob);
  return formData;
}

export function ProfilePhotoUploaderHmis({
  clientId,
  imageUrl,
  headers,
}: ProfilePhotoUploaderHmisProps) {
  const [modalType, setModalType] = useState<ModalType>(null);
  const [uploading, setUploading] = useState(false);
  const { showSnackbar } = useSnackbar();
  const { apiClient } = useHmisApiClient();
  const queryClient = useQueryClient();

  const handleUpload = async (file: ReactNativeFile) => {
    // No upload session: this flow is modal and blocking, with the avatar
    // spinner as its progress and a snackbar as its failure. Registering it
    // in the background-upload store only ever put a phantom row in the
    // global progress bar for work the user was already watching.
    setUploading(true);

    try {
      const formData = buildFormData(file);
      await apiClient.uploadClientPhoto(clientId, formData);
      // The profile is a Clarity-backed react-query now, not an Apollo one.
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: [HMIS_QUERY_KEY_ROOT, 'client'],
        }),
        // The clients list and picker cache the search rows; refetch them so a
        // changed avatar is rendered without waiting for a search or remount.
        queryClient.invalidateQueries({
          queryKey: [HMIS_QUERY_KEY_ROOT, 'searchClients'],
        }),
      ]);
      incrementClientPhotoVersion(clientId);
      setModalType(null);
    } catch {
      showSnackbar({
        message: 'Error uploading profile photo.',
        type: 'error',
      });
      setModalType(null);
    } finally {
      setUploading(false);
      setModalType(null);
    }
  };

  const handleAvatarPress = () => {
    setModalType('profile');
  };

  const handleAddOrChangePhoto = () => {
    setModalType('picker');
  };

  const isPickerOpen = modalType === 'picker';
  const isProfileOpen = modalType === 'profile';

  return (
    <>
      <Pressable
        testID="hmis-profile-photo-uploader"
        onPress={handleAvatarPress}
        accessibilityRole="button"
        accessibilityHint={
          imageUrl ? 'view profile photo options' : 'update profile photo'
        }
      >
        <View style={{ position: 'relative' }}>
          <Avatar
            loading={uploading}
            size="xl"
            mr="xs"
            imageUrl={imageUrl}
            headers={headers}
            accessibilityLabel="client's profile photo"
            accessibilityHint={
              imageUrl ? 'view profile photo options' : 'update profile photo'
            }
          />
          {!imageUrl && (
            <View
              style={{
                position: 'absolute',
                bottom: 0,
                right: Spacings.xs,
                backgroundColor: 'white',
              }}
            >
              <WFEdit />
            </View>
          )}
        </View>
      </Pressable>

      <MediaPicker
        allowMultiple={false}
        isOpen={isPickerOpen}
        onClose={() => setModalType(null)}
        onCameraCapture={handleUpload}
        onFilesSelected={(files) => handleUpload(files[0])}
      />

      <ProfilePhotoModalHmis
        isModalVisible={isProfileOpen}
        closeModal={() => setModalType(null)}
        imageUrl={imageUrl ?? ''}
        headers={headers}
        onAddOrChangePhoto={handleAddOrChangePhoto}
      />
    </>
  );
}
