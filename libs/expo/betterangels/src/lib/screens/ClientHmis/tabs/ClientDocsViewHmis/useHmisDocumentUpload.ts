import type { ReactNativeFile } from '@monorepo/expo/shared/clients';
import { readFileAsBase64 } from '@monorepo/expo/shared/utils';
import { getDefaultStore } from 'jotai';
import { randomUUID } from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import { CLIENT_FILES_QUERY_KEY, useSnackbar } from '../../../../hooks';
import { useHmisApiClient } from '../../../../hmisDirect/hooks';
import {
  getHmisUploadErrorMessage,
  getHmisUploadValidationError,
  type TFileCategorySelection,
} from './hmisUploadValidation';
import {
  completeUploadSession,
  createUploadSession,
  endUploadSession,
  failUploadSession,
  getUploadSession,
  updateUploadSession,
  uploadStageVisibleAtom,
} from '../../../../providers';

function buildPayload(
  document: ReactNativeFile,
  selection: TFileCategorySelection,
  base64: string,
) {
  const validationError = getHmisUploadValidationError(document, selection);

  if (validationError) {
    throw new Error(validationError);
  }

  const parsedCategoryId = parseInt(selection.categoryId, 10);
  const parsedSubCategoryId = parseInt(selection.subCategoryId, 10);
  const customFileName =
    parsedSubCategoryId === 0 ? selection.customFilename?.trim() : undefined;

  return {
    clientFile: {
      ref_category: parsedCategoryId,
      ref_file_name: parsedSubCategoryId,
      private: false,
      ...(customFileName ? { name: customFileName } : {}),
    },
    base64_file_content: `data:${document.type};base64,${base64}`,
    file_name: document.name.trim(),
  };
}

/**
 * Starts an HMIS document upload in the shared upload-session store.
 *
 * The session owns progress, cancellation and retry so the global progress
 * bar and UploadStage show the same detail as every other document upload.
 */
export function useHmisDocumentUpload(clientHmisId?: string) {
  const { apiClient } = useHmisApiClient();
  const { showSnackbar } = useSnackbar();
  const queryClient = useQueryClient();

  const startUpload = (
    document: ReactNativeFile,
    selection: TFileCategorySelection,
  ) => {
    if (!clientHmisId) return;

    const hmisId = clientHmisId;
    const refId = randomUUID();
    const notifyIfStageClosed = (
      message: string,
      type: 'success' | 'error',
    ) => {
      if (!getDefaultStore().get(uploadStageVisibleAtom)) {
        showSnackbar({ message, type });
      }
    };

    async function execute(signal?: AbortSignal) {
      updateUploadSession(handle.id, {
        stage: 'UPLOADING',
        completed: 0,
        total: 1,
        refId,
        status: 'uploading',
      });

      try {
        const base64 = await readFileAsBase64(document.uri);
        const payload = buildPayload(document, selection, base64);

        await apiClient.uploadClientFile(hmisId.trim(), payload, {
          signal,
          onProgress: ({ bytesSent, totalBytes }) =>
            updateUploadSession(handle.id, {
              stage: 'UPLOADING',
              completed: 0,
              total: 1,
              refId,
              status: 'uploading',
              bytesSent,
              totalBytes,
            }),
        });

        completeUploadSession(handle.id);
        void queryClient.invalidateQueries({
          queryKey: CLIENT_FILES_QUERY_KEY,
        });
        notifyIfStageClosed('Upload complete', 'success');
      } catch (error) {
        if (signal?.aborted) {
          if (getUploadSession(handle.id)) endUploadSession(handle.id);
          return;
        }

        console.error('[useHmisDocumentUpload] upload failed', {
          name: error instanceof Error ? error.name : 'unknown',
        });
        const message = getHmisUploadErrorMessage(error);
        failUploadSession(handle.id, message);
        notifyIfStageClosed(message, 'error');
      }
    }

    const handle = createUploadSession([document.name], {
      label: selection.categoryName,
      clientId: hmisId,
      refIds: [refId],
      files: [{ uri: document.uri, type: document.type }],
      onRetryItems: () => {
        const [signal] = handle.renewSignals([0]);
        void execute(signal);
      },
    });

    void execute(handle.signals[0]);
  };

  return { startUpload };
}
