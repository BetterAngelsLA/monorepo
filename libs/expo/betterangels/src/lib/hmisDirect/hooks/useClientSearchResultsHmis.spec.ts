import { renderHook } from '@testing-library/react-native';
import { useClientSearchResultsHmis } from './useClientSearchResultsHmis';

const mocks = vi.hoisted(() => ({
  query: {} as Record<string, unknown>,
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

describe('useClientSearchResultsHmis', () => {
  it('maps Clarity items to the card type', async () => {
    mocks.query = {
      data: { items: [item] },
      isFetching: false,
      isError: false,
      isSuccess: true,
    };

    const { result } = await renderHook(() => useClientSearchResultsHmis('qastage'));

    expect(result.current.clients).toHaveLength(1);
    expect(result.current.clients[0].id).toBe('479');
    expect(result.current.hasSearched).toBe(true);
    expect(result.current.isEmpty).toBe(false);
  });

  it('is not empty before the user has searched', async () => {
    // The search is disabled under two characters: no answer yet, so the
    // screen must not claim there are no clients.
    mocks.query = {
      data: undefined,
      isFetching: false,
      isError: false,
      isSuccess: false,
    };

    const { result } = await renderHook(() => useClientSearchResultsHmis('q'));

    expect(result.current.hasSearched).toBe(false);
    expect(result.current.isEmpty).toBe(false);
  });

  it('is empty only after a successful search with no matches', async () => {
    mocks.query = {
      data: { items: [] },
      isFetching: false,
      isError: false,
      isSuccess: true,
    };

    const { result } = await renderHook(() => useClientSearchResultsHmis('nobody'));

    expect(result.current.isEmpty).toBe(true);
  });
});
