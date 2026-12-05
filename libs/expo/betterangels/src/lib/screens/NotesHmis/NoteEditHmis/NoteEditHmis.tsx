import { useApiConfig } from '@monorepo/ba-platform';
import { useQueryClient } from '@tanstack/react-query';
import { useMutation } from '@apollo/client/react';
import { Colors, Spacings } from '@monorepo/expo/shared/static';
import {
  ControlledInput,
  DeleteModal,
  Button,
  LoadingView,
  TextBold,
  TextButton,
  TextRegular,
} from '@monorepo/expo/shared/ui-components';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { FormProvider, useForm } from 'react-hook-form';
import { useSnackbar } from '../../../hooks';
import {
  createApiClientHmis,
  HMIS_QUERY_KEY_ROOT,
  isAuthErrorHmisDirect,
  resolveHmisBaseUrl,
} from '../../../hmisDirect/api';
import { clientDetailRouteHmis } from '../../../hmisDirect/clientDetailRouteHmis';
import {
  useClientNoteHmis,
  useHmisRelink,
} from '../../../hmisDirect/hooks';
import { stripHtml } from '../../../hmisDirect/utils/stripHtml';
import { toClarityHtmlHmis } from '../../../hmisDirect/utils/toClarityHtmlHmis';
import { MainScrollContainer } from '../../../ui-components';
import { NoteHmisLoadState } from '../NoteHmisLoadState';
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
  const { apiUrl } = useApiConfig();
  const { showSnackbar } = useSnackbar();
  const queryClient = useQueryClient();
  const relink = useHmisRelink(resolveHmisBaseUrl(apiUrl));

  const methods = useForm<TForm>({ defaultValues: { title: '', note: '' } });
  const { handleSubmit, reset, formState } = methods;

  const [isDeleting, setIsDeleting] = useState(false);

  const apiClient = useMemo(
    () => createApiClientHmis(resolveHmisBaseUrl(apiUrl)),
    [apiUrl],
  );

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
      // The form holds plain text because the field is a text input, but
      // Clarity's body is HTML. Sending the stripped text back would drop its
      // paragraphs on an unedited save, so the original body is kept unless the
      // text actually changed; an edited body is rebuilt as the block markup
      // Clarity round-trips.
      const originalBody = note?.note ?? '';
      const bodyUnchanged = stripHtml(originalBody) === values.note;

      await apiClient.updateNote(clientHmisId, noteHmisId, {
        clientNote: {
          title: values.title,
          note: bodyUnchanged
            ? originalBody
            : toClarityHtmlHmis(values.note),
          // The date is Clarity's; this screen does not change it.
          date: note?.date ?? null,
        },
      });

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
      await apiClient.deleteNote(clientHmisId, noteHmisId);

      // Clarity cannot cascade to us: say that everything we held about this
      // note goes with it, so the map stops drawing it. Best effort on its own,
      // because the note is already gone from Clarity — a failure here must not
      // strand the user on an edit screen for a deleted note.
      try {
        await unlinkNote({
          variables: { data: { clientHmisId, noteHmisId } },
          errorPolicy: 'all',
        });
      } catch (unlinkError) {
        console.error('[hmis] unlink after delete failed', unlinkError);
      }

      router.replace(clientDetailRouteHmis(clientHmisId));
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

  if (isAuthErrorHmisDirect(error)) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">Your HMIS session has expired.</TextBold>
          <TextRegular size="sm">
            Sign in to HMIS again to edit this note — it lives in Clarity, not in
            this app.
          </TextRegular>
          <TextButton
            regular
            title="Sign in to HMIS"
            accessibilityHint="sign in to HMIS again"
            onPress={() => {
              void relink();
            }}
          />
        </View>
      </MainScrollContainer>
    );
  }

  if (isLoading) {
    return <LoadingView />;
  }

  // Non-auth failures (deleted in Clarity, a 500, a dropped connection) used to
  // render nothing at all.
  if (error || !note) {
    return (
      <MainScrollContainer bg={Colors.NEUTRAL_EXTRA_LIGHT}>
        <View style={{ gap: Spacings.sm, padding: Spacings.sm }}>
          <TextBold size="sm">We could not load this note.</TextBold>
          <TextRegular size="sm">
            It may have been deleted in Clarity, or the connection dropped.
          </TextRegular>
          <TextButton
            regular
            title="Try again"
            accessibilityHint="load the note again"
            onPress={() => {
              void refetch();
            }}
          />
        </View>
      </MainScrollContainer>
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
