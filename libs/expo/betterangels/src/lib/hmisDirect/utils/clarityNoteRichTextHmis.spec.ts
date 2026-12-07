import {
  clarityHtmlToMarkdownHmis,
  markdownToClarityHtmlHmis,
  parseClarityNoteMarkdownHmis,
} from './clarityNoteRichTextHmis';

describe('clarity note rich text', () => {
  it('round-trips bold, italic and lists through the HTML subset', () => {
    const md = '**Bold** and _italic_\n\n- one\n- two';
    const html = markdownToClarityHtmlHmis(md);

    expect(html).toBe(
      '<p><strong>Bold</strong> and <em>italic</em></p><ul><li>one</li><li>two</li></ul>',
    );
    expect(clarityHtmlToMarkdownHmis(html)).toBe(md);
  });

  it('renders numbered lists and paragraphs', () => {
    const blocks = parseClarityNoteMarkdownHmis(
      'Intro\n\n1. first\n2. second',
    );

    expect(blocks).toEqual([
      { type: 'paragraph', spans: [{ text: 'Intro' }] },
      {
        type: 'list',
        ordered: true,
        items: [[{ text: 'first' }], [{ text: 'second' }]],
      },
    ]);
  });

  it('escapes user text and strips unsupported markup', () => {
    expect(markdownToClarityHtmlHmis('a < b & c')).toBe(
      '<p>a &lt; b &amp; c</p>',
    );

    expect(
      clarityHtmlToMarkdownHmis(
        '<p>one</p><script>alert(1)</script><p>two</p>',
      ),
    ).toBe('one\n\ntwo');

    expect(
      clarityHtmlToMarkdownHmis(
        '<p>one</p><scr<script>ipt>alert(1)</scr</script>ipt><p>two</p>',
      ),
    ).not.toContain('script');
  });
});
