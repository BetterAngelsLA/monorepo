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
import { useState } from 'react';
import { THmisClientProfile } from '../../../../apollo';
import { useFileCategoryAndNamesHmis, useSnackbar } from '../../../../hooks';
import { FileUploadsPreview } from '../../../../ui-components';
import { FileCategorySelector } from './FileCategorySelector';
import {
  getHmisUploadErrorMessage,
  type TFileCategorySelection,
  useHmisDocumentUpload,
} from './useHmisDocumentUpload';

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

  const clientHmisId = client?.uniqueIdentifier;
  const { startUpload } = useHmisDocumentUpload(clientHmisId ?? undefined);
  const { showSnackbar } = useSnackbar();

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

  function onSubmit() {
    if (!clientHmisId || !document || !fileSelection) {
      return;
    }

    const { categoryId, subCategoryId, customFilename } = fileSelection;
    const parsedSubCategoryId = parseInt(subCategoryId, 10);

    // Keep the picker open on input errors; the upload hook repeats these
    // checks at its own boundary.
    if (!ALLOWED_FILE_TYPES.includes(document.type as AllowedFileType)) {
      showSnackbar({
        message: getHmisUploadErrorMessage(
          new InvalidFileTypeErrorHmis('Invalid file type', 400, {
            received: document.type,
            allowed: ALLOWED_FILE_TYPES,
          }),
        ),
        type: 'error',
      });

      return;
    }

    if (parsedSubCategoryId === 0 && !customFilename?.trim()) {
      showSnackbar({
        message: 'No filename entered for subcategory_id [0]',
        type: 'error',
      });

      return;
    }

    if (!categoryId || !subCategoryId) {
      showSnackbar({
        message: 'Missing category or subcategory Id',
        type: 'error',
      });

      return;
    }

    startUpload(document, fileSelection);
    closeModal();
  }

  return (
    <Form.Page
      actionProps={
        document
          ? {
              onSubmit,
              onLeftBtnClick: onCancel,
            }
          : undefined
      }
    >
      {!!document && fileSelection && (
        <FileUploadsPreview
          title={`Upload ${fileSelection.categoryName}`}
          files={[document]}
          onRemoveFile={() => setDocument(undefined)}
        />
      )}

      {!document && fileCategories && fileCategoryFileNames && (
        <FileCategorySelector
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
