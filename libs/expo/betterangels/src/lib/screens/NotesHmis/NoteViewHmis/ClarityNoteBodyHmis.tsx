import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { useMemo } from 'react';
import { EnrichedText } from 'react-native-enriched-html';
import { StyleSheet } from 'react-native';
import { sanitizeClarityNoteHtmlHmis } from '../../../hmisDirect/utils/clarityNoteHtmlHmis';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';

/** Whether Clarity's HTML has anything visible after sanitization. */
export function hasClarityNoteBodyHmis(html: string): boolean {
  return stripHtml(sanitizeClarityNoteHtmlHmis(html)).trim().length > 0;
}

/** Renders Clarity's note HTML through the app's sanitization boundary. */
export function ClarityNoteBodyHmis({ html }: { html: string }) {
  const safeHtml = useMemo(() => sanitizeClarityNoteHtmlHmis(html), [html]);

  if (!hasClarityNoteBodyHmis(html)) return null;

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
