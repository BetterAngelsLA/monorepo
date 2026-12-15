import {
  ALLOWED_FILE_TYPES,
  type AllowedFileType,
  InvalidFileTypeErrorHmis,
  type ReactNativeFile,
} from '@monorepo/expo/shared/clients';
import { ErrorHmisDirect } from '../../../../hmisDirect/api';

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

export function getHmisUploadValidationError(
  document: ReactNativeFile,
  selection: TFileCategorySelection,
): string | null {
  const parsedSubCategoryId = parseInt(selection.subCategoryId, 10);

  if (!selection.categoryId || !selection.subCategoryId) {
    return 'Select a document type to continue.';
  }

  if (parsedSubCategoryId === 0 && !selection.customFilename?.trim()) {
    return 'A filename is required for this document.';
  }

  if (!ALLOWED_FILE_TYPES.includes(document.type as AllowedFileType)) {
    return getHmisUploadErrorMessage(
      new InvalidFileTypeErrorHmis('Invalid file type', 400, {
        received: document.type,
        allowed: ALLOWED_FILE_TYPES,
      }),
    );
  }

  return null;
}
