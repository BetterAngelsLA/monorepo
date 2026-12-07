import { Spacings } from '@monorepo/expo/shared/static';
import { TextRegular } from '@monorepo/expo/shared/ui-components';
import { StyleSheet, Text, View } from 'react-native';
import {
  clarityHtmlToMarkdownHmis,
  parseClarityNoteMarkdownHmis,
  TClarityNoteSpan,
} from '../../../hmisDirect/utils/clarityNoteRichTextHmis';

function Spans({ spans }: { spans: TClarityNoteSpan[] }) {
  return (
    <>
      {spans.map((span, index) => (
        <Text
          key={`${index}-${span.text}`}
          style={[
            span.bold && styles.bold,
            span.italic && styles.italic,
          ]}
        >
          {span.text}
        </Text>
      ))}
    </>
  );
}

/** Clarity's note HTML reduced to the subset the app authors. */
export function ClarityNoteBodyHmis({ html }: { html: string }) {
  const blocks = parseClarityNoteMarkdownHmis(
    clarityHtmlToMarkdownHmis(html),
  );

  if (!blocks.length) return null;

  return (
    <View>
      {blocks.map((block, blockIndex) =>
        block.type === 'paragraph' ? (
          <TextRegular key={blockIndex} selectable>
            <Spans spans={block.spans} />
            {blockIndex < blocks.length - 1 ? '\n\n' : ''}
          </TextRegular>
        ) : (
          <View key={blockIndex} style={styles.list}>
            {block.items.map((item, itemIndex) => (
              <View key={itemIndex} style={styles.listItem}>
                <Text style={styles.marker}>
                  {block.ordered ? `${itemIndex + 1}.` : '•'}
                </Text>
                <Text style={styles.itemText}>
                  <Spans spans={item} />
                </Text>
              </View>
            ))}
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  list: {
    marginTop: Spacings.xs,
    gap: Spacings.xxs,
  },
  listItem: {
    flexDirection: 'row',
    gap: Spacings.xs,
    alignItems: 'flex-start',
  },
  marker: {
    minWidth: 14,
  },
  itemText: {
    flex: 1,
  },
});
