vi.mock('@monorepo/expo/shared/clients', () => ({
  ALLOWED_FILE_TYPES: ['application/pdf'],
  InvalidFileTypeErrorHmis: class InvalidFileTypeErrorHmis extends Error {
    status: number;
    data?: unknown;

    constructor(message: string, status: number, data?: unknown) {
      super(message);
      this.status = status;
      this.data = data;
    }
  },
}));

vi.mock('../../../../hmisDirect/api', () => ({
  ErrorHmisDirect: class ErrorHmisDirect extends Error {
    status: number;
    debugInfo?: { requestError?: string };

    constructor(
      message: string,
      status: number,
      debugInfo?: { requestError?: string },
    ) {
      super(message);
      this.status = status;
      this.debugInfo = debugInfo;
    }
  },
}));

import {
  getHmisUploadValidationError,
  type TFileCategorySelection,
} from './hmisUploadValidation';

const document = {
  uri: 'file://doc.pdf',
  name: 'doc.pdf',
  type: 'application/pdf',
};

const selection: TFileCategorySelection = {
  categoryId: '1',
  categoryName: 'Category A',
  subCategoryId: '2',
};

describe('getHmisUploadValidationError', () => {
  it('accepts a valid document and selection', () => {
    expect(getHmisUploadValidationError(document, selection)).toBeNull();
  });

  it('rejects a missing custom filename', () => {
    expect(
      getHmisUploadValidationError(document, {
        ...selection,
        subCategoryId: '0',
        customFilename: ' ',
      }),
    ).toBe('No filename entered for subcategory_id [0]');
  });

  it('rejects an unsupported file type', () => {
    expect(
      getHmisUploadValidationError(
        { ...document, type: 'text/plain' },
        selection,
      ),
    ).toBe('Sorry, file type "text/plain" is not supported.');
  });
});
