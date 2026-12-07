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

  it('round-trips ordered lists as numbers, not bullets', () => {
    const html = markdownToClarityHtmlHmis('1. one\n2. two');

    expect(html).toBe('<ol><li>one</li><li>two</li></ol>');
    expect(clarityHtmlToMarkdownHmis(html)).toBe('1. one\n2. two');
  });

  it('keeps bold and italic when they are nested', () => {
    expect(markdownToClarityHtmlHmis('**_text_**')).toBe(
      '<p><strong><em>text</em></strong></p>',
    );
    expect(markdownToClarityHtmlHmis('_**text**_')).toBe(
      '<p><strong><em>text</em></strong></p>',
    );
    expect(
      parseClarityNoteMarkdownHmis(
        clarityHtmlToMarkdownHmis('<p><strong><em>very</em></strong></p>'),
      ),
    ).toEqual([
      {
        type: 'paragraph',
        spans: [{ text: 'very', bold: true, italic: true }],
      },
    ]);
  });

  it('puts a boundary where an unsupported block tag was removed', () => {
    expect(
      clarityHtmlToMarkdownHmis('<h4>Plan</h4><p>Met at the shelter.</p>'),
    ).toBe('Plan Met at the shelter.');
    expect(clarityHtmlToMarkdownHmis('<div>one</div><div>two</div>')).toBe(
      'one two',
    );
  });

  it('renders numbered lists and paragraphs', () => {
    const blocks = parseClarityNoteMarkdownHmis('Intro\n\n1. first\n2. second');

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
    ).toBe('one\n\ntwo');
  });
});
