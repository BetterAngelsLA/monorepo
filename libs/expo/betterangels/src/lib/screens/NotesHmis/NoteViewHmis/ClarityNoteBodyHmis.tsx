import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { EnrichedText } from 'react-native-enriched-html';
import { StyleSheet } from 'react-native';

/** Clarity's note HTML reduced to the subset the app authors. */
export function ClarityNoteBodyHmis({ html }: { html: string }) {
  if (!html) return null;

  return (
    <EnrichedText selectable style={styles.body}>
      {html}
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
