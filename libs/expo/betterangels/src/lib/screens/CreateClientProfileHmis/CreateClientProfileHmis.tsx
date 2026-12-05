import { CombinedGraphQLErrors } from '@apollo/client';
import { clientDetailRouteHmis } from '../../hmisDirect/clientDetailRouteHmis';
import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';

import { extractExtensionFieldErrors } from '../../apollo/graphql/response/extractExtensionFieldErrors';
import { applyManualFormErrors } from '../../errors';
import { createApiClientHmis, resolveHmisBaseUrl } from '../../hmisDirect/api';
import {
  nameQualityEnumNameToOrdinalHmisDirect,
  suffixEnumNameToOrdinalHmisDirect,
} from '../../hmisDirect/adapters';
import { useSnackbar } from '../../hooks';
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
    // Set as soon as Clarity returns: from that moment the client exists there,
    // so a failure below must not put the user back on a form that would create
    // a second one.
    let clarityClientId: string | undefined;

    try {
      const {
        firstName,
        lastName,
        nameMiddle,
        nameQuality,
        alias,
        nameSuffix,
      } = formData;

      const apiClient = createApiClientHmis(
        resolveHmisBaseUrl(apiUrl),
      );
      // Clarity stores HUD ordinals, not the enum names the form holds: sending
      // 'PARTIAL' is accepted and saved as "not collected".
      const effectiveSuffix =
        suffixEnumNameToOrdinalHmisDirect[
          nameSuffix ?? FALLBACK_NAME_SUFFIX
        ] ?? 99;
      const effectiveQuality =
        nameQualityEnumNameToOrdinalHmisDirect[
          nameQuality ?? FALLBACK_NAME_DATA_QUALITY
        ] ?? 99;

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
          enrolError instanceof Error ? enrolError.message : 'unknown error'
        );
      }

      // 3. Link the Clarity client locally so notes, tasks and service
      //    requests have a row to attach to. The values stay in Clarity.
      //
      //    Clarity must give us both ids: `unique_identifier` is a non-null
      //    unique column, so an empty one would link the first client and fail
      //    everyone after it.
      if (!created.unique_identifier) {
        throw new Error('Clarity did not return a unique identifier');
      }

      const createResponse = await createHmisClientProfileMutation({
        variables: {
          data: {
            hmisId: String(created.id),
            uniqueIdentifier: created.unique_identifier,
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
        // An `OperationInfo` rejection carries the reason ("Client identifier
        // already linked", a missing id). Surface it instead of a generic
        // message: the client exists in Clarity, so the user needs to know why
        // the link did not happen.
        const reason = result?.messages?.[0]?.message;

        throw new Error(reason ?? 'typename is not HmisClientProfileType');
      }

<<<<<<< HEAD
      // Open the Clarity-backed client screen, keyed by the Clarity id the
      // create returned. `/client/{id}` is the non-HMIS screen, for a
      // different model entirely — the local row here is only a link.
      router.replace(clientDetailRouteHmis(String(created.id)));
=======
      router.replace(clientDetailRouteHmis(clarityClientId));
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
    } catch (error) {
      // No payload here either: these errors carry request debug info that can
      // include the response body.
      console.error(
        '[createHmisClientProfileMutation] failed',
        error instanceof Error ? error.message : 'unknown error'
      );

      if (clarityClientId) {
        // The client is already in Clarity; only the local link failed.
        // Re-submitting would create a duplicate, so open what exists instead.
        const reason = error instanceof Error ? error.message : '';

        showSnackbar({
          message: reason
            ? `Client created in Clarity. Linking failed: ${reason}`
            : 'Client created in Clarity, but linking it here failed.',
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
