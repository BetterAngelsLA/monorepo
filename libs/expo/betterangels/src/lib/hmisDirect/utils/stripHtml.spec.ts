import { stripHtml } from './stripHtml';

describe('stripHtml', () => {
  it('reduces Clarity note bodies to text', () => {
    expect(stripHtml('<p>srtaftawft</p>')).toBe('srtaftawft');
  });

  it('keeps words apart when a block tag separated them', () => {
    expect(stripHtml('<p>one</p><p>two</p>')).toBe('one two');
    expect(stripHtml('line<br />break')).toBe('line break');
  });

  it('decodes the entities Clarity emits', () => {
    expect(stripHtml('<p>A &amp; B &lt;tag&gt; &quot;q&quot;</p>')).toBe(
      'A & B <tag> "q"',
    );
    expect(stripHtml('a&nbsp;b')).toBe('a b');
  });

  it('collapses whitespace and trims', () => {
    expect(stripHtml('  <p>  spaced   out  </p>  ')).toBe('spaced out');
  });

  it('returns an empty string for empty or missing bodies', () => {
    expect(stripHtml('')).toBe('');
    expect(stripHtml(null)).toBe('');
    expect(stripHtml(undefined)).toBe('');
  });
});
