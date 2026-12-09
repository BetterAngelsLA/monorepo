import { renderHook } from '@testing-library/react-native';
import { useClientSearchResultsHmis } from './useClientSearchResultsHmis';

const mocks = vi.hoisted(() => ({
  query: {} as Record<string, unknown>,
  fetchNextPage: vi.fn(),
}));

vi.mock('./useSearchClientsHmis', () => ({
  useSearchClientsHmis: () => mocks.query,
}));

const item = {
  id: 479,
  unique_identifier: '171F11063',
  first_name: 'Qastage',
  last_name: 'Linkcheck',
};

const page = (items: (typeof item)[], total: number) => ({
  data: { items, _meta: { total_count: total } },
  debugInfo: null,
});

describe('useClientSearchResultsHmis', () => {
  beforeEach(() => {
    mocks.fetchNextPage.mockReset();
  });

  it('maps Clarity items to the card type', async () => {
    mocks.query = {
      data: { pages: [page([item], 1)], pageParams: [1] },
      isFetching: false,
      isError: false,
      isSuccess: true,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: mocks.fetchNextPage,
    };

    const { result } = await renderHook(() =>
      useClientSearchResultsHmis('qastage'),
    );

    expect(result.current.clients).toHaveLength(1);
    expect(result.current.clients[0].id).toBe('479');
    expect(result.current.total).toBe(1);
  });

  it('keeps loaded clients while a refetch is in flight', async () => {
    mocks.query = {
      data: { pages: [page([item], 1)], pageParams: [1] },
      isFetching: true,
      isError: false,
      isSuccess: true,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: mocks.fetchNextPage,
    };

    const { result } = await renderHook(() => useClientSearchResultsHmis(''));

    expect(result.current.clients).toHaveLength(1);
    expect(result.current.clients[0].id).toBe('479');
  });

  it('is empty only after a successful search with no matches', async () => {
    mocks.query = {
      data: { pages: [page([], 0)], pageParams: [1] },
      isFetching: false,
      isError: false,
      isSuccess: true,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: mocks.fetchNextPage,
    };

    const { result } = await renderHook(() =>
      useClientSearchResultsHmis('nobody'),
    );

    expect(result.current.isSuccess).toBe(true);
    expect(result.current.clients).toHaveLength(0);
  });

  it('flattens pages, keeps Clarity total, and loads the next page', async () => {
    const second = { ...item, id: 480, unique_identifier: 'SECOND' };
    mocks.query = {
      data: {
        pages: [page([item], 59), page([second], 59)],
        pageParams: [1, 2],
      },
      isFetching: false,
      isError: false,
      isSuccess: true,
      hasNextPage: true,
      isFetchingNextPage: false,
      fetchNextPage: mocks.fetchNextPage,
    };

    const { result } = await renderHook(() => useClientSearchResultsHmis(''));

    expect(result.current.clients).toHaveLength(2);
    expect(result.current.total).toBe(59);
    expect(result.current.hasMore).toBe(true);

    result.current.loadMore();

    expect(mocks.fetchNextPage).toHaveBeenCalledTimes(1);
  });
});
