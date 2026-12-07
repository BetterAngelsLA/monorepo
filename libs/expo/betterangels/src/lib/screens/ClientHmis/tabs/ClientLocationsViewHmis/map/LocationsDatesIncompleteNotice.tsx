import { Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { StyleSheet } from 'react-native';

/** Shown when all pins are drawn but Clarity's notes page hid some dates. */
export function LocationsDatesIncompleteNotice() {
  return (
    <TextRegular size="xs" style={styles.notice}>
      Some pins have no date because Clarity has more notes than were loaded.
    </TextRegular>
  );
}

const styles = StyleSheet.create({
  notice: {
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
  },
});
