import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { EnrichedText } from 'react-native-enriched-html';
import { StyleSheet } from 'react-native';

/** Clarity's note HTML reduced to the subset the app authors. */
export function ClarityNoteBodyHmis({ safeHtml }: { safeHtml: string }) {
  if (!safeHtml) return null;

  return (
    <EnrichedText selectable style={styles.body}>
      {safeHtml}
    </EnrichedText>
  );
}

const styles = StyleSheet.create({
  body: {
    padding: Spacings.sm,
    fontSize: FontSizes.md.fontSize,
    color: Colors.PRIMARY_EXTRA_DARK,
  },
});
