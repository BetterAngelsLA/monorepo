/**
 * The small, fixed subset of Clarity note markup the app authors and renders.
 *
 * Clarity stores notes as HTML. The editor authors Markdown-like text (bold,
 * italic, bullet and numbered lists) and this module is the only translation
 * boundary: every tag the app writes comes from here, and every tag it renders
 * is reduced to these blocks first. Anything else in Clarity's HTML is
 * flattened to text rather than passed through.
 */

export type TClarityNoteSpan = {
  text: string;
  bold?: boolean;
  italic?: boolean;
};

export type TClarityNoteBlock =
  | { type: 'paragraph'; spans: TClarityNoteSpan[] }
  | { type: 'list'; ordered: boolean; items: TClarityNoteSpan[][] };

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const decodeHtml = (text: string): string =>
  text
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');

const INLINE_MARKER =
  /(\*\*\*[^*\n]+\*\*\*|___[^_\n]+___|\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_)/;

function inlineSpans(text: string): TClarityNoteSpan[] {
  const spans: TClarityNoteSpan[] = [];

  for (const part of text.split(INLINE_MARKER)) {
    if (!part) continue;

    if (
      (part.startsWith('***') && part.endsWith('***')) ||
      (part.startsWith('___') && part.endsWith('___'))
    ) {
      spans.push({ text: part.slice(3, -3), bold: true, italic: true });
      continue;
    }

    if (
      (part.startsWith('**') && part.endsWith('**')) ||
      (part.startsWith('__') && part.endsWith('__'))
    ) {
      const inner = part.slice(2, -2);
      const italicInner =
        (inner.startsWith('*') && inner.endsWith('*')) ||
        (inner.startsWith('_') && inner.endsWith('_'));

      spans.push({
        text: italicInner ? inner.slice(1, -1) : inner,
        bold: true,
        ...(italicInner ? { italic: true } : {}),
      });
      continue;
    }

    if (
      (part.startsWith('*') && part.endsWith('*')) ||
      (part.startsWith('_') && part.endsWith('_'))
    ) {
      const inner = part.slice(1, -1);
      const boldInner =
        (inner.startsWith('**') && inner.endsWith('**')) ||
        (inner.startsWith('__') && inner.endsWith('__'));

      spans.push({
        text: boldInner ? inner.slice(2, -2) : inner,
        italic: true,
        ...(boldInner ? { bold: true } : {}),
      });
      continue;
    }

    spans.push({ text: part });
  }

  return spans;
}

function inlineHtml(text: string): string {
  return inlineSpans(text)
    .map((span) => {
      const escaped = escapeHtml(span.text);

      if (span.bold && span.italic) {
        return `<strong><em>${escaped}</em></strong>`;
      }

      if (span.bold) return `<strong>${escaped}</strong>`;
      if (span.italic) return `<em>${escaped}</em>`;

      return escaped;
    })
    .join('');
}

/** Markdown-like note text to the HTML subset Clarity round-trips. */
export function markdownToClarityHtmlHmis(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: string[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    const value = paragraph.join('\n').trim();

    if (value) {
      blocks.push(
        `<p>${value
          .split('\n')
          .map((line) => inlineHtml(line))
          .join('<br />')}</p>`,
      );
    }

    paragraph = [];
  };

  const flushList = () => {
    if (!list) return;

    const tag = list.ordered ? 'ol' : 'ul';
    blocks.push(
      `<${tag}>${list.items
        .map((item) => `<li>${inlineHtml(item)}</li>`)
        .join('')}</${tag}>`,
    );
    list = null;
  };

  for (const line of lines) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);

    if (bullet || numbered) {
      flushParagraph();

      const ordered = !!numbered;
      const item = (bullet?.[1] ?? numbered?.[1] ?? '').trim();

      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }

      list.items.push(item);
      continue;
    }

    if (line.trim() === '') {
      flushParagraph();
      flushList();
      continue;
    }

    if (list) {
      // A non-list line after a list starts a new paragraph.
      flushList();
    }

    paragraph.push(line);
  }

  flushParagraph();
  flushList();

  return blocks.join('');
}

/**
 * The HTML subset back to the Markdown-like text the editor edits.
 *
 * This is deliberately lossy for unsupported tags: the app only offers these
 * four structures, so anything else is shown as text and is not preserved on
 * save. An untouched note is saved from its original HTML instead (see
 * `buildUpdateNoteBodyHmis`).
 */
export function clarityHtmlToMarkdownHmis(html: string): string {
  let text = html;

  // Nested or malformed tags can survive one pass; keep reducing until the
  // string is stable before converting the remaining supported markup.
  let previous = '';
  while (previous !== text) {
    previous = text;
    text = text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '');
  }

  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p\s*>/gi, '\n\n')
    .replace(/<p(\s[^>]*)?>/gi, '')
    .replace(/<(strong|b)(\s[^>]*)?>/gi, '**')
    .replace(/<\/(strong|b)\s*>/gi, '**')
    .replace(/<(em|i)(\s[^>]*)?>/gi, '_')
    .replace(/<\/(em|i)\s*>/gi, '_')
    .replace(
      /<(ul|ol)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi,
      (_match, tag, _attrs, inner) => {
        const items = String(inner)
          .split(/<li(?:\s[^>]*)?>/i)
          .slice(1)
          .map((item) =>
            item
              .replace(/<\/li\s*>/gi, '')
              .replace(/\s*\n+\s*/g, ' ')
              .trim(),
          );

        return `\n${items
          .map(
            (item, index) =>
              `${String(tag).toLowerCase() === 'ol' ? `${index + 1}. ` : '- '}${item}`,
          )
          .join('\n')}\n`;
      },
    );

  previous = '';

  while (previous !== text) {
    previous = text;
    // Unsupported tags are flattened to a boundary, not deleted: dropping
    // them joins words from adjacent blocks ("PlanMet").
    text = text.replace(/<[^>]*>/g, ' ');
  }

  text = decodeHtml(text)
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .trim();

  return text;
}

/** Parse the Markdown-like text into display blocks. */
export function parseClarityNoteMarkdownHmis(
  markdown: string,
): TClarityNoteBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: TClarityNoteBlock[] = [];
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: TClarityNoteSpan[][] } | null = null;

  const flushParagraph = () => {
    const value = paragraph.join('\n').trim();

    if (value) {
      blocks.push({ type: 'paragraph', spans: inlineSpans(value) });
    }

    paragraph = [];
  };

  const flushList = () => {
    if (list) blocks.push({ type: 'list', ...list });
    list = null;
  };

  for (const line of lines) {
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);

    if (bullet || numbered) {
      flushParagraph();

      const ordered = !!numbered;
      const item = (bullet?.[1] ?? numbered?.[1] ?? '').trim();

      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }

      list.items.push(inlineSpans(item));
      continue;
    }

    if (line.trim() === '') {
      flushParagraph();
      flushList();
      continue;
    }

    if (list) flushList();

    paragraph.push(line);
  }

  flushParagraph();
  flushList();

  return blocks;
}
