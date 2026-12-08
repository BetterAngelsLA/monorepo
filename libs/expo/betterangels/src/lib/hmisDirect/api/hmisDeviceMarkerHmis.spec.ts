import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  clearHmisDeviceMarkerHmis,
  hasHmisDeviceMarkerHmis,
  markHmisDeviceSessionHmis,
} from './hmisDeviceMarkerHmis';

vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
  },
}));

describe('hmisDeviceMarkerHmis', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is false until an HMIS login marks the device', async () => {
    vi.mocked(AsyncStorage.getItem).mockResolvedValue(null);

    await expect(hasHmisDeviceMarkerHmis()).resolves.toBe(false);

    vi.mocked(AsyncStorage.getItem).mockResolvedValue('1');

    await expect(hasHmisDeviceMarkerHmis()).resolves.toBe(true);
  });

  it('sets and clears the marker', async () => {
    await markHmisDeviceSessionHmis();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      'hmis_device_session',
      '1',
    );

    await clearHmisDeviceMarkerHmis();
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('hmis_device_session');
  });
});
