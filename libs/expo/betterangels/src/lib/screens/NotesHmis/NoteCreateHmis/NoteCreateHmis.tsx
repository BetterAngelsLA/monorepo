import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  DiscardModal,
  Form,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { useNavigation, useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useEffect, useRef } from 'react';
import { Alert } from 'react-native';
import { ServiceRequestTypeEnum } from '../../../apollo';
import { HMIS_QUERY_KEY_ROOT } from '../../../hmisDirect/api';
import { useSnackbar } from '../../../hooks';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import { useHmisApiClient } from '../../../hmisDirect/hooks';
import {
  buildCreateNoteBodyHmis,
  createdNoteIdHmis,
} from './buildCreateNoteBodyHmis';
import {
  emptySubmitStateHmis,
  submitCreateNoteHmis,
  type TSubmitCreateNoteHmisState,
  type TSubmitCreateNoteHmisStep,
} from './submitCreateNoteHmis';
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
  const navigation = useNavigation();
  const savedRef = useRef(false);
  const discardConfirmedRef = useRef(false);
  const { apiClient } = useHmisApiClient();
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

  // The note id and the steps that already finished, shared across retries.
  const submitStateRef = useRef<TSubmitCreateNoteHmisState>(
    emptySubmitStateHmis(),
  );

  const methods = useForm<TNoteFormInputsHmis>({
    resolver: zodResolver(NoteFormSchemaHmis),
    defaultValues: getNoteFormEmptyStateHmis(),
    mode: 'onSubmit',
  });

  const onSubmit: SubmitHandler<TNoteFormInputsHmis> = async (values) => {
    try {
      // 1. Separate Draft Tasks from the Note fields: 'draftTasks' is not part
      //    of the parsed note.
      const { tasks, ...noteFields } = values;

      // 2. Validate/Parse Note fields
      const payload = NoteFormSchemaOutputHmis.parse(noteFields);
      const { location, services, ...rest } = payload;

      const clientProgramId = rest.refClientProgram || undefined;
      const draftServices = services ?? {};
      const steps: TSubmitCreateNoteHmisStep[] = [];

      // 3. Attach what we own to the note Clarity creates. There is no local
      //    note row: the location, services and tasks name the note by its
      //    Clarity id, and nothing is created until Clarity has that id.
      if (location) {
        steps.push({
          key: 'location',
          run: async (noteHmisId) => {
            const locationResponse = await upsertHmisNoteLocation({
              variables: {
                data: {
                  clientHmisId,
                  noteHmisId,
                  location: {
                    point: [location.longitude, location.latitude],
                    address: {
                      formattedAddress: location.formattedAddress,
                      addressComponents: JSON.stringify(
                        location.components ?? [],
                      ),
                    },
                  },
                },
              },
              errorPolicy: 'all',
            });

            if (locationResponse.error) {
              throw new Error(locationResponse.error.message);
            }
          },
        });
      }

      steps.push({
        key: 'tasks',
        run: (noteHmisId) => applyTasks(tasks, noteHmisId, clientHmisId),
      });

      for (const type of [
        ServiceRequestTypeEnum.Provided,
        ServiceRequestTypeEnum.Requested,
      ]) {
        steps.push({
          key: `services-${type}`,
          run: (noteHmisId) =>
            applyBucket(noteHmisId, type, draftServices[type]),
        });
      }

      // 4. Create the note in Clarity from the device — the backend is not
      //    involved and never sees the HMIS session — then run the steps.
      await submitCreateNoteHmis({
        state: submitStateRef.current,
        createNote: async () => {
          const { data: createdNote } = await apiClient.createNote(
            clientHmisId,
            {
              clientNote: buildCreateNoteBodyHmis(rest, clientProgramId),
              fields: 'id',
            },
            clientProgramId,
          );

          const createdHmisId = createdNoteIdHmis(createdNote);

          if (!createdHmisId) {
            throw new Error('Clarity did not return a note id');
          }

          return createdHmisId;
        },
        steps,
        onSaved: () => {
          savedRef.current = true;

          // The Interactions tab reads Clarity through react-query, not
          // Apollo, so the new note appears by invalidating that key.
          queryClient.invalidateQueries({
            queryKey: [HMIS_QUERY_KEY_ROOT, 'clientNotes'],
          });

          // The Clarity screen, for the same reason the create-client flow
          // uses it: the local row is only a link.
          router.replace(clientDetailRouteHmis(clientHmisId));
        },
      });
    } catch (error) {
      // Status only: the error object carries Clarity's raw response body.
      console.error(
        '[HmisNoteCreate] error:',
        error instanceof Error ? error.name : 'unknown error',
      );
      // Clarity assigns the note id, so there is no transaction to roll back: a
      // failure after the note exists leaves it in Clarity with part of what we
      // own attached. Say so, and let the retry finish the remaining steps
      // against the note that is already there.
      showSnackbar({
        message: submitStateRef.current.noteHmisId
          ? 'The note was saved to Clarity, but some of its details were not. Try again to finish.'
          : 'Something went wrong. Please try again.',
        type: 'error',
      });
    }
  };

  const {
    handleSubmit,
    formState: { isSubmitting, isDirty },
  } = methods;

  useEffect(() => {
    return navigation.addListener('beforeRemove', (event) => {
      if (
        !isDirty ||
        isSubmitting ||
        savedRef.current ||
        discardConfirmedRef.current
      ) {
        return;
      }

      event.preventDefault();
      Alert.alert(
        'Discard interaction?',
        'All data in this interaction will be lost.',
        [
          { text: 'Keep Editing', style: 'cancel' },
          {
            text: 'Discard',
            style: 'destructive',
            onPress: () => navigation.dispatch(event.data.action),
          },
        ],
      );
    });
  }, [navigation, isDirty, isSubmitting]);

  // A native-stack swipe is dismissed before JS sees `beforeRemove`; disable
  // the gesture while dirty so the listener can actually prevent the exit.
  useEffect(() => {
    navigation.setOptions({
      gestureEnabled: !isDirty,
      headerBackButtonMenuEnabled: !isDirty,
    });
  }, [navigation, isDirty]);

  const cancelButton = (
    <DiscardModal
      title="Discard interaction?"
      body="All data in this interaction will be lost."
      onDiscard={() => {
        discardConfirmedRef.current = true;
        router.back();
      }}
      when={isDirty}
      disabled={isSubmitting}
      button={
        <TextButton
          fontSize="sm"
          accessibilityHint={
            isDirty ? 'asks before discarding' : 'discards interaction'
          }
          title="Cancel"
        />
      }
    />
  );

  return (
    <FormProvider {...methods}>
      <Form.Page
        actionProps={{
          onSubmit: handleSubmit(onSubmit),
          onLeftBtnClick: router.back,
          cancel: cancelButton,
          disabled: isSubmitting,
        }}
      >
        <NoteFormHmis clientHmisId={clientHmisId} />
      </Form.Page>
    </FormProvider>
  );
}
