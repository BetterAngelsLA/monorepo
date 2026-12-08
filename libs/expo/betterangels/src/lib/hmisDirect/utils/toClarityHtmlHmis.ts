import { plainTextToClarityHtmlHmis } from './clarityNoteHtmlHmis';

/**
 * Plain text (e.g. generated GIRP text) as the HTML Clarity stores.
 *
 * Authored rich text goes through `sanitizeClarityNoteHtmlHmis` instead; this
 * helper exists for text sources that have no HTML structure.
 */
export const toClarityHtmlHmis = (text: string): string =>
  plainTextToClarityHtmlHmis(text);
