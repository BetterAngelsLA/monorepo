import type { TFullNameFormSchema } from '../ClientEditHmis/basicForms';
import {
  FALLBACK_NAME_DATA_QUALITY,
  FALLBACK_NAME_SUFFIX,
} from '../ClientEditHmis/constants';
import { createClientPayload } from '../../hmisDirect/adapters/createClientPayloadHmis';
import type { createApiClientHmis } from '../../hmisDirect/api';

type THmisCreateApi = Pick<
  ReturnType<typeof createApiClientHmis>,
  'createClient'
>;

export type TSubmitCreateClientHmisResult =
  /** The client exists in Clarity; the caller can open it. */
  | { status: 'created'; clientId: string }
  /** The client was never created. */
  | { status: 'failed'; error: unknown };

/**
 * Creates the client in Clarity.
 *
 * Programs are enrolled from the client's Programs tab, where the available
 * programs and their screens come from Clarity; a new client is not silently
 * pushed into one program id.
 *
 * Extracted from the screen so the create/recovery rules have tests: the client
 * id is what the caller navigates to, and a failed create must not navigate
 * anywhere. Logs carry the error name only — these errors can echo the request
 * body, which holds the client's details.
 */
export async function submitCreateClientHmis(args: {
  formData: TFullNameFormSchema;
  apiClient: THmisCreateApi;
}): Promise<TSubmitCreateClientHmisResult> {
  const { formData, apiClient } = args;

  let created: Awaited<ReturnType<THmisCreateApi['createClient']>>;

  try {
    created = await apiClient.createClient(
      createClientPayload({
        firstName: formData.firstName,
        lastName: formData.lastName,
        nameMiddle: formData.nameMiddle,
        nameQuality: formData.nameQuality ?? FALLBACK_NAME_DATA_QUALITY,
        alias: formData.alias,
        nameSuffix: formData.nameSuffix ?? FALLBACK_NAME_SUFFIX,
      }),
    );
  } catch (error) {
    console.error('[createClientProfileHmis] create failed', {
      name: error instanceof Error ? error.name : 'unknown',
    });

    return { status: 'failed', error };
  }

  const clientId = String(created.data.id);

  return { status: 'created', clientId };
}
