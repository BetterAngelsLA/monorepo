import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useHmisNoteLinkagesBulkHmis } from './useHmisNoteLinkagesBulkHmis';

const mocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({
  useQuery: mocks.useQuery,
}));

const linkage = (id: string) => ({
  noteHmisId: id,
  location: null,
  providedServices: [],
  requestedServices: [],
});

describe('useHmisNoteLinkagesBulkHmis', () => {
  beforeEach(() => {
    mocks.useQuery.mockReset();
    mocks.useQuery.mockImplementation(
      (
        _document: unknown,
        options: { skip?: boolean; variables: { clientHmisId: string } },
      ) => ({
        data: options.skip
          ? undefined
          : { hmisNoteLinkagesBulk: [linkage('2'), linkage('1')] },
      }),
    );
  });

  it('dedupes and sorts ids before they become the query variables', async () => {
    const { result } = await renderHook(() =>
      useHmisNoteLinkagesBulkHmis('client-1', ['2', '1', '2']),
    );

    expect(mocks.useQuery.mock.calls[0][1].variables).toEqual({
      clientHmisId: 'client-1',
      noteHmisIds: ['1', '2'],
    });
    expect(result.current.byNoteId.get('1')).toEqual(linkage('1'));
    expect(result.current.byNoteId.get('2')).toEqual(linkage('2'));
  });

  it('keeps the previous map when the client id becomes transiently undefined', async () => {
    const { result, rerender } = await renderHook(
      ({ client, ids }: { client?: string; ids: string[] }) =>
        useHmisNoteLinkagesBulkHmis(client, ids),
      { initialProps: { client: 'client-1', ids: ['1', '2'] } },
    );

    expect(result.current.byNoteId.size).toBe(2);

    rerender({ client: undefined, ids: ['1', '2'] });

    expect(result.current.byNoteId.size).toBe(2);
    expect(result.current.byNoteId.get('1')).toEqual(linkage('1'));
  });
});
