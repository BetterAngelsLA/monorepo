import { act, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { View } from 'react-native';
import { THmisClientProfile } from '../../../../apollo';
import UploadModalHmis from './UploadModalHmis';

const mocks = vi.hoisted(() => {
  class MockErrorHmis extends Error {
    status: number;
    data?: unknown;

    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.name = 'ErrorHmis';
      this.status = status;
      this.data = data;
    }
  }

  class MockInvalidFileTypeErrorHmis extends MockErrorHmis {
    constructor(message: string, status: number, data?: unknown) {
      super(message, status, data);
      this.name = 'InvalidFileTypeErrorHmis';
    }
  }

  return {
    uploadClientFile: vi.fn(),
    invalidateQueries: vi.fn(),
    showSnackbar: vi.fn(),
    readFileAsBase64: vi.fn(),
    ErrorHmis: MockErrorHmis,
    ErrorHmisDirect: MockErrorHmis,
    InvalidFileTypeErrorHmis: MockInvalidFileTypeErrorHmis,
    selectorProps: [] as Array<{ onSelect: (selection: unknown) => void }>,
    mediaPickerProps: [] as Array<{
      isOpen: boolean;
      onFilesSelected?: (files: unknown[]) => void;
      onCameraCapture?: (file: unknown) => void;
    }>,
    formPageProps: [] as Array<{
      actionProps?: {
        onSubmit: () => Promise<void>;
        onLeftBtnClick: () => void;
        disabled?: boolean;
      };
    }>,
    uploadItemProps: [] as Array<{
      progressPct?: number | null;
      status?: string;
      onCancel?: () => void;
    }>,
  };
});

vi.mock('expo-crypto', () => ({ randomUUID: () => 'session-hmis' }));

// The clients barrel pulls in expo-modules-core, which vitest-native cannot
// strip; provide the error classes used by toErrorMessage directly.
vi.mock('@monorepo/expo/shared/clients', () => ({
  ALLOWED_FILE_TYPES: ['application/pdf'],
  InvalidFileTypeErrorHmis: mocks.InvalidFileTypeErrorHmis,
}));

vi.mock('../../../../hmisDirect/api', () => ({
  ErrorHmisDirect: mocks.ErrorHmisDirect,
  HMIS_QUERY_KEY_ROOT: 'hmis',
}));

vi.mock('../../../../hmisDirect/hooks', () => ({
  useHmisApiClient: () => ({
    apiClient: { uploadClientFile: mocks.uploadClientFile },
    baseUrl: 'https://clarity.test',
  }),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Form: {
    Page: (props: {
      actionProps?: {
        onSubmit: () => Promise<void>;
        onLeftBtnClick: () => void;
        disabled?: boolean;
      };
      children: ReactNode;
      loadingOverlayContent?: ReactNode;
    }) => {
      mocks.formPageProps.push(props);

      return (
        <View>
          {props.loadingOverlayContent}
          {props.children}
        </View>
      );
    },
  },
  LoadingView: () => null,
  UploadItemRow: (props: {
    progressPct?: number | null;
    status?: string;
    onCancel?: () => void;
  }) => {
    mocks.uploadItemProps.push(props);

    return null;
  },
  MediaPicker: (props: {
    isOpen: boolean;
    onFilesSelected?: (files: unknown[]) => void;
    onCameraCapture?: (file: unknown) => void;
  }) => {
    mocks.mediaPickerProps.push(props);

    return null;
  },
}));

vi.mock('@monorepo/expo/shared/utils', () => ({
  readFileAsBase64: mocks.readFileAsBase64,
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));

vi.mock('../../../../hooks', () => ({
  CLIENT_FILES_QUERY_KEY: ['hmis', 'clientFiles'],
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
  useFileCategoryAndNamesHmis: () => ({
    categories: [{ id: '1', name: 'Category A' }],
    fileNames: { '1': [{ id: '2', name: 'Predefined' }] },
    error: null,
    loading: false,
  }),
}));

vi.mock('../../../../ui-components', () => ({
  FileUploadsPreview: () => null,
}));

vi.mock('./FileCategorySelector', () => ({
  FileCategorySelector: (props: { onSelect: (selection: unknown) => void }) => {
    mocks.selectorProps.push(props);

    return null;
  },
}));

const client = {
  id: 'c1',
  hmisId: 'hmis1',
  uniqueIdentifier: 'U-123',
} as unknown as THmisClientProfile;

const sampleFile = {
  uri: 'file://doc.pdf',
  name: 'doc.pdf',
  type: 'application/pdf',
};

async function renderModal(closeModal = vi.fn()) {
  return await render(
    <UploadModalHmis client={client} closeModal={closeModal} />,
  );
}

async function selectCategory(selection: unknown) {
  const latest = mocks.selectorProps[mocks.selectorProps.length - 1];

  await act(async () => {
    latest.onSelect(selection);
  });
}

async function selectFile(file: unknown) {
  const latest = mocks.mediaPickerProps[mocks.mediaPickerProps.length - 1];

  await act(async () => {
    latest.onFilesSelected?.([file]);
  });
}

async function submit() {
  const latest = mocks.formPageProps[mocks.formPageProps.length - 1];

  await act(async () => {
    await latest.actionProps?.onSubmit();
  });
}

describe('UploadModalHmis', () => {
  beforeEach(() => {
    mocks.uploadClientFile.mockReset();
    mocks.readFileAsBase64.mockResolvedValue('base64data');
    mocks.invalidateQueries.mockClear();
    mocks.showSnackbar.mockClear();
    mocks.selectorProps.length = 0;
    mocks.mediaPickerProps.length = 0;
    mocks.formPageProps.length = 0;
    mocks.uploadItemProps.length = 0;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads the file and closes on success', async () => {
    mocks.uploadClientFile.mockResolvedValue({ id: 'file-1' });
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);
    await submit();

    expect(mocks.readFileAsBase64).toHaveBeenCalledWith('file://doc.pdf');
    expect(mocks.uploadClientFile).toHaveBeenCalledWith(
      'U-123',
      {
        clientFile: {
          ref_category: 1,
          ref_file_name: 2,
          private: false,
        },
        base64_file_content: 'data:application/pdf;base64,base64data',
        file_name: 'doc.pdf',
      },
      expect.objectContaining({
        signal: expect.anything(),
        onProgress: expect.any(Function),
        onBodySent: expect.any(Function),
      }),
    );
    expect(mocks.invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['hmis', 'clientFiles'],
    });
    expect(closeModal).toHaveBeenCalled();
  });

  it('reports progress and hides cancel once the body is sent', async () => {
    let resolveUpload: ((value: { id: string }) => void) | undefined;
    mocks.uploadClientFile.mockImplementation(
      (
        _clientId: string,
        _payload: unknown,
        options: {
          onProgress: (progress: {
            bytesSent: number;
            totalBytes: number;
          }) => void;
          onBodySent: () => void;
        },
      ) => {
        options.onProgress({ bytesSent: 100, totalBytes: 100 });
        options.onBodySent();

        return new Promise((resolve) => {
          resolveUpload = resolve;
        });
      },
    );

    await renderModal();
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);

    const latest = mocks.formPageProps[mocks.formPageProps.length - 1];

    await act(async () => {
      void latest.actionProps?.onSubmit();
    });
    await vi.waitFor(() =>
      expect(mocks.uploadItemProps.at(-1)).toMatchObject({
        progressPct: 100,
        status: 'uploading',
      }),
    );
    expect(mocks.uploadItemProps.at(-1)?.onCancel).toBeUndefined();

    await act(async () => resolveUpload?.({ id: 'file-1' }));
  });

  it('shows a partial progress value and aborts when cancel is pressed', async () => {
    let resolveUpload: ((value: { id: string }) => void) | undefined;
    let uploadOptions:
      | {
          signal: AbortSignal;
          onProgress: (progress: {
            bytesSent: number;
            totalBytes: number;
          }) => void;
        }
      | undefined;
    mocks.uploadClientFile.mockImplementation(
      (
        _clientId: string,
        _payload: unknown,
        options: {
          signal: AbortSignal;
          onProgress: (progress: {
            bytesSent: number;
            totalBytes: number;
          }) => void;
        },
      ) => {
        uploadOptions = options;
        options.onProgress({ bytesSent: 25, totalBytes: 100 });

        return new Promise((resolve) => {
          resolveUpload = resolve;
        });
      },
    );

    await renderModal();
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);

    const latest = mocks.formPageProps[mocks.formPageProps.length - 1];

    await act(async () => {
      void latest.actionProps?.onSubmit();
    });
    await vi.waitFor(() =>
      expect(mocks.uploadItemProps.at(-1)?.progressPct).toBe(25),
    );
    expect(mocks.uploadItemProps.at(-1)?.onCancel).toEqual(
      expect.any(Function),
    );

    mocks.uploadItemProps.at(-1)?.onCancel?.();
    expect(uploadOptions?.signal.aborted).toBe(true);

    await act(async () => resolveUpload?.({ id: 'file-1' }));
  });

  it('returns to uploading when progress resumes after the body is sent', async () => {
    let resolveUpload: ((value: { id: string }) => void) | undefined;
    let uploadOptions:
      | {
          onProgress: (progress: {
            bytesSent: number;
            totalBytes: number;
          }) => void;
          onBodySent: () => void;
        }
      | undefined;
    mocks.uploadClientFile.mockImplementation(
      (
        _clientId: string,
        _payload: unknown,
        options: {
          onProgress: (progress: {
            bytesSent: number;
            totalBytes: number;
          }) => void;
          onBodySent: () => void;
        },
      ) => {
        uploadOptions = options;
        options.onProgress({ bytesSent: 100, totalBytes: 100 });
        options.onBodySent();

        return new Promise((resolve) => {
          resolveUpload = resolve;
        });
      },
    );

    await renderModal();
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);

    const latest = mocks.formPageProps[mocks.formPageProps.length - 1];

    await act(async () => {
      void latest.actionProps?.onSubmit();
    });
    await vi.waitFor(() =>
      expect(mocks.uploadItemProps.at(-1)?.onCancel).toBeUndefined(),
    );

    await act(async () => {
      uploadOptions?.onProgress({ bytesSent: 50, totalBytes: 100 });
    });

    await vi.waitFor(() =>
      expect(mocks.uploadItemProps.at(-1)).toMatchObject({
        progressPct: 50,
        status: 'uploading',
      }),
    );
    expect(mocks.uploadItemProps.at(-1)?.onCancel).toEqual(
      expect.any(Function),
    );

    await act(async () => resolveUpload?.({ id: 'file-1' }));
  });

  it('shows the specific file-type message on error', async () => {
    mocks.uploadClientFile.mockRejectedValue(
      new mocks.InvalidFileTypeErrorHmis('Invalid file type', 400, {
        received: 'text/plain',
      }),
    );
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);
    await submit();

    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'Sorry, file type "text/plain" is not supported.',
      type: 'error',
    });
    expect(closeModal).not.toHaveBeenCalled();
  });

  it('maps a 401 to the session-expired message', async () => {
    mocks.uploadClientFile.mockRejectedValue(
      new mocks.ErrorHmisDirect('expired', 401),
    );
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile(sampleFile);
    await submit();

    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'Your HMIS session has expired. Please log in again.',
      type: 'error',
    });
  });

  it('does not start a session when validation fails before upload', async () => {
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'custom',
      categoryId: '1',
      categoryName: 'Category A',
      fileName: '',
    });
    await selectFile(sampleFile);
    await submit();

    // Missing custom filename for subcategory 0 throws before startUpload.
    expect(closeModal).not.toHaveBeenCalled();
  });
});
