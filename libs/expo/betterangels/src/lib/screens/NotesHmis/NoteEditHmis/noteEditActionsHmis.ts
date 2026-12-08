import {
  plainTextToClarityHtmlHmis,
  sanitizeClarityNoteHtmlHmis,
} from '../../../hmisDirect/utils/clarityNoteHtmlHmis';

/**
 * The `clientNote` body for saving an edited Clarity note.
 *
 * Two rules that were each a bug once:
 *
 * - The form holds plain text but Clarity's body is HTML. Sending the stripped
 *   text back drops the note's paragraphs, so the original body goes back
 *   untouched unless the text actually changed; an edited body is rebuilt as
 *   the block markup Clarity round-trips.
 * - Clarity's write replaces the note: a field left out is a field cleared. The
 *   program is sent back whenever Clarity returned it, so a save cannot move the
 *   note out of its program. When Clarity did not return it, it is omitted
 *   rather than nulled — this screen never had the value.
 */
export function buildUpdateNoteBodyHmis(args: {
  title: string;
  noteText: string;
  originalBody: string | null | undefined;
  date: string | null | undefined;
  refClientProgram: number | string | null | undefined;
}) {
  const { title, noteText, originalBody, date, refClientProgram } = args;
  const original = originalBody ?? '';
  const cleanOriginal = sanitizeClarityNoteHtmlHmis(original);
  const cleanNote = sanitizeClarityNoteHtmlHmis(noteText);
  const bodyUnchanged = cleanOriginal === cleanNote;

  return {
    clientNote: {
      title,
      note: bodyUnchanged ? original : cleanNote || plainTextToClarityHtmlHmis(noteText),
      // The date is Clarity's; this screen does not change it.
      date: date ?? null,
      ...(refClientProgram === null || refClientProgram === undefined
        ? {}
        : { ref_client_program: refClientProgram }),
    },
  };
}

/**
 * Delete a Clarity note, then drop what we hold about it.
 *
 * Clarity cannot cascade to us, so the unlink says that everything we hold about
 * the note goes with it. It is best effort on its own: the note is already gone
 * from Clarity, and a failed unlink must not strand the user on an edit screen
 * for a note that no longer exists — hence `onDeleted` runs either way.
 */
export async function deleteNoteWithUnlinkHmis(args: {
  deleteNote: () => Promise<void>;
  unlink: () => Promise<void>;
  onDeleted: () => void;
}): Promise<void> {
  const { deleteNote, unlink, onDeleted } = args;

  await deleteNote();

  try {
    await unlink();
  } catch {
    // Nothing here can fix it, and the note is already gone; leaving the user
    // on a screen for it would be worse than an orphaned location row.
  }

  onDeleted();
}
