/**
 * The submit sequence for a new Clarity note.
 *
 * Clarity assigns the note id, so creating the note and attaching its
 * location, services and tasks is a saga of independent requests, not a
 * transaction. Two facts make it safe to retry:
 *
 * - The note id is remembered as soon as Clarity returns it, so a retry
 *   attaches to that note instead of creating a second one.
 * - A step is marked finished only after its request resolves. Services and
 *   tasks have no dedupe key, so replaying a finished step would duplicate
 *   them; a step that failed part-way through can still repeat its earlier
 *   rows, which is why the caller is told the details are incomplete.
 *
 * Extracted from the screen so the retry rules have a spec: the screen keeps
 * the form, the requests and the snackbar.
 */

export type TSubmitCreateNoteHmisState = {
  /** Set once Clarity has the note. */
  noteHmisId: string | null;
  /** Which step keys already finished, by key. */
  applied: Record<string, boolean>;
};

export type TSubmitCreateNoteHmisStep = {
  /** Stable identity across retries. */
  key: string;
  run: (noteHmisId: string) => Promise<void>;
};

export type TSubmitCreateNoteHmisArgs = {
  state: TSubmitCreateNoteHmisState;
  createNote: () => Promise<string>;
  steps: TSubmitCreateNoteHmisStep[];
  /** Runs only after every step finished. */
  onSaved: () => void;
};

export const emptySubmitStateHmis = (): TSubmitCreateNoteHmisState => ({
  noteHmisId: null,
  applied: {},
});

export async function submitCreateNoteHmis(
  args: TSubmitCreateNoteHmisArgs,
): Promise<void> {
  const { state, createNote, steps, onSaved } = args;

  if (!state.noteHmisId) {
    state.noteHmisId = await createNote();
  }

  const noteHmisId = state.noteHmisId;

  for (const step of steps) {
    if (state.applied[step.key]) {
      continue;
    }

    await step.run(noteHmisId);
    state.applied[step.key] = true;
  }

  onSaved();
}
