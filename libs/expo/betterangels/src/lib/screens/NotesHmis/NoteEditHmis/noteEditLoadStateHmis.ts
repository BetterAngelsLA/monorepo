/** Whether the edit screen has no usable linkage data to build the form from. */
export function shouldBlockNoteEditHmis(
  linkagesData: { hmisNoteLinkages?: unknown } | null | undefined,
  loading: boolean,
  error: unknown,
): boolean {
  return !linkagesData?.hmisNoteLinkages && (loading || Boolean(error));
}
