/** Insert inline formatting markers around the current selection. */
export function wrapMarkdownSelection(
  text: string,
  start: number,
  end: number,
  marker: string,
  placeholder: string,
): { text: string; cursor: number } {
  const selected = text.slice(start, end) || placeholder;
  const next =
    text.slice(0, start) + marker + selected + marker + text.slice(end);

  return { text: next, cursor: start + marker.length + selected.length };
}

/** Prefix the line containing the cursor, e.g. with `- ` for a list. */
export function prefixMarkdownLine(
  text: string,
  cursor: number,
  prefix: string,
): { text: string; cursor: number } {
  const lineStart = text.lastIndexOf('\n', Math.max(cursor - 1, 0)) + 1;
  const next = text.slice(0, lineStart) + prefix + text.slice(lineStart);

  return { text: next, cursor: cursor + prefix.length };
}
