const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

/**
 * Clarity returns note bodies as HTML (`<p>srtaftawft</p>`), and the note card
 * renders plain text, so the markup has to come off before display.
 *
 * Its contract is that the result contains no markup *and no angle brackets*:
 * a single strip pass can leave a tag behind when the input nests one inside
 * another (`<scr<script>ipt>`), and decoding `&lt;` back into `<` would put the
 * brackets straight back. Both are removed rather than escaped, because the
 * output feeds a `Text` component that never parses markup — so there is
 * nothing to preserve, and no sanitiser dependency to carry for it.
 */
export const stripHtml = (html?: string | null): string => {
  if (!html) return '';

  const withoutTags = html
    // Block-level tags become a space so words on either side don't run
    // together; every other tag is simply dropped.
    .replace(/<\/?(p|div|br|li|ul|ol|h[1-6])[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '');

  const decoded = withoutTags
    .replace(
      /&(amp|quot|#39|apos|nbsp);/g,
      (entity) => ENTITIES[entity] ?? entity,
    )
    // Dropped, not decoded: `<` and `>` are the characters that could form a
    // tag, and this string is only ever shown as text.
    .replace(/&(lt|gt);/g, '');

  return decoded.replace(/\s+/g, ' ').trim();
};
