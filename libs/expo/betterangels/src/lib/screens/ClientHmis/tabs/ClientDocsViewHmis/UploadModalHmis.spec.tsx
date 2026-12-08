import { act, cleanup, render } from '@testing-library/react-native';
import { ReactNode } from 'react';
import { View } from 'react-native';
import { THmisClientProfile } from '../../../../apollo';
import UploadModalHmis from './UploadModalHmis';

const mocks = vi.hoisted(() => {
  class MockInvalidFileTypeErrorHmis extends Error {
    status: number;
    data?: unknown;

    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.name = 'InvalidFileTypeErrorHmis';
      this.status = status;
      this.data = data;
    }
  }

  return {
    startUpload: vi.fn(),
    showSnackbar: vi.fn(),
    selectorProps: [] as Array<{ onSelect: (selection: unknown) => void }>,
    mediaPickerProps: [] as Array<{
      isOpen: boolean;
      onFilesSelected?: (files: unknown[]) => void;
    }>,
    formPageProps: [] as Array<{
      actionProps?: {
        onSubmit: () => void;
        onLeftBtnClick: () => void;
      };
    }>,
    InvalidFileTypeErrorHmis: MockInvalidFileTypeErrorHmis,
  };
});

vi.mock('@monorepo/expo/shared/clients', () => ({
  ALLOWED_FILE_TYPES: ['application/pdf'],
  InvalidFileTypeErrorHmis: mocks.InvalidFileTypeErrorHmis,
}));

vi.mock('../../../../hooks', () => ({
  useFileCategoryAndNamesHmis: () => ({
    categories: [{ id: '1', name: 'Category A' }],
    fileNames: { '1': [{ id: '2', name: 'Predefined' }] },
    error: null,
    loading: false,
  }),
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('./useHmisDocumentUpload', () => ({
  useHmisDocumentUpload: () => ({ startUpload: mocks.startUpload }),
  getHmisUploadErrorMessage: (err: unknown) =>
    err instanceof Error ? err.message : 'upload failed',
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  Form: {
    Page: (props: {
      actionProps?: {
        onSubmit: () => void;
        onLeftBtnClick: () => void;
      };
      children: ReactNode;
    }) => {
      mocks.formPageProps.push(props);

      return <View>{props.children}</View>;
    },
  },
  LoadingView: () => null,
  MediaPicker: (props: {
    isOpen: boolean;
    onFilesSelected?: (files: unknown[]) => void;
  }) => {
    mocks.mediaPickerProps.push(props);

    return null;
  },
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
  const view = await render(
    <UploadModalHmis client={client} closeModal={closeModal} />,
  );

  await vi.waitFor(() => expect(mocks.selectorProps.length).toBeGreaterThan(0));

  return view;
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

function submit() {
  const latest = mocks.formPageProps[mocks.formPageProps.length - 1];

  act(() => {
    latest.actionProps?.onSubmit();
  });
}

describe('UploadModalHmis', () => {
  afterEach(cleanup);

  beforeEach(() => {
    mocks.startUpload.mockReset();
    mocks.showSnackbar.mockClear();
    mocks.selectorProps.length = 0;
    mocks.mediaPickerProps.length = 0;
    mocks.formPageProps.length = 0;
  });

  it('starts a tracked upload and closes the picker', async () => {
    const closeModal = vi.fn();
    const selection = {
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    };

    await renderModal(closeModal);
    await selectCategory(selection);
    await selectFile(sampleFile);
    submit();

    expect(mocks.startUpload).toHaveBeenCalledWith(sampleFile, {
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    expect(closeModal).toHaveBeenCalled();
  });

  it('keeps the picker open when a custom filename is missing', async () => {
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'custom',
      categoryId: '1',
      categoryName: 'Category A',
      fileName: '',
    });
    await selectFile(sampleFile);
    submit();

    expect(mocks.startUpload).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'No filename entered for subcategory_id [0]',
      type: 'error',
    });
  });

  it('keeps the picker open for an invalid file type', async () => {
    const closeModal = vi.fn();

    await renderModal(closeModal);
    await selectCategory({
      type: 'predefined',
      categoryId: '1',
      subCategoryId: '2',
      categoryName: 'Category A',
    });
    await selectFile({ ...sampleFile, type: 'text/plain' });
    submit();

    expect(mocks.startUpload).not.toHaveBeenCalled();
    expect(closeModal).not.toHaveBeenCalled();
    expect(mocks.showSnackbar).toHaveBeenCalledWith({
      message: 'Invalid file type',
      type: 'error',
    });
  });
});
