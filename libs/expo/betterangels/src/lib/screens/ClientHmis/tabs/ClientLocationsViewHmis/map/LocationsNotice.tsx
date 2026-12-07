import { Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

/** Shared styling for the notices rendered above the locations map. */
export function LocationsNotice({ children }: { children: ReactNode }) {
  return (
    <TextRegular size="xs" style={styles.notice}>
      {children}
    </TextRegular>
  );
}

const styles = StyleSheet.create({
  notice: {
    paddingHorizontal: Spacings.sm,
    paddingVertical: Spacings.xs,
  },
});
