import { Colors, FontSizes, Spacings } from '@monorepo/expo/shared/static';
import { useMemo } from 'react';
import { EnrichedText } from 'react-native-enriched-html';
import { StyleSheet } from 'react-native';
import { sanitizeClarityNoteHtmlHmis } from '../../../hmisDirect/utils/clarityNoteHtmlHmis';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';

/** The sanitized body and whether it has anything visible. */
export function getClarityNoteBodyHmis(html: string): {
  hasContent: boolean;
  safeHtml: string;
} {
  const safeHtml = sanitizeClarityNoteHtmlHmis(html);

  const hasText = stripHtml(safeHtml).trim().length > 0;
  const hasStructuralContent = /<(?:ul|ol|blockquote)\b/i.test(safeHtml);

  return {
    hasContent: hasText || hasStructuralContent,
    safeHtml,
  };
}

/** Whether Clarity's HTML has anything visible after sanitization. */
export function hasClarityNoteBodyHmis(html: string): boolean {
  return getClarityNoteBodyHmis(html).hasContent;
}

type TClarityNoteBodyProps = {
  /** Raw Clarity HTML; sanitized here. */
  html?: string;
  /** Already-sanitized HTML, when the caller needed the gate as well. */
  safeHtml?: string;
  /** Caller-computed gate, when it already ran the shared predicate. */
  hasContent?: boolean;
};

/** Renders Clarity's note HTML through the app's sanitization boundary. */
export function ClarityNoteBodyHmis({ html, safeHtml }: TClarityNoteBodyProps) {
  const body = useMemo(() => {
    const resolved = safeHtml ?? sanitizeClarityNoteHtmlHmis(html ?? '');

    return {
      hasContent: stripHtml(resolved).trim().length > 0,
      safeHtml: resolved,
    };
  }, [html, safeHtml]);

  if (!body.hasContent) return null;

  return (
    <EnrichedText selectable style={styles.body}>
      {body.safeHtml}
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
