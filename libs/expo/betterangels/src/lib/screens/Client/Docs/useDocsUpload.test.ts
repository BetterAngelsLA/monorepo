import type { ReactNativeFile } from '@monorepo/expo/shared/clients';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClientDocumentNamespaceEnum } from '../../../apollo';
import { useDocsUpload } from './useDocsUpload';

const mocks = vi.hoisted(() => ({
  activeOrgId: 'org-1' as string | null,
  showSnackbar: vi.fn(),
  uploadDocuments: vi.fn(),
  createUploadSession: vi.fn(),
  completeUploadSession: vi.fn(),
  endUploadSession: vi.fn(),
  failUploadSession: vi.fn(),
  getUploadSession: vi.fn(),
  markUploadPartiallyFailed: vi.fn(),
  recordUploadCredentials: vi.fn(),
  updateUploadSession: vi.fn(),
}));

vi.mock('../../../hooks', () => ({
  useActiveOrgId: () => mocks.activeOrgId,
  useSnackbar: () => ({ showSnackbar: mocks.showSnackbar }),
}));

vi.mock('./UploadModal/useClientDocumentUpload', () => ({
  useClientDocumentUpload: () => ({ uploadDocuments: mocks.uploadDocuments }),
}));

vi.mock('../../../providers', () => ({
  completeUploadSession: mocks.completeUploadSession,
  createUploadSession: mocks.createUploadSession,
  endUploadSession: mocks.endUploadSession,
  failUploadSession: mocks.failUploadSession,
  getUploadSession: mocks.getUploadSession,
  markUploadPartiallyFailed: mocks.markUploadPartiallyFailed,
  recordUploadCredentials: mocks.recordUploadCredentials,
  updateUploadSession: mocks.updateUploadSession,
  uploadStageVisibleAtom: {},
}));

vi.mock('jotai', () => ({
  getDefaultStore: () => ({ get: () => false }),
}));

vi.mock('expo-crypto', () => ({
  randomUUID: () => 'ref-1',
}));

const file = {
  name: 'consent.pdf',
  uri: 'file://consent.pdf',
  type: 'application/pdf',
} as unknown as ReactNativeFile;

beforeEach(() => {
  mocks.activeOrgId = 'org-1';
  mocks.uploadDocuments.mockReset().mockResolvedValue(undefined);
  mocks.createUploadSession.mockReset().mockReturnValue({
    id: 'session-1',
    renewSignals: () => [undefined],
  });
  mocks.getUploadSession.mockReset().mockReturnValue({ items: [] });
});

describe('useDocsUpload', () => {
  it('stores the active organization on the session and sends it to the upload', async () => {
    const { result } = await renderHook(() => useDocsUpload('client-1'));

    await act(async () => {
      result.current.startSession(
        [file],
        ClientDocumentNamespaceEnum.ConsentForm,
        'Consent Forms',
      );
    });

    await waitFor(() => expect(mocks.uploadDocuments).toHaveBeenCalled());

    expect(mocks.createUploadSession).toHaveBeenCalledWith(
      ['consent.pdf'],
      expect.objectContaining({
        clientId: 'client-1',
        organizationId: 'org-1',
      }),
    );
    expect(mocks.uploadDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        clientProfileId: 'client-1',
        organizationId: 'org-1',
      }),
    );
  });

  it('does not start a session without an active organization', async () => {
    mocks.activeOrgId = null;
    const { result } = await renderHook(() => useDocsUpload('client-1'));

    await act(async () => {
      result.current.startSession(
        [file],
        ClientDocumentNamespaceEnum.ConsentForm,
        'Consent Forms',
      );
    });

    expect(mocks.createUploadSession).not.toHaveBeenCalled();
    expect(mocks.uploadDocuments).not.toHaveBeenCalled();
  });
});
