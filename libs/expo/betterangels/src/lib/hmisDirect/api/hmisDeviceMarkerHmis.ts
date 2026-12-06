import AsyncStorage from '@react-native-async-storage/async-storage';

const HMIS_DEVICE_MARKER_KEY = 'hmis_device_session';

/**
 * Whether this device has signed into HMIS.
 *
 * Relink trades a Clarity cookie for a Django session. Without this marker a
 * BA-only user on a device that once held a Clarity cookie would be silently
 * signed in as that Clarity user. The marker is set by the HMIS login/relink
 * and cleared by a sign-out or a credential sign-in.
 */
export async function hasHmisDeviceMarkerHmis(): Promise<boolean> {
  return (await AsyncStorage.getItem(HMIS_DEVICE_MARKER_KEY)) === '1';
}

export async function markHmisDeviceSessionHmis(): Promise<void> {
  await AsyncStorage.setItem(HMIS_DEVICE_MARKER_KEY, '1');
}

export async function clearHmisDeviceMarkerHmis(): Promise<void> {
  await AsyncStorage.removeItem(HMIS_DEVICE_MARKER_KEY);
}
