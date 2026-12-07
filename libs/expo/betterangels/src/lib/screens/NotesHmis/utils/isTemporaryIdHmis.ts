/** Client-side ids are `tmp-…`; they are never sent to the backend. */
export function isTemporaryIdHmis(id: string | undefined | null): boolean {
  return id?.startsWith('tmp-') === true;
}
