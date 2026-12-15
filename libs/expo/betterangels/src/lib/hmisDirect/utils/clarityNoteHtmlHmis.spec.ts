import {
  plainTextToClarityHtmlHmis,
  sanitizeClarityNoteHtmlHmis,
} from './clarityNoteHtmlHmis';

describe('clarityNoteHtmlHmis', () => {
  it('keeps the fixed Clarity subset and drops everything else', () => {
    expect(
      sanitizeClarityNoteHtmlHmis(
        '<p><b>Bold</b> <i>italic</i></p><ul><li>one</li></ul><script>alert(1)</script>',
      ),
    ).toBe('<p><strong>Bold</strong> <em>italic</em></p><ul><li>one</li></ul>');
  });

  it('keeps underline, blockquote and checkbox-list markup', () => {
    expect(
      sanitizeClarityNoteHtmlHmis(
        '<p><u>under</u></p><blockquote>quote</blockquote><ul data-type="checkbox"><li checked>done</li><li>todo</li></ul>',
      ),
    ).toBe(
      '<p><u>under</u></p><blockquote>quote</blockquote><ul data-type="checkbox"><li checked>done</li><li>todo</li></ul>',
    );
  });

  it('drops attributes and unknown tags', () => {
    expect(
      sanitizeClarityNoteHtmlHmis(
        '<p class="x" onclick="bad()">Hello <a href="https://x">there</a></p>',
      ),
    ).toBe('<p>Hello there</p>');
  });

  it('keeps the text of unsupported tags instead of showing the tags', () => {
    expect(sanitizeClarityNoteHtmlHmis('<div>Hello</div>')).toBe('Hello');
  });

  it('treats Markdown markers in authored text as literal content', () => {
    expect(sanitizeClarityNoteHtmlHmis('**bold** #1')).toBe('**bold** #1');
    expect(sanitizeClarityNoteHtmlHmis('- item')).toBe('- item');
  });

  it('does not decode or double-encode plain text', () => {
    expect(plainTextToClarityHtmlHmis('R&D <3')).toBe('<p>R&amp;D &lt;3</p>');
    expect(sanitizeClarityNoteHtmlHmis('R&D <3')).toBe('R&amp;D &lt;3');
  });

  it('renders plain generated text as block HTML', () => {
    expect(plainTextToClarityHtmlHmis('One\nline\n\nR&D <3')).toBe(
      '<p>One<br />line</p><p>R&amp;D &lt;3</p>',
    );
  });
});
