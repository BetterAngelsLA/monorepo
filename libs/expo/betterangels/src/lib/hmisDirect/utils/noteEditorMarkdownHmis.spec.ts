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

  it('inserts empty markers and leaves the caret between them', () => {
    expect(wrapMarkdownSelection('hello ', 6, 6, '_', 'italic')).toEqual({
      text: 'hello __',
      cursor: 7,
    });
  });

  it('prefixes the line containing the cursor', () => {
    expect(prefixMarkdownLine('one\ntwo', 5, '- ')).toEqual({
      text: 'one\n- two',
      cursor: 9,
    });
  });

  it('toggles an existing list marker instead of doubling it', () => {
    expect(prefixMarkdownLine('- one', 3, '- ')).toEqual({
      text: 'one',
      cursor: 3,
    });
    expect(prefixMarkdownLine('1. one', 3, '- ')).toEqual({
      text: '- one',
      cursor: 5,
    });
  });
});
