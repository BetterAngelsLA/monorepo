import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import { HmisClientProfileType } from '../../apollo';
import { hasClarityOwnedFields } from '../../hmisDirect/adapters';
import { toUpdateClientProfileInputHmis } from './toClientProfileInputsHmis';

export type TSubmitClientEditHmisResult =
  /** The section edits nothing Clarity owns; nothing was sent. */
  | { status: 'unsupported' }
  /** There was nothing to send; the caller should treat it as a no-op. */
  | { status: 'unchanged' }
  | { status: 'saved' }
  /** The request failed; the caller reports it and re-enables the form. */
  | { status: 'failed'; error: unknown };

/**
 * The submit decision for one client-edit section.
 *
 * Extracted from the screen so the rules have a test: a section that edits only
 * BetterAngels fields is refused instead of sending a no-op replace, the body
 * is the client with the section's edits overlaid, and a failure is reported
 * rather than swallowed.
 */
export async function submitClientEditHmis(args: {
  client: HmisClientProfileType;
  formValues: Partial<THmisClientUpdateInput>;
  update: (body: THmisClientUpdateInput) => Promise<void>;
}): Promise<TSubmitClientEditHmisResult> {
  const { client, formValues, update } = args;

  if (!hasClarityOwnedFields(formValues)) {
    return { status: 'unsupported' };
  }

  const body = toUpdateClientProfileInputHmis(client, formValues);

  if (!body) {
    return { status: 'unchanged' };
  }

  try {
    await update(body);

    return { status: 'saved' };
  } catch (error) {
    return { status: 'failed', error };
  }
}
