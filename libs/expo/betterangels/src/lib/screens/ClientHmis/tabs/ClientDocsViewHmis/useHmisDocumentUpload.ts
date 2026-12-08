import {
  ALLOWED_FILE_TYPES,
  type AllowedFileType,
  InvalidFileTypeErrorHmis,
  type ReactNativeFile,
} from '@monorepo/expo/shared/clients';
import { readFileAsBase64 } from '@monorepo/expo/shared/utils';
import { getDefaultStore } from 'jotai';
import { randomUUID } from 'expo-crypto';
import { useQueryClient } from '@tanstack/react-query';
import { CLIENT_FILES_QUERY_KEY, useSnackbar } from '../../../../hooks';
import { ErrorHmisDirect } from '../../../../hmisDirect/api';
import { useHmisApiClient } from '../../../../hmisDirect/hooks';
import {
  completeUploadSession,
  createUploadSession,
  endUploadSession,
  failUploadSession,
  getUploadSession,
  updateUploadSession,
  uploadStageVisibleAtom,
} from '../../../../providers';

export type TFileCategorySelection = {
  categoryId: string;
  categoryName: string;
  subCategoryId: string;
  customFilename?: string;
};

export function getHmisUploadErrorMessage(err: unknown): string {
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

function buildPayload(
  document: ReactNativeFile,
  selection: TFileCategorySelection,
  base64: string,
) {
  const parsedCategoryId = parseInt(selection.categoryId, 10);
  const parsedSubCategoryId = parseInt(selection.subCategoryId, 10);
  const customFileName =
    parsedSubCategoryId === 0 ? selection.customFilename?.trim() : undefined;

  if (!selection.categoryId || !selection.subCategoryId) {
    throw new Error('Missing category or subcategory Id');
  }

  if (parsedSubCategoryId === 0 && !customFileName) {
    throw new Error('No filename entered for subcategory_id [0]');
  }

  if (!ALLOWED_FILE_TYPES.includes(document.type as AllowedFileType)) {
    throw new InvalidFileTypeErrorHmis('Invalid file type', 400, {
      received: document.type,
      allowed: ALLOWED_FILE_TYPES,
    });
  }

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

    const refId = randomUUID();
    let handle: ReturnType<typeof createUploadSession>;

    const notifyIfStageClosed = (
      message: string,
      type: 'success' | 'error',
    ) => {
      if (!getDefaultStore().get(uploadStageVisibleAtom)) {
        showSnackbar({ message, type });
      }
    };

    const execute = async (signal?: AbortSignal) => {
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

        await apiClient.uploadClientFile(clientHmisId.trim(), payload, {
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
    };

    handle = createUploadSession([document.name], {
      label: selection.categoryName,
      clientId: clientHmisId,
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
