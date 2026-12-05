/**
 * Escapes text for a Clarity note body.
 *
 * Clarity stores the body as HTML and reads it back as HTML, so text typed into
 * the note field that contains `<`, `>` or `&` would otherwise be reinterpreted
 * as markup by whoever opens the note next.
 */
const escapeHtml = (text: string): string =>
  text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/**
 * Renders plain text as the HTML Clarity round-trips.
 *
 * The editor is a plain text field, but Clarity's own note bodies are block
 * markup: a blank line is a paragraph and a single newline is a line break
 * inside it. Sending the text as-is (or wrapped in one `<p>`) collapses every
 * paragraph on save, so the text is split the way it was typed.
 */
export const toClarityHtmlHmis = (text: string): string =>
  text
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim() !== '')
    .map(
      (paragraph) =>
        `<p>${escapeHtml(paragraph).replace(/\r?\n/g, '<br />')}</p>`,
    )
    .join('');
