import { zodResolver } from '@hookform/resolvers/zod';
import { Form, LoadingView } from '@monorepo/expo/shared/ui-components';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useState } from 'react';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { useSnackbar } from '../../hooks';
import {
  updateClientPayloadHmis,
} from '../../hmisDirect/adapters';
import { clientDetailRouteHmis } from '../../hmisDirect/clientDetailRouteHmis';
import {
  getClientQueryKey,
  useClientProfileHmis,
  useHmisApiClient,
} from '../../hmisDirect/hooks';
import { formConfigHmis, parseAsSectionKeyHmis } from './basicForms/config';
import { InvalidSectionHmis } from './InvalidSectionHmis';
import { submitClientEditHmis } from './submitClientEditHmis';
import type { TFormSectionKeyHmis } from './types';

type TProps = {
  id: string;
  componentName: string;
};

type TSectionProps = {
  id: string;
  sectionName: TFormSectionKeyHmis;
};

/**
 * Edit one section of an HMIS client.
 *
 * The client lives in Clarity, so this reads the profile from Clarity and
 * writes the change straight back to it (`PUT /api1/clients/{id}`); BetterAngels
 * is not involved. The form contracts are unchanged — only the transport is.
 */
export function ClientEditHmis({ id, componentName }: TProps) {
  const sectionName = parseAsSectionKeyHmis(componentName);

  if (!sectionName) {
    return <InvalidSectionHmis clientId={id} />;
  }

  return <ClientEditSectionHmis id={id} sectionName={sectionName} />;
}

function ClientEditSectionHmis({ id, sectionName }: TSectionProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const { showSnackbar } = useSnackbar();
  const { apiClient, baseUrl } = useHmisApiClient();
  const queryClient = useQueryClient();

  const [isUpdating, setIsUpdating] = useState(false);

  const {
    title: screenTitle,
    Form: SectionForm,
    schema: sectionSchema,
    schemaOutput,
    emptyState,
    dataMapper,
  } = formConfigHmis[sectionName];

  type TFormValues = z.input<typeof sectionSchema>;

  useLayoutEffect(() => {
    if (screenTitle) {
      navigation.setOptions({ title: screenTitle });
    }
  }, [screenTitle, navigation]);

  const methods = useForm<TFormValues>({
    resolver: zodResolver(sectionSchema),
    defaultValues: emptyState,
  });

  const { client, isLoading: clientDataLoading } = useClientProfileHmis(id);

  useEffect(() => {
    if (!client) {
      return;
    }

    methods.reset({
      ...dataMapper(client),
    });
  }, [client, dataMapper, methods]);

  if (clientDataLoading) {
    return <LoadingView />;
  }

  const onSubmit: SubmitHandler<TFormValues> = async (values) => {
    if (!client) {
      return;
    }

    setIsUpdating(true);

    try {
      const formValues = schemaOutput.parse(values);

      const result = await submitClientEditHmis({
        client,
        formValues,
        update: async (body) => {
          await apiClient.updateClient(id, updateClientPayloadHmis(body));
        },
      });

      if (result.status === 'unsupported') {
        // A section that edits only BetterAngels fields has nothing Clarity can
        // store; saying "saved" after a no-op request would be a lie.
        showSnackbar({
          message:
            "This field isn't stored in Clarity, so it can't be saved from here yet.",
          type: 'error',
        });

        return;
      }

      if (result.status === 'failed') {
        // The REST error carries the request and response bodies, which hold
        // the client's name, date of birth and contact details. Status only.
        const error = result.error;

        console.error('updateClientHmis failed', {
          status: (error as { status?: unknown } | null)?.status,
          name: error instanceof Error ? error.name : 'unknown',
        });

        showSnackbar({
          message: 'Something went wrong. Please try again.',
          type: 'error',
        });

        return;
      }

      // The client screen reads the same cached entry; refetch it so a save is
      // visible immediately instead of after the 30s staleTime.
      await queryClient.invalidateQueries({
        queryKey: getClientQueryKey(baseUrl, id),
      });

      router.dismissTo(clientDetailRouteHmis(id));
    } catch (error) {
      // A schema transform or the refetch can throw before submit reports it.
      console.error('updateClientHmis failed', {
        status: (error as { status?: unknown } | null)?.status,
        name: error instanceof Error ? error.name : 'unknown',
      });

      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <FormProvider {...methods}>
      <Form.Page
        actionProps={{
          onSubmit: methods.handleSubmit(onSubmit),
          onLeftBtnClick: router.back,
          disabled: isUpdating || methods.formState.isSubmitting,
        }}
      >
        <SectionForm />
      </Form.Page>
    </FormProvider>
  );
}
