import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAvailableProgramsHmis } from './useAvailableProgramsHmis';

const mocks = vi.hoisted(() => ({
  getAvailablePrograms: vi.fn(),
}));

vi.mock('../api', () => ({
  ErrorHmisDirect: class ErrorHmisDirect extends Error {},
  fetchAllPagesHmisDirect: async (
    fetchPage: (page: number) => Promise<any>,
  ) => {
    const first = await fetchPage(1);
    const items = [...first.data.items];

    if (first.data._links?.next) {
      const next = await fetchPage(2);
      items.push(...next.data.items);
    }

    return items;
  },
  HMIS_QUERY_KEY_ROOT: 'hmisDirect',
  HMIS_QUERY_STALE_TIME_MS: 0,
}));

vi.mock('./useHmisApiClient', () => ({
  useHmisApiClient: () => ({
    apiClient: { getAvailablePrograms: mocks.getAvailablePrograms },
    baseUrl: 'https://clarity.test',
  }),
}));

const program = (id: number) => ({
  id,
  name: `Program ${id}`,
  template: { enroll_screen: 100 + id },
});

const result = (
  items: ReturnType<typeof program>[],
  pageCount: number,
  hasNext = false,
) => ({
  data: {
    items,
    _meta: { page_count: pageCount },
    _links: hasNext ? { next: 'next' } : {},
  },
  debugInfo: {},
});

const renderPrograms = async (clientHmisId = 'client-1') => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );

  return await renderHook(() => useAvailableProgramsHmis(clientHmisId), {
    wrapper,
  });
};

describe('useAvailableProgramsHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('follows every page Clarity reports', async () => {
    mocks.getAvailablePrograms.mockImplementation((_id: string, page: number) =>
      Promise.resolve(
        page === 1
          ? result([program(1)], 2, true)
          : result([program(2), program(3)], 2),
      ),
    );

    const { result: hook } = await renderPrograms();

    await waitFor(() => expect(hook.current.data?.items).toHaveLength(3));
    expect(mocks.getAvailablePrograms).toHaveBeenNthCalledWith(
      1,
      'client-1',
      1,
    );
    expect(mocks.getAvailablePrograms).toHaveBeenNthCalledWith(
      2,
      'client-1',
      2,
    );
  });

  it('does not request a second page when Clarity reports one', async () => {
    mocks.getAvailablePrograms.mockResolvedValue(result([program(1)], 1));

    const { result: hook } = await renderPrograms();

    await waitFor(() => expect(hook.current.data?.items).toHaveLength(1));
    expect(mocks.getAvailablePrograms).toHaveBeenCalledTimes(1);
  });
});
