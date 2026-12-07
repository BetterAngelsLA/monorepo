/** Insert inline formatting markers around the current selection. */
export function wrapMarkdownSelection(
  text: string,
  start: number,
  end: number,
  marker: string,
  _placeholder?: string,
): { text: string; cursor: number } {
  const selected = text.slice(start, end);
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
  const lineEnd = text.indexOf('\n', lineStart);
  const end = lineEnd === -1 ? text.length : lineEnd;
  const line = text.slice(lineStart, end);
  const existing = /^(\s*)([-*]|\d+[.)])\s+/.exec(line);
  const requestedOrdered = /^\d/.test(prefix);
  const existingOrdered = existing ? /^\d/.test(existing[2]) : false;

  const replacement =
    existing && requestedOrdered === existingOrdered
      ? line.slice(existing[0].length)
      : prefix + (existing ? line.slice(existing[0].length) : line);
  const next =
    text.slice(0, lineStart) + replacement + text.slice(end);

  return {
    text: next,
    cursor: lineStart + replacement.length,
  };
}
