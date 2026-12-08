import { sanitizeClarityNoteHtmlHmis } from '../../../hmisDirect/utils/clarityNoteHtmlHmis';

export type TCreateNoteFields = {
  title: string;
  note: string;
  date: string;
};

/**
 * The `clientNote` body Clarity accepts for a new note.
 *
 * The date goes through untouched: Clarity takes `yyyy-MM-dd` for both plain
 * and program-scoped notes, and rewriting a plain note to `MM/dd/yyyy` is
 * rejected with `422 {"date":["Date: is not a date!"]}`. The program reference
 * is Clarity's enrollment id, or `null` when the note is not program-scoped.
 */
export function buildCreateNoteBodyHmis(
  fields: TCreateNoteFields,
  clientProgramId?: string
) {
  return {
    title: fields.title,
    note: sanitizeClarityNoteHtmlHmis(fields.note),
    date: fields.date,
    ref_client_program: clientProgramId ?? null,
    category: { code: 1 },
    ref_category: '1',
    private: '0',
    tracking_hour: null,
    tracking_minute: null,
  };
}

/**
 * The Clarity note id from a create response.
 *
 * Clarity answers with the note at the top level or namespaced under
 * `clientNote`, depending on the endpoint. Missing both after a successful
 * write throws in the screen — after Clarity already holds the note — so the
 * shape is read defensively rather than assumed.
 */
export function createdNoteIdHmis(response: unknown): string | null {
  if (!response || typeof response !== 'object') {
    return null;
  }

  const topLevel = (response as { id?: unknown }).id;
  const namespaced = (response as { clientNote?: { id?: unknown } }).clientNote
    ?.id;
  const id = topLevel ?? namespaced;

  return id === undefined || id === null || id === '' ? null : String(id);
}
