import { useMutation } from '@apollo/client/react';
<<<<<<< HEAD
=======
=======
import { CombinedGraphQLErrors } from '@apollo/client';
<<<<<<< HEAD
import { useApolloClient, useMutation } from '@apollo/client/react';
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
import { useQueryClient } from '@tanstack/react-query';
=======
import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useApiConfig } from '@monorepo/ba-platform';
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
import { Form } from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useRef } from 'react';
<<<<<<< HEAD
import { ServiceRequestTypeEnum } from '../../../apollo';
import {
<<<<<<< HEAD
  createApiClientHmis,
  HMIS_QUERY_KEY_ROOT,
=======
import {
  extractExtensionFieldErrors,
  ServiceRequestTypeEnum,
} from '../../../apollo';
import { applyManualFormErrors } from '../../../errors';
import {
  createApiClientHmis,
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
  resolveHmisBaseUrl,
=======
  createApiClient,
  resolveBaseUrl,
  HMIS_DIRECT_QUERY_KEY_ROOT,
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
} from '../../../hmisDirect/api';
import { useSnackbar } from '../../../hooks';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import {
  buildCreateNoteBodyHmis,
  createdNoteIdHmis,
} from './buildCreateNoteBodyHmis';
<<<<<<< HEAD
=======
<<<<<<< HEAD
import { InteractionListHmisDocument } from '../../../ui-components/InteractionListHmis/__generated__/interactionListHmis.generated';
import { ClientViewTabEnum } from '../../Client/clientViewTab';
=======
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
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
<<<<<<< HEAD
=======
  clientUniqueIdentifier?: string;
  /**
   * The client's local link row, still needed by the program picker, which
   * reads `hmisClientPrograms` from the backend. Goes away with that query.
   */
  clientId: string;
  clientHmisId: string;
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  arrivedFrom?: string;
};

export function NoteCreateHmis(props: TProps) {
<<<<<<< HEAD
=======
<<<<<<< HEAD
<<<<<<< HEAD
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  const { clientHmisId } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const queryClient = useQueryClient();
<<<<<<< HEAD
=======
=======
  const { clientId, clientHmisId, clientUniqueIdentifier } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
  const apolloClient = useApolloClient();
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
=======
  const { clientId, clientHmisId } = props;

  const router = useRouter();
  const { apiUrl } = useApiConfig();
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
  const { showSnackbar } = useSnackbar();
  const [upsertHmisNoteLocation] = useMutation(UpsertHmisNoteLocationHmisDocument);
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

  // Set once Clarity has the note: a retry after a later step failed must
  // attach the rest to that note, not create a duplicate.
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
<<<<<<< HEAD
      const apiClient = createApiClientHmis(
        resolveHmisBaseUrl(apiUrl),
=======
      const apiClient = createApiClient(
        resolveBaseUrl(apiUrl),
>>>>>>> b2aa882e (refactor(hmis): finish dropping the Direct suffix on the cutover screens)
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

<<<<<<< HEAD
=======
<<<<<<< HEAD
<<<<<<< HEAD
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
      // 4. Attach what we own to the note Clarity just created. There is no
      //    local note row: the location, services and tasks name the note by
      //    its Clarity id.
      const hmisNoteId = createdHmisId;
<<<<<<< HEAD
=======
=======
=======
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
      // 4. Link the Clarity note locally so tasks, service requests and a
      //    location have a row to attach to. The content stays in Clarity.
      const createResponse = await createHmisNote({
        variables: {
          data: {
<<<<<<< HEAD
            hmisId: createdHmisId,
            clientHmisId,
            clientUniqueIdentifier,
=======
            hmisClientProfileId: clientId,
            hmisId: createdHmisId,
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
          },
        },
        errorPolicy: 'all',
      });
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))

      // Everything below names the note by the id Clarity returned.
      if (location && !appliedStepsRef.current.location) {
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

        appliedStepsRef.current.location = true;
      }
      // 4. Create Tasks (Link to the new Note)

      // Tasks carry the same Clarity client id the note does, so they need no
      // local client row either.
      if (!appliedStepsRef.current.tasks) {
        await applyTasks(tasks, hmisNoteId, clientHmisId);

        appliedStepsRef.current.tasks = true;
      }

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
<<<<<<< HEAD

      // The Interactions tab reads Clarity through react-query, not Apollo,
      // so the new note appears by invalidating that key.
      queryClient.invalidateQueries({
        queryKey: [HMIS_QUERY_KEY_ROOT, 'clientNotes'],
      });

      // 5. Success - Redirect. The Clarity screen, for the same reason the
      //    create-client flow uses it: the local row is only a link.
      router.replace(clientDetailRouteHmis(clientHmisId));
<<<<<<< HEAD
=======
=======
      await apolloClient.refetchQueries({
        include: [InteractionListHmisDocument],
      });

      // 5. Success - Redirect
      router.replace(
        `/client/${localClientId}?activeTab=${ClientViewTabEnum.Interactions}`,
      );
>>>>>>> 39b24f6ab (refactor(hmis)!: identify the client by its Clarity id when linking a note)
=======

      // 5. Success - Redirect. The Clarity-backed screen, the same one the
      //    client list opens: `/client/{id}` is the BetterAngels screen, which
      //    reads through the backend bridge and cannot load without an HMIS
      //    token stored server-side.
      router.replace(clientDetailRouteHmis(clientHmisId));
>>>>>>> 2f39bbedb (refactor(hmis)!: link notes instead of mirroring them (#2741))
>>>>>>> 5ee0c4835 (refactor(hmis)!: link notes instead of mirroring them (#2741))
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
