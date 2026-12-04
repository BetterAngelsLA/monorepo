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
    note: fields.note,
    date: fields.date,
    ref_client_program: clientProgramId ?? null,
    category: { code: 1 },
    ref_category: '1',
    private: '0',
    tracking_hour: null,
    tracking_minute: null,
  };
}
