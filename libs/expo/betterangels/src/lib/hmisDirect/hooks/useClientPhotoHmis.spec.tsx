import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useClientPhotoHmis } from './useClientPhotoHmis';

const mocks = vi.hoisted(() => ({
  getAuthHeadersHmis: vi.fn(),
}));

vi.mock('@monorepo/expo/shared/clients', () => ({
  getAuthHeadersHmis: mocks.getAuthHeadersHmis,
  useClientPhotoVersionHmis: () => 0,
}));

vi.mock('./useHmisApiClient', () => ({
  useHmisApiClient: () => ({ baseUrl: 'https://clarity.test' }),
}));

const renderPhoto = async (
  clientId: number,
  hasPhoto: boolean,
  headers?: Record<string, string> | null,
) => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(
    () => useClientPhotoHmis(clientId, hasPhoto, headers),
    { wrapper },
  );
};

describe('useClientPhotoHmis', () => {
  beforeEach(() => {
    mocks.getAuthHeadersHmis.mockReset();
    mocks.getAuthHeadersHmis.mockResolvedValue({
      Authorization: 'Bearer token',
    });
  });

  it('uses shared headers without issuing a header query', async () => {
    const headers = { Authorization: 'Bearer shared' };
    const { result } = await renderPhoto(42, true, headers);

    expect(result.current.thumbnailUri).toBe(
      'https://clarity.test/api1/clients/42/photo/thumb',
    );
    expect(result.current.headers).toBe(headers);
    expect(mocks.getAuthHeadersHmis).not.toHaveBeenCalled();
  });

  it('loads headers when the screen does not provide them', async () => {
    const { result } = await renderPhoto(42, true);

    await waitFor(() =>
      expect(result.current.thumbnailUri).toContain('/photo/thumb'),
    );
    expect(result.current.headers).toEqual({
      Authorization: 'Bearer token',
    });
  });

  it('returns no URLs when Clarity has no photo', async () => {
    const { result } = await renderPhoto(42, false, {
      Authorization: 'Bearer shared',
    });

    expect(result.current.thumbnailUri).toBeNull();
    expect(result.current.contentUri).toBeNull();
  });
});
