import type { ReactNativeFile } from '@monorepo/expo/shared/clients';
import { act, renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ClientDocumentNamespaceEnum } from '../../../../apollo';
import { useClientDocumentUpload } from './useClientDocumentUpload';

const mocks = vi.hoisted(() => ({
  createUploads: vi.fn(),
  resolveUploads: vi.fn(),
  runPresignedUpload: vi.fn(),
  mutationCount: 0,
}));

vi.mock('@apollo/client/react', () => ({
  useMutation: () => {
    mocks.mutationCount += 1;
    return [
      mocks.mutationCount === 1 ? mocks.createUploads : mocks.resolveUploads,
    ];
  },
}));

vi.mock('@monorepo/expo/shared/services', () => ({
  runPresignedUpload: mocks.runPresignedUpload,
  toPresignedUploads: (uploads: unknown[]) => uploads,
  unwrapPayload: (payload: unknown) => payload,
}));

const FILE = {
  name: 'consent.pdf',
  uri: 'file:///consent.pdf',
  type: 'application/pdf',
} as unknown as ReactNativeFile;

beforeEach(() => {
  mocks.mutationCount = 0;
  mocks.createUploads.mockReset().mockResolvedValue({
    data: {
      generateClientDocumentUploads: {
        __typename: 'AuthorizedPresignedS3UploadsType',
        uploads: [
          {
            __typename: 'AuthorizedPresignedS3UploadType',
            refId: 'ref-1',
            url: 'https://upload.example',
            fields: {},
            presignedKey: 'media/consent.pdf',
            uploadToken: 'upload-token',
          },
        ],
      },
    },
  });
  mocks.resolveUploads.mockReset().mockResolvedValue({
    data: {
      resolveClientDocumentUploads: {
        __typename: 'ClientDocumentUploadsType',
      },
    },
  });
  mocks.runPresignedUpload
    .mockReset()
    .mockImplementation(
      async ({
        generateUpload,
        resolveUpload,
      }: {
        generateUpload: (inputs: unknown[]) => Promise<unknown>;
        resolveUpload: (
          saved: unknown[],
          signal?: AbortSignal,
        ) => Promise<unknown>;
      }) => {
        await generateUpload([
          {
            refId: 'ref-1',
            filename: 'consent.pdf',
            contentType: 'application/pdf',
          },
        ]);
        await resolveUpload(
          [
            {
              refId: 'ref-1',
              filename: 'consent.pdf',
              contentType: 'application/pdf',
              presignedKey: 'media/consent.pdf',
              uploadToken: 'upload-token',
            },
          ],
          undefined,
        );
        return [];
      },
    );
});

describe('useClientDocumentUpload', () => {
  it('sends the organization with the generate and resolve upload mutations', async () => {
    const { result } = await renderHook(() => useClientDocumentUpload());

    await act(async () => {
      await result.current.uploadDocuments({
        clientProfileId: 'client-1',
        organizationId: 'org-1',
        documents: [FILE],
        namespace: ClientDocumentNamespaceEnum.ConsentForm,
      });
    });

    expect(mocks.createUploads).toHaveBeenCalledTimes(1);
    expect(mocks.resolveUploads).toHaveBeenCalledTimes(1);
    expect(mocks.createUploads.mock.calls[0][0]).toMatchObject({
      variables: {
        data: { clientProfileId: 'client-1', organizationId: 'org-1' },
      },
    });
    expect(mocks.resolveUploads.mock.calls[0][0]).toMatchObject({
      variables: {
        data: { clientProfileId: 'client-1', organizationId: 'org-1' },
      },
    });
  });

  it('sends the organization when only resolving already-uploaded files', async () => {
    const { result } = await renderHook(() => useClientDocumentUpload());

    await act(async () => {
      await result.current.resolveUploadedDocuments({
        clientProfileId: 'client-1',
        organizationId: 'org-1',
        namespace: ClientDocumentNamespaceEnum.ConsentForm,
        saved: [
          {
            presignedKey: 'media/consent.pdf',
            filename: 'consent.pdf',
            contentType: 'application/pdf',
            uploadToken: 'upload-token',
          },
        ],
      });
    });

    expect(mocks.createUploads).not.toHaveBeenCalled();
    expect(mocks.resolveUploads).toHaveBeenCalledTimes(1);
    expect(mocks.resolveUploads.mock.calls[0][0]).toMatchObject({
      variables: {
        data: { clientProfileId: 'client-1', organizationId: 'org-1' },
      },
    });
  });
});
