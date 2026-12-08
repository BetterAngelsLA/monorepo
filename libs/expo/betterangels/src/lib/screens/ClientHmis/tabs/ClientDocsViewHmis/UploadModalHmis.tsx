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
  UploadItemRow,
} from '@monorepo/expo/shared/ui-components';
import { readFileAsBase64 } from '@monorepo/expo/shared/utils';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { THmisClientProfile } from '../../../../apollo';
import {
  CLIENT_FILES_QUERY_KEY,
  useFileCategoryAndNamesHmis,
  useSnackbar,
} from '../../../../hooks';
import { ErrorHmisDirect } from '../../../../hmisDirect/api';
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
    if (err.debugInfo?.requestError === 'Network request failed') {
      return 'Upload failed. Check your connection and try again.';
    }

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

type TUploadPhase = 'idle' | 'preparing' | 'uploading' | 'processing';

export default function UploadModalHmis(props: TProps) {
  const { client, closeModal } = props;

  const [document, setDocument] = useState<ReactNativeFile | undefined>();
  const [fileSelection, setFileSelection] =
    useState<TFileCategorySelection | null>(null);

  const [mediaPickerVisible, setMediaPickerVisible] = useState(false);
  const [phase, setPhase] = useState<TUploadPhase>('idle');
  const [progress, setProgress] = useState<{
    bytesSent: number;
    totalBytes: number;
  } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const isUploading = phase !== 'idle';

  const { showSnackbar } = useSnackbar();
  const { apiClient } = useHmisApiClient();
  const queryClient = useQueryClient();

  const {
    categories: fileCategories,
    fileNames: fileCategoryFileNames,
    error,
    loading: loadingCategoryMeta,
  } = useFileCategoryAndNamesHmis();

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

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
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      setPhase('preparing');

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

      if (controller.signal.aborted) return;

      setPhase('uploading');

      await apiClient.uploadClientFile(
        clientHmisId.trim(),
        {
          clientFile: {
            ref_category: parsedCategoryId,
            ref_file_name: parsedSubCategoryId,
            private: false,
            ...(customFileName ? { name: customFileName } : {}),
          },
          base64_file_content: `data:${type};base64,${fileBase64}`,
          file_name: name.trim(),
        },
        {
          signal: controller.signal,
          onProgress: (next) => {
            setProgress(next);
            // A CSRF retry starts the body again after the first attempt
            // reported completion; return to the cancellable phase.
            if (next.totalBytes > 0 && next.bytesSent < next.totalBytes) {
              setPhase('uploading');
            }
          },
          onBodySent: () => setPhase('processing'),
        },
      );

      void queryClient.invalidateQueries({
        queryKey: CLIENT_FILES_QUERY_KEY,
      });

      closeModal();
    } catch (err) {
      if (controller.signal.aborted) return;

      console.error('[UploadModalHmis] upload failed', {
        name: err instanceof Error ? err.name : 'unknown',
      });

      // The full-screen overlay is the inline progress; the snackbar is the
      // failure feedback. The modal stays open so the user can retry or
      // cancel. No upload session: this flow blocks on its own overlay.
      showSnackbar({ message: toErrorMessage(err), type: 'error' });
    } finally {
      setPhase('idle');
      setProgress(null);
      abortRef.current = null;
    }
  }

  return (
    <Form.Page
      showLoadingOverlay={isUploading}
      loadingOverlayContent={
        <View style={styles.progressOverlay}>
          <UploadItemRow
            filename={document?.name ?? 'Document'}
            status={phase === 'preparing' ? 'pending' : 'uploading'}
            progressPct={
              phase === 'processing'
                ? 100
                : phase === 'uploading' && progress && progress.totalBytes > 0
                  ? (progress.bytesSent / progress.totalBytes) * 100
                  : null
            }
            // Once the body is sent Clarity may already have saved the file;
            // aborting then would hide the result and invite a duplicate.
            onCancel={
              phase === 'uploading'
                ? () => abortRef.current?.abort()
                : undefined
            }
          />
        </View>
      }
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

const styles = StyleSheet.create({
  progressOverlay: {
    width: '100%',
    paddingHorizontal: 16,
  },
});
