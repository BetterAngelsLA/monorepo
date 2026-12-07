import {
  BottomSheetModalControlled,
  DeleteModal,
} from '@monorepo/expo/shared/ui-components';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  CLIENT_FILES_QUERY_KEY,
  useSnackbar,
} from '../../../../hooks';
import { isAuthErrorHmisDirect } from '../../../../hmisDirect/api';
import {
  useHmisApiClient,
  useHmisSignOut,
} from '../../../../hmisDirect/hooks';
import { DocumentMenu } from '../../../../ui-components/DocumentMenuSheet/DocumentMenu';

type TProps = {
  clientId?: string;
  fileId: number;
  fileTypeLabel: string;
  hmisId?: string;
  label: string;
  createdAt: string;
  onClose: () => void;
  onDeletingChange?: (deleting: boolean) => void;
};

type TModalState = 'menuOpen' | 'confirmDelete' | 'closed';

/**
 * The document actions menu for Clarity files.
 *
 * Mirrors the BetterAngels document flow: tap a row to choose an action rather
 * than deleting from the row, and confirm the delete in a modal.
 */
export function HmisDocumentMenuSheet(props: TProps) {
  const {
    clientId,
    fileId,
    fileTypeLabel,
    hmisId,
    label,
    createdAt,
    onClose,
    onDeletingChange,
  } = props;

  const router = useRouter();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const { apiClient } = useHmisApiClient();
  const forceSignOut = useHmisSignOut();
  const [modalState, setModalState] = useState<TModalState>('menuOpen');

  const deleteFile = async () => {
    if (!hmisId) {
      setModalState('closed');
      onClose();

      return;
    }

    // Dismiss the confirmation without unmounting this component: tearing a
    // native modal down mid-flight can re-present the sheet underneath.
    setModalState('closed');
    onDeletingChange?.(true);
    let refetched = false;

    try {
      await apiClient.deleteClientFile(hmisId, fileId);
      showSnackbar({ message: 'Document deleted.', type: 'success' });
      await queryClient.invalidateQueries({
        queryKey: CLIENT_FILES_QUERY_KEY,
      });
      // The row is gone from the refetched list now; re-enable the id once.
      onDeletingChange?.(false);
      refetched = true;
    } catch (error) {
      if (isAuthErrorHmisDirect(error)) {
        await forceSignOut();

        return;
      }

      console.error('[ClientDocsViewHmis] delete failed', {
        name: error instanceof Error ? error.name : 'unknown',
      });
      showSnackbar({
        message: 'Sorry, this document could not be deleted.',
        type: 'error',
      });
    } finally {
      // Keep the row disabled until the refetched list no longer contains it;
      // otherwise the still-visible deleted row can be tapped again.
      if (!refetched) {
        onDeletingChange?.(false);
      }

      onClose();
    }
  };

  const handleView = () => {
    onClose();
    router.navigate({
      pathname: `/hmis-file/${fileId}`,
      params: { label, createdAt, clientId },
    });
  };

  return (
    <>
      <BottomSheetModalControlled
        isOpen={modalState === 'menuOpen'}
        onClose={onClose}
        options={{ showHandle: true }}
      >
        <DocumentMenu
          fileTypeLabel={fileTypeLabel}
          onView={handleView}
          onDelete={
            hmisId ? () => setModalState('confirmDelete') : undefined
          }
        />
      </BottomSheetModalControlled>

      <DeleteModal
        isVisible={modalState === 'confirmDelete'}
        title={`Delete ${label}?`}
        body="This removes the document from Clarity."
        onDelete={deleteFile}
        onCancel={() => setModalState('menuOpen')}
        deleteableItemName={label}
      />
    </>
  );
}
