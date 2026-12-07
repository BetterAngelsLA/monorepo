import { LocationPinIcon } from '@monorepo/expo/shared/icons';
import { View } from 'react-native';
import { HmisEmptyState } from '../../HmisEmptyState';
import { hmisEmptyLocationsCopy } from '../../hmisEmptyCopy';

export function EmptyState() {
  return (
    <View style={{ flex: 1, justifyContent: 'center' }}>
      <HmisEmptyState
        icon={<LocationPinIcon size="2xl" />}
        title={hmisEmptyLocationsCopy.title}
        body={hmisEmptyLocationsCopy.body}
      />
    </View>
  );
}
