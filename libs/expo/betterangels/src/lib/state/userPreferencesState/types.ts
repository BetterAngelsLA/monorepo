import { LocationDraft } from '../../screens/NotesHmis/NoteFormHmis';

export type TUserPreferencesState = {
  /**
   * The default team, keyed by organization id.
   *
   * Teams belong to an organization, so this preference is org-scoped. The
   * legacy top-level `teamId` is intentionally not read: it has no organization
   * to attribute it to, and reading it for whichever org is active is what let a
   * default team from one organization be sent while another was active.
   */
  teamIdsByOrganization?: Record<string, string | null>;
  location: LocationDraft | null;
};
