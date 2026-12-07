import { stripHtml } from './stripHtml';

describe('stripHtml', () => {
  it('turns Clarity markup into text', () => {
    expect(stripHtml('<p>srtaftawft</p>')).toBe('srtaftawft');
  });

  it('keeps block boundaries as spaces', () => {
    expect(stripHtml('<p>one</p><p>two</p>')).toBe('one two');
  });

  it('decodes the entities Clarity emits', () => {
    expect(stripHtml('a &amp; b &lt;c&gt;')).toBe('a & b c');
  });

  it('cannot leave a tag behind when the input nests one', () => {
    // A single strip pass would turn `<scr<script>ipt>` into `<script>`.
    const result = stripHtml('<scr<script>ipt>alert(1)</scr<script>ipt>');

    expect(result).not.toContain('<');
    expect(result).not.toContain('>');
  });

  it('handles empty input', () => {
    expect(stripHtml(null)).toBe('');
    expect(stripHtml('')).toBe('');
  });
});
