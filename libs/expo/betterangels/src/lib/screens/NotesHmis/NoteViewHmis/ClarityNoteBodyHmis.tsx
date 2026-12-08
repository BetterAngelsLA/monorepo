import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { EnrichedText } from 'react-native-enriched-html';
import { StyleSheet } from 'react-native';
import { sanitizeClarityNoteHtmlHmis } from '../../../hmisDirect/utils/clarityNoteHtmlHmis';

/** Clarity's note HTML reduced to the subset the app authors. */
export function ClarityNoteBodyHmis({ html }: { html: string }) {
  const safeHtml = sanitizeClarityNoteHtmlHmis(html);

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
