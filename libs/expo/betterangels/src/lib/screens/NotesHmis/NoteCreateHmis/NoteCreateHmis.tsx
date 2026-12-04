import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
import { useQueryClient } from '@tanstack/react-query';
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { ServiceRequestTypeEnum } from '../../../apollo';
import {
  createApiClientHmis,
  HMIS_QUERY_KEY_ROOT,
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
import { getNoteFormEmptyStateHmis } from '../NoteFormHmis/formSchema';
import splitBucket, { TBucket } from '../utils/splitBucket';
import { useApplyTasks } from '../utils/useApplyTasks';
import {
  CreateServiceRequestHmisDocument,
  RemoveServiceRequestHmisDocument,
} from './__generated__/ServiceRequestHmis.generated';
import { UpsertHmisNoteLocationHmisDocument } from './__generated__/upsertHmisNoteLocation.generated';

type TProps = {
  /** The client's Clarity id — the backend links it on demand. */
  clientHmisId: string;
  arrivedFrom?: string;
};

export function NoteCreateHmis(props: TProps) {
  const { clientHmisId } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const [upsertHmisNoteLocation] = useMutation(UpsertHmisNoteLocationHmisDocument);
  const [deleteService] = useMutation(RemoveServiceRequestHmisDocument);
  const [createServiceRequest] = useMutation(CreateServiceRequestHmisDocument);

  const { applyTasks } = useApplyTasks();

  async function applyBucket(
    noteHmisId: string,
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
            clientHmisId,
            noteHmisId,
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
            noteHmisId,
          },
        },
      });
    }

    // create “other”
    for (const o of toCreateOther) {
      await createServiceRequest({
        variables: {
          data: {
            clientHmisId,
            noteHmisId,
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
            noteHmisId,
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

      const createdHmisId = String(
        (createdNote as { id?: string | number }).id ?? '',
      );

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

      // 4. Attach what we own to the note Clarity just created. There is no
      //    local note row: the location, services and tasks name the note by
      //    its Clarity id.
      const hmisNoteId = createdHmisId;

      // Everything below names the note by the id Clarity returned.
      if (location) {
        const locationResponse = await upsertHmisNoteLocation({
          variables: {
            data: {
              clientHmisId,
              noteHmisId: createdHmisId,
              location: {
                point: [location.longitude, location.latitude],
                address: {
                  formattedAddress: location.formattedAddress,
                  addressComponents: JSON.stringify(location.components ?? []),
                },
              },
            },
          },
          errorPolicy: 'all',
        });

        if (locationResponse.error) {
          throw new Error(locationResponse.error.message);
        }
      }
      // 4. Create Tasks (Link to the new Note)

      // Tasks carry the same Clarity client id the note does, so they need no
      // local client row either.
      await applyTasks(tasks, hmisNoteId, clientHmisId);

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

      // The Interactions tab reads Clarity through react-query, not Apollo,
      // so the new note appears by invalidating that key.
      queryClient.invalidateQueries({
        queryKey: [HMIS_QUERY_KEY_ROOT, 'clientNotes'],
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
