import { describe, expect, it } from 'vitest';

import { toClarityHtmlHmis } from './toClarityHtmlHmis';

describe('toClarityHtmlHmis', () => {
  it('wraps one line in a paragraph', () => {
    expect(toClarityHtmlHmis('Met at the shelter.')).toBe(
      '<p>Met at the shelter.</p>',
    );
  });

  it('treats a blank line as a paragraph and a single newline as a break', () => {
    expect(toClarityHtmlHmis('First line\nsecond line\n\nSecond paragraph')).toBe(
      '<p>First line<br />second line</p><p>Second paragraph</p>',
    );
  });

  it('drops paragraphs that are only whitespace', () => {
    expect(toClarityHtmlHmis('One\n\n   \n\nTwo')).toBe('<p>One</p><p>Two</p>');
  });

  it('escapes markup so a typed tag stays text', () => {
    expect(toClarityHtmlHmis('a < b & c > d')).toBe(
      '<p>a &lt; b &amp; c &gt; d</p>',
    );
  });

  it('does not double-escape an ampersand that is already text', () => {
    expect(toClarityHtmlHmis('R&D')).toBe('<p>R&amp;D</p>');
  });
});
