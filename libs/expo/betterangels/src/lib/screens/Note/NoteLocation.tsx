import { LocationPinIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses } from '@monorepo/expo/shared/static';
import { DirectionsPopup, TextBold } from '@monorepo/expo/shared/ui-components';
import { StyleSheet, View } from 'react-native';
import {
  MapView,
  Marker,
  PROVIDER_GOOGLE,
  ReplayMask,
} from '@monorepo/expo/shared/ui-components';
type TNoteLocation = {
  location?: {
    point?: number[] | null;
    address?: {
      street?: string | null;
      city?: string | null;
      state?: string | null;
      zipCode?: string | null;
      formattedAddress?: string | null;
    } | null;
  } | null;
};

export default function NoteLocation({
  note,
}: {
  note: TNoteLocation | undefined;
}) {
  const point = note?.location?.point;

  if (!point) {
    return null;
  }

  return (
    <View>
      <TextBold mb="xs" size="sm">
        Location
      </TextBold>
      <ReplayMask>
        <MapView
          zoomEnabled={false}
          scrollEnabled={false}
          provider={PROVIDER_GOOGLE}
          region={{
            longitudeDelta: 0.005,
            latitudeDelta: 0.005,
            latitude: point[1],
            longitude: point[0],
          }}
          style={styles.map}
          userInterfaceStyle="light"
        >
          <Marker
            coordinate={{
              latitude: point[1],
              longitude: point[0],
            }}
          >
            <LocationPinIcon size="2xl" />
          </Marker>
        </MapView>
      </ReplayMask>

      <DirectionsPopup address={note?.location?.address} />
    </View>
  );
}

const styles = StyleSheet.create({
  map: {
    width: '100%',
    height: 97,
    borderRadius: Radiuses.xs,
    borderWidth: 1,
    borderColor: Colors.NEUTRAL_LIGHT,
  },
});
