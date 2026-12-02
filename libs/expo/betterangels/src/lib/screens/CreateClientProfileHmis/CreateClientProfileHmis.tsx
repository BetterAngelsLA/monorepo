import { zodResolver } from '@hookform/resolvers/zod';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useSnackbar } from '../../hooks';

import { CombinedGraphQLErrors } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { useApiConfig } from '@monorepo/ba-platform';
import { extractExtensionFieldErrors } from '../../apollo/graphql/response/extractExtensionFieldErrors';
import { applyManualFormErrors } from '../../errors';
import {
  FullNameFormFieldNames,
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
  createApiClientHmisDirect,
  resolveHmisDirectBaseUrl,
} from '../../hmisDirect/api';
import { CreateClientProfileHmisDocument } from './__generated__/createClientHmis.generated';

/** Default program every new client is enrolled into, mirroring the old bridge. */
const DEFAULT_PROGRAM_HMIS_ID = 2;

export function CreateClientProfileHmis() {
  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const { apiUrl } = useApiConfig();
  const [createHmisClientProfileMutation] = useMutation(
    CreateClientProfileHmisDocument,
  );

  const methods = useForm<TFullNameFormSchema>({
    resolver: zodResolver(FullNameFormSchema),
    defaultValues: fullNameFormEmptyState,
  });

  const {
    handleSubmit,
    setError,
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

      const apiClient = createApiClientHmisDirect(
        resolveHmisDirectBaseUrl(apiUrl),
      );
      const effectiveSuffix = nameSuffix ?? FALLBACK_NAME_SUFFIX;
      const effectiveQuality =
        nameQuality ?? FALLBACK_NAME_DATA_QUALITY;

      // 1. Create the client in Clarity from the device. The backend is not
      //    involved and never sees the HMIS session.
      const { data: created } = await apiClient.createClient({
        client: {
          first_name: firstName,
          last_name: lastName,
          ssn3: 'xxxx',
          name_quality: effectiveQuality,
          dob_quality: 99,
          ssn_quality: 99,
        },
        screenValues: {
          alias: alias ?? null,
          gender: [99],
          name_middle: nameMiddle ?? null,
          name_suffix: effectiveSuffix,
          race_ethnicity: [99],
          veteran: 99,
        },
        fields: 'id,unique_identifier',
      });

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

      // 3. Link the Clarity client locally so notes, tasks and service
      //    requests have a row to attach to. The values stay in Clarity.
      const createResponse = await createHmisClientProfileMutation({
        variables: {
          data: {
            hmisId: String(created.id),
            uniqueIdentifier: created.unique_identifier ?? '',
          },
        },
        errorPolicy: 'all',
      });

      const { data, error } = createResponse;

      // if form field errors: handle and exit
      if (CombinedGraphQLErrors.is(error)) {
        const fieldErrors = extractExtensionFieldErrors(
          error,
          FullNameFormFieldNames,
        );

        if (fieldErrors.length) {
          applyManualFormErrors(fieldErrors, setError);

          return;
        }
      }

      // non-validation error: throw
      if (error) {
        throw new Error(error.message);
      }

      const result = data?.createHmisClientProfile;

      if (result?.__typename !== 'HmisClientProfileType') {
        throw new Error('typename is not HmisClientProfileType');
      }

      router.replace(`/client/${result.id}`);
    } catch (error) {
      console.error('[createHmisClientProfileMutation] error:', error);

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
