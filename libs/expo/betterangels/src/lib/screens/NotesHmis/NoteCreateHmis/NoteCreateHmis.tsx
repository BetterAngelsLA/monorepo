import { CombinedGraphQLErrors } from '@apollo/client';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useRef } from 'react';
import {
  extractExtensionFieldErrors,
  ServiceRequestTypeEnum,
} from '../../../apollo';
import { applyManualFormErrors } from '../../../errors';
import {
  createApiClientHmis,
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import { useSnackbar } from '../../../hooks';
import { InteractionListHmisDocument } from '../../../ui-components/InteractionListHmis/__generated__/interactionListHmis.generated';
import { ClientViewTabEnum } from '../../Client/clientViewTab';
import {
  NoteFormHmis,
  NoteFormSchemaHmis,
  NoteFormSchemaOutputHmis,
  TNoteFormInputsHmis,
} from '../NoteFormHmis';
import {
  getNoteFormEmptyStateHmis,
  NoteFormFieldNamesHmis,
} from '../NoteFormHmis/formSchema';
import splitBucket, { TBucket } from '../utils/splitBucket';
import { useApplyTasks } from '../utils/useApplyTasks';
import { CreateNoteHmisDocument } from './__generated__/createClientNoteHmis.generated';
import {
  CreateServiceRequestHmisDocument,
  RemoveServiceRequestHmisDocument,
} from './__generated__/ServiceRequestHmis.generated';
import { UpdateNoteLocationHmisDocument } from './__generated__/updateNoteLocationHmis.generated';

type TProps = {
  clientId: string;
  clientHmisId: string;
  arrivedFrom?: string;
};

/**
 * Clarity takes the program-scoped note date as `yyyy-MM-dd` but the plain
 * client-note date as `MM/dd/yyyy`.
 */
function toClarityNoteDate(date: string, isProgramNote: boolean) {
  if (isProgramNote) {
    return date;
  }

  const [year, month, day] = date.split('-');

  return `${month}/${day}/${year}`;
}

export function NoteCreateHmis(props: TProps) {
  const { clientId, clientHmisId } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const apolloClient = useApolloClient();
  const { showSnackbar } = useSnackbar();
  const [createHmisNote] = useMutation(CreateNoteHmisDocument);
  const [updateHmisNoteLocation] = useMutation(UpdateNoteLocationHmisDocument);
  const [deleteService] = useMutation(RemoveServiceRequestHmisDocument);
  const [createServiceRequest] = useMutation(CreateServiceRequestHmisDocument);

  const { applyTasks } = useApplyTasks();

  // Set once Clarity has the note. A retry after a later step failed must
  // attach the rest to that note, not create a second one.
  const createdNoteHmisIdRef = useRef<string | null>(null);

  async function applyBucket(
    id: string,
    type: ServiceRequestTypeEnum,
    bucket: TBucket | undefined,
  ) {
    const { toCreateStandard, toDeleteStandard, toCreateOther, toDeleteOther } =
      splitBucket(bucket);

    // create standard
    for (const s of toCreateStandard) {
      await createServiceRequest({
        variables: {
          data: {
            hmisNoteId: id,
            serviceRequestType: type,
            serviceId: s.serviceId,
          },
        },
      });
    }

    // delete standard
    for (const s of toDeleteStandard) {
      await deleteService({
        variables: {
          data: {
            serviceRequestId: s.serviceRequestId,
            hmisNoteId: id,
            serviceRequestType: type,
          },
        },
      });
    }

    // create “other”
    for (const o of toCreateOther) {
      await createServiceRequest({
        variables: {
          data: {
            hmisNoteId: id,
            serviceRequestType: type,
            serviceOther: o.serviceOther.trim(),
          },
        },
      });
    }

    // delete “other”
    for (const o of toDeleteOther) {
      await deleteService({
        variables: {
          data: {
            serviceRequestId: o.serviceRequestId,
            hmisNoteId: id,
            serviceRequestType: type,
          },
        },
      });
    }
  }

  const methods = useForm<TNoteFormInputsHmis>({
    resolver: zodResolver(NoteFormSchemaHmis),
    defaultValues: getNoteFormEmptyStateHmis(),
    mode: 'onSubmit',
  });

  const onSubmit: SubmitHandler<TNoteFormInputsHmis> = async (values) => {
    try {
      // 1. Separate Draft Tasks from the Note fields
      // We do this because 'draftTasks' is not part of the HmisNoteSchemaOutput
      const { tasks, ...noteFields } = values;

      // 2. Validate/Parse Note fields
      const payload = NoteFormSchemaOutputHmis.parse(noteFields);
      const { location, services, ...rest } = payload;

      // 3. Create the note in Clarity from the device. The backend is not
      //    involved and never sees the HMIS session.
      const clientProgramId = rest.refClientProgram || undefined;
      const apiClient = createApiClientHmis(
        resolveHmisBaseUrl(apiUrl),
      );

      let createdHmisId = createdNoteHmisIdRef.current;

      if (!createdHmisId) {
        const { data: createdNote } = await apiClient.createNote(
          clientHmisId,
          {
            clientNote: {
              title: rest.title,
              note: rest.note,
              date: toClarityNoteDate(rest.date, !!clientProgramId),
              ref_client_program: clientProgramId ?? null,
              category: { code: 1 },
              ref_category: '1',
              private: '0',
              tracking_hour: null,
              tracking_minute: null,
            },
            fields: 'id',
          },
          clientProgramId,
        );

        createdHmisId =
          String((createdNote as { id?: string | number }).id ?? '') || null;

        if (!createdHmisId) {
          throw new Error('Clarity did not return a note id');
        }

        createdNoteHmisIdRef.current = createdHmisId;
      }

      // 4. Link the Clarity note locally so tasks, service requests and a
      //    location have a row to attach to. The content stays in Clarity.
      const createResponse = await createHmisNote({
        variables: {
          data: {
            hmisClientProfileId: clientId,
            hmisId: createdHmisId,
          },
        },
        errorPolicy: 'all',
      });

      const { data, error } = createResponse;

      // Handle Validation Errors
      if (CombinedGraphQLErrors.is(error)) {
        const fieldErrors = extractExtensionFieldErrors(
          error,
          NoteFormFieldNamesHmis,
        );
        if (fieldErrors.length) {
          applyManualFormErrors(fieldErrors, methods.setError);
          return;
        }
      }

      // Handle Generic Errors
      if (error) {
        throw new Error(error.message);
      }

      const newNote = data?.createHmisNote;

      if (newNote?.__typename !== 'HmisNoteType' || !newNote?.id) {
        throw new Error('Failed to create HMIS Note');
      }

      const hmisNoteId = newNote.id;
      if (location) {
        await updateHmisNoteLocation({
          variables: {
            data: {
              id: hmisNoteId,
              location: {
                point: [location.longitude, location.latitude],
                address: {
                  formattedAddress: location.formattedAddress,
                  addressComponents: JSON.stringify(location.components ?? []),
                },
              },
            },
          },
        });
      }
      // 4. Create Tasks (Link to the new Note)

      await applyTasks(tasks, hmisNoteId, clientId);

      const draftServices = services ?? {};

      await applyBucket(
        hmisNoteId,
        ServiceRequestTypeEnum.Provided,
        draftServices[ServiceRequestTypeEnum.Provided],
      );

      await applyBucket(
        hmisNoteId,
        ServiceRequestTypeEnum.Requested,
        draftServices[ServiceRequestTypeEnum.Requested],
      );

      await apolloClient.refetchQueries({
        include: [InteractionListHmisDocument],
      });

      // 5. Success - Redirect
      router.replace(
        `/client/${clientId}?activeTab=${ClientViewTabEnum.Interactions}`,
      );
    } catch (error) {
      console.error('[HmisNoteCreate] error:', error);
      showSnackbar({
        message: 'Something went wrong. Please try again.',
        type: 'error',
      });
    }
  };

  const {
    handleSubmit,
    formState: { isSubmitting },
  } = methods;

  return (
    <FormProvider {...methods}>
      <Form.Page
        actionProps={{
          onSubmit: handleSubmit(onSubmit),
          onLeftBtnClick: router.back,
          disabled: isSubmitting,
        }}
      >
        <NoteFormHmis clientId={clientId} />
      </Form.Page>
    </FormProvider>
  );
}
