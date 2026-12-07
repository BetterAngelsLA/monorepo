import { StyleSheet } from 'react-native';
import { TextRegular } from '@monorepo/expo/shared/ui-components';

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
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
