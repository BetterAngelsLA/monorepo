import { LocationPinIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses } from '@monorepo/expo/shared/static';
import {
  DirectionsPopup,
  MapView,
  Marker,
  PROVIDER_GOOGLE,
  ReplayMask,
  TextBold,
} from '@monorepo/expo/shared/ui-components';
import { StyleSheet, View } from 'react-native';

type TAddress = {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zipCode?: string | null;
  formattedAddress?: string | null;
};

type TLocation = {
  point?: number[] | null;
  address?: TAddress | null;
} | null;

type TProps = {
  location?: TLocation;
};

export function HmisNoteLocationPreview({ location }: TProps) {
  const longitude = location?.point?.[0];
  const latitude = location?.point?.[1];

  if (
    typeof longitude !== 'number' ||
    typeof latitude !== 'number' ||
    !location?.address
  ) {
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
            latitude,
            longitude,
          }}
          style={styles.map}
          userInterfaceStyle="light"
        >
          <Marker coordinate={{ latitude, longitude }}>
            <LocationPinIcon size="2xl" />
          </Marker>
        </MapView>
      </ReplayMask>
      <DirectionsPopup address={location.address} />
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
