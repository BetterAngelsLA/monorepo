import { markdownToClarityHtmlHmis } from './clarityNoteRichTextHmis';

/**
 * Renders the note editor's Markdown-like text as the HTML Clarity stores.
 *
 * The editor supports a fixed subset (bold, italic, bullet and numbered
 * lists); every tag comes from `markdownToClarityHtmlHmis`, which escapes the
 * user's text. Plain paragraphs keep their previous `<p>` / `<br />` shape.
 */
export const toClarityHtmlHmis = (text: string): string =>
  markdownToClarityHtmlHmis(text);
