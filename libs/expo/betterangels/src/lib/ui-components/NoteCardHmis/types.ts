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
import type { UserType } from '@monorepo/ba-platform/types';

export interface THmisNoteCard {
  id: string;
  title?: string | null;
  date?: string | null;
  /** Clarity notes are submitted unless a caller explicitly marks a draft. */
  isSubmitted?: boolean;
  /** Plain text body. Clarity sends HTML; strip it before passing it here. */
  bodyText?: string | null;
  location?: {
    address?: {
      street?: string | null;
      city?: string | null;
      state?: string | null;
      zipCode?: string | null;
      formattedAddress?: string | null;
    } | null;
  } | null;
  // Full domain type on purpose: the byline sub-component takes it, and a
  // note without an author simply omits the field.
  createdBy?: UserType | null;
  providedServices?: Array<{ service?: { label: string } | null }> | null;
  requestedServices?: Array<{ service?: { label: string } | null }> | null;
}
