import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileAsBase64 } from './readFileAsBase64';

const mocks = vi.hoisted(() => ({
  constructor: vi.fn(),
  base64: vi.fn(),
}));

vi.mock('expo-file-system', () => ({
  File: class {
    constructor(uri: string) {
      mocks.constructor(uri);
    }

    base64() {
      return mocks.base64();
    }
  },
}));

describe('readFileAsBase64', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.base64.mockResolvedValue('aGVsbG8=');
  });

  it('reads a local file with the expo-file-system File API', async () => {
    await expect(readFileAsBase64('file:///cache/document.pdf')).resolves.toBe(
      'aGVsbG8=',
    );

    expect(mocks.constructor).toHaveBeenCalledWith(
      'file:///cache/document.pdf',
    );
    expect(mocks.base64).toHaveBeenCalledTimes(1);
  });
});
