import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  DiscardModal,
  Form,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { useNavigation, usePreventRemove, useRouter } from 'expo-router';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useEffect, useRef, useState } from 'react';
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
import {
  buildPendingStepsHmis,
  clearPendingAttachHmis,
  storePendingAttachHmis,
} from '../pendingAttachHmis';
import {
  SERVICE_REQUEST_TYPES_HMIS,
  useApplyNoteLinksHmis,
} from '../utils/useApplyNoteLinksHmis';

type TProps = {
  /** The client's Clarity id — the backend links it on demand. */
  clientHmisId: string;
  arrivedFrom?: string;
};

export function NoteCreateHmis(props: TProps) {
  const { clientHmisId } = props;

  const router = useRouter();
  const navigation = useNavigation();
  // Set once we intend to leave (saved, partial save, or confirmed discard).
  // `usePreventRemove` reads this on render, so it has to be state, not a ref.
  const [leaveConfirmed, setLeaveConfirmed] = useState(false);
  const pendingRemoveRef = useRef<(() => void) | null>(null);
  const [discardVisible, setDiscardVisible] = useState(false);
  const { apiClient, baseUrl } = useHmisApiClient();
  const queryClient = useQueryClient();
  const { showSnackbar } = useSnackbar();
  const { applyLocation, applyServices, applyTasks } =
    useApplyNoteLinksHmis(clientHmisId);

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
          run: (noteHmisId) => applyLocation(noteHmisId, location),
        });
      }

      steps.push({
        key: 'tasks',
        run: (noteHmisId) => applyTasks(tasks, noteHmisId, clientHmisId),
      });

      for (const type of SERVICE_REQUEST_TYPES_HMIS) {
        steps.push({
          key: `services-${type}`,
          run: (noteHmisId) =>
            applyServices(noteHmisId, type, draftServices[type]),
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
          leaveWithoutPrompt();

          const noteHmisId = submitStateRef.current.noteHmisId;
          if (noteHmisId) {
            void clearPendingAttachHmis(noteHmisId, baseUrl);
          }

          // The Interactions tab reads Clarity through react-query, not
          // Apollo, so the new note appears by invalidating that key.
          void queryClient.invalidateQueries({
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
      const noteHmisId = submitStateRef.current.noteHmisId;

      let pendingStored = true;
      let droppedLocationMessage: string | null = null;

      if (noteHmisId) {
        const { steps: pending, droppedLocation } = buildPendingStepsHmis({
          location: values.location,
          services: values.services,
          tasks: values.tasks,
          applied: submitStateRef.current.applied,
        });

        if (pending.length) {
          pendingStored = await storePendingAttachHmis({
            clientHmisId,
            hmisBaseUrl: baseUrl,
            noteHmisId,
            steps: pending,
          });
        }

        if (droppedLocation) {
          droppedLocationMessage =
            'The note was saved to Clarity, but its location was incomplete and was not attached.';
        }
      }

      // Clarity assigns the note id, so there is no transaction to roll back: a
      // failure after the note exists leaves it in Clarity with part of what we
      // own attached. Do not retry this step in place — rows before the failure
      // may already exist. Send the user to the note to finish from a fresh read.
      showSnackbar({
        message: noteHmisId
          ? pendingStored
            ? (droppedLocationMessage ??
              'The note was saved to Clarity, but some of its details were not. Try again to finish.')
            : 'The note was saved to Clarity, but its details could not be queued. Try again before leaving this screen.'
          : 'Something went wrong. Please try again.',
        type: 'error',
      });

      if (noteHmisId) {
        // The note exists in Clarity; this is a partial save, not a discard.
        leaveWithoutPrompt();
        router.replace({
          pathname: '/notes-hmis/[id]',
          params: { id: noteHmisId, clientHmisId },
        });
      }
    }
  };

  const {
    handleSubmit,
    formState: { isSubmitting, isDirty },
  } = methods;

  // Router 58 removed the `beforeRemove` event. `usePreventRemove` gates every
  // path that would unmount this screen; the save and discard paths clear the
  // condition (and disable prevention) before they navigate.
  const shouldPreventRemove = !leaveConfirmed && (isSubmitting || isDirty);

  const disablePrevention = usePreventRemove(
    shouldPreventRemove,
    ({ repeat }) => {
      // Do not let a native back or swipe abandon an in-flight create. The
      // saved/partial-save paths leave without prompting.
      if (isSubmitting) {
        return;
      }

      if (!isDirty) {
        return;
      }

      pendingRemoveRef.current = repeat;
      setDiscardVisible(true);
    },
  );

  const leaveWithoutPrompt = () => {
    setLeaveConfirmed(true);
    disablePrevention();
  };

  // A native-stack swipe is dismissed before JS sees the removal attempt;
  // disable the gesture while dirty so the guard can actually prevent the exit.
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
        leaveWithoutPrompt();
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
      <DiscardModal
        title="Discard interaction?"
        body="All data in this interaction will be lost."
        visible={discardVisible}
        disabled={isSubmitting}
        onClose={() => {
          pendingRemoveRef.current = null;
          setDiscardVisible(false);
        }}
        onDiscard={() => {
          if (isSubmitting) return;

          const repeat = pendingRemoveRef.current;
          pendingRemoveRef.current = null;
          setDiscardVisible(false);

          if (repeat) {
            setLeaveConfirmed(true);
            repeat();
          } else {
            leaveWithoutPrompt();
            router.back();
          }
        }}
      />
    </FormProvider>
  );
}
