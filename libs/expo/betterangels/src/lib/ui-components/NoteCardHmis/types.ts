/**
 * What the note card needs to render, independent of where the note came from.
 *
 * The card used to take `InteractionListHmisQuery['hmisNotes']['results'][n]`,
 * which tied it to our GraphQL document. Notes now also arrive from Clarity,
 * where a body is HTML-with-no-author and services/location do not exist, so
 * the card takes only the fields it actually reads.
 *
 * Every field beyond `id` is optional: a Clarity note has no services and no
 * author name, and a note we mirrored locally has no body of its own.
 */
export interface THmisNoteCard {
  id: string;
  title?: string | null;
  date?: string | null;
  /** Clarity notes are submitted unless a caller explicitly marks a draft. */
  isSubmitted?: boolean;
  /** Plain text body. Clarity sends HTML; strip it before passing it here. */
  bodyText?: string | null;
  /** Clarity's expanded `user`, the note author. */
  createdBy?: {
    firstName?: string | null;
    lastName?: string | null;
  } | null;
  organization?: { name?: string | null } | null;
  providedServices?: Array<{ service?: { label: string } | null }> | null;
  requestedServices?: Array<{ service?: { label: string } | null }> | null;
}
