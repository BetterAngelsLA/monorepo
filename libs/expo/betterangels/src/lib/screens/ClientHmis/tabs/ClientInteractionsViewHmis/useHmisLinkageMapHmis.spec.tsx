import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useHmisLinkageMapHmis } from './useHmisLinkageMapHmis';

const { bulkCalls, bulkResult } = vi.hoisted(() => ({
  bulkCalls: [] as string[][],
  bulkResult: { current: new Map<string, unknown>() },
}));

vi.mock('../../../NotesHmis/useHmisNoteLinkagesBulkHmis', () => ({
  useHmisNoteLinkagesBulkHmis: (
    _clientHmisId: string | undefined,
    noteHmisIds: string[],
  ) => {
    bulkCalls.push(noteHmisIds);

    // Real hook memoizes the map by query data; keep it stable per id set so
    // the merge effect does not loop.
    const key = noteHmisIds.join(',');
    const previous = bulkResult.current;
    const sameKey =
      previous.size === noteHmisIds.length &&
      noteHmisIds.every((id) => previous.has(id));

    if (!sameKey) {
      bulkResult.current = new Map(
        noteHmisIds.map((id) => [id, { noteHmisId: id }]),
      );
    }

    return { byNoteId: bulkResult.current };
  },
}));

describe('useHmisLinkageMapHmis', () => {
  beforeEach(() => {
    bulkCalls.length = 0;
    bulkResult.current = new Map();
  });

  it('fetches only new ids and merges each page', async () => {
    const { result, rerender } = await renderHook(
      ({ ids }: { ids: string[] }) => useHmisLinkageMapHmis('client-1', ids),
      { initialProps: { ids: ['1', '2'] } },
    );

    await waitFor(() => expect(result.current.linkagesById.size).toBe(2));
    expect(bulkCalls.at(-1)).toEqual(['1', '2']);

    rerender({ ids: ['1', '2'] });
    await waitFor(() => expect(bulkCalls.at(-1)).toEqual([]));

    rerender({ ids: ['1', '2', '3'] });
    await waitFor(() => expect(result.current.linkagesById.size).toBe(3));
    expect(bulkCalls.at(-1)).toEqual(['3']);
  });

  it('clears the fetched set on refresh', async () => {
    const { result } = await renderHook(() =>
      useHmisLinkageMapHmis('client-1', ['1', '2']),
    );

    await waitFor(() => expect(result.current.linkagesById.size).toBe(2));

    bulkCalls.length = 0;
    await act(async () => {
      result.current.refresh();
    });

    await waitFor(() =>
      expect(bulkCalls.some((ids) => ids.join(',') === '1,2')).toBe(true),
    );
  });
});
