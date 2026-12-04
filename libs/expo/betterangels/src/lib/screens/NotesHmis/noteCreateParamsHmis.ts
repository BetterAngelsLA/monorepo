/**
 * The params the note create screen needs, or a refusal.
 *
 * Two ids are required on this branch: the Clarity id names the client for
 * every Clarity write, and the local row id is what the note mutation links
 * on. A route missing either cannot complete a save, so it fails here rather
 * than after Clarity already holds the note.
 */
export function readNoteCreateParamsHmis(params: {
  clientId?: string;
  clientHmisId?: string;
  arrivedFrom?: string;
}): { clientId: string; clientHmisId: string; arrivedFrom?: string } {
  const { clientId, clientHmisId, arrivedFrom } = params;

  if (!clientId || !clientHmisId) {
    throw new Error('Something went wrong. Please try again.');
  }

  return { clientId, clientHmisId, arrivedFrom };
}
