import {
  prefixMarkdownLine,
  wrapMarkdownSelection,
} from './noteEditorMarkdownHmis';

describe('note editor markdown helpers', () => {
  it('wraps the selected text and places the cursor after it', () => {
    expect(wrapMarkdownSelection('hello world', 6, 11, '**', 'bold')).toEqual({
      text: 'hello **world**',
      cursor: 13,
    });
  });

  it('uses the placeholder when nothing is selected', () => {
    expect(wrapMarkdownSelection('hello ', 6, 6, '_', 'italic')).toEqual({
      text: 'hello _italic_',
      cursor: 13,
    });
  });

  it('prefixes the line containing the cursor', () => {
    expect(prefixMarkdownLine('one\ntwo', 5, '- ')).toEqual({
      text: 'one\n- two',
      cursor: 7,
    });
  });
});
