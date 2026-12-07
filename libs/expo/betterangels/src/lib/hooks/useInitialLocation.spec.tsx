import { renderHook, waitFor } from '@testing-library/react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInitialLocation } from './useInitialLocation';

const mocks = vi.hoisted(() => ({
  getUserLocation: vi.fn(),
  reverseGeocode: vi.fn(),
  useUserDefaultNoteLocation: vi.fn(),
}));

vi.mock('@monorepo/expo/shared/ui-components', () => ({
  getUserLocation: mocks.getUserLocation,
  useGooglePlaces: () => ({ reverseGeocode: mocks.reverseGeocode }),
}));

vi.mock(
  '../state/userPreferencesState/hooks/useUserDefaultNoteLocation',
  () => ({
    useUserDefaultNoteLocation: mocks.useUserDefaultNoteLocation,
  }),
);

const defaultLocation = {
  latitude: 34.05,
  longitude: -118.25,
  formattedAddress: '1 Default St',
  shortAddressName: 'Default',
  components: [],
};

const noteLocation = {
  latitude: 34.1,
  longitude: -118.3,
  formattedAddress: '2 Note Ave',
  shortAddressName: 'Note',
  components: [],
};

describe('useInitialLocation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUserLocation.mockResolvedValue({ location: null });
    mocks.useUserDefaultNoteLocation.mockReturnValue([defaultLocation]);
  });

  it('does not replace the note location with the user default while editing', async () => {
    const setValue = vi.fn();

    await renderHook(() =>
      useInitialLocation(true, noteLocation, setValue),
    );

    await waitFor(() => expect(mocks.getUserLocation).toHaveBeenCalled());
    expect(setValue).not.toHaveBeenCalled();
  });

  it('hydrates the user default location for a new note', async () => {
    const setValue = vi.fn();

    await renderHook(() =>
      useInitialLocation(false, undefined, setValue),
    );

    await waitFor(() =>
      expect(setValue).toHaveBeenCalledWith('location', defaultLocation),
    );
  });
});
