import sanitizeHtml from 'sanitize-html';

/**
 * Clarity's note body is HTML. The app may only write the small subset the
 * editor offers; everything else is discarded before it reaches Clarity or a
 * renderer.
 */
const CLARITY_NOTE_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'u',
  'ul',
  'ol',
  'li',
  'blockquote',
];

export function sanitizeClarityNoteHtmlHmis(html: string): string {
  const clean = sanitizeHtml(html, {
    allowedTags: CLARITY_NOTE_TAGS,
    allowedAttributes: {
      ul: ['data-type'],
      li: ['checked'],
    },
    disallowedTagsMode: 'discard',
    // Clarity historically used <b>/<i>; normalize them to the editor's tags.
    transformTags: {
      b: 'strong',
      i: 'em',
    },
    // script/style content is PHI or executable; discard it entirely.
    nonTextTags: ['script', 'style', 'textarea', 'option'],
  }).trim();

  // A plain-text source (generated note, legacy value) has no block tags;
  // give Clarity the same paragraph structure the old converter produced.
  if (!clean || clean.includes('<')) return clean;

  // Sanitizing an HTML fragment with only unsupported tags leaves text, not
  // markup. Wrap that text as-is (it is already HTML-escaped) instead of
  // escaping the original tags into visible angle brackets.
  if (/<[a-z][\s\S]*>/i.test(html)) return `<p>${clean}</p>`;

  return plainTextToClarityHtmlHmis(html);
}

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Plain text (e.g. the GIRP generator) as the block HTML Clarity stores. */
export function plainTextToClarityHtmlHmis(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim() !== '')
    .map(
      (paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`,
    )
    .join('');
}
