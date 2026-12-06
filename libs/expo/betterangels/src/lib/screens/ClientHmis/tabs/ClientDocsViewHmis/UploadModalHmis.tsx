import {
  ALLOWED_FILE_TYPES,
  type AllowedFileType,
  InvalidFileTypeErrorHmis,
  ReactNativeFile,
} from '@monorepo/expo/shared/clients';
import {
  Form,
  LoadingView,
  MediaPicker,
} from '@monorepo/expo/shared/ui-components';
import { readFileAsBase64 } from '@monorepo/expo/shared/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { THmisClientProfile } from '../../../../apollo';
import { useFileCategoryAndNamesHmis, useSnackbar } from '../../../../hooks';
import { ErrorHmisDirect, HMIS_QUERY_KEY_ROOT } from '../../../../hmisDirect/api';
import { useHmisApiClient } from '../../../../hmisDirect/hooks';
import { FileUploadsPreview } from '../../../../ui-components';
import { FileCategorySelector } from './FileCategorySelector';

export type TFileCategorySelection = {
  categoryId: string;
  categoryName: string;
  subCategoryId: string;
  customFilename?: string;
};

function toErrorMessage(err: unknown): string {
  if (err instanceof InvalidFileTypeErrorHmis) {
    const receivedType = err.data?.received;

    return receivedType
      ? `Sorry, file type "${receivedType}" is not supported.`
      : `Sorry, this file type is not supported.`;
  }

  if (err instanceof ErrorHmisDirect) {
    if (err.status === 401) {
      return 'Your HMIS session has expired. Please log in again.';
    }

    if (err.status === 403) {
      return 'You do not have permission to upload files for this client.';
    }
  }

  return 'Sorry, something went wrong. Please try again.';
}

type TProps = {
  client?: THmisClientProfile;
  closeModal: () => void;
};

export default function UploadModalHmis(props: TProps) {
  const { client, closeModal } = props;

  const [document, setDocument] = useState<ReactNativeFile | undefined>();
  const [fileSelection, setFileSelection] =
    useState<TFileCategorySelection | null>(null);

  const [mediaPickerVisible, setMediaPickerVisible] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const { showSnackbar } = useSnackbar();
  const { apiClient } = useHmisApiClient();
  const queryClient = useQueryClient();

  const {
    categories: fileCategories,
    fileNames: fileCategoryFileNames,
    error,
    loading: loadingCategoryMeta,
  } = useFileCategoryAndNamesHmis();

  if (error) {
    // The GraphQL error can carry the metadata payload; log its name only.
    console.error('[UploadModalHmis] file metadata failed', {
      name: error instanceof Error ? error.name : 'unknown',
    });

    return null;
  }

  if (loadingCategoryMeta) {
    return <LoadingView />;
  }

  function onCancel() {
    setDocument(undefined);
    closeModal();
  }

  async function onSubmit() {
    const clientHmisId = client?.uniqueIdentifier;

    try {
      setIsUploading(true);

      if (!clientHmisId || !document || !fileSelection) {
        throw new Error('Missing client, document or file name/category');
      }

      const { uri, type, name } = document;
      const { categoryId, subCategoryId, customFilename } = fileSelection;

      if (!categoryId || !subCategoryId) {
        throw new Error('Missing category or subcategory Id');
      }

      const parsedCategoryId = parseInt(categoryId, 10);
      const parsedSubCategoryId = parseInt(subCategoryId, 10);

      const customFileName =
        parsedSubCategoryId === 0 ? customFilename?.trim() : undefined;

      if (parsedSubCategoryId === 0 && !customFileName) {
        throw new Error('No filename entered for subcategory_id [0]');
      }

      if (!ALLOWED_FILE_TYPES.includes(type as AllowedFileType)) {
        throw new InvalidFileTypeErrorHmis('Invalid file type', 400, {
          received: type,
          allowed: ALLOWED_FILE_TYPES,
        });
      }

      const fileBase64 = await readFileAsBase64(uri);

      await apiClient.uploadClientFile(clientHmisId.trim(), {
        clientFile: {
          ref_category: parsedCategoryId,
          ref_file_name: parsedSubCategoryId,
          private: false,
          ...(customFileName ? { name: customFileName } : {}),
        },
        base64_file_content: `data:${type};base64,${fileBase64}`,
        file_name: name.trim(),
      });

      queryClient.invalidateQueries({
        queryKey: [HMIS_QUERY_KEY_ROOT, 'clientFiles'],
      });

      closeModal();
    } catch (err) {
      console.error('[UploadModalHmis] upload failed', {
        name: err instanceof Error ? err.name : 'unknown',
      });

      // The full-screen overlay is the inline progress; the snackbar is the
      // failure feedback. The modal stays open so the user can retry or
      // cancel. No upload session: this flow blocks on its own overlay.
      showSnackbar({ message: toErrorMessage(err), type: 'error' });
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Form.Page
      showLoadingOverlay={isUploading}
      actionProps={
        document
          ? {
              onSubmit,
              onLeftBtnClick: onCancel,
              disabled: isUploading,
            }
          : undefined
      }
    >
      {!!document && fileSelection && (
        <FileUploadsPreview
          disabled={isUploading}
          title={`Upload ${fileSelection.categoryName}`}
          files={[document]}
          onRemoveFile={() => setDocument(undefined)}
        />
      )}

      {!document && fileCategories && fileCategoryFileNames && (
        <FileCategorySelector
          disabled={isUploading}
          categories={fileCategories}
          subCategories={fileCategoryFileNames}
          onSelect={(selection) => {
            if (selection.type === 'predefined') {
              setFileSelection({
                categoryId: selection.categoryId,
                subCategoryId: selection.subCategoryId,
                categoryName: selection.categoryName,
              });
            } else {
              setFileSelection({
                categoryId: selection.categoryId,
                subCategoryId: '0',
                categoryName: selection.categoryName,
                customFilename: selection.fileName,
              });
            }

            setMediaPickerVisible(true);
          }}
        />
      )}

      <MediaPicker
        allowMultiple={false}
        isOpen={mediaPickerVisible}
        onClose={() => setMediaPickerVisible(false)}
        onCameraCapture={(file) => setDocument(file)}
        onFilesSelected={(files) => setDocument(files[0])}
      />
    </Form.Page>
  );
}
