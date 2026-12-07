import { FileOutlineIcon, PlusIcon } from '@monorepo/expo/shared/icons';
import { Colors, Radiuses } from '@monorepo/expo/shared/static';
import { StyleSheet, View } from 'react-native';
import { EmptyStateCard } from '../../../ui-components/EmptyStateCard';

export default function EmptyState() {
  return (
    <EmptyStateCard
      icon={<FileOutlineIcon size={40} color={Colors.NEUTRAL_EXTRA_DARK} />}
      badge={
        <View style={styles.badge}>
          <PlusIcon size={10} color={Colors.PRIMARY_EXTRA_DARK} />
        </View>
      }
      title="No files yet"
      body="After you upload a file, it will appear here along with its folder."
    />
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: 25,
    bottom: 25,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radiuses.xxxl,
    backgroundColor: Colors.PRIMARY_LIGHT,
    borderWidth: 2,
    borderColor: Colors.PRIMARY_EXTRA_LIGHT,
  },
});
