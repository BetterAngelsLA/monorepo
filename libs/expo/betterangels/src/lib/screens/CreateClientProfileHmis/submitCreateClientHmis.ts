import type { TFullNameFormSchema } from '../ClientEditHmis/basicForms';
import {
  FALLBACK_NAME_DATA_QUALITY,
  FALLBACK_NAME_SUFFIX,
} from '../ClientEditHmis/constants';
import { createClientPayload } from '../../hmisDirect/adapters/createClientPayloadHmis';
import { createDefaultProgramEnrolmentHmis } from '../../hmisDirect/adapters/createDefaultProgramEnrolmentHmis';
import type { createApiClientHmis } from '../../hmisDirect/api';

type THmisCreateApi = Pick<
  ReturnType<typeof createApiClientHmis>,
  'createClient' | 'createClientProgram'
>;

export type TSubmitCreateClientHmisResult =
  /** The client exists in Clarity; the caller can open it. */
  | { status: 'created'; clientId: string }
  /** The client exists; the default-program enrolment failed and was logged. */
  | { status: 'createdWithEnrolmentFailure'; clientId: string }
  /** The client was never created. */
  | { status: 'failed'; error: unknown };

/**
 * Creates the client in Clarity and enrols it in the default program.
 *
 * Extracted from the screen so the create/enrol/recovery rules have tests: the
 * client id is what the caller navigates to, an enrolment failure must not
 * discard a client that already exists, and a failed create must not navigate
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

  try {
    await apiClient.createClientProgram(
      clientId,
      createDefaultProgramEnrolmentHmis(),
    );
  } catch (enrolError) {
    console.error('[createClientProgram] enrolment failed', {
      name: enrolError instanceof Error ? enrolError.name : 'unknown',
    });

    return { status: 'createdWithEnrolmentFailure', clientId };
  }

  return { status: 'created', clientId };
}
