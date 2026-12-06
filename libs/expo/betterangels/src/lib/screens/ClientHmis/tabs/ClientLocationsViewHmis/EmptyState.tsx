import { LocationPinIcon } from '@monorepo/expo/shared/icons';
import { Colors } from '@monorepo/expo/shared/static';
import { View } from 'react-native';
import { HmisEmptyState } from '../../HmisEmptyState';

export function EmptyState() {
  return (
    <View style={{ flex: 1 }}>
      <HmisEmptyState
        icon={<LocationPinIcon size="2xl" color={Colors.PRIMARY} />}
        title="No locations yet"
        body="Locations you add to an interaction will appear here."
      />
    </View>
  );
}
