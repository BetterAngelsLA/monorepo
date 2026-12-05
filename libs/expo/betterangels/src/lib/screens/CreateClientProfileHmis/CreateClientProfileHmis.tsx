import { zodResolver } from '@hookform/resolvers/zod';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';

import { clientDetailRouteHmis } from '../../hmisDirect/clientDetailRouteHmis';
import { useHmisApiClient } from '../../hmisDirect/hooks';
import { useSnackbar } from '../../hooks';
import {
  FullNameFormHmis,
  FullNameFormSchema,
  TFullNameFormSchema,
  fullNameFormEmptyState,
} from '../ClientEditHmis/basicForms';
import { submitCreateClientHmis } from './submitCreateClientHmis';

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
    const result = await submitCreateClientHmis({ formData, apiClient });

    if (result.status === 'failed') {
      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });

      return;
    }

    router.replace(clientDetailRouteHmis(result.clientId));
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
