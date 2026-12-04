import { zodResolver } from '@hookform/resolvers/zod';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useSnackbar } from '../../hooks';

import { useApiConfig } from '@monorepo/ba-platform';
import {
  FullNameFormHmis,
  FullNameFormSchema,
  TFullNameFormSchema,
  fullNameFormEmptyState,
} from '../ClientEditHmis/basicForms';
import {
  FALLBACK_NAME_DATA_QUALITY,
  FALLBACK_NAME_SUFFIX,
} from '../ClientEditHmis/constants';
import {
<<<<<<< HEAD
  createApiClientHmis,
  resolveHmisBaseUrl,
=======
  createApiClient,
  resolveBaseUrl,
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
} from '../../hmisDirect/api';
import { createClientPayload } from '../../hmisDirect/adapters/createClientPayload';

/** Default program every new client is enrolled into, mirroring the old bridge. */
const DEFAULT_PROGRAM_HMIS_ID = 2;

export function CreateClientProfileHmis() {
  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const { apiUrl } = useApiConfig();
  const methods = useForm<TFullNameFormSchema>({
    resolver: zodResolver(FullNameFormSchema),
    defaultValues: fullNameFormEmptyState,
  });

  const {
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const onSubmit: SubmitHandler<TFullNameFormSchema> = async (formData) => {
    try {
      const {
        firstName,
        lastName,
        nameMiddle,
        nameQuality,
        alias,
        nameSuffix,
      } = formData;

<<<<<<< HEAD
      const apiClient = createApiClientHmis(
        resolveHmisBaseUrl(apiUrl),
=======
      const apiClient = createApiClient(
        resolveBaseUrl(apiUrl),
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
      );

      // 1. Create the client in Clarity from the device. The backend is not
      //    involved and never sees the HMIS session.
      const { data: created } = await apiClient.createClient(
        createClientPayload({
          firstName,
          lastName,
          nameMiddle,
          nameQuality: nameQuality ?? FALLBACK_NAME_DATA_QUALITY,
          alias,
          nameSuffix: nameSuffix ?? FALLBACK_NAME_SUFFIX,
        }),
      );

      // 2. Enrol in the default program. Best-effort: a missing program must
      //    not discard a client that already exists in Clarity.
      try {
        await apiClient.createClientProgram(String(created.id), {
          programId: DEFAULT_PROGRAM_HMIS_ID,
          sex: 99,
          screenValues: {
            disabled: 99,
            enrollment_coc: 'Default',
            health_chronic: 99,
            health_dev_disability: 99,
            health_hiv: 99,
            health_insurance: 99,
            health_mental: 99,
            health_phys_disability: 99,
            health_substance_abuse: 99,
            program_date: '2001-01-01',
          },
        });
      } catch (enrolError) {
        console.error('[createClientProgram]', enrolError);
      }

      // Open the Clarity-backed client screen, keyed by the Clarity id the
      // create returned. `/client/{id}` is the non-HMIS screen, for a
      // different model entirely.
      router.replace(`/hmis-direct-client/${String(created.id)}`);
    } catch (error) {
      console.error('[createClientProfileHmis] error:', error);

      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });
    }
  };

  return (
    <FormProvider {...methods}>
      <Form.Page
        actionProps={{
          onSubmit: handleSubmit(onSubmit),
          onLeftBtnClick: router.back,
          disabled: isSubmitting,
        }}
      >
        <FullNameFormHmis />
      </Form.Page>
    </FormProvider>
  );
}
