import { useApiConfig } from '@monorepo/ba-platform';
import type { THmisClientUpdateInput } from '@monorepo/ba-platform/types';
import { zodResolver } from '@hookform/resolvers/zod';
import { Form, LoadingView } from '@monorepo/expo/shared/ui-components';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useSnackbar } from '../../hooks';
import {
  clientDetailToHmisClientProfileType,
  updateClientPayloadHmis,
} from '../../hmisDirect/adapters';
import {
  createApiClientHmisDirect,
  resolveHmisDirectBaseUrl,
} from '../../hmisDirect/api';
import { useClientHmisDirect } from '../../hmisDirect/hooks';
import { formConfigHmis, parseAsSectionKeyHmis } from './basicForms/config';
import { toUpdateClientProfileInputHmis } from './toClientProfileInputsHmis';

type TProps = {
  id: string;
  componentName: string;
};

/**
 * Edit one section of an HMIS client.
 *
 * The client lives in Clarity, so this reads the profile from Clarity and
 * writes the change straight back to it (`PUT /api1/clients/{id}`); BetterAngels
 * is not involved. The form contracts are unchanged — only the transport is.
 */
export function ClientEditHmis(props: TProps) {
  const { componentName, id } = props;

  const router = useRouter();
  const navigation = useNavigation();
  const { showSnackbar } = useSnackbar();
  const { apiUrl } = useApiConfig();

  const [isUpdating, setIsUpdating] = useState(false);

  const sectionName = parseAsSectionKeyHmis(componentName);

  if (!sectionName) {
    throw new Error(`Invalid componentName [${componentName}].`);
  }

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

  const {
    data: clientDetail,
    isLoading: clientDataLoading,
    refetch,
  } = useClientHmisDirect(id);

  const client = useMemo(
    () =>
      clientDetail
        ? clientDetailToHmisClientProfileType(clientDetail)
        : undefined,
    [clientDetail],
  );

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

    const formValues = (schemaOutput
      ? schemaOutput.parse(values)
      : values) as Partial<THmisClientUpdateInput>;

    const inputs = toUpdateClientProfileInputHmis(client, formValues);

    if (!inputs) {
      return;
    }

    try {
      setIsUpdating(true);

      const apiClient = createApiClientHmisDirect(
        resolveHmisDirectBaseUrl(apiUrl),
      );

      // Clarity only takes the columns and screen answers it owns; the
      // BetterAngels-only fields on the form are Clarity's no-ops.
      await apiClient.updateClient(id, updateClientPayloadHmis(inputs));

      await refetch();

      router.dismissTo(`/client/${id}`);
    } catch (error) {
      console.error('updateClientHmisDirect error:', error);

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
