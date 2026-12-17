import { act, renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClientDocumentNamespaceEnum } from '../../../apollo';
import type { TPersistedUploadSession } from '../../../providers';
import { useResumeDocsUploads } from './useResumeDocsUploads';

const mocks = vi.hoisted(() => ({
  activeOrgId: 'org-1' as string | null,
  startSession: vi.fn(),
  resolveUploadedDocuments: vi.fn(),
  loadResumableManifests: vi.fn(),
  deleteUploadManifest: vi.fn(),
  canReusePresign: vi.fn(),
  startUploadSession: vi.fn(),
  completeUploadSession: vi.fn(),
  failUploadSession: vi.fn(),
}));

vi.mock('../../../hooks', () => ({
  useActiveOrgId: () => mocks.activeOrgId,
}));

vi.mock('../../../providers', () => ({
  canReusePresign: mocks.canReusePresign,
  completeUploadSession: mocks.completeUploadSession,
  deleteUploadManifest: mocks.deleteUploadManifest,
  failUploadSession: mocks.failUploadSession,
  loadResumableManifests: mocks.loadResumableManifests,
  startUploadSession: mocks.startUploadSession,
}));

vi.mock('./UploadModal/useClientDocumentUpload', () => ({
  useClientDocumentUpload: () => ({
    resolveUploadedDocuments: mocks.resolveUploadedDocuments,
  }),
}));

vi.mock('./useDocsUpload', () => ({
  useDocsUpload: () => ({ startSession: mocks.startSession }),
}));

function makeManifest(
  id: string,
  organizationId: string,
): TPersistedUploadSession {
  return {
    id,
    clientProfileId: 'client-1',
    organizationId,
    namespace: ClientDocumentNamespaceEnum.ConsentForm,
    label: 'Docs',
    createdAt: Date.now(),
    items: [
      {
        refId: `ref-${id}`,
        name: 'consent.pdf',
        uri: 'file:///consent.pdf',
        mimeType: 'application/pdf',
        status: 'pending',
      },
    ],
  };
}

beforeEach(() => {
  mocks.activeOrgId = 'org-1';
  mocks.startSession.mockReset();
  mocks.resolveUploadedDocuments.mockReset();
  mocks.loadResumableManifests.mockReset().mockResolvedValue([]);
  mocks.deleteUploadManifest.mockReset().mockResolvedValue(undefined);
  mocks.canReusePresign.mockReset().mockReturnValue(false);
  mocks.startUploadSession.mockReset();
  mocks.completeUploadSession.mockReset();
  mocks.failUploadSession.mockReset();
});

describe('useResumeDocsUploads', () => {
  it('leaves another organization’s manifest untouched, then resumes it after an org switch', async () => {
    const manifest = makeManifest('manifest-org-2', 'org-2');
    mocks.loadResumableManifests.mockResolvedValue([manifest]);

    const { rerender } = await renderHook(
      (props: { enabled: boolean }) => useResumeDocsUploads(props.enabled),
      { initialProps: { enabled: true } },
    );

    await waitFor(() =>
      expect(mocks.loadResumableManifests).toHaveBeenCalledTimes(1),
    );
    await act(async () => undefined);

    expect(mocks.startSession).not.toHaveBeenCalled();
    expect(mocks.deleteUploadManifest).not.toHaveBeenCalled();

    mocks.activeOrgId = 'org-2';
    await rerender({ enabled: true });

    await waitFor(() => expect(mocks.startSession).toHaveBeenCalledTimes(1));

    expect(mocks.startSession).toHaveBeenCalledWith(
      [
        {
          uri: 'file:///consent.pdf',
          name: 'consent.pdf',
          type: 'application/pdf',
        },
      ],
      ClientDocumentNamespaceEnum.ConsentForm,
      'Docs',
      'client-1',
      'org-2',
    );
    expect(mocks.deleteUploadManifest).toHaveBeenCalledWith('manifest-org-2');
  });

  it('does not load resumes until an active organization is known', async () => {
    const manifest = makeManifest('manifest-org-1', 'org-1');
    mocks.loadResumableManifests.mockResolvedValue([manifest]);
    mocks.activeOrgId = null;

    const { rerender } = await renderHook(
      (props: { enabled: boolean }) => useResumeDocsUploads(props.enabled),
      { initialProps: { enabled: true } },
    );

    expect(mocks.loadResumableManifests).not.toHaveBeenCalled();
    expect(mocks.startSession).not.toHaveBeenCalled();

    mocks.activeOrgId = 'org-1';
    await rerender({ enabled: true });

    await waitFor(() => expect(mocks.startSession).toHaveBeenCalledTimes(1));
    expect(mocks.startSession).toHaveBeenCalledWith(
      expect.any(Array),
      ClientDocumentNamespaceEnum.ConsentForm,
      'Docs',
      'client-1',
      'org-1',
    );
  });
});
