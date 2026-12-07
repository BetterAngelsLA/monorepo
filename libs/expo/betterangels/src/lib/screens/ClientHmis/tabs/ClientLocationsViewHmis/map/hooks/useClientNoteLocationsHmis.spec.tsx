import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HmisNoteLocationsCountDocument } from '../__generated__/locationsCount.generated';
import { useClientNoteLocationsHmis } from './useClientNoteLocationsHmis';

const mocks = vi.hoisted(() => ({
  useQuery: vi.fn(),
  useClientNotesHmis: vi.fn(),
}));

vi.mock('@apollo/client/react', () => ({ useQuery: mocks.useQuery }));

vi.mock('../../../../../../hmisDirect/hooks', () => ({
  useClientNotesHmis: mocks.useClientNotesHmis,
}));

const point = (longitude: number, latitude: number) => ({
  point: [longitude, latitude],
  address: { street: '123 Main St' },
});

const locations = (
  rows: { noteHmisId: string; location?: { point: number[] } | null }[],
  count = rows.length,
) => ({
  data: { hmisNoteLocations: rows, hmisNoteLocationsCount: count },
  loading: false,
  error: null,
});

const notes = (
  rows: { id: number | string; date?: string | null }[],
  total = rows.length,
  hasMore = total > rows.length,
) => ({ notes: rows, total, hasMore });

const renderLocations = async (clientHmisId: string) =>
  await renderHook(() => useClientNoteLocationsHmis(clientHmisId));

describe('useClientNoteLocationsHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('joins Clarity dates onto our location rows by note id', async () => {
    mocks.useQuery.mockReturnValue(
      locations([
        { noteHmisId: '418', location: point(-118.25, 34.05) },
        { noteHmisId: '419', location: point(-118.3, 34.1) },
      ]),
    );
    mocks.useClientNotesHmis.mockReturnValue(
      notes([
        { id: '419', date: '2026-12-01' },
        { id: '418', date: '2026-11-01' },
      ]),
    );

    const { result } = await renderLocations('client-1');

    expect(result.current.interactions).toEqual([
      { id: '419', date: '2026-12-01', location: point(-118.3, 34.1) },
      { id: '418', date: '2026-11-01', location: point(-118.25, 34.05) },
    ]);
  });

  it('drops a location without a point and puts dated rows first', async () => {
    // "No date" is not "most recent", and it must not take the index-0 slot
    // used for the "Last Seen" label.
    mocks.useQuery.mockReturnValue(
      locations([
        { noteHmisId: '418', location: point(-118.25, 34.05) },
        { noteHmisId: '999', location: null },
        { noteHmisId: '420', location: point(-118.3, 34.1) },
      ]),
    );
    mocks.useClientNotesHmis.mockReturnValue(
      notes([{ id: '420', date: '2026-12-02' }]),
    );

    const { result } = await renderLocations('client-1');

    expect(result.current.interactions.map((i) => i.id)).toEqual([
      '420',
      '418',
    ]);
    // The null-location row is not a pin; the count still says it exists, so
    // the map must warn rather than pretend every located row was drawn.
    expect(result.current.truncated).toBe(true);
  });

  it('does not warn when unlocated rows are excluded from the server count', async () => {
    mocks.useQuery.mockReturnValue(
      locations(
        [
          { noteHmisId: '418', location: point(-118.25, 34.05) },
          { noteHmisId: '999', location: null },
        ],
        1,
      ),
    );
    mocks.useClientNotesHmis.mockReturnValue(notes([{ id: '418' }]));

    const { result } = await renderLocations('client-1');

    expect(result.current.interactions.map((i) => i.id)).toEqual(['418']);
    expect(result.current.truncated).toBe(false);
  });

  it('gates the location query on the client id and passes it to the notes hook', async () => {
    mocks.useQuery.mockReturnValue(locations([]));
    mocks.useClientNotesHmis.mockReturnValue(notes([]));

    await renderLocations('');

    expect(mocks.useQuery).toHaveBeenCalledWith(expect.anything(), {
      variables: { clientHmisId: '' },
      skip: true,
      fetchPolicy: 'cache-and-network',
    });
    expect(mocks.useClientNotesHmis).toHaveBeenCalledWith('');
  });

  it('reports truncation when the server cap hid location rows', async () => {
    mocks.useQuery.mockReturnValue(
      locations([{ noteHmisId: '418', location: point(-118.25, 34.05) }], 3),
    );
    mocks.useClientNotesHmis.mockReturnValue(notes([{ id: '418' }], 1));

    const { result } = await renderLocations('client-1');

    expect(result.current.truncated).toBe(true);
  });

  it('sets datesIncomplete without claiming truncation when the notes page hides dates', async () => {
    mocks.useQuery.mockReturnValue(
      locations([{ noteHmisId: '418', location: point(-118.25, 34.05) }]),
    );
    mocks.useClientNotesHmis.mockReturnValue(notes([{ id: '418' }], 3));

    const { result } = await renderLocations('client-1');

    expect(result.current.truncated).toBe(false);
    expect(result.current.datesIncomplete).toBe(true);
  });

  it('does not claim truncation when the count is absent', async () => {
    mocks.useQuery.mockImplementation((document: unknown) =>
      document === HmisNoteLocationsCountDocument
        ? { data: undefined, loading: false, error: null }
        : {
            data: {
              hmisNoteLocations: [
                { noteHmisId: '418', location: point(-118.25, 34.05) },
                { noteHmisId: '999', location: null },
              ],
            },
            loading: false,
            error: null,
          },
    );
    mocks.useClientNotesHmis.mockReturnValue(notes([{ id: '418' }], 1));

    const { result } = await renderLocations('client-1');

    expect(result.current.truncated).toBe(false);
  });

  it('does not let an auxiliary count-query error hide locations', async () => {
    const countError = Object.assign(new Error('Unauthorized'), {
      graphQLErrors: [{ extensions: { code: 'UNAUTHENTICATED' } }],
    });
    const noteDate = '2024-01-02T03:04:05.000Z';
    mocks.useQuery.mockImplementation((document: unknown) =>
      document === HmisNoteLocationsCountDocument
        ? { data: undefined, loading: false, error: countError }
        : locations([{ noteHmisId: '418', location: point(-118.25, 34.05) }]),
    );
    mocks.useClientNotesHmis.mockReturnValue(
      notes([{ id: '418', date: noteDate }], 1),
    );

    const { result } = await renderLocations('client-1');

    expect(mocks.useQuery).toHaveBeenCalledWith(
      HmisNoteLocationsCountDocument,
      expect.anything(),
    );
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(result.current.interactions[0]).toMatchObject({
      id: '418',
      date: noteDate,
    });
  });

  it('is not truncated when both counts are complete', async () => {
    mocks.useQuery.mockReturnValue(
      locations([{ noteHmisId: '418', location: point(-118.25, 34.05) }]),
    );
    mocks.useClientNotesHmis.mockReturnValue(notes([{ id: '418' }], 1));

    const { result } = await renderLocations('client-1');

    expect(result.current.truncated).toBe(false);
  });

  it('passes the list loading and error through', async () => {
    const error = new Error('boom');
    mocks.useQuery.mockReturnValue({
      data: undefined,
      loading: true,
      error,
    });
    mocks.useClientNotesHmis.mockReturnValue(notes([]));

    const { result } = await renderLocations('client-1');

    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBe(error);
    expect(result.current.interactions).toEqual([]);
  });
});
