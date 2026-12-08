import {
  getUserLocation,
  useGooglePlaces,
} from '@monorepo/expo/shared/ui-components';
import { LocationObject } from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { LocationDraft } from '../screens/NotesHmis/NoteFormHmis';
import { useUserDefaultNoteLocation } from '../state/userPreferencesState/hooks/useUserDefaultNoteLocation';

const INITIAL_LOCATION = {
  longitude: -118.258815,
  latitude: 34.048655,
};

export function useInitialLocation(
  editing: boolean | undefined,
  location: LocationDraft | undefined,
  setValue?: (name: 'location', value: LocationDraft) => void,
) {
  const places = useGooglePlaces();
  const [userLocation, setUserLocation] = useState<LocationObject | null>(null);
  const [defaultLocation] = useUserDefaultNoteLocation();

  const editingRef = useRef(editing);
  const locationRef = useRef(location);
  const setValueRef = useRef(setValue);

  // Kept in an effect rather than assigned during render: writing a ref while
  // rendering is what `react-hooks/refs` rejects, and the consumers below only
  // read these after a commit. Declared first so it runs before them.
  useEffect(() => {
    editingRef.current = editing;
    locationRef.current = location;
    setValueRef.current = setValue;
  });

  useEffect(() => {
    // Editing owns the note's stored location; the user's default is only a
    // starting point for a new note and must not overwrite it.
    if (
      !editingRef.current &&
      defaultLocation &&
      defaultLocation.latitude &&
      defaultLocation.longitude
    ) {
      setValueRef.current?.('location', {
        ...locationRef.current,
        longitude: defaultLocation.longitude,
        latitude: defaultLocation.latitude,
        formattedAddress: defaultLocation.formattedAddress,
        shortAddressName: defaultLocation.shortAddressName,
        components: defaultLocation.components,
      } as LocationDraft);
    }

    /**
     * Records a point, with its address when the geocoder can supply one.
     *
     * `reverseGeocode` throws on a real API failure (a denied key, an exhausted
     * quota) rather than returning coordinates as if they were an address; that
     * path keeps the point and invents no address. ZERO_RESULTS is the genuine
     * "no address here" case and still returns coordinates.
     *
     * The catch is here because `onRefine` fires this without awaiting, so a
     * rejection would float.
     */
    const geocodeAndSet = async (latitude: number, longitude: number) => {
      const base = { ...locationRef.current, longitude, latitude };

      try {
        const geocodeResult = await places.reverseGeocode(latitude, longitude);

        setValueRef.current?.('location', {
          ...base,
          formattedAddress: geocodeResult.formattedAddress,
          shortAddressName: geocodeResult.shortAddress,
          components: geocodeResult.addressComponents,
        } as LocationDraft);
      } catch (err) {
        console.error(
          'Reverse geocode failed; recording the point without an address',
          err,
        );

        // Cleared explicitly: `base` carries the previous draft, whose address
        // describes a different point.
        setValueRef.current?.('location', {
          ...base,
          formattedAddress: undefined,
          shortAddressName: undefined,
          components: undefined,
        } as LocationDraft);
      }
    };

    const autoSetInitialLocation = async () => {
      try {
        const result = await getUserLocation({
          onRefine: (refined) => {
            setUserLocation(refined);
            if (!editingRef.current) {
              geocodeAndSet(refined.coords.latitude, refined.coords.longitude);
            }
          },
        });

        if (result?.location) {
          setUserLocation(result.location);
        }

        if (editingRef.current || defaultLocation) return;

        const coords = result?.location?.coords;

        await geocodeAndSet(
          coords?.latitude ?? INITIAL_LOCATION.latitude,
          coords?.longitude ?? INITIAL_LOCATION.longitude,
        );
      } catch (err) {
        console.error('Error auto-setting initial location', err);
      }
    };

    void autoSetInitialLocation();
  }, [places, defaultLocation]);

  return [userLocation];
}
