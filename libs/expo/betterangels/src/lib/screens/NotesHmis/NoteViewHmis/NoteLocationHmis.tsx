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
import { ViewNoteHmisQuery } from './__generated__/NoteViewHmis.generated';

export default function NoteLocationHmis({
  hmisNote,
}: {
  hmisNote: ViewNoteHmisQuery['hmisNote'] | undefined;
}) {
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
            latitude: hmisNote?.location?.point[1],
            longitude: hmisNote?.location?.point[0],
          }}
          style={styles.map}
          userInterfaceStyle="light"
        >
          <Marker
            coordinate={{
              latitude: hmisNote?.location?.point[1],
              longitude: hmisNote?.location?.point[0],
            }}
          >
            <LocationPinIcon size="2xl" />
          </Marker>
        </MapView>
      </ReplayMask>

      <DirectionsPopup address={hmisNote?.location?.address} />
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
