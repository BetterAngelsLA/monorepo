const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/** Matches exactly the entities the map knows, so the two cannot drift. */
const entityPattern = new RegExp(
  `(${Object.keys(ENTITIES)
    .map((entity) => entity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})`,
  'g',
);

/**
 * Walks the markup and keeps only what sits outside a tag.
 *
 * A character loop rather than a tag-matching regex: a single substitution can
 * leave a tag behind when the input nests one inside another
 * (`<scr<script>ipt>`), which is a sanitization bug waiting to happen. This
 * cannot emit `<` or `>` at all — they are the delimiters — so the result is
 * text and only text.
 */
const textOutsideTags = (html: string): string => {
  let out = '';
  let inTag = false;

  for (const char of html) {
    if (char === '<') {
      inTag = true;
      continue;
    }

    if (char === '>') {
      if (inTag) {
        inTag = false;
        // Block boundaries become a space so words on either side don't run
        // together.
        out += ' ';
      }

      continue;
    }

    if (!inTag) {
      out += char;
    }
  }

  return out;
};

/**
 * Clarity returns note bodies as HTML (`<p>srtaftawft</p>`), and the note card
 * renders plain text, so the markup has to come off before display.
 *
 * Not a sanitiser and not a renderer: the result feeds a `Text` component that
 * never parses markup, so the only job is text extraction.
 */
export const stripHtml = (html?: string | null): string => {
  if (!html) return '';

  const decoded = textOutsideTags(html)
    .replace(entityPattern, (entity) => ENTITIES[entity])
    // Dropped, not decoded: these would put the delimiters back.
    .replace(/&(lt|gt);/g, '');

  return decoded.replace(/\s+/g, ' ').trim();
};
