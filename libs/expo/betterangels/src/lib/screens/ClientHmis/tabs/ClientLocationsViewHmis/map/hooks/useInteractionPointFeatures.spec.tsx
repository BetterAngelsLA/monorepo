import { renderHook } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInteractionPointFeatures } from './useInteractionPointFeatures';

const mocks = vi.hoisted(() => ({
  useClientNoteLocationsHmis: vi.fn(),
}));

/**
 * A spy for the shared `toPointFeature`, not a copy of it: this spec pins what
 * the hook hands it (which coordinate is latitude, which row is most recent),
 * and the geo shape the shared helper builds has its own coverage.
 */
vi.mock('@monorepo/expo/shared/ui-components', () => ({
  toPointFeature: (props: Record<string, unknown>) => props,
}));

vi.mock('./useClientNoteLocationsHmis', () => ({
  useClientNoteLocationsHmis: mocks.useClientNoteLocationsHmis,
}));

const locationResult = (
  overrides: Partial<{
    interactions: unknown[];
    loading: boolean;
    error: unknown;
    truncated: boolean;
  }> = {},
) => ({
  interactions: [
    { id: '420', date: '2026-12-02', location: { point: [-118.3, 34.1] } },
    { id: '418', date: '2026-11-01', location: { point: [-118.25, 34.05] } },
  ],
  loading: false,
  error: null,
  truncated: false,
  ...overrides,
});

const renderFeatures = async (clientHmisId: string) =>
  await renderHook(() => useInteractionPointFeatures(clientHmisId));

describe('useInteractionPointFeatures', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reads a point as longitude, latitude in that order', async () => {
    mocks.useClientNoteLocationsHmis.mockReturnValue(locationResult());

    const { result } = await renderFeatures('client-1');

    expect(result.current.pointFeatures[0]).toMatchObject({
      id: '420',
      longitude: -118.3,
      latitude: 34.1,
    });
    expect(result.current.pointFeatures[1]).toMatchObject({
      latitude: 34.05,
      longitude: -118.25,
    });
  });

  it('marks only the first, newest interaction as most recent', async () => {
    mocks.useClientNoteLocationsHmis.mockReturnValue(locationResult());

    const { result } = await renderFeatures('client-1');

    expect(
      result.current.pointFeatures.map((f) => f.mostRecent),
    ).toEqual([true, false]);
  });

  it('passes the interaction date through as a Date', async () => {
    mocks.useClientNoteLocationsHmis.mockReturnValue(locationResult());

    const { result } = await renderFeatures('client-1');

    expect(result.current.pointFeatures[0].interactedAt).toEqual(
      new Date('2026-12-02'),
    );
  });

  it('records no interaction date when the location has none', async () => {
    mocks.useClientNoteLocationsHmis.mockReturnValue(
      locationResult({
        interactions: [
          { id: '418', date: null, location: { point: [-118.25, 34.05] } },
        ],
      }),
    );

    const { result } = await renderFeatures('client-1');

    // `parseDateString` answers `undefined` for a missing value; the point
    // feature carries that through rather than inventing a date.
    expect(result.current.pointFeatures[0].interactedAt).toBeUndefined();
  });

  it('passes the list state through', async () => {
    const error = new Error('boom');
    mocks.useClientNoteLocationsHmis.mockReturnValue(
      locationResult({
        interactions: [],
        loading: true,
        error,
        truncated: true,
      }),
    );

    const { result } = await renderFeatures('client-1');

    expect(result.current.loading).toBe(true);
    expect(result.current.error).toBe(error);
    expect(result.current.truncated).toBe(true);
    expect(result.current.interactions).toEqual([]);
  });
});
