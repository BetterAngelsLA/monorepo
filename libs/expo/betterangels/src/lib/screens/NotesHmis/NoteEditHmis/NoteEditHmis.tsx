import { useApolloClient, useMutation, useQuery } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import {
  Button,
  DeleteModal,
  Form,
  TextBold,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { FormProvider, SubmitHandler, useForm } from 'react-hook-form';
import { useSnackbar } from '../../../hooks';
import {
  HMIS_QUERY_KEY_ROOT,
  isAuthErrorHmisDirect,
} from '../../../hmisDirect/api';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import {
  useClientNoteHmis,
  useHmisApiClient,
  useHmisRelink,
} from '../../../hmisDirect/hooks';
import { HmisNoteLinkagesDocument } from '../graphql/__generated__/noteLinkages.generated';
import { NoteHmisLoadState } from '../NoteHmisLoadState';
import { clearPendingAttachHmis } from '../pendingAttachHmis';
import { UnlinkHmisNoteDocument } from '../graphql/__generated__/unlinkHmisNote.generated';
import {
  NoteFormHmis,
  NoteFormSchemaHmis,
  NoteFormSchemaOutputHmis,
  TNoteFormInputsHmis,
} from '../NoteFormHmis';
import { getNoteFormEmptyStateHmis } from '../NoteFormHmis/formSchema';
import {
  SERVICE_REQUEST_TYPES_HMIS,
  useApplyNoteLinksHmis,
} from '../utils/useApplyNoteLinksHmis';
import {
  buildUpdateNoteBodyHmis,
  deleteNoteWithUnlinkHmis,
} from './noteEditActionsHmis';
import { shouldBlockNoteEditHmis } from './noteEditLoadStateHmis';
import { noteToFormHmis, sameLocationHmis } from './noteToFormHmis';

type TProps = {
  clientHmisId: string;
  noteHmisId: string;
};

export function NoteEditHmis(props: TProps) {
  const { clientHmisId, noteHmisId } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const { apiClient, baseUrl } = useHmisApiClient();
  const apolloClient = useApolloClient();
  const relink = useHmisRelink(baseUrl);
  const { applyLocation, applyServices, applyTasks } =
    useApplyNoteLinksHmis(clientHmisId);

  const methods = useForm<TNoteFormInputsHmis>({
    resolver: zodResolver(NoteFormSchemaHmis),
    defaultValues: getNoteFormEmptyStateHmis(),
    mode: 'onSubmit',
  });
  const { handleSubmit, reset, formState } = methods;

  const [isDeleting, setIsDeleting] = useState(false);
  const [partialSave, setPartialSave] = useState(false);
  const initialLocationRef = useRef<TNoteFormInputsHmis['location']>(undefined);

  const {
    data: note,
    isLoading,
    error,
    refetch,
  } = useClientNoteHmis(clientHmisId, noteHmisId);

  const {
    data: linkagesData,
    loading: linkagesLoading,
    error: linkagesError,
    refetch: refetchLinkages,
  } = useQuery(HmisNoteLinkagesDocument, {
    variables: { clientHmisId, noteHmisId },
    skip: !clientHmisId || !noteHmisId,
    fetchPolicy: 'cache-and-network',
  });

  const [unlinkNote] = useMutation(UnlinkHmisNoteDocument);

  function refreshNoteHmis() {
    // The Interactions tab reads Clarity through react-query, and the edit form
    // reads links through Apollo; both need the fresh Clarity state.
    void queryClient.invalidateQueries({ queryKey: [HMIS_QUERY_KEY_ROOT] });
    void apolloClient.refetchQueries({
      include: [HmisNoteLinkagesDocument],
    });
  }

  useEffect(() => {
    // Hydrate from cached data immediately, but never overwrite edits already
    // in progress. A background refetch is allowed to update an untouched form.
    if (!note || !linkagesData || formState.isDirty) return;

    const formValues = noteToFormHmis(note, linkagesData.hmisNoteLinkages);
    initialLocationRef.current = formValues.location;
    reset(formValues);
  }, [note, linkagesData, formState.isDirty, reset]);

  const onSubmit: SubmitHandler<TNoteFormInputsHmis> = async (values) => {
    let noteSaved = false;

    try {
      const { tasks, ...noteFields } = values;
      const payload = NoteFormSchemaOutputHmis.parse(noteFields);
      const { location, services, ...rest } = payload;

      await apiClient.updateNote(
        clientHmisId,
        noteHmisId,
        buildUpdateNoteBodyHmis({
          title: rest.title,
          noteText: rest.note,
          originalBody: note?.note,
          date: rest.date,
          refClientProgram: rest.refClientProgram || null,
        }),
      );
      noteSaved = true;

      // An untouched location is already correct; re-upserting it would
      // replace the stored address components with the fields we can read.
      if (
        formState.dirtyFields.location &&
        !sameLocationHmis(location, initialLocationRef.current)
      ) {
        await applyLocation(noteHmisId, location);
      }

      for (const type of SERVICE_REQUEST_TYPES_HMIS) {
        await applyServices(noteHmisId, type, services?.[type]);
      }

      if (formState.dirtyFields.tasks) {
        await applyTasks(tasks, noteHmisId, clientHmisId);
      }

      refreshNoteHmis();
      router.back();
    } catch (submitError) {
      if (noteSaved) {
        // The note itself is saved; a retry here would replay rows that may
        // already have been created. Send the user back to a fresh read.
        refreshNoteHmis();
        setPartialSave(true);
        showSnackbar({
          message:
            'The note was saved, but some details did not attach. Reopen it to finish.',
          type: 'error',
        });

        return;
      }

      if (isAuthErrorHmisDirect(submitError)) {
        showSnackbar({
          message: 'Your HMIS session has expired. Sign in to HMIS again.',
          type: 'error',
        });
        return;
      }

      showSnackbar({
        message: 'Could not save the note. Please try again.',
        type: 'error',
      });
    }
  };

  const onDelete = async () => {
    setIsDeleting(true);

    try {
      await deleteNoteWithUnlinkHmis({
        deleteNote: () => apiClient.deleteNote(clientHmisId, noteHmisId),
        unlink: () =>
          unlinkNote({
            variables: { data: { clientHmisId, noteHmisId } },
            errorPolicy: 'all',
          }).then(() => undefined),
        onDeleted: () => {
          void clearPendingAttachHmis(noteHmisId, baseUrl);
          router.replace(clientDetailRouteHmis(clientHmisId));
        },
      });
    } catch (deleteError) {
      if (isAuthErrorHmisDirect(deleteError)) {
        showSnackbar({
          message: 'Your HMIS session has expired. Sign in to HMIS again.',
          type: 'error',
        });
      } else {
        showSnackbar({
          message: 'Could not delete the note. Please try again.',
          type: 'error',
        });
      }
    } finally {
      setIsDeleting(false);
    }
  };

  if (isAuthErrorHmisDirect(error) || isLoading || !note) {
    return (
      <NoteHmisLoadState
        error={error}
        isLoading={isLoading}
        hasNote={!!note}
        onRelink={() => {
          void relink();
        }}
        onRetry={() => {
          void refetch();
          void refetchLinkages();
        }}
      />
    );
  }

  // Only block the form when there is no cached linkage data. A background
  // refetch sets loading (and can error) while the cached form is still usable.
  if (shouldBlockNoteEditHmis(linkagesData, linkagesLoading, linkagesError)) {
    return (
      <NoteHmisLoadState
        error={linkagesError}
        isLoading={linkagesLoading}
        hasNote
        attachmentError={!!linkagesError}
        onRelink={() => {
          void relink();
        }}
        onRetry={() => {
          void refetchLinkages();
        }}
      />
    );
  }

  const disabled = formState.isSubmitting || isDeleting || partialSave;

  return (
    <FormProvider {...methods}>
      <Form.Page
        actionProps={{
          onSubmit: handleSubmit(onSubmit),
          onLeftBtnClick: router.back,
          disabled,
        }}
      >
        {partialSave && (
          <View style={styles.partialSave}>
            <TextBold size="sm">The note was saved</TextBold>
            <TextRegular size="sm">
              Some details did not attach. Reopen the note to finish them.
            </TextRegular>
            <Button
              title="Back to note"
              variant="primary"
              size="full"
              fontSize="sm"
              accessibilityHint="returns to the note"
              onPress={router.back}
            />
          </View>
        )}

        <NoteFormHmis
          clientHmisId={clientHmisId}
          disabled={isDeleting || partialSave}
          editing
        />

        <DeleteModal
          body="The note is deleted in Clarity, and everything BetterAngels holds about it goes with it."
          title="Delete note?"
          onDelete={onDelete}
          button={
            <Button
              accessibilityHint="deletes the note in Clarity"
              title={isDeleting ? 'Deleting…' : 'Delete note'}
              variant="negative"
              size="full"
              mt="xs"
              disabled={disabled}
            />
          }
        />
      </Form.Page>
    </FormProvider>
  );
}

const styles = StyleSheet.create({
  partialSave: {
    gap: 8,
    padding: 12,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: '#FFF5E5',
  },
});
