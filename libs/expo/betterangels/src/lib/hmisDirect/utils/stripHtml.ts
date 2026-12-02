const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Clarity returns note bodies as HTML (`<p>srtaftawft</p>`), and the note card
 * renders plain text, so the markup has to come off before display.
 *
 * Deliberately not a sanitiser and not a renderer: it turns the body into text
 * for a `Text` component. Rich rendering is a separate decision, and showing
 * the tags is not one of the options.
 */
export const stripHtml = (html?: string | null): string => {
  if (!html) return '';

  const withoutTags = html
    // Block-level tags become a space so words on either side don't run
    // together; every other tag is simply dropped.
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6])[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '');

  const decoded = withoutTags.replace(
    /&(amp|lt|gt|quot|#39|apos|nbsp);/g,
    (entity) => ENTITIES[entity] ?? entity,
  );

  return decoded.replace(/\s+/g, ' ').trim();
};
