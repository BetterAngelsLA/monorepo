import { zodResolver } from '@hookform/resolvers/zod';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';

import { clientDetailRouteHmis } from '../../hmisDirect/clientDetailRouteHmis';
import { createClientPayload } from '../../hmisDirect/adapters/createClientPayloadHmis';
import { useHmisApiClient } from '../../hmisDirect/hooks';
import { useSnackbar } from '../../hooks';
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

/** Default program every new client is enrolled into, mirroring the old bridge. */
const DEFAULT_PROGRAM_HMIS_ID = 2;

export function CreateClientProfileHmis() {
  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const { apiClient } = useHmisApiClient();
  const methods = useForm<TFullNameFormSchema>({
    resolver: zodResolver(FullNameFormSchema),
    defaultValues: fullNameFormEmptyState,
  });

  const {
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  const onSubmit: SubmitHandler<TFullNameFormSchema> = async (formData) => {
    // Set as soon as Clarity returns: from that moment the client exists there,
    // so a later failure must open it rather than let a resubmit create a
    // duplicate.
    let clarityClientId: string | undefined;

    try {
      const { firstName, lastName, nameMiddle, nameQuality, alias, nameSuffix } =
        formData;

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

      clarityClientId = String(created.id);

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
        // No payload: the debug info on these errors carries the response body,
        // and that body names the client. Status only.
        console.error(
          '[createClientProgram] enrolment failed',
          enrolError instanceof Error ? enrolError.message : 'unknown error',
        );
      }

      // 3. Open the Clarity-backed client screen, keyed by the Clarity id the
      //    create returned. `/client/{id}` is the non-HMIS screen, for a
      //    different model entirely.
      router.replace(clientDetailRouteHmis(String(created.id)));
    } catch (error) {
      // No payload here either: these errors carry request debug info that can
      // include the response body.
      console.error(
        '[createClientProfileHmis] failed',
        error instanceof Error ? error.message : 'unknown error',
      );

      if (clarityClientId) {
        showSnackbar({
          message:
            'Client created in Clarity, but this screen could not finish. Opening the client.',
          type: 'error',
        });
        router.replace(clientDetailRouteHmis(clarityClientId));

        return;
      }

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
