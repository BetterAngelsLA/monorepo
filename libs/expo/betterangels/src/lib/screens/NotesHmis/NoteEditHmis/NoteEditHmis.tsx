import { useQueryClient } from '@tanstack/react-query';
import { useMutation } from '@apollo/client/react';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  ControlledInput,
  DeleteModal,
  Button,
  TextButton,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { FormProvider, useForm } from 'react-hook-form';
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
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';
import {
  buildUpdateNoteBodyHmis,
  deleteNoteWithUnlinkHmis,
} from './noteEditActionsHmis';
import { MainScrollContainer } from '../../../ui-components';
import { NoteHmisLoadState } from '../NoteHmisLoadState';
import { clearPendingAttachHmis } from '../pendingAttachHmis';
import { UnlinkHmisNoteDocument } from '../graphql/__generated__/unlinkHmisNote.generated';

type TProps = {
  clientHmisId: string;
  noteHmisId: string;
};

type TForm = {
  title: string;
  note: string;
};

export function NoteEditHmis(props: TProps) {
  const { clientHmisId, noteHmisId } = props;

  const router = useRouter();
  const { showSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const { apiClient, baseUrl } = useHmisApiClient();
  const relink = useHmisRelink(baseUrl);

  const methods = useForm<TForm>({ defaultValues: { title: '', note: '' } });
  const { handleSubmit, reset, formState } = methods;

  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: note,
    isLoading,
    error,
    refetch,
  } = useClientNoteHmis(clientHmisId, noteHmisId);

  const [unlinkNote] = useMutation(UnlinkHmisNoteDocument);

  useEffect(() => {
    if (!note) return;

    reset({ title: note.title ?? '', note: stripHtml(note.note ?? '') });
  }, [note, reset]);

  const onSubmit = async (values: TForm) => {
    try {
      await apiClient.updateNote(
        clientHmisId,
        noteHmisId,
        buildUpdateNoteBodyHmis({
          title: values.title,
          noteText: values.note,
          originalBody: note?.note,
          date: note?.date,
          refClientProgram: note?.ref_client_program,
        }),
      );

      // The Interactions tab reads Clarity through react-query, so the list
      // would keep rendering the pre-edit title and body.
      // Root key: the view underneath reads `clientNote`, the list reads
      // `clientNotes`, and going back does not remount the view.
      queryClient.invalidateQueries({ queryKey: [HMIS_QUERY_KEY_ROOT] });

      router.back();
    } catch (submitError) {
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

  // Gate on the states, not on the element: an element is always truthy, so
  // testing it would return the component on every render and the form below
  // would never mount.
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
        }}
      />
    );
  }

  const disabled = formState.isSubmitting || isDeleting;

  return (
    <FormProvider {...methods}>
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <ControlledInput
            name="title"
            control={methods.control}
            label="Title"
            disabled={disabled}
          />
          <ControlledInput
            name="note"
            control={methods.control}
            label="Note"
            multiline
            disabled={disabled}
          />

          <TextButton
            regular
            title={formState.isSubmitting ? 'Saving…' : 'Save'}
            accessibilityHint="save the note"
            disabled={disabled}
            onPress={handleSubmit(onSubmit)}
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
        </View>
      </MainScrollContainer>
    </FormProvider>
  );
}
