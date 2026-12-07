import { Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { StyleSheet } from 'react-native';

/** Shown when the server cap or the notes page hid located notes. */
export function LocationsTruncatedNotice() {
  return (
    <TextRegular size="xs" style={styles.notice}>
      Showing this client's most recent locations. Older pins may be missing.
    </TextRegular>
  );
}

const styles = StyleSheet.create({
  notice: {
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
  },
});
