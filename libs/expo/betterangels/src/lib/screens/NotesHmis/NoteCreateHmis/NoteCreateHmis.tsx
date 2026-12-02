import { CombinedGraphQLErrors } from '@apollo/client';
import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
import { useQueryClient } from '@tanstack/react-query';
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
import {
  buildCreateNoteBodyHmis,
  createdNoteIdHmis,
} from './buildCreateNoteBodyHmis';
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
  /** The client's Clarity id — the backend links it on demand. */
  clientHmisId: string;
  clientUniqueIdentifier?: string;
  arrivedFrom?: string;
};

export function NoteCreateHmis(props: TProps) {
  const { clientHmisId, clientUniqueIdentifier } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const [createHmisNote] = useMutation(CreateNoteHmisDocument);
  const [updateHmisNoteLocation] = useMutation(UpdateNoteLocationHmisDocument);
  const [deleteService] = useMutation(RemoveServiceRequestHmisDocument);
  const [createServiceRequest] = useMutation(CreateServiceRequestHmisDocument);

  const { applyTasks } = useApplyTasks();

  // Set once Clarity has the note. A retry after a later step failed must
  // attach the rest to that note, not create a second one.
  const createdNoteHmisIdRef = useRef<string | null>(null);

  // Which steps already finished. A retry replays only what failed: tasks and
  // services are created without a dedupe key, so re-running a completed step
  // would duplicate them. A failure part-way through a step can still repeat
  // that step's earlier rows.
  const appliedStepsRef = useRef({
    location: false,
    tasks: false,
    [ServiceRequestTypeEnum.Provided]: false,
    [ServiceRequestTypeEnum.Requested]: false,
  });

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
            clientNote: buildCreateNoteBodyHmis(rest, clientProgramId),
            fields: 'id',
          },
          clientProgramId,
        );

        createdHmisId = createdNoteIdHmis(createdNote);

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
            hmisId: createdHmisId,
            clientHmisId,
            clientUniqueIdentifier,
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

      // The mirror returns the client's local link row, which tasks attach to.
      const localClientId = newNote.hmisClientProfile.id;

      await applyTasks(tasks, hmisNoteId, localClientId);

      const draftServices = services ?? {};

      for (const type of [
        ServiceRequestTypeEnum.Provided,
        ServiceRequestTypeEnum.Requested,
      ]) {
        if (!appliedStepsRef.current[type]) {
          await applyBucket(hmisNoteId, type, draftServices[type]);

          appliedStepsRef.current[type] = true;
        }
      }

      // The Interactions tab reads Clarity through react-query, not Apollo,
      // so the new note appears by invalidating that key.
      queryClient.invalidateQueries({
        queryKey: [HMIS_DIRECT_QUERY_KEY_ROOT, 'clientNotes'],
      });

      // 5. Success - Redirect. The Clarity screen, for the same reason the
      //    create-client flow uses it: the local row is only a link.
      router.replace(`/hmis-direct-client/${clientHmisId}`);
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
        <NoteFormHmis clientHmisId={clientHmisId} />
      </Form.Page>
    </FormProvider>
  );
}
