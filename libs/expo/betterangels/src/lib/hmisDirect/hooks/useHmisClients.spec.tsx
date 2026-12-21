import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHmisClients } from './useHmisClients';

const mocks = vi.hoisted(() => ({
  getClient: vi.fn(),
}));

vi.mock('./useClientHmis', () => ({
  getClientQueryKey: (_baseUrl: string, id: string) => ['client', id],
}));

vi.mock('../api', () => ({
  HMIS_QUERY_STALE_TIME_MS: 0,
}));

vi.mock('./useHmisApiClient', () => ({
  useHmisApiClient: () => ({
    apiClient: { getClient: mocks.getClient },
    baseUrl: 'https://hmis.test.invalid',
  }),
}));

describe('useHmisClients', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClient.mockImplementation((id: string) =>
      Promise.resolve({
        data: { id, first_name: `First ${id}`, last_name: 'Client' },
      }),
    );
  });

  it('dedupes the ids into one query per client', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = await renderHook(() => useHmisClients(['1', '1', '2']), {
      wrapper,
    });

    await waitFor(() => expect(result.current.size).toBe(2));
    expect(mocks.getClient).toHaveBeenCalledTimes(2);
    expect(result.current.get('1')?.first_name).toBe('First 1');
    expect(result.current.get('2')?.first_name).toBe('First 2');
  });
});
